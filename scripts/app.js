/**
 * 红杉树 · 小红本英语 · 宁马双城大中小学与 76 家分店战略图谱 (Ultra-Fast GPU-Filtered Controller)
 */
import {
  BASIS_LABELS, buildMapStyle, buildSpatialIndex, COMM_KINDS, composePoster, curvedArc,
  destPt, fetchGzipJson, fmtDist, fmtStu, fmtStuS, geoCircle, haversineKm, PALETTES,
  parseCSV, registerIcons, STAGE_LABELS, STAGES,
} from "./core.js";

const $ = (id) => document.getElementById(id);
const isMobile = () => window.innerWidth <= 900;
const hasHover = () => window.matchMedia("(hover: hover)").matches;
function setDrawerOpen(open) {
  $("sidebar").classList.toggle("is-collapsed", !open);
  if ($("drawerBackdrop")) $("drawerBackdrop").hidden = !(open && isMobile());
  setTimeout(() => map?.resize(), 240);
}
const S = {
  title: "", sub: "", bb: null, districts: [], districtsGeo: null, maskGeo: null, outlineGeo: null,
  schools: [], communities: [], stores: [], spatial: null,
  theme: "light", mode: "ops", city: "all", district: "", online: true,
  layers: { stores: true, primary: true, middle: true, high: true, university: true, communities: true },
  radiusKm: 3, allRings: false, gaps: false, selStore: null, selSchool: null,
  sim: false, cands: [], ruler: false, rPts: [],
  exRatio: "16:9", exScale: 2, exFrame: true, sIdx: -1, sRes: [],
};

let map = null, popup = null, hovId = null, mapReady = false, dataReady = false;

const inScope = (x) => (S.city === "all" || x.city === S.city) && (!S.district || x.district === S.district);
const stageOk = (st) =>
  st === "primary" ? S.layers.primary : st === "middle" ? S.layers.middle : st === "high" ? S.layers.high :
  st === "university" ? S.layers.university : st === "nine_year" ? (S.layers.primary || S.layers.middle) :
  st === "complete_middle" ? (S.layers.middle || S.layers.high) : (S.layers.primary || S.layers.middle || S.layers.high);

const stageCls = (st) =>
  st === "university" ? "stage-pill--univ" : (st === "primary" || st === "nine_year") ? "stage-pill--primary" :
  (st === "middle" || st === "complete_middle") ? "stage-pill--middle" : "stage-pill--high";

/** Decode ultra-compact atlas.json.gz + editable stores.csv */
async function loadData() {
  const [atlas, storeCsv] = await Promise.all([
    fetchGzipJson("data/atlas.json.gz"),
    fetch("data/stores.csv").then((r) => r.text()),
  ]);
  S.title = "小红本英语 · 南京·马鞍山校区与院校分布图";
  S.sub = "NANJING & MA'ANSHAN · CAMPUS & SCHOOL DISTRIBUTION MAP · 2026";
  S.bb = atlas.bb;
  $("exportTitleInput").value = S.title;

  S.districts = atlas.d.map((d, i) => ({
    id: i + 1, name: d.n, city: d.c === 0 ? "南京市" : "马鞍山市", center: d.ct, bbox: d.b, geom: d.g,
  }));
  S.districtsGeo = {
    type: "FeatureCollection",
    features: S.districts.map((d) => ({
      type: "Feature", id: d.id, properties: { name: d.name, city: d.city }, geometry: d.geom,
    })),
  };
  S.outlineGeo = {
    type: "FeatureCollection",
    features: atlas.o.map((o) => ({ type: "Feature", properties: { c: o.c }, geometry: o.g })),
  };
  S.maskGeo = {
    type: "FeatureCollection",
    features: [{
      type: "Feature", properties: {},
      geometry: { type: "Polygon", coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], ...atlas.m] },
    }],
  };

  S.schools = atlas.s.map((r, i) => {
    const d = S.districts[r[2]], stage = STAGES[r[1]];
    return {
      id: `S${i}`, name: r[0], stage, stage_label: STAGE_LABELS[r[1]], city: d.city, district: d.name,
      lng: r[3], lat: r[4], students: r[5], basis: BASIS_LABELS[r[6]], address: r[7] ? `${d.city}${d.name}${r[7]}` : `${d.city}${d.name}`,
    };
  });
  S.communities = atlas.c.map((r, i) => {
    const d = S.districts[r[1]];
    return { id: `C${i}`, name: r[0], city: d.city, district: d.name, kind: COMM_KINDS[r[2]], lng: r[3], lat: r[4] };
  });
  S.stores = parseCSV(storeCsv)
    .map((r) => ({ ...r, lng: +r.lng, lat: +r.lat, address: `${r.city}${r.district}${r.landmark}` }))
    .filter((s) => Number.isFinite(s.lng) && Number.isFinite(s.lat));

  S.spatial = buildSpatialIndex(S.schools, S.stores);
  dataReady = true;
  if (mapReady) mountAllLayers();
}

/** GPU-Native MapLibre Filters (< 0.5ms instant filter toggle with ZERO GeoJSON rebuild!) */
function applyGpuFilters() {
  if (!map || !map.getLayer("schools-points")) return;
  const scopeCond = [];
  if (S.city !== "all") scopeCond.push(["==", ["get", "city"], S.city]);
  if (S.district) scopeCond.push(["==", ["get", "district"], S.district]);

  const activeStages = STAGES.filter((st) => stageOk(st));
  const schFilter = ["all", ...scopeCond, ["in", ["get", "stage"], ["literal", activeStages]]];
  map.setFilter("schools-points", schFilter);
  map.setFilter("schools-gap-halo", ["all", ...schFilter.slice(1), ["!=", ["get", "stage"], "university"], [">", ["get", "minDist"], S.radiusKm]]);
  map.setLayoutProperty("schools-gap-halo", "visibility", S.mode === "ops" && S.gaps ? "visible" : "none");

  const stoFilter = S.layers.stores ? ["all", ...scopeCond] : ["==", ["get", "id"], "__none__"];
  map.setFilter("stores-layer", stoFilter);
  const actId = S.selStore ? S.selStore.id : "";
  map.setLayoutProperty("stores-layer", "icon-image", ["case", ["==", ["get", "id"], actId], "icon-store-active", "icon-store"]);
  map.setLayoutProperty("stores-layer", "symbol-sort-key", ["case", ["==", ["get", "id"], actId], 0, 1]);

  const comFilter = S.layers.communities ? ["all", ...scopeCond] : ["==", ["get", "id"], "__none__"];
  map.setFilter("communities-layer", comFilter);

  const p = PALETTES[S.theme];
  map.setPaintProperty("districts-fill", "fill-color", [
    "case", ["==", ["get", "name"], S.district], p.dSel,
    ["boolean", ["feature-state", "hover"], false], p.dHov, p.dFill,
  ]);
}

function updateOverlays() {
  if (!map || !map.getSource("all-rings")) return;
  // Global rings
  map.getSource("all-rings").setData({
    type: "FeatureCollection",
    features: S.allRings && S.mode === "ops" && S.layers.stores
      ? S.stores.filter(inScope).map((st) => geoCircle(st.lng, st.lat, S.radiusKm, {}, 48))
      : [],
  });
  // Active store + candidate rings
  const polys = [], labels = [];
  if (S.selStore) {
    (S.radiusKm === 5 ? [1, 3, 5] : [1, 2, 3]).forEach((km) => {
      polys.push(geoCircle(S.selStore.lng, S.selStore.lat, km, { k: "store", pri: km === S.radiusKm ? 1 : 0 }));
      labels.push({ type: "Feature", properties: { label: `${km} km`, k: "store" }, geometry: { type: "Point", coordinates: destPt(S.selStore.lng, S.selStore.lat, 0, km) } });
    });
  }
  if (S.mode === "ops") {
    S.cands.forEach((c) => {
      polys.push(geoCircle(c.lng, c.lat, S.radiusKm, { k: "cand", pri: 1 }));
      labels.push({ type: "Feature", properties: { label: `候选 ${c.label} · ${S.radiusKm}km`, k: "cand" }, geometry: { type: "Point", coordinates: destPt(c.lng, c.lat, 0, S.radiusKm) } });
    });
  }
  map.getSource("active-rings").setData({ type: "FeatureCollection", features: polys });
  map.getSource("active-rings-lbl").setData({ type: "FeatureCollection", features: labels });
  // School arcs
  const aLines = [], aLbls = [];
  if (S.selSchool) {
    (S.spatial.nearBySch.get(S.selSchool.id) || []).slice(0, 3).forEach((it, i) => {
      const a = curvedArc([S.selSchool.lng, S.selSchool.lat], [it.store.lng, it.store.lat], i % 2 ? -0.14 : 0.14, { rank: i + 1, label: fmtDist(it.distKm) });
      aLines.push(a.line); aLbls.push(a.mid);
    });
  }
  map.getSource("arcs").setData({ type: "FeatureCollection", features: aLines });
  map.getSource("arcs-lbl").setData({ type: "FeatureCollection", features: aLbls });
  // Candidates & Ruler
  map.getSource("cands").setData({
    type: "FeatureCollection",
    features: S.mode === "ops" ? S.cands.map((c) => ({ type: "Feature", properties: { label: `候选 ${c.label}` }, geometry: { type: "Point", coordinates: [c.lng, c.lat] } })) : [],
  });
  const rPts = S.rPts.map((pt, i) => ({ type: "Feature", properties: { t: i ? "B" : "A" }, geometry: { type: "Point", coordinates: pt } }));
  const rLine = S.rPts.length === 2 ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: S.rPts } }] : [];
  const rLbl = S.rPts.length === 2 ? [{ type: "Feature", properties: { label: fmtDist(haversineKm(S.rPts[0][0], S.rPts[0][1], S.rPts[1][0], S.rPts[1][1])) }, geometry: { type: "Point", coordinates: [(S.rPts[0][0] + S.rPts[1][0]) / 2, (S.rPts[0][1] + S.rPts[1][1]) / 2] } }] : [];
  map.getSource("ruler-l").setData({ type: "FeatureCollection", features: rLine });
  map.getSource("ruler-p").setData({ type: "FeatureCollection", features: rPts });
  map.getSource("ruler-t").setData({ type: "FeatureCollection", features: rLbl });
}

async function mountAllLayers(isReload = false) {
  const p = PALETTES[S.theme];
  await registerIcons(map, S.theme);
  if (map.getSource("stores")) return;

  const empty = { type: "FeatureCollection", features: [] };
  map.addSource("mask", { type: "geojson", data: S.maskGeo });
  map.addLayer({ id: "mask-fill", type: "fill", source: "mask", paint: { "fill-color": p.veil } });

  map.addSource("districts", { type: "geojson", data: S.districtsGeo });
  map.addLayer({ id: "districts-fill", type: "fill", source: "districts", paint: { "fill-color": p.dFill } });
  map.addLayer({ id: "districts-bor", type: "line", source: "districts", paint: { "line-color": p.dBor, "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 13, 1.3], "line-dasharray": [3, 2.5] } });

  map.addSource("outline", { type: "geojson", data: S.outlineGeo });
  map.addLayer({ id: "outline-line", type: "line", source: "outline", paint: { "line-color": p.cBor, "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.35, 12, 2.1], "line-opacity": 0.92 } });

  map.addSource("d-lbl", { type: "geojson", data: { type: "FeatureCollection", features: S.districts.map((d) => ({ type: "Feature", properties: { name: d.name }, geometry: { type: "Point", coordinates: d.center } })) } });
  map.addLayer({ id: "d-lbl-l", type: "symbol", source: "d-lbl", maxzoom: 12.6, layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 8.2, 11, 11, 13.5], "text-letter-spacing": 0.14 }, paint: { "text-color": p.dLbl, "text-halo-color": p.land, "text-halo-width": 1.8, "text-opacity": ["interpolate", ["linear"], ["zoom"], 11.2, 0.9, 12.5, 0.2] } });

  map.addSource("all-rings", { type: "geojson", data: empty });
  map.addLayer({ id: "all-rings-f", type: "fill", source: "all-rings", paint: { "fill-color": p.ringFill } });
  map.addLayer({ id: "all-rings-l", type: "line", source: "all-rings", paint: { "line-color": p.store, "line-width": 1, "line-opacity": 0.42, "line-dasharray": [4, 3] } });

  map.addSource("active-rings", { type: "geojson", data: empty });
  map.addSource("active-rings-lbl", { type: "geojson", data: empty });
  map.addLayer({ id: "ar-f", type: "fill", source: "active-rings", paint: { "fill-color": ["case", ["==", ["get", "k"], "cand"], "rgba(20,20,19,0.05)", p.ringFill] } });
  map.addLayer({ id: "ar-l", type: "line", source: "active-rings", paint: { "line-color": ["case", ["==", ["get", "k"], "cand"], p.ink, p.store], "line-width": ["case", ["==", ["get", "pri"], 1], 1.7, 1.05], "line-dasharray": ["case", ["==", ["get", "pri"], 1], ["literal", [1, 0]], ["literal", [4, 3]]], "line-opacity": 0.84 } });
  map.addLayer({ id: "ar-t", type: "symbol", source: "active-rings-lbl", layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 10.5, "text-offset": [0, -0.75], "text-allow-overlap": true }, paint: { "text-color": ["case", ["==", ["get", "k"], "cand"], p.ink, p.store], "text-halo-color": p.land, "text-halo-width": 2.2 } });

  // Static full GeoJSONs uploaded ONCE -> all future filtering runs on GPU!
  map.addSource("communities", {
    type: "geojson",
    data: { type: "FeatureCollection", features: S.communities.map((c) => ({ type: "Feature", properties: { id: c.id, name: c.name, city: c.city, district: c.district, kind: c.kind }, geometry: { type: "Point", coordinates: [c.lng, c.lat] } })) },
  });
  map.addLayer({ id: "communities-layer", type: "symbol", source: "communities", minzoom: 10.6, layout: { "icon-image": "icon-community", "icon-size": ["interpolate", ["linear"], ["zoom"], 10.6, 0.62, 13.5, 0.92], "text-field": ["step", ["zoom"], "", 12.2, ["get", "name"]], "text-font": ["Noto Sans Regular"], "text-size": 9.8, "text-offset": [0, 1.05], "text-anchor": "top", "text-optional": true }, paint: { "icon-opacity": 0.82, "text-color": p.comm, "text-halo-color": p.land, "text-halo-width": 1.6 } });

  map.addSource("schools", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: S.schools.map((s) => ({
        type: "Feature",
        properties: { id: s.id, name: s.name, mapLbl: s.students ? `${s.name} · ${fmtStuS(s.students)}人` : s.name, stage: s.stage, sl: s.stage_label, city: s.city, district: s.district, stu: s.students, basis: s.basis, minDist: +s.minDist.toFixed(2), icon: `icon-${s.stage}` },
        geometry: { type: "Point", coordinates: [s.lng, s.lat] },
      })),
    },
  });
  map.addLayer({ id: "schools-gap-halo", type: "circle", source: "schools", layout: { visibility: "none" }, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 8.5, 5.2, 11.5, 7.6, 14, 11.2], "circle-color": "rgba(196,138,58,0.14)", "circle-stroke-color": p.gap, "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 8.5, 1.4, 13, 2.2], "circle-stroke-opacity": 0.94 } });
  map.addLayer({ id: "schools-points", type: "symbol", source: "schools", layout: { "icon-image": ["get", "icon"], "icon-size": ["interpolate", ["linear"], ["zoom"], 8.2, 0.48, 10.5, 0.68, 12.2, 0.92, 15, 1.12], "icon-allow-overlap": true, "text-field": ["step", ["zoom"], "", 12.2, ["get", "mapLbl"]], "text-font": ["Noto Sans Regular"], "text-size": 10.2, "text-offset": [0, 1.15], "text-anchor": "top", "text-optional": true }, paint: { "text-color": p.sLbl, "text-halo-color": p.land, "text-halo-width": 1.7 } });

  map.addSource("arcs", { type: "geojson", data: empty });
  map.addSource("arcs-lbl", { type: "geojson", data: empty });
  map.addLayer({ id: "arcs-l", type: "line", source: "arcs", paint: { "line-color": p.store, "line-width": ["case", ["==", ["get", "rank"], 1], 2.1, 1.3], "line-dasharray": [4, 3], "line-opacity": ["case", ["==", ["get", "rank"], 1], 0.92, 0.62] } });
  map.addLayer({ id: "arcs-t", type: "symbol", source: "arcs-lbl", layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 10.5, "text-allow-overlap": true }, paint: { "text-color": p.store, "text-halo-color": p.land, "text-halo-width": 2.4 } });

  map.addSource("ruler-l", { type: "geojson", data: empty });
  map.addSource("ruler-p", { type: "geojson", data: empty });
  map.addSource("ruler-t", { type: "geojson", data: empty });
  map.addLayer({ id: "rl-l", type: "line", source: "ruler-l", paint: { "line-color": p.ink, "line-width": 2, "line-dasharray": [5, 3] } });
  map.addLayer({ id: "rl-p", type: "circle", source: "ruler-p", paint: { "circle-radius": 5, "circle-color": p.ink, "circle-stroke-color": p.land, "circle-stroke-width": 2 } });
  map.addLayer({ id: "rl-t", type: "symbol", source: "ruler-t", layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-offset": [0, -1.1], "text-allow-overlap": true }, paint: { "text-color": p.ink, "text-halo-color": p.land, "text-halo-width": 2.8 } });

  map.addSource("cands", { type: "geojson", data: empty });
  map.addLayer({ id: "cands-l", type: "symbol", source: "cands", layout: { "icon-image": "icon-candidate", "icon-size": 1, "icon-allow-overlap": true, "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 11.5, "text-offset": [0, 1.55], "text-anchor": "top", "text-allow-overlap": true }, paint: { "text-color": p.ink, "text-halo-color": p.land, "text-halo-width": 2.2 } });

  map.addSource("stores", {
    type: "geojson",
    data: { type: "FeatureCollection", features: S.stores.map((st) => ({ type: "Feature", properties: { id: st.id, name: st.name, sn: st.name.replace(/^(南京|马鞍山)/, "").replace(/店$/, ""), city: st.city, district: st.district, mgr: st.manager || "" }, geometry: { type: "Point", coordinates: [st.lng, st.lat] } })) },
  });
  map.addLayer({ id: "stores-layer", type: "symbol", source: "stores", layout: { "icon-image": "icon-store", "icon-anchor": "bottom", "icon-size": ["interpolate", ["linear"], ["zoom"], 8, 0.62, 10.5, 0.84, 13, 1.05], "icon-allow-overlap": true, "text-field": ["step", ["zoom"], "", 9.4, ["get", "sn"]], "text-font": ["Noto Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 9.4, 10, 12.5, 11.5], "text-offset": [0, 0.3], "text-anchor": "top", "text-optional": true }, paint: { "text-color": p.ink, "text-halo-color": p.land, "text-halo-width": 2 } });

  if (!isReload) { bindMapEvents(); fitScope(true); }
  syncUI();
}

function fitScope(instant = false) {
  if (!map || !S.bb) return;
  const d = S.district && S.districts.find((x) => x.name === S.district);
  const b = d ? d.bbox : (S.bb[S.city] || S.bb.all);
  const pad = isMobile()
    ? { top: 64, bottom: 72, left: 16, right: 16 }
    : { top: 28, bottom: 58, left: 32, right: 32 };
  map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: pad, duration: instant ? 0 : 620 });
}

function syncUI() {
  const scSch = S.schools.filter(inScope), visSch = scSch.filter((s) => stageOk(s.stage));
  const scSto = S.stores.filter(inScope), visSto = S.layers.stores ? scSto : [];
  $("cntStores").textContent = scSto.length;
  $("cntPrimary").textContent = scSch.filter((s) => s.stage === "primary" || s.stage === "nine_year" || s.stage === "twelve_year").length;
  $("cntMiddle").textContent = scSch.filter((s) => s.stage === "middle" || s.stage === "nine_year" || s.stage === "complete_middle" || s.stage === "twelve_year").length;
  $("cntHigh").textContent = scSch.filter((s) => s.stage === "high" || s.stage === "complete_middle" || s.stage === "twelve_year").length;
  $("cntUniv").textContent = scSch.filter((s) => s.stage === "university").length;
  $("cntComm").textContent = S.communities.filter(inScope).length;

  $("statStores").textContent = visSto.length;
  $("statSchools").textContent = visSch.length;
  if ($("mobileStatBadge")) $("mobileStatBadge").textContent = `${visSto.length}店 · ${visSch.length}校`;
  const totalStu = visSch.reduce((a, s) => a + s.students, 0);
  $("statStudents").textContent = fmtStu(totalStu).replace("人", "");

  const k12 = visSch.filter((s) => s.stage !== "university");
  const covK12 = k12.filter((s) => s.minDist <= S.radiusKm).length;
  const covStu = visSch.filter((s) => s.minDist <= S.radiusKm).reduce((a, s) => a + s.students, 0);
  $("statCoverage").textContent = `${k12.length ? Math.round((covK12 / k12.length) * 100) : 0}%`;
  $("statCoverageLabel").textContent = `${S.radiusKm}km覆盖率`;
  $("coveredStudentsSub").textContent = `${S.radiusKm}km 圈内生源约 ${fmtStu(covStu)}`;
  $("gapCountSub").textContent = `距最近分店 > ${S.radiusKm}km · 共 ${k12.length - covK12} 所中小学`;
  $("legendGapItem").hidden = !(S.mode === "ops" && S.gaps);
  document.querySelectorAll(".layer-chip").forEach((b) => b.classList.toggle("is-off", !S.layers[b.dataset.layer]));
  $("clearDistrictBtn").hidden = $("showcaseAllCityBtn").hidden = !S.district;

  // Render 17-district borderless coverage table (delegated click!)
  let lastC = "";
  const rows = [];
  for (const d of S.districts) {
    if (S.city !== "all" && d.city !== S.city) continue;
    if (S.city === "all" && d.city !== lastC) {
      lastC = d.city;
      rows.push(`<tr class="district-city-group"><td colspan="5">${d.city} · ${S.stores.filter((x) => x.city === d.city).length} 家分店</td></tr>`);
    }
    const ds = S.stores.filter((x) => x.district === d.name).length;
    const dsch = S.schools.filter((x) => x.district === d.name && stageOk(x.stage));
    const dk12 = dsch.filter((x) => x.stage !== "university");
    const pct = dk12.length ? Math.round((dk12.filter((x) => x.minDist <= S.radiusKm).length / dk12.length) * 100) : 0;
    const dstu = dsch.reduce((a, x) => a + x.students, 0);
    const col = pct >= 60 ? "var(--brand-red)" : pct > 0 ? "var(--fg-tertiary)" : "transparent";
    rows.push(`<tr class="district-row ${S.district === d.name ? "is-selected" : ""}" data-dist="${d.name}"><td>${d.name}</td><td class="num">${ds}</td><td class="num">${dsch.length}</td><td class="num">${fmtStuS(dstu)}</td><td class="num"><span class="cov-bar-wrap"><svg class="cov-bar-svg" width="24" height="4.5"><rect width="24" height="4.5" rx="2.2" fill="var(--border-default)"/><rect width="${Math.round(pct * 0.24)}" height="4.5" rx="2.2" fill="${col}"/></svg><span>${pct}%</span></span></td></tr>`);
  }
  $("districtTableBody").innerHTML = rows.join("");

  $("showcaseCampusList").innerHTML = scSto.map((st) =>
    `<button type="button" class="campus-item ${S.selStore?.id === st.id ? "is-selected" : ""}" data-sid="${st.id}"><div><div class="campus-item-name">${st.name}</div><div class="campus-item-sub">${st.landmark}${st.manager ? ` · 店长 ${st.manager}` : ""}</div></div><span class="campus-item-badge">${st.district.replace(/[区县]$/, "")}</span></button>`
  ).join("");

  applyGpuFilters();
  updateOverlays();
}

function showInspector(stripe, kicker, title, sub, bodyHtml) {
  $("inspectorStripe").style.background = stripe;
  $("inspectorKicker").style.color = stripe;
  $("inspectorKicker").textContent = kicker;
  $("inspectorTitle").textContent = title;
  $("inspectorSub").textContent = sub;
  $("inspectorBody").innerHTML = bodyHtml;
  $("inspector").hidden = false;
}

function selectStore(st, fly = false) {
  S.selStore = st; S.selSchool = null;
  if (isMobile()) setDrawerOpen(false);
  if (fly && map) {
    const pad = isMobile() ? { top: 64, bottom: Math.round(window.innerHeight * 0.42), left: 12, right: 12 } : { top: 24, bottom: 24, left: 24, right: 24 };
    map.flyTo({ center: [st.lng, st.lat], zoom: Math.max(map.getZoom(), 13), padding: pad, duration: 600 });
  }
  const near = S.spatial.schNearStore.get(st.id) || [];
  const act = near.filter((x) => x.distKm <= S.radiusKm && stageOk(x.school.stage));
  const stu = act.reduce((a, x) => a + x.school.students, 0);
  showInspector(
    "var(--brand-red)", `红杉树·小红本 · ${st.city.replace("市", "")} ${st.district}`, st.name, st.address,
    `<div class="inspector-meta-list">
      ${st.manager ? `<div class="inspector-meta-row"><span class="inspector-meta-key">店长</span><span style="font-weight:500;">${st.manager}</span></div>` : ""}
      <div class="inspector-meta-row"><span class="inspector-meta-key">坐标点</span><span class="tabular">${st.lng.toFixed(4)}°E, ${st.lat.toFixed(4)}°N</span></div>
      <div class="inspector-meta-row"><span class="inspector-meta-key">生源池</span><span class="tabular" style="color:var(--brand-red);font-weight:600;">${S.radiusKm}km 约 ${fmtStu(stu)}</span></div>
    </div>
    <div class="metric-trio">
      <div class="metric-trio-cell"><div class="metric-trio-val">${near.filter((x) => x.distKm <= 1).length}</div><div class="metric-trio-lbl">1km 院校</div></div>
      <div class="metric-trio-cell"><div class="metric-trio-val">${near.filter((x) => x.distKm <= 2).length}</div><div class="metric-trio-lbl">2km 院校</div></div>
      <div class="metric-trio-cell"><div class="metric-trio-val">${near.filter((x) => x.distKm <= 3).length}</div><div class="metric-trio-lbl">3km 院校</div></div>
    </div>
    <div class="inspector-list-title"><span>${S.radiusKm} km 辐射圈内大中小学</span><span class="tabular">${act.length} 所</span></div>
    <div class="near-list">${act.length ? act.slice(0, 45).map((x) => `<button type="button" class="near-row" data-sch="${x.school.id}"><span class="near-left"><span class="stage-pill ${stageCls(x.school.stage)}">${x.school.stage_label}</span><span class="near-name">${x.school.name}</span></span><span style="display:flex;gap:6px;flex-shrink:0;"><span class="enrollment-chip">${fmtStuS(x.school.students)}人</span><span class="near-dist">${fmtDist(x.distKm)}</span></span></button>`).join("") : `<div style="font-size:12px;color:var(--fg-muted);padding:6px 0;">当前半径内暂无已筛选院校。</div>`}</div>`
  );
  applyGpuFilters(); updateOverlays();
}

function selectSchool(s, fly = false) {
  S.selSchool = s; S.selStore = null;
  if (isMobile()) setDrawerOpen(false);
  if (fly && map) {
    const pad = isMobile() ? { top: 64, bottom: Math.round(window.innerHeight * 0.42), left: 12, right: 12 } : { top: 24, bottom: 24, left: 24, right: 24 };
    map.flyTo({ center: [s.lng, s.lat], zoom: Math.max(map.getZoom(), 13.2), padding: pad, duration: 600 });
  }
  const top3 = (S.spatial.nearBySch.get(s.id) || []).slice(0, 3);
  const col = s.stage === "university" ? "var(--stage-univ)" : (s.stage === "primary" || s.stage === "nine_year") ? "var(--stage-primary)" : (s.stage === "middle" || s.stage === "complete_middle") ? "var(--stage-middle)" : "var(--stage-high)";
  const badge = S.mode === "ops" && s.stage !== "university" ? (s.minDist <= S.radiusKm ? `<span class="stage-pill stage-pill--brand">已在 ${S.radiusKm}km 覆盖内</span>` : `<span class="stage-pill stage-pill--gap">空白学区（超 ${S.radiusKm}km）</span>`) : "";
  showInspector(
    col, `${s.stage_label} · ${s.city.replace("市", "")} ${s.district}`, s.name, s.address,
    `<div style="display:flex;align-items:center;justify-content:space-between;padding:9px 11px;background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:var(--r-md);margin-bottom:10px;">
      <div><div style="font-size:10.5px;color:var(--fg-muted);">在校生规模</div><div class="tabular" style="font-size:17px;font-weight:600;">约 ${fmtStu(s.students)}</div></div>
      <span class="stage-pill ${s.basis.includes("公开") ? "stage-pill--primary" : "stage-pill--middle"}">${s.basis}</span>
    </div>
    <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span class="tabular" style="font-size:11.5px;color:var(--fg-muted);">${s.lng.toFixed(4)}°E, ${s.lat.toFixed(4)}°N</span>${badge}</div>
    <div class="inspector-list-title"><span>距离最近的 3 家小红本门店</span><span class="tabular">直线距离</span></div>
    <div class="near-list">${top3.map((x, i) => `<button type="button" class="near-row" data-sto="${x.store.id}"><span class="near-left"><img src="assets/xhb.webp" alt="" class="sym--store-img" style="height:12px;"/><span class="near-name">${i + 1}. ${x.store.name}${x.store.manager ? ` (${x.store.manager})` : ""}</span></span><span class="near-dist">${fmtDist(x.distKm)}</span></button>`).join("")}</div>`
  );
  applyGpuFilters(); updateOverlays();
}

function renderCandidates() {
  if (!S.cands.length) { if (!S.selStore && !S.selSchool) $("inspector").hidden = true; return; }
  S.selStore = S.selSchool = null;
  const html = S.cands.map((c) => {
    const k12 = S.schools.filter((s) => s.stage !== "university" && haversineKm(c.lng, c.lat, s.lng, s.lat) <= S.radiusKm);
    const net = k12.filter((s) => s.minDist > S.radiusKm);
    let ns = null, md = 999;
    S.stores.forEach((st) => { const d = haversineKm(c.lng, c.lat, st.lng, st.lat); if (d < md) { md = d; ns = st; } });
    return `<div class="cand-card"><div class="cand-head"><span class="cand-badge">候选点 ${c.label}</span><button type="button" class="cand-del" data-del="${c.id}">移除</button></div>
      <div class="cand-stats"><div>覆盖中小学：<span class="cand-stat-val">${k12.length} 所</span></div><div>净增空白校：<span class="cand-stat-val" style="color:var(--brand-red);">+${net.length} 所</span></div><div>圈内生源：<span class="cand-stat-val">${fmtStu(k12.reduce((a, s) => a + s.students, 0))}</span></div><div>净增生源：<span class="cand-stat-val" style="color:var(--brand-red);">+${fmtStu(net.reduce((a, s) => a + s.students, 0))}</span></div></div>
      ${md < 2 ? `<div class="cand-warn">⚠ 距「${ns.name}」仅 ${fmtDist(md)}，注意重叠</div>` : `<div style="margin-top:6px;font-size:11px;color:var(--stage-primary);">✓ 距最近老店「${ns.name}」${fmtDist(md)}，无明显重叠</div>`}</div>`;
  }).join("") + `<button type="button" class="masthead-action" id="clearCandBtn" style="width:100%;justify-content:center;margin-top:4px;">清空全部候选点</button>`;
  showInspector("var(--fg-primary)", `模拟新选址试算 · ${S.radiusKm} km`, `已放置 ${S.cands.length} 个候选点`, "自动测算覆盖生源及防老店重叠距离", html);
}

function bindMapEvents() {
  map.on("mousemove", "districts-fill", (e) => {
    if (!e.features?.length) return;
    if (hovId !== null) map.setFeatureState({ source: "districts", id: hovId }, { hover: false });
    hovId = e.features[0].id;
    map.setFeatureState({ source: "districts", id: hovId }, { hover: true });
  });
  map.on("mouseleave", "districts-fill", () => {
    if (hovId !== null) { map.setFeatureState({ source: "districts", id: hovId }, { hover: false }); hovId = null; }
  });
  const tip = (layer, fn) => {
    map.on("mouseenter", layer, (e) => {
      if (!hasHover()) return;
      if (!S.sim && !S.ruler) map.getCanvas().style.cursor = "pointer";
      popup.setLngLat(e.features[0].geometry.coordinates.slice()).setHTML(fn(e.features[0].properties)).addTo(map);
    });
    map.on("mouseleave", layer, () => {
      if (!hasHover()) return;
      if (!S.sim && !S.ruler) map.getCanvas().style.cursor = "";
      popup.remove();
    });
  };
  tip("stores-layer", (p) => `<strong>${p.name}</strong><div style="color:var(--fg-muted);font-size:11px;">红杉树·小红本 · ${p.district}${p.mgr ? ` · 店长 ${p.mgr}` : ""}</div>`);
  tip("schools-points", (p) => `<strong>${p.name}</strong><div style="color:var(--fg-muted);font-size:11px;">${p.sl} · ${p.district} · 约 ${fmtStu(+p.stu)} (${p.basis})</div>`);
  tip("communities-layer", (p) => `<strong>${p.name}</strong><div style="color:var(--fg-muted);font-size:11px;">马鞍山${p.kind} · ${p.district}</div>`);

  map.on("click", "stores-layer", (e) => { if (!S.sim && !S.ruler) { const st = S.stores.find((x) => x.id === e.features[0].properties.id); if (st) selectStore(st); } });
  map.on("click", "schools-points", (e) => { if (!S.sim && !S.ruler && !map.queryRenderedFeatures(e.point, { layers: ["stores-layer"] }).length) { const s = S.schools.find((x) => x.id === e.features[0].properties.id); if (s) selectSchool(s); } });
  map.on("click", (e) => {
    const { lng, lat } = e.lngLat;
    if (S.ruler) {
      S.rPts = S.rPts.length >= 2 ? [[lng, lat]] : [...S.rPts, [lng, lat]];
      $("stageBannerText").textContent = S.rPts.length === 1 ? "两点测距：已定起点 A，请点击终点 B" : `测距结果：${fmtDist(haversineKm(S.rPts[0][0], S.rPts[0][1], S.rPts[1][0], S.rPts[1][1]))}（可继续选点）`;
      updateOverlays();
    } else if (S.sim && S.mode === "ops") {
      S.cands.push({ id: `C${Date.now()}`, label: "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[S.cands.length % 26], lng: +lng.toFixed(5), lat: +lat.toFixed(5) });
      renderCandidates(); updateOverlays();
    }
  });
}

function exitTools() {
  S.sim = S.ruler = false; S.rPts = [];
  $("simSiteBtn").classList.remove("is-active"); $("simSiteBtnText").textContent = "模拟新选址点（测算生源与防蚕食）";
  $("rulerBtn").classList.remove("is-active"); $("stageBanner").hidden = true;
  if (map) map.getCanvas().style.cursor = "";
  updateOverlays();
}

function runSearch() {
  const q = $("searchInput").value.trim().toLowerCase();
  $("searchClearBtn").classList.toggle("is-visible", !!q); $("searchKbd").style.display = q ? "none" : "";
  if (!q) { $("searchDropdown").hidden = true; S.sRes = []; S.sIdx = -1; return; }
  const st = S.stores.filter((x) => x.name.toLowerCase().includes(q) || x.district.includes(q) || (x.manager || "").toLowerCase().includes(q) || x.landmark.toLowerCase().includes(q)).slice(0, 7).map((i) => ({ k: "st", i }));
  const sc = S.schools.filter((x) => x.name.toLowerCase().includes(q) || x.district.includes(q)).slice(0, 8).map((i) => ({ k: "sc", i }));
  const cm = S.communities.filter((x) => x.name.toLowerCase().includes(q)).slice(0, 5).map((i) => ({ k: "cm", i }));
  S.sRes = [...st, ...sc, ...cm]; S.sIdx = S.sRes.length ? 0 : -1;
  let g = 0, html = "";
  const grp = (lbl, list, rowFn) => { if (!list.length) return; html += `<div class="search-group-label">${lbl}</div>` + list.map((m) => `<button type="button" class="search-item ${g === S.sIdx ? "is-highlighted" : ""}" data-sidx="${g++}">${rowFn(m.i)}</button>`).join(""); };
  grp("小红本英语门店", st, (x) => `<span class="search-item-main"><img src="assets/xhb.webp" alt="" class="sym--store-img" style="height:11px;"/><span class="search-item-name">${x.name}</span></span><span class="search-item-meta">${x.district}${x.manager ? ` · ${x.manager}` : ""}</span>`);
  grp("南京 · 马鞍山大中小学", sc, (x) => `<span class="search-item-main"><span class="sym sym--${x.stage === "university" ? "univ" : (x.stage === "primary" || x.stage === "nine_year") ? "primary" : (x.stage === "middle" || x.stage === "complete_middle") ? "middle" : "high"}"></span><span class="search-item-name">${x.name}</span></span><span class="search-item-meta">${x.stage_label} · ${fmtStuS(x.students)}人</span>`);
  grp("马鞍山社区", cm, (x) => `<span class="search-item-main"><span class="sym sym--comm"></span><span class="search-item-name">${x.name}</span></span><span class="search-item-meta">${x.district}</span>`);
  $("searchDropdown").innerHTML = html || `<div style="padding:12px;font-size:12px;color:var(--fg-muted);text-align:center;">未找到匹配结果</div>`;
  $("searchDropdown").hidden = false;
}

function pickSearch(idx) {
  const r = S.sRes[idx]; if (!r) return;
  $("searchDropdown").hidden = true; $("searchInput").blur();
  if (isMobile()) setDrawerOpen(false);
  if (r.k === "st") { S.layers.stores = true; selectStore(r.i, true); }
  else if (r.k === "sc") { Object.assign(S.layers, { primary: true, middle: true, high: true, university: true }); selectSchool(r.i, true); }
  else { S.layers.communities = true; map?.flyTo({ center: [r.i.lng, r.i.lat], zoom: 13.8, duration: 600 }); }
  syncUI();
}

function exportOpts(scale) {
  const visSch = S.schools.filter((s) => inScope(s) && stageOk(s.stage));
  const visSto = S.layers.stores ? S.stores.filter(inScope) : [];
  return {
    ratio: S.exRatio, scale, frame: S.exFrame, theme: S.theme,
    title: $("exportTitleInput").value.trim() || S.title, subtitle: S.sub,
    stats: { stores: visSto.length, schools: visSch.length, students: visSch.reduce((a, s) => a + s.students, 0), scope: S.district || (S.city === "all" ? "南京 · 马鞍山 17 区县" : S.city) },
    flags: { univ: S.layers.university, comm: S.layers.communities, gap: S.mode === "ops" && S.gaps },
  };
}

function refreshExport() {
  if (!map) return;
  const c = composePoster(map, exportOpts(1));
  $("exportPreviewImg").src = c.toDataURL("image/png");
  $("exportStatus").textContent = `输出规格：${Math.round(c.width * S.exScale)} × ${Math.round(c.height * S.exScale)} px (${S.exScale}x PNG)`;
}

function bindUI() {
  const setMode = (m) => {
    S.mode = m; document.documentElement.setAttribute("data-mode", m);
    $("modeOpsBtn").classList.toggle("is-active", m === "ops"); $("modeShowcaseBtn").classList.toggle("is-active", m === "showcase");
    if (m === "showcase") { exitTools(); if (S.cands.length && !S.selStore && !S.selSchool) $("inspector").hidden = true; }
    syncUI();
  };
  const setTheme = (t) => {
    S.theme = t; document.documentElement.setAttribute("data-theme", t); $("themeToggleBtn").textContent = t === "dark" ? "暖纸" : "暗室";
    const cam = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
    let done = false;
    const restore = async () => { if (done || map.getSource("stores")) return; done = true; await mountAllLayers(true); map.jumpTo(cam); };
    map.once("style.load", restore); map.once("idle", restore);
    map.setStyle(buildMapStyle(t, S.online), { diff: false });
  };

  $("modeOpsBtn").onclick = () => setMode("ops");
  $("modeShowcaseBtn").onclick = () => setMode("showcase");
  $("themeToggleBtn").onclick = () => setTheme(S.theme === "light" ? "dark" : "light");
  $("sidebarToggleBtn").onclick = () => setDrawerOpen($("sidebar").classList.contains("is-collapsed"));
  if ($("mobileMenuBtn")) $("mobileMenuBtn").onclick = () => setDrawerOpen(true);
  if ($("mobileSearchBtn")) $("mobileSearchBtn").onclick = () => { setDrawerOpen(true); setTimeout(() => $("searchInput").focus(), 220); };
  if ($("mobileDrawerCloseBtn")) $("mobileDrawerCloseBtn").onclick = () => setDrawerOpen(false);
  if ($("drawerBackdrop")) $("drawerBackdrop").onclick = () => setDrawerOpen(false);
  if (isMobile()) setDrawerOpen(false);
  window.addEventListener("resize", () => {
    if (!isMobile() && $("drawerBackdrop")) $("drawerBackdrop").hidden = true;
    map?.resize();
  });

  $("citySwitch").onclick = (e) => {
    const b = e.target.closest(".city-btn"); if (!b) return;
    S.city = b.dataset.city; S.district = "";
    $("citySwitch").querySelectorAll(".city-btn").forEach((x) => x.classList.toggle("is-active", x === b));
    fitScope(); syncUI();
  };
  document.querySelectorAll(".layer-chip").forEach((b) => (b.onclick = () => { S.layers[b.dataset.layer] = !S.layers[b.dataset.layer]; syncUI(); }));
  $("resetFiltersBtn").onclick = () => {
    S.layers = { stores: true, primary: true, middle: true, high: true, university: true, communities: true };
    S.district = ""; S.allRings = S.gaps = false; $("allRingsToggle").checked = $("gapHighlightToggle").checked = false;
    fitScope(); syncUI();
  };
  $("radiusPills").onclick = (e) => {
    const b = e.target.closest(".pill-opt"); if (!b) return;
    S.radiusKm = +b.dataset.km;
    $("radiusPills").querySelectorAll(".pill-opt").forEach((x) => x.classList.toggle("is-active", x === b));
    if (S.selStore) selectStore(S.selStore); else if (S.selSchool) selectSchool(S.selSchool); else if (S.cands.length) renderCandidates();
    syncUI();
  };
  $("allRingsToggle").onchange = () => { S.allRings = $("allRingsToggle").checked; updateOverlays(); };
  $("gapHighlightToggle").onchange = () => { S.gaps = $("gapHighlightToggle").checked; syncUI(); };
  $("simSiteBtn").onclick = () => { if (S.sim) return exitTools(); exitTools(); S.sim = true; $("simSiteBtn").classList.add("is-active"); $("simSiteBtnText").textContent = "模拟选址中 · 点击地图落点"; $("stageBannerText").textContent = "模拟选址：点击地图放置候选新店，实时测算生源与防重叠"; $("stageBanner").hidden = false; if (isMobile()) setDrawerOpen(false); map.getCanvas().style.cursor = "crosshair"; };
  $("rulerBtn").onclick = () => { if (S.ruler) return exitTools(); exitTools(); S.ruler = true; $("rulerBtn").classList.add("is-active"); $("stageBannerText").textContent = "两点测距：请依次点击起点 A 与终点 B"; $("stageBanner").hidden = false; map.getCanvas().style.cursor = "crosshair"; };
  $("stageBannerClearBtn").onclick = exitTools;
  $("clearDistrictBtn").onclick = $("showcaseAllCityBtn").onclick = () => { S.district = ""; fitScope(); syncUI(); };
  $("inspectorCloseBtn").onclick = () => { S.selStore = S.selSchool = null; $("inspector").hidden = true; applyGpuFilters(); updateOverlays(); };
  $("zoomInBtn").onclick = () => map?.zoomIn({ duration: 240 });
  $("zoomOutBtn").onclick = () => map?.zoomOut({ duration: 240 });
  $("resetViewBtn").onclick = () => fitScope();

  // Delegated listeners (zero per-row listener churn!)
  $("districtTableBody").onclick = (e) => { const tr = e.target.closest(".district-row"); if (tr) { S.district = S.district === tr.dataset.dist ? "" : tr.dataset.dist; if (isMobile()) setDrawerOpen(false); fitScope(); syncUI(); } };
  $("showcaseCampusList").onclick = (e) => { const b = e.target.closest("[data-sid]"); if (b) { const st = S.stores.find((x) => x.id === b.dataset.sid); if (st) selectStore(st, true); } };
  $("inspectorBody").onclick = (e) => {
    const sch = e.target.closest("[data-sch]"), sto = e.target.closest("[data-sto]"), del = e.target.closest("[data-del]");
    if (sch) { const s = S.schools.find((x) => x.id === sch.dataset.sch); if (s) selectSchool(s, true); }
    else if (sto) { const st = S.stores.find((x) => x.id === sto.dataset.sto); if (st) selectStore(st, true); }
    else if (del) { S.cands = S.cands.filter((c) => c.id !== del.dataset.del); renderCandidates(); updateOverlays(); }
    else if (e.target.id === "clearCandBtn") { S.cands = []; $("inspector").hidden = true; updateOverlays(); }
  };

  $("searchInput").oninput = runSearch;
  $("searchClearBtn").onclick = () => { $("searchInput").value = ""; runSearch(); $("searchInput").focus(); };
  $("searchDropdown").onclick = (e) => { const b = e.target.closest(".search-item"); if (b) pickSearch(+b.dataset.sidx); };
  $("searchInput").onkeydown = (e) => {
    if ($("searchDropdown").hidden || !S.sRes.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); S.sIdx = (S.sIdx + 1) % S.sRes.length; runSearch(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); S.sIdx = (S.sIdx - 1 + S.sRes.length) % S.sRes.length; runSearch(); }
    else if (e.key === "Enter") { e.preventDefault(); pickSearch(Math.max(0, S.sIdx)); }
  };
  document.addEventListener("click", (e) => { if (!e.target.closest(".search-wrap")) $("searchDropdown").hidden = true; });

  // Export Studio
  $("openExportBtn").onclick = () => { $("exportModal").hidden = false; refreshExport(); };
  $("exportCloseBtn").onclick = () => ($("exportModal").hidden = true);
  $("exportModal").onclick = (e) => { if (e.target === $("exportModal")) $("exportModal").hidden = true; };
  $("exportRatioGrid").onclick = (e) => { const b = e.target.closest(".ratio-btn"); if (!b) return; S.exRatio = b.dataset.ratio; $("exportRatioGrid").querySelectorAll(".ratio-btn").forEach((x) => x.classList.toggle("is-active", x === b)); refreshExport(); };
  $("exportScalePills").onclick = (e) => { const b = e.target.closest(".pill-opt"); if (!b) return; S.exScale = +b.dataset.scale; $("exportScalePills").querySelectorAll(".pill-opt").forEach((x) => x.classList.toggle("is-active", x === b)); refreshExport(); };
  $("exportFrameToggle").onchange = () => { S.exFrame = $("exportFrameToggle").checked; refreshExport(); };
  $("exportTitleInput").oninput = refreshExport;
  $("exportRefreshBtn").onclick = refreshExport;
  $("exportDownloadBtn").onclick = () => {
    const c = composePoster(map, exportOpts(S.exScale)), a = document.createElement("a");
    a.download = `小红本英语_南京马鞍山分布图_${S.exRatio}_${S.exScale}x.png`; a.href = c.toDataURL("image/png"); a.click();
    $("exportStatus").textContent = `已导出 ${c.width} × ${c.height} px 高清图`;
  };

  document.addEventListener("keydown", (e) => {
    const t = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
    if (e.key === "/" && !t) { e.preventDefault(); $("sidebar").classList.remove("is-collapsed"); $("searchInput").focus(); }
    else if (e.key === "Escape") { if (!$("exportModal").hidden) $("exportModal").hidden = true; else if (S.sim || S.ruler) exitTools(); else if (!$("inspector").hidden) $("inspectorCloseBtn").click(); }
    else if ((e.key === "d" || e.key === "D") && !t) setTheme(S.theme === "light" ? "dark" : "light");
  });
}

// Parallel Boot: WebGL Map & Gzipped Data initialize simultaneously!
bindUI();
map = new maplibregl.Map({
  container: "map", style: buildMapStyle("light", true), center: [118.6, 31.88], zoom: 8.8,
  minZoom: 7.8, maxZoom: 17.5, maxBounds: [[117.2, 30.7], [120.2, 33.2]],
  preserveDrawingBuffer: true, fadeDuration: 0, attributionControl: false,
});
map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: "metric" }), "bottom-left");
map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "红杉树·小红本 · 南京·马鞍山校区与院校分布图" }), "bottom-right");
const scEl = document.querySelector(".maplibregl-ctrl-bottom-left");
if (scEl) { scEl.style.bottom = "50px"; scEl.style.left = "4px"; }
popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14 });
let tileErrs = 0;
map.on("error", (e) => { if (S.online && e?.sourceId === "omt" && ++tileErrs >= 3) { S.online = false; map.setStyle(buildMapStyle(S.theme, false), { diff: false }); } });
map.on("load", () => { mapReady = true; if (dataReady) mountAllLayers(); });
loadData().catch((err) => { console.error(err); });
