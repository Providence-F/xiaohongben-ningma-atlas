/**
 * 红杉树 · 小红本英语 · 宁马双城大中小学与校区战略图谱
 * Pure-JS Geodesic Math, CSV Parser, Enrollment Formatter & Spatial Index
 */

const EARTH_RADIUS_KM = 6371.0088;

export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad) {
  return (rad * 180) / Math.PI;
}

export function haversineKm(lng1, lat1, lng2, lat2) {
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dp = toRad(lat2 - lat1);
  const dl = toRad(lng2 - lng1);
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function destinationPoint(lng, lat, bearingDeg, distKm) {
  const brng = toRad(bearingDeg);
  const angDist = distKm / EARTH_RADIUS_KM;
  const lat1 = toRad(lat);
  const lng1 = toRad(lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angDist) +
      Math.cos(lat1) * Math.sin(angDist) * Math.cos(brng)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angDist) * Math.cos(lat1),
      Math.cos(angDist) - Math.sin(lat1) * Math.sin(lat2)
    );
  return [toDeg(lng2), toDeg(lat2)];
}

export function createGeodesicCircle(lng, lat, radiusKm, steps = 72, props = {}) {
  const coords = [];
  for (let i = 0; i <= steps; i++) {
    coords.push(destinationPoint(lng, lat, (i / steps) * 360, radiusKm));
  }
  return {
    type: "Feature",
    properties: { radiusKm, ...props },
    geometry: { type: "Polygon", coordinates: [coords] },
  };
}

export function createCurvedArc(fromLngLat, toLngLat, curvature = 0.16, steps = 30, props = {}) {
  const [x1, y1] = fromLngLat;
  const [x2, y2] = toLngLat;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const cx = mx - dy * curvature;
  const cy = my + dx * curvature;

  const coords = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    coords.push([
      inv * inv * x1 + 2 * inv * t * cx + t * t * x2,
      inv * inv * y1 + 2 * inv * t * cy + t * t * y2,
    ]);
  }
  return {
    line: { type: "Feature", properties: props, geometry: { type: "LineString", coordinates: coords } },
    midpoint: { type: "Feature", properties: props, geometry: { type: "Point", coordinates: coords[Math.floor(steps / 2)] } },
  };
}

export function parseCSV(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field.trim());
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  const nonEmpty = rows.filter((r) => r.some((c) => c !== ""));
  if (nonEmpty.length < 2) return [];
  const headers = nonEmpty[0];
  return nonEmpty.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] !== undefined ? r[idx] : "";
    });
    return obj;
  });
}

export function schoolMatchesStages(stage, activeStages) {
  if (stage === "primary") return activeStages.primary;
  if (stage === "middle") return activeStages.middle;
  if (stage === "high") return activeStages.high;
  if (stage === "university") return activeStages.university;
  if (stage === "nine_year") return activeStages.primary || activeStages.middle;
  if (stage === "complete_middle") return activeStages.middle || activeStages.high;
  if (stage === "twelve_year") return activeStages.primary || activeStages.middle || activeStages.high;
  return true;
}

export function primaryStageBucket(stage) {
  const valid = ["primary", "middle", "high", "nine_year", "complete_middle", "twelve_year", "university"];
  return valid.includes(stage) ? stage : "primary";
}

export function formatDist(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(2)} km`;
}

export function formatStudents(n) {
  if (!n || n <= 0) return "—";
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万人`;
  return `${n.toLocaleString("zh-CN")}人`;
}

export function formatStudentsCompact(n) {
  if (!n || n <= 0) return "";
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return `${n}`;
}

export function buildSpatialIndex(schools, stores) {
  const nearestBySchoolId = new Map();
  const schoolsNearStoreId = new Map();

  stores.forEach((st) => schoolsNearStoreId.set(st.id, []));

  for (const sch of schools) {
    const dists = stores.map((st) => ({
      store: st,
      distKm: haversineKm(sch.lng, sch.lat, st.lng, st.lat),
    }));
    dists.sort((a, b) => a.distKm - b.distKm);
    nearestBySchoolId.set(sch.id, dists);

    for (const item of dists) {
      if (item.distKm <= 5.05) {
        schoolsNearStoreId.get(item.store.id).push({
          school: sch,
          distKm: item.distKm,
        });
      }
    }
  }

  for (const [, list] of schoolsNearStoreId.entries()) {
    list.sort((a, b) => a.distKm - b.distKm);
  }

  return { nearestBySchoolId, schoolsNearStoreId };
}
