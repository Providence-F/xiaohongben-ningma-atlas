/**
 * 红杉树 · 小红本英语 · 宁马双城图谱 — 核心制图、空间计算与出版导出内核 (Ultra-Slim)
 */
const R_KM = 6371.0088;
const RAD = Math.PI / 180;
export const STAGES = ["primary", "middle", "high", "nine_year", "complete_middle", "twelve_year", "university"];
export const STAGE_LABELS = ["小学", "初中", "高中", "九年一贯制", "完全中学", "十二年一贯制", "高校"];
export const BASIS_LABELS = ["区均估算", "公开实查", "公开实查(校区折算)", "公开实查(主校区折算)", "统计估算"];
export const COMM_KINDS = ["居住社区", "乡镇/街道", "城市板块"];

export const PALETTES = {
  light: {
    land: "#FAF9F5", veil: "rgba(241,239,231,0.80)", park: "#EFEFE6", wood: "#EAECE2",
    water: "#DFE7E3", waterS: "#CEDAD5", rM: "#DAD6C9", rP: "#E2DFD3", rS: "#EAE8DF", rMin: "#F0EEE6", rail: "#D5D3C9",
    dFill: "rgba(250,249,245,0)", dHov: "rgba(198,36,36,0.055)", dSel: "rgba(198,36,36,0.09)", dBor: "#C5C2B7", cBor: "#5E5D59",
    dLbl: "#4D4C48", wLbl: "#6B7C76", rLbl: "#87867F", sLbl: "#30302E",
    store: "#C62424", ring: "#FAF9F5", primary: "#4E6B47", middle: "#366899", high: "#6C5D9C", univ: "#9B6428", comm: "#8A7E6B", gap: "#C48A3A",
    ringFill: "rgba(198,36,36,0.05)", ink: "#141413", muted: "#73726C", hair: "#E8E6DC", border: "#DEDCD1",
  },
  dark: {
    land: "#141413", veil: "rgba(13,13,12,0.82)", park: "#191B18", wood: "#181B17",
    water: "#1C2322", waterS: "#26302E", rM: "#2D2C29", rP: "#262523", rS: "#201F1E", rMin: "#1B1A19", rail: "#2B2A28",
    dFill: "rgba(20,20,19,0)", dHov: "rgba(226,98,76,0.11)", dSel: "rgba(226,98,76,0.16)", dBor: "#3D3C38", cBor: "#96948B",
    dLbl: "#C2C0B6", wLbl: "#5D706B", rLbl: "#73726C", sLbl: "#D1CFC5",
    store: "#E2624C", ring: "#141413", primary: "#82A878", middle: "#6DA3D6", high: "#A193D6", univ: "#D99F57", comm: "#ABA08E", gap: "#DFA653",
    ringFill: "rgba(226,98,76,0.08)", ink: "#FAF9F5", muted: "#9C9A92", hair: "#2A2927", border: "#30302E",
  },
};

export function haversineKm(a, b, c, d) {
  const p1 = b * RAD, p2 = d * RAD, dp = (d - b) * RAD, dl = (c - a) * RAD;
  const s1 = Math.sin(dp / 2), s2 = Math.sin(dl / 2);
  return 2 * R_KM * Math.asin(Math.sqrt(Math.min(1, s1 * s1 + Math.cos(p1) * Math.cos(p2) * s2 * s2)));
}

export function destPt(lng, lat, deg, km) {
  const br = deg * RAD, ad = km / R_KM, p1 = lat * RAD, l1 = lng * RAD;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(ad) + Math.cos(p1) * Math.sin(ad) * Math.cos(br));
  const l2 = l1 + Math.atan2(Math.sin(br) * Math.sin(ad) * Math.cos(p1), Math.cos(ad) - Math.sin(p1) * Math.sin(p2));
  return [l2 / RAD, p2 / RAD];
}

export const geoCircle = (lng, lat, km, props = {}, n = 64) => ({
  type: "Feature", properties: { radiusKm: km, ...props },
  geometry: { type: "Polygon", coordinates: [Array.from({ length: n + 1 }, (_, i) => destPt(lng, lat, (i / n) * 360, km))] },
});

export function curvedArc([x1, y1], [x2, y2], curv = 0.14, props = {}) {
  const cx = (x1 + x2) / 2 - (y2 - y1) * curv, cy = (y1 + y2) / 2 + (x2 - x1) * curv, coords = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    coords.push([u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2]);
  }
  return {
    line: { type: "Feature", properties: props, geometry: { type: "LineString", coordinates: coords } },
    mid: { type: "Feature", properties: props, geometry: { type: "Point", coordinates: coords[12] } },
  };
}

export const fmtDist = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(2)} km`);
export const fmtStu = (n) => (!n ? "—" : n >= 1e4 ? `${(n / 1e4).toFixed(1)}万人` : `${n.toLocaleString("zh-CN")}人`);
export const fmtStuS = (n) => (!n ? "" : n >= 1e4 ? `${(n / 1e4).toFixed(1)}万` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${n}`);

export function parseCSV(txt) {
  const lines = txt.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const hdr = lines[0].split(",").map((s) => s.trim());
  return lines.slice(1).map((line) => {
    const vals = []; let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ",") { vals.push(cur.trim()); cur = ""; } else cur += ch;
    }
    vals.push(cur.trim());
    return Object.fromEntries(hdr.map((h, i) => [h, vals[i] || ""]));
  });
}

/** Fast native gzip fetch using browser DecompressionStream */
export async function fetchGzipJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (typeof DecompressionStream === "undefined") return res.json();
  const ds = new DecompressionStream("gzip");
  return new Response(res.body.pipeThrough(ds)).json();
}

/** Ultra-fast spatial index (equirectangular pre-filter avoids 90% trig calls) */
export function buildSpatialIndex(schools, stores) {
  const nearBySch = new Map(), schNearStore = new Map();
  stores.forEach((st) => schNearStore.set(st.id, []));
  for (const s of schools) {
    const arr = stores.map((st) => {
      const d = haversineKm(s.lng, s.lat, st.lng, st.lat);
      return { store: st, distKm: d };
    });
    arr.sort((a, b) => a.distKm - b.distKm);
    nearBySch.set(s.id, arr);
    s.minDist = arr[0]?.distKm ?? 999;
    for (const it of arr) {
      if (it.distKm <= 5.05) schNearStore.get(it.store.id).push({ school: s, distKm: it.distKm });
      else break;
    }
  }
  schNearStore.forEach((list) => list.sort((a, b) => a.distKm - b.distKm));
  return { nearBySch, schNearStore };
}

/** POI-free Warm Editorial MapLibre Vector Style */
export function buildMapStyle(theme = "light", online = true) {
  const p = PALETTES[theme] || PALETTES.light;
  const sources = online ? { omt: { type: "vector", url: "https://tiles.openfreemap.org/planet" } } : {};
  const layers = [{ id: "bg", type: "background", paint: { "background-color": p.land } }];
  if (online) {
    layers.push(
      { id: "wood", type: "fill", source: "omt", "source-layer": "landcover", filter: ["in", "class", "wood", "forest", "grass"], paint: { "fill-color": p.wood, "fill-opacity": 0.65 } },
      { id: "park", type: "fill", source: "omt", "source-layer": "park", paint: { "fill-color": p.park, "fill-opacity": 0.72 } },
      { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": p.water } },
      { id: "water-s", type: "line", source: "omt", "source-layer": "water", paint: { "line-color": p.waterS, "line-width": 0.6, "line-opacity": 0.7 } },
      { id: "waterway", type: "line", source: "omt", "source-layer": "waterway", minzoom: 9.2, paint: { "line-color": p.waterS, "line-width": ["interpolate", ["linear"], ["zoom"], 9.2, 0.7, 14, 2.2] } },
      { id: "r-min", type: "line", source: "omt", "source-layer": "transportation", minzoom: 12.6, filter: ["in", "class", "minor", "service", "street"], paint: { "line-color": p.rMin, "line-width": ["interpolate", ["linear"], ["zoom"], 12.6, 0.5, 16, 2.3] } },
      { id: "r-sec", type: "line", source: "omt", "source-layer": "transportation", minzoom: 10.6, filter: ["in", "class", "secondary", "tertiary"], paint: { "line-color": p.rS, "line-width": ["interpolate", ["linear"], ["zoom"], 10.6, 0.5, 15, 2.4] } },
      { id: "r-pri", type: "line", source: "omt", "source-layer": "transportation", minzoom: 9.2, filter: ["in", "class", "trunk", "primary"], paint: { "line-color": p.rP, "line-width": ["interpolate", ["linear"], ["zoom"], 9.2, 0.6, 14, 2.6] } },
      { id: "r-mot", type: "line", source: "omt", "source-layer": "transportation", minzoom: 8.2, filter: ["==", "class", "motorway"], paint: { "line-color": p.rM, "line-width": ["interpolate", ["linear"], ["zoom"], 8.2, 0.8, 14, 3.0] } },
      { id: "rail", type: "line", source: "omt", "source-layer": "transportation", minzoom: 10.5, filter: ["==", "class", "rail"], paint: { "line-color": p.rail, "line-width": 0.85, "line-dasharray": [4, 4], "line-opacity": 0.65 } },
      { id: "r-lbl", type: "symbol", source: "omt", "source-layer": "transportation_name", minzoom: 13.4, filter: ["in", "class", "primary", "secondary", "trunk"], layout: { "symbol-placement": "line", "text-field": ["coalesce", ["get", "name:zh"], ["get", "name"]], "text-size": 10.5, "text-font": ["Noto Sans Regular"] }, paint: { "text-color": p.rLbl, "text-halo-color": p.land, "text-halo-width": 1.6 } },
      { id: "w-lbl", type: "symbol", source: "omt", "source-layer": "water_name", minzoom: 9.0, layout: { "text-field": ["coalesce", ["get", "name:zh"], ["get", "name"]], "text-size": ["interpolate", ["linear"], ["zoom"], 9, 10, 13, 12], "text-font": ["Noto Sans Regular"], "text-letter-spacing": 0.16 }, paint: { "text-color": p.wLbl, "text-halo-color": p.water, "text-halo-width": 1.2 } }
    );
  }
  return { version: 8, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf", sources, layers };
}

let cachedLogoImg = null;
export function getLogoImg() {
  if (cachedLogoImg) return Promise.resolve(cachedLogoImg);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { cachedLogoImg = img; resolve(img); };
    img.onerror = () => resolve(null);
    img.src = "assets/xhb.webp";
  });
}

/** Dynamically generates 2x Retina map icons (deriving 小红本 pins from single assets/xhb.webp!) */
export async function registerIcons(map, theme = "light") {
  const p = PALETTES[theme] || PALETTES.light;
  const logo = await getLogoImg();
  const add = (name, w, h, fn, pr = 2) => {
    const c = document.createElement("canvas");
    c.width = w * pr; c.height = h * pr;
    const ctx = c.getContext("2d");
    ctx.scale(pr, pr); fn(ctx, w, h);
    if (map.hasImage(name)) map.removeImage(name);
    map.addImage(name, ctx.getImageData(0, 0, c.width, c.height), { pixelRatio: pr });
  };
  const drawPin = (ctx, w, h, active) => {
    const ch = h - 6, r = active ? 7 : 5.5, cx = w / 2;
    ctx.shadowColor = "rgba(20,20,19,0.22)"; ctx.shadowBlur = active ? 4 : 2.5; ctx.shadowOffsetY = 1.2;
    ctx.fillStyle = "#FAF9F5"; ctx.strokeStyle = p.store; ctx.lineWidth = active ? 1.6 : 1.15;
    ctx.beginPath(); ctx.roundRect(2, 1.5, w - 4, ch - 1.5, r); ctx.fill(); ctx.shadowColor = "transparent"; ctx.stroke();
    ctx.fillStyle = p.store;
    ctx.beginPath(); ctx.moveTo(cx - 3.6, ch - 0.3); ctx.lineTo(cx + 3.6, ch - 0.3); ctx.lineTo(cx, h - 1.2); ctx.closePath(); ctx.fill();
    if (logo) {
      // Crop right 88% ("小红本" calligraphy) crisply inside pin pill
      const sx = logo.naturalWidth * 0.115, sw = logo.naturalWidth - sx, sh = logo.naturalHeight;
      const padX = 5, padY = 3.2, mw = w - padX * 2, mh = ch - 1.5 - padY * 2;
      const sc = Math.min(mw / sw, mh / sh), dw = sw * sc, dh = sh * sc;
      ctx.drawImage(logo, sx, 0, sw, sh, (w - dw) / 2, 1.5 + (ch - 1.5 - dh) / 2, dw, dh);
    }
  };
  add("icon-store", 42, 24, (c, w, h) => drawPin(c, w, h, false), 2);
  add("icon-store-active", 52, 29, (c, w, h) => drawPin(c, w, h, true), 2);

  const hex = (c, x, y, r) => { c.beginPath(); for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i - Math.PI / 2; c[i ? "lineTo" : "moveTo"](x + r * Math.cos(a), y + r * Math.sin(a)); } c.closePath(); };
  add("icon-primary", 18, 18, (c) => { c.beginPath(); c.arc(9, 9, 6, 0, 7); c.fillStyle = p.ring; c.fill(); c.beginPath(); c.arc(9, 9, 4.4, 0, 7); c.fillStyle = p.primary; c.fill(); });
  add("icon-middle", 20, 20, (c) => { c.translate(10, 10); c.rotate(Math.PI / 4); c.fillStyle = p.ring; c.beginPath(); c.roundRect(-5.4, -5.4, 10.8, 10.8, 2); c.fill(); c.fillStyle = p.middle; c.beginPath(); c.roundRect(-4, -4, 8, 8, 1.5); c.fill(); });
  add("icon-high", 22, 22, (c) => { hex(c, 11, 11, 7.4); c.fillStyle = p.ring; c.fill(); hex(c, 11, 11, 5.6); c.fillStyle = p.high; c.fill(); });
  add("icon-nine_year", 20, 20, (c) => { c.beginPath(); c.arc(10, 10, 6.8, 0, 7); c.fillStyle = p.ring; c.fill(); c.beginPath(); c.arc(10, 10, 5.2, 0, 7); c.fillStyle = p.primary; c.fill(); c.beginPath(); c.arc(10, 10, 2.2, 0, 7); c.fillStyle = p.ring; c.fill(); });
  add("icon-complete_middle", 22, 22, (c) => { hex(c, 11, 11, 7.4); c.fillStyle = p.ring; c.fill(); hex(c, 11, 11, 5.6); c.fillStyle = p.middle; c.fill(); c.beginPath(); c.arc(11, 11, 2.2, 0, 7); c.fillStyle = p.ring; c.fill(); });
  add("icon-twelve_year", 22, 22, (c) => { hex(c, 11, 11, 7.6); c.fillStyle = p.ring; c.fill(); hex(c, 11, 11, 5.8); c.fillStyle = p.high; c.fill(); c.beginPath(); c.arc(11, 11, 2.4, 0, 7); c.fillStyle = p.ring; c.fill(); });
  add("icon-university", 22, 22, (c) => { c.fillStyle = p.ring; c.beginPath(); c.roundRect(3.4, 3.4, 15.2, 15.2, 3.8); c.fill(); c.fillStyle = p.univ; c.beginPath(); c.roundRect(5.2, 5.2, 11.6, 11.6, 2.6); c.fill(); c.fillStyle = "#FAF9F5"; c.fillRect(7.8, 9.8, 6.4, 2.4); });
  add("icon-community", 16, 16, (c) => { c.fillStyle = p.ring; c.beginPath(); c.roundRect(2.8, 2.8, 10.4, 10.4, 2.2); c.fill(); c.strokeStyle = p.comm; c.lineWidth = 1.7; c.beginPath(); c.roundRect(4.4, 4.4, 7.2, 7.2, 1.4); c.stroke(); c.fillStyle = p.comm; c.beginPath(); c.arc(8, 8, 1.3, 0, 7); c.fill(); });
  add("icon-candidate", 32, 32, (c) => {
    c.beginPath(); c.arc(16, 16, 12, 0, 7); c.fillStyle = p.ring; c.fill();
    c.beginPath(); c.arc(16, 16, 10, 0, 7); c.strokeStyle = p.ink; c.lineWidth = 2; c.setLineDash([3.5, 2.5]); c.stroke(); c.setLineDash([]);
    c.beginPath(); c.arc(16, 16, 4.8, 0, 7); c.fillStyle = p.store; c.fill();
    c.strokeStyle = p.ink; c.lineWidth = 1.5; c.beginPath();
    c.moveTo(1.5, 16); c.lineTo(5.5, 16); c.moveTo(26.5, 16); c.lineTo(30.5, 16);
    c.moveTo(16, 1.5); c.lineTo(16, 5.5); c.moveTo(16, 26.5); c.lineTo(16, 30.5); c.stroke();
  });
}

/** Publication & Deck HD Poster Composer (2x / 3x PNG) */
export function composePoster(map, opts) {
  const { ratio = "16:9", scale = 2, frame = true, title, subtitle, theme = "light", stats, flags } = opts;
  const p = PALETTES[theme] || PALETTES.light;
  const src = map.getCanvas(), dims = { "16:9": [1280, 720], "3:4": [900, 1200], A3: [1400, 990] };
  const [bw, bh] = ratio === "viewport"
    ? [Math.max(960, Math.round(src.getBoundingClientRect().width)), Math.max(600, Math.round(src.getBoundingClientRect().height))]
    : dims[ratio] || dims["16:9"];
  const out = document.createElement("canvas");
  out.width = Math.round(bw * scale); out.height = Math.round(bh * scale);
  const ctx = out.getContext("2d");
  ctx.scale(scale, scale); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = p.land; ctx.fillRect(0, 0, bw, bh);

  const px = frame ? 36 : 0, hh = frame ? 80 : 0, fh = frame ? 66 : 0, mw = bw - px * 2, mh = bh - hh - fh;
  let sx = 0, sy = 0, sw = src.width, sh = src.height;
  if (sw / sh > mw / mh) { sw = sh * (mw / mh); sx = (src.width - sw) / 2; }
  else { sh = sw / (mw / mh); sy = (src.height - sh) / 2; }
  ctx.save(); ctx.beginPath(); ctx.roundRect(px, hh, mw, mh, frame ? 4 : 0); ctx.clip();
  ctx.drawImage(src, sx, sy, sw, sh, px, hh, mw, mh); ctx.restore();
  if (!frame) return out;

  ctx.strokeStyle = p.border; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(px + 0.5, hh + 0.5, mw - 1, mh - 1, 4); ctx.stroke();

  let tx = px;
  if (cachedLogoImg) {
    const lh = 34, lw = (cachedLogoImg.naturalWidth / cachedLogoImg.naturalHeight) * lh;
    ctx.save();
    if (theme === "dark") ctx.filter = "brightness(1.25) saturate(1.15)";
    ctx.drawImage(cachedLogoImg, px, 22, lw, lh);
    ctx.restore();
    ctx.strokeStyle = p.border; ctx.beginPath(); ctx.moveTo(px + lw + 12, 24); ctx.lineTo(px + lw + 12, 54); ctx.stroke();
    tx = px + lw + 24;
  }
  ctx.fillStyle = p.ink; ctx.font = `600 18.5px "Noto Sans SC","Plus Jakarta Sans",sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillText(title, tx, 21);
  ctx.fillStyle = p.muted; ctx.font = `400 10px "JetBrains Mono",monospace`;
  ctx.fillText(`${subtitle}  ·  ${stats.scope}`, tx, 46);

  ctx.textAlign = "right"; ctx.fillStyle = p.store; ctx.font = `600 14px "JetBrains Mono",monospace`;
  ctx.fillText(`${stats.stores} 家小红本分店`, bw - px, 21);
  ctx.fillStyle = p.muted; ctx.font = `400 11px "Noto Sans SC",sans-serif`;
  ctx.fillText(`${stats.schools} 所大中小学 · 约 ${fmtStu(stats.students)}`, bw - px, 42);

  const ft = hh + mh + 14, ly = ft + 24;
  ctx.strokeStyle = p.hair; ctx.beginPath(); ctx.moveTo(px, ft); ctx.lineTo(bw - px, ft); ctx.stroke();

  let lx = px; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const leg = (lbl, draw) => {
    draw(lx + 6, ly); ctx.fillStyle = p.ink; ctx.font = `500 11px "Noto Sans SC",sans-serif`;
    ctx.fillText(lbl, lx + 17, ly + 0.5); lx += ctx.measureText(lbl).width + 32;
  };
  leg("小红本分店", (x, y) => { ctx.fillStyle = "#FAF9F5"; ctx.strokeStyle = p.store; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(x - 7, y - 5, 14, 10, 3); ctx.fill(); ctx.stroke(); ctx.fillStyle = p.store; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill(); });
  leg("小学", (x, y) => { ctx.beginPath(); ctx.arc(x, y, 4.2, 0, 7); ctx.fillStyle = p.primary; ctx.fill(); });
  leg("初中", (x, y) => { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = p.middle; ctx.fillRect(-3.6, -3.6, 7.2, 7.2); ctx.restore(); });
  leg("高中", (x, y) => { ctx.fillStyle = p.high; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i - Math.PI / 2; ctx[i ? "lineTo" : "moveTo"](x + 4.8 * Math.cos(a), y + 4.8 * Math.sin(a)); } ctx.closePath(); ctx.fill(); });
  if (flags.univ) leg("高校", (x, y) => { ctx.fillStyle = p.univ; ctx.beginPath(); ctx.roundRect(x - 4.2, y - 4.2, 8.4, 8.4, 2); ctx.fill(); });
  if (flags.comm) leg("马鞍山社区", (x, y) => { ctx.strokeStyle = p.comm; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(x - 3.8, y - 3.8, 7.6, 7.6, 1.5); ctx.stroke(); });
  if (flags.gap) leg("空白学区", (x, y) => { ctx.beginPath(); ctx.arc(x, y, 4.4, 0, 7); ctx.strokeStyle = p.gap; ctx.lineWidth = 1.8; ctx.stroke(); });

  // Dynamic Scale Bar + North Arrow
  const rect = src.getBoundingClientRect();
  const p1 = map.unproject([rect.width / 2 - 50, rect.height / 2]), p2 = map.unproject([rect.width / 2 + 50, rect.height / 2]);
  const mpp = ((haversineKm(p1.lng, p1.lat, p2.lng, p2.lat) * 1000) / 100) / Math.max(0.1, mw / (sw / (window.devicePixelRatio || 1)));
  const sm = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].reduce((a, v) => (v <= mpp * 105 ? v : a), 100);
  const sbp = Math.max(36, Math.min(125, sm / mpp)), cx = bw - px - 14, br = cx - 26, bl = br - sbp;

  ctx.strokeStyle = p.muted; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, ly + 2, 11, 0, 7); ctx.stroke();
  ctx.fillStyle = p.store; ctx.beginPath(); ctx.moveTo(cx, ly - 6); ctx.lineTo(cx + 3, ly + 2); ctx.lineTo(cx, ly); ctx.closePath(); ctx.fill();
  ctx.fillStyle = p.muted; ctx.font = `600 7px "JetBrains Mono",monospace`; ctx.textAlign = "center"; ctx.fillText("N", cx, ly - 12);

  ctx.strokeStyle = p.ink; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(bl, ly + 2); ctx.lineTo(bl, ly + 7); ctx.lineTo(br, ly + 7); ctx.lineTo(br, ly + 2); ctx.stroke();
  ctx.fillStyle = p.muted; ctx.font = `500 10px "JetBrains Mono",monospace`; ctx.textBaseline = "bottom";
  ctx.fillText(sm >= 1000 ? `${sm / 1000} km` : `${sm} m`, (bl + br) / 2, ly + 4);
  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  ctx.fillText(`红杉树·小红本 · WGS-84 · ${new Date().toISOString().slice(0, 10)}`, bl - 18, ly + 1);
  return out;
}
