/**
 * 红杉树 · 小红本英语 · 宁马双城（南京 + 马鞍山）大中小学与 76 家分店图谱
 * World-Class Interactive Cartography, Enrollment Analytics & Site-Selection Engine
 */

import {
  buildSpatialIndex,
  createCurvedArc,
  createGeodesicCircle,
  destinationPoint,
  formatDist,
  formatStudents,
  formatStudentsCompact,
  haversineKm,
  parseCSV,
  primaryStageBucket,
  schoolMatchesStages,
} from "./geo_math.js";
import { buildMapStyle, PALETTES, registerCartographicIcons } from "./map_style.js";
import { composeAtlasPoster } from "./exporter.js";

// =============================================================================
// Global Application State
// =============================================================================
const state = {
  config: null,
  districtsGeo: null,
  maskGeo: null,
  outlineGeo: null,
  schools: [],
  communities: [],
  stores: [],
  spatial: null,

  theme: "light",
  mode: "ops", // 'ops' | 'showcase'
  selectedCity: "all", // 'all' | '南京市' | '马鞍山市'
  selectedDistrict: "",
  useOnlineTiles: true,

  layers: {
    stores: true,
    primary: true,
    middle: true,
    high: true,
    university: true,
    communities: true,
  },

  radiusKm: 3,
  showAllRings: false,
  highlightGaps: false,

  selectedStore: null,
  selectedSchool: null,

  simActive: false,
  candidates: [],

  rulerActive: false,
  rulerPoints: [],

  exportRatio: "16:9",
  exportScale: 2,
  exportFrame: true,

  searchIndex: -1,
  searchResults: [],
};

let map = null;
let hoverPopup = null;
let hoveredDistrictId = null;

// =============================================================================
// DOM References
// =============================================================================
const $ = (id) => document.getElementById(id);
const dom = {
  brandLogoImg: $("brandLogoImg"),
  atlasSubtitle: $("atlasSubtitle"),
  modeOpsBtn: $("modeOpsBtn"),
  modeShowcaseBtn: $("modeShowcaseBtn"),
  openExportBtn: $("openExportBtn"),
  themeToggleBtn: $("themeToggleBtn"),

  sidebar: $("sidebar"),
  sidebarToggleBtn: $("sidebarToggleBtn"),
  citySwitch: $("citySwitch"),

  searchInput: $("searchInput"),
  searchClearBtn: $("searchClearBtn"),
  searchKbd: $("searchKbd"),
  searchDropdown: $("searchDropdown"),

  statStores: $("statStores"),
  statSchools: $("statSchools"),
  statCoverage: $("statCoverage"),
  statCoverageLabel: $("statCoverageLabel"),
  statStudents: $("statStudents"),

  cntStores: $("cntStores"),
  cntPrimary: $("cntPrimary"),
  cntMiddle: $("cntMiddle"),
  cntHigh: $("cntHigh"),
  cntUniv: $("cntUniv"),
  cntComm: $("cntComm"),
  resetFiltersBtn: $("resetFiltersBtn"),

  radiusPills: $("radiusPills"),
  coveredStudentsSub: $("coveredStudentsSub"),
  allRingsToggle: $("allRingsToggle"),
  gapHighlightToggle: $("gapHighlightToggle"),
  gapCountSub: $("gapCountSub"),
  simSiteBtn: $("simSiteBtn"),
  simSiteBtnText: $("simSiteBtnText"),

  districtTableBody: $("districtTableBody"),
  clearDistrictBtn: $("clearDistrictBtn"),
  showcaseCampusList: $("showcaseCampusList"),
  showcaseAllCityBtn: $("showcaseAllCityBtn"),

  stageBanner: $("stageBanner"),
  stageBannerText: $("stageBannerText"),
  stageBannerClearBtn: $("stageBannerClearBtn"),

  inspector: $("inspector"),
  inspectorStripe: $("inspectorStripe"),
  inspectorKicker: $("inspectorKicker"),
  inspectorTitle: $("inspectorTitle"),
  inspectorSub: $("inspectorSub"),
  inspectorBody: $("inspectorBody"),
  inspectorCloseBtn: $("inspectorCloseBtn"),

  legendGapItem: $("legendGapItem"),
  zoomInBtn: $("zoomInBtn"),
  zoomOutBtn: $("zoomOutBtn"),
  resetViewBtn: $("resetViewBtn"),
  rulerBtn: $("rulerBtn"),

  exportModal: $("exportModal"),
  exportCloseBtn: $("exportCloseBtn"),
  exportPreviewImg: $("exportPreviewImg"),
  exportTitleInput: $("exportTitleInput"),
  exportRatioGrid: $("exportRatioGrid"),
  exportScalePills: $("exportScalePills"),
  exportFrameToggle: $("exportFrameToggle"),
  exportStatus: $("exportStatus"),
  exportRefreshBtn: $("exportRefreshBtn"),
  exportDownloadBtn: $("exportDownloadBtn"),
};

// =============================================================================
// Data Loading
// =============================================================================
async function loadAllData() {
  const [cfgRes, distRes, maskRes, outRes, schRes, comRes, stoRes] = await Promise.all([
    fetch("data/config.json"),
    fetch("data/districts.geojson"),
    fetch("data/mask.geojson"),
    fetch("data/outline.geojson"),
    fetch("data/schools.csv"),
    fetch("data/communities.csv"),
    fetch("data/stores.csv"),
  ]);

  state.config = await cfgRes.json();
  state.districtsGeo = await distRes.json();
  state.maskGeo = await maskRes.json();
  state.outlineGeo = await outRes.json();

  state.districtsGeo.features.forEach((f, idx) => {
    f.id = idx + 1;
  });

  state.schools = parseCSV(await schRes.text())
    .map((r) => ({
      ...r,
      lng: parseFloat(r.lng),
      lat: parseFloat(r.lat),
      students: parseInt(r.students, 10) || 0,
      bucket: primaryStageBucket(r.stage),
    }))
    .filter((s) => Number.isFinite(s.lng) && Number.isFinite(s.lat));

  state.communities = parseCSV(await comRes.text())
    .map((r) => ({
      ...r,
      lng: parseFloat(r.lng),
      lat: parseFloat(r.lat),
    }))
    .filter((c) => Number.isFinite(c.lng) && Number.isFinite(c.lat));

  state.stores = parseCSV(await stoRes.text())
    .map((r) => ({
      ...r,
      lng: parseFloat(r.lng),
      lat: parseFloat(r.lat),
    }))
    .filter((s) => Number.isFinite(s.lng) && Number.isFinite(s.lat));

  state.spatial = buildSpatialIndex(state.schools, state.stores);

  if (state.config) {
    dom.exportTitleInput.value = state.config.atlas_title || "小红本英语 · 宁马双城大中小学与校区战略图谱";
  }
}

// =============================================================================
// Filtered Data & GeoJSON Builders
// =============================================================================
function inScope(item) {
  if (state.selectedCity !== "all" && item.city !== state.selectedCity) return false;
  if (state.selectedDistrict && item.district !== state.selectedDistrict) return false;
  return true;
}

function getFilteredSchools() {
  return state.schools.filter((s) => inScope(s) && schoolMatchesStages(s.stage, state.layers));
}

function getFilteredStores() {
  if (!state.layers.stores) return [];
  return state.stores.filter((st) => inScope(st));
}

function getFilteredCommunities() {
  if (!state.layers.communities) return [];
  return state.communities.filter((c) => inScope(c));
}

function buildSchoolsGeoJSON(schools) {
  const gapKm = state.radiusKm;
  return {
    type: "FeatureCollection",
    features: schools.map((s) => {
      const nearest = state.spatial.nearestBySchoolId.get(s.id)?.[0];
      const nearestDist = nearest ? nearest.distKm : 999;
      const isUncovered = s.stage !== "university" && nearestDist > gapKm;
      const stuTag = formatStudentsCompact(s.students);
      return {
        type: "Feature",
        properties: {
          id: s.id,
          name: s.name,
          mapLabel: stuTag ? `${s.name} · ${stuTag}人` : s.name,
          stage: s.stage,
          stage_label: s.stage_label,
          bucket: s.bucket,
          city: s.city,
          district: s.district,
          students: s.students,
          enrollment_basis: s.enrollment_basis,
          address: s.address,
          nearestDist: Number(nearestDist.toFixed(2)),
          uncovered: isUncovered ? 1 : 0,
          icon: `icon-${s.bucket}`,
        },
        geometry: { type: "Point", coordinates: [s.lng, s.lat] },
      };
    }),
  };
}

function buildCommunitiesGeoJSON(communities) {
  return {
    type: "FeatureCollection",
    features: communities.map((c) => ({
      type: "Feature",
      properties: {
        id: c.id,
        name: c.name,
        district: c.district,
        kind: c.kind,
      },
      geometry: { type: "Point", coordinates: [c.lng, c.lat] },
    })),
  };
}

function buildStoresGeoJSON(stores) {
  return {
    type: "FeatureCollection",
    features: stores.map((st) => ({
      type: "Feature",
      properties: {
        id: st.id,
        name: st.name,
        shortName: st.name.replace(/^南京/, "").replace(/^马鞍山/, "").replace(/店$/, ""),
        city: st.city,
        district: st.district,
        manager: st.manager || "",
        landmark: st.landmark,
        address: st.address,
        active: state.selectedStore && state.selectedStore.id === st.id ? 1 : 0,
      },
      geometry: { type: "Point", coordinates: [st.lng, st.lat] },
    })),
  };
}

function buildAllRingsGeoJSON() {
  if (!state.showAllRings || state.mode !== "ops") {
    return { type: "FeatureCollection", features: [] };
  }
  return {
    type: "FeatureCollection",
    features: getFilteredStores().map((st) =>
      createGeodesicCircle(st.lng, st.lat, state.radiusKm, 56, { storeId: st.id })
    ),
  };
}

function buildActiveRingsGeoJSON() {
  const polyFeatures = [];
  const labelFeatures = [];

  if (state.selectedStore) {
    const { lng, lat } = state.selectedStore;
    const rings = state.radiusKm === 5 ? [1, 3, 5] : [1, 2, 3];
    rings.forEach((km) => {
      polyFeatures.push(
        createGeodesicCircle(lng, lat, km, 72, {
          kind: "store",
          isPrimary: km === state.radiusKm ? 1 : 0,
        })
      );
      labelFeatures.push({
        type: "Feature",
        properties: { label: `${km} km`, kind: "store" },
        geometry: { type: "Point", coordinates: destinationPoint(lng, lat, 0, km) },
      });
    });
  }

  if (state.mode === "ops" && state.candidates.length > 0) {
    state.candidates.forEach((cand) => {
      polyFeatures.push(
        createGeodesicCircle(cand.lng, cand.lat, state.radiusKm, 72, {
          kind: "candidate",
          isPrimary: 1,
        })
      );
      labelFeatures.push({
        type: "Feature",
        properties: { label: `候选 ${cand.label} · ${state.radiusKm}km`, kind: "candidate" },
        geometry: { type: "Point", coordinates: destinationPoint(cand.lng, cand.lat, 0, state.radiusKm) },
      });
    });
  }

  return {
    polys: { type: "FeatureCollection", features: polyFeatures },
    labels: { type: "FeatureCollection", features: labelFeatures },
  };
}

function buildSchoolArcsGeoJSON() {
  if (!state.selectedSchool) {
    return {
      lines: { type: "FeatureCollection", features: [] },
      labels: { type: "FeatureCollection", features: [] },
    };
  }
  const sch = state.selectedSchool;
  const top3 = (state.spatial.nearestBySchoolId.get(sch.id) || []).slice(0, 3);
  const lines = [];
  const labels = [];
  top3.forEach((item, idx) => {
    const arc = createCurvedArc(
      [sch.lng, sch.lat],
      [item.store.lng, item.store.lat],
      0.14 * (idx % 2 === 0 ? 1 : -1),
      28,
      { rank: idx + 1, label: formatDist(item.distKm) }
    );
    lines.push(arc.line);
    labels.push(arc.midpoint);
  });
  return {
    lines: { type: "FeatureCollection", features: lines },
    labels: { type: "FeatureCollection", features: labels },
  };
}

function buildCandidatesGeoJSON() {
  if (state.mode !== "ops") return { type: "FeatureCollection", features: [] };
  return {
    type: "FeatureCollection",
    features: state.candidates.map((c) => ({
      type: "Feature",
      properties: { id: c.id, label: `候选 ${c.label}` },
      geometry: { type: "Point", coordinates: [c.lng, c.lat] },
    })),
  };
}

function buildRulerGeoJSON() {
  const pts = state.rulerPoints;
  const pointFeatures = pts.map((pt, i) => ({
    type: "Feature",
    properties: { tag: i === 0 ? "A" : "B" },
    geometry: { type: "Point", coordinates: pt },
  }));
  const lineFeatures = [];
  const labelFeatures = [];
  if (pts.length === 2) {
    const d = haversineKm(pts[0][0], pts[0][1], pts[1][0], pts[1][1]);
    lineFeatures.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pts } });
    labelFeatures.push({
      type: "Feature",
      properties: { label: formatDist(d) },
      geometry: { type: "Point", coordinates: [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2] },
    });
  }
  return {
    points: { type: "FeatureCollection", features: pointFeatures },
    lines: { type: "FeatureCollection", features: lineFeatures },
    labels: { type: "FeatureCollection", features: labelFeatures },
  };
}

// =============================================================================
// Map Initialization & Overlay Layer Architecture
// =============================================================================
async function addOverlaySourcesAndLayers() {
  const p = PALETTES[state.theme] || PALETTES.light;
  await registerCartographicIcons(map, state.theme);

  // Guard against double add if style reloaded quickly
  if (map.getSource("stores")) return;

  // 1. Outside Inverted Veil
  map.addSource("metro-mask", { type: "geojson", data: state.maskGeo });
  map.addLayer({
    id: "metro-mask-fill",
    type: "fill",
    source: "metro-mask",
    paint: { "fill-color": p.outsideVeil },
  });

  // 2. 17 Districts (11 Nanjing + 6 Ma'anshan)
  map.addSource("districts", { type: "geojson", data: state.districtsGeo });
  map.addLayer({
    id: "districts-fill",
    type: "fill",
    source: "districts",
    paint: {
      "fill-color": [
        "case",
        ["==", ["get", "name"], state.selectedDistrict],
        p.districtSelected,
        ["boolean", ["feature-state", "hover"], false],
        p.districtHover,
        p.districtFill,
      ],
    },
  });

  map.addLayer({
    id: "districts-border",
    type: "line",
    source: "districts",
    paint: {
      "line-color": p.districtBorder,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 13, 1.3],
      "line-dasharray": [3, 2.5],
    },
  });

  // 3. Twin-City Municipal Outlines (Nanjing & Ma'anshan crisp border)
  map.addSource("city-outline", { type: "geojson", data: state.outlineGeo });
  map.addLayer({
    id: "city-outline-line",
    type: "line",
    source: "city-outline",
    paint: {
      "line-color": p.cityBorder,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.35, 12, 2.1],
      "line-opacity": 0.92,
    },
  });

  // District Center Labels
  const districtCenters = {
    type: "FeatureCollection",
    features: state.districtsGeo.features.map((f) => ({
      type: "Feature",
      properties: { name: f.properties.name, city: f.properties.city },
      geometry: { type: "Point", coordinates: f.properties.center },
    })),
  };
  map.addSource("district-labels", { type: "geojson", data: districtCenters });
  map.addLayer({
    id: "district-labels-layer",
    type: "symbol",
    source: "district-labels",
    maxzoom: 12.6,
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 8.2, 11, 11, 13.5],
      "text-letter-spacing": 0.14,
      "text-allow-overlap": false,
    },
    paint: {
      "text-color": p.districtLabel,
      "text-halo-color": p.districtLabelHalo,
      "text-halo-width": 1.8,
      "text-opacity": ["interpolate", ["linear"], ["zoom"], 11.2, 0.9, 12.5, 0.2],
    },
  });

  // 4. Global All-Store Coverage Rings
  map.addSource("all-rings", { type: "geojson", data: buildAllRingsGeoJSON() });
  map.addLayer({ id: "all-rings-fill", type: "fill", source: "all-rings", paint: { "fill-color": p.ringFill } });
  map.addLayer({
    id: "all-rings-line",
    type: "line",
    source: "all-rings",
    paint: { "line-color": p.ringStroke, "line-width": 1.0, "line-opacity": 0.42, "line-dasharray": [4, 3] },
  });

  // 5. Active Focus Rings
  const activeRings = buildActiveRingsGeoJSON();
  map.addSource("active-rings", { type: "geojson", data: activeRings.polys });
  map.addSource("active-rings-labels", { type: "geojson", data: activeRings.labels });

  map.addLayer({
    id: "active-rings-fill",
    type: "fill",
    source: "active-rings",
    paint: {
      "fill-color": ["case", ["==", ["get", "kind"], "candidate"], "rgba(20, 20, 19, 0.05)", p.ringFill],
    },
  });
  map.addLayer({
    id: "active-rings-line",
    type: "line",
    source: "active-rings",
    paint: {
      "line-color": ["case", ["==", ["get", "kind"], "candidate"], p.rulerColor, p.ringStroke],
      "line-width": ["case", ["==", ["get", "isPrimary"], 1], 1.7, 1.05],
      "line-dasharray": ["case", ["==", ["get", "isPrimary"], 1], ["literal", [1, 0]], ["literal", [4, 3]]],
      "line-opacity": 0.84,
    },
  });
  map.addLayer({
    id: "active-rings-labels-layer",
    type: "symbol",
    source: "active-rings-labels",
    layout: {
      "text-field": ["get", "label"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 10.5,
      "text-offset": [0, -0.75],
      "text-allow-overlap": true,
    },
    paint: {
      "text-color": ["case", ["==", ["get", "kind"], "candidate"], p.rulerColor, p.ringStroke],
      "text-halo-color": p.land,
      "text-halo-width": 2.2,
    },
  });

  // 6. Ma'anshan Communities Layer (graceful reveal at medium-close zoom so macro stays clean!)
  map.addSource("communities", {
    type: "geojson",
    data: buildCommunitiesGeoJSON(getFilteredCommunities()),
  });
  map.addLayer({
    id: "communities-layer",
    type: "symbol",
    source: "communities",
    minzoom: 10.6,
    layout: {
      "icon-image": "icon-community",
      "icon-size": ["interpolate", ["linear"], ["zoom"], 10.6, 0.62, 13.5, 0.92],
      "icon-allow-overlap": false,
      "text-field": ["step", ["zoom"], "", 12.2, ["get", "name"]],
      "text-font": ["Noto Sans Regular"],
      "text-size": 9.8,
      "text-offset": [0, 1.05],
      "text-anchor": "top",
      "text-optional": true,
    },
    paint: {
      "icon-opacity": 0.82,
      "text-color": p.communityColor,
      "text-halo-color": p.land,
      "text-halo-width": 1.6,
    },
  });

  // 7. Schools & Universities Constellation + Enrollment Labels
  map.addSource("schools", {
    type: "geojson",
    data: buildSchoolsGeoJSON(getFilteredSchools()),
  });

  map.addLayer({
    id: "schools-gap-halo",
    type: "circle",
    source: "schools",
    filter: ["==", ["get", "uncovered"], 1],
    layout: { visibility: state.mode === "ops" && state.highlightGaps ? "visible" : "none" },
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 8.5, 5.2, 11.5, 7.6, 14, 11.2],
      "circle-color": "rgba(196, 138, 58, 0.14)",
      "circle-stroke-color": p.gapColor,
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 8.5, 1.4, 13, 2.2],
      "circle-stroke-opacity": 0.94,
    },
  });

  map.addLayer({
    id: "schools-points",
    type: "symbol",
    source: "schools",
    layout: {
      "icon-image": ["get", "icon"],
      "icon-size": ["interpolate", ["linear"], ["zoom"], 8.2, 0.48, 10.5, 0.68, 12.2, 0.92, 15, 1.12],
      "icon-allow-overlap": true,
      "text-field": ["step", ["zoom"], "", 12.2, ["get", "mapLabel"]],
      "text-font": ["Noto Sans Regular"],
      "text-size": 10.2,
      "text-offset": [0, 1.15],
      "text-anchor": "top",
      "text-optional": true,
    },
    paint: {
      "text-color": p.schoolLabel,
      "text-halo-color": p.land,
      "text-halo-width": 1.7,
    },
  });

  // 8. School-to-Nearest-3-Stores Curved Arcs
  const arcs = buildSchoolArcsGeoJSON();
  map.addSource("school-arcs", { type: "geojson", data: arcs.lines });
  map.addSource("school-arcs-labels", { type: "geojson", data: arcs.labels });

  map.addLayer({
    id: "school-arcs-line",
    type: "line",
    source: "school-arcs",
    paint: {
      "line-color": p.arcColor,
      "line-width": ["case", ["==", ["get", "rank"], 1], 2.1, 1.3],
      "line-dasharray": [4, 3],
      "line-opacity": ["case", ["==", ["get", "rank"], 1], 0.92, 0.62],
    },
  });
  map.addLayer({
    id: "school-arcs-labels-layer",
    type: "symbol",
    source: "school-arcs-labels",
    layout: {
      "text-field": ["get", "label"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 10.5,
      "text-allow-overlap": true,
    },
    paint: { "text-color": p.arcColor, "text-halo-color": p.land, "text-halo-width": 2.4 },
  });

  // 9. Two-Point Ruler
  const ruler = buildRulerGeoJSON();
  map.addSource("ruler-lines", { type: "geojson", data: ruler.lines });
  map.addSource("ruler-points", { type: "geojson", data: ruler.points });
  map.addSource("ruler-labels", { type: "geojson", data: ruler.labels });

  map.addLayer({
    id: "ruler-line-layer",
    type: "line",
    source: "ruler-lines",
    paint: { "line-color": p.rulerColor, "line-width": 2, "line-dasharray": [5, 3] },
  });
  map.addLayer({
    id: "ruler-points-layer",
    type: "circle",
    source: "ruler-points",
    paint: { "circle-radius": 5, "circle-color": p.rulerColor, "circle-stroke-color": p.land, "circle-stroke-width": 2 },
  });
  map.addLayer({
    id: "ruler-labels-layer",
    type: "symbol",
    source: "ruler-labels",
    layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-offset": [0, -1.1], "text-allow-overlap": true },
    paint: { "text-color": p.rulerColor, "text-halo-color": p.land, "text-halo-width": 2.8 },
  });

  // 10. Candidate Simulated New Sites
  map.addSource("candidates", { type: "geojson", data: buildCandidatesGeoJSON() });
  map.addLayer({
    id: "candidates-layer",
    type: "symbol",
    source: "candidates",
    layout: {
      "icon-image": "icon-candidate",
      "icon-size": 1.0,
      "icon-allow-overlap": true,
      "text-field": ["get", "label"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 11.5,
      "text-offset": [0, 1.55],
      "text-anchor": "top",
      "text-allow-overlap": true,
    },
    paint: { "text-color": p.rulerColor, "text-halo-color": p.land, "text-halo-width": 2.2 },
  });

  // 11. All 76 Official 「小红本」 Calligraphy Map Pin Stores (Always Top Priority!)
  map.addSource("stores", {
    type: "geojson",
    data: buildStoresGeoJSON(getFilteredStores()),
  });

  map.addLayer({
    id: "stores-layer",
    type: "symbol",
    source: "stores",
    layout: {
      "icon-image": ["case", ["==", ["get", "active"], 1], "icon-store-active", "icon-store"],
      "icon-anchor": "bottom",
      "icon-size": ["interpolate", ["linear"], ["zoom"], 8.0, 0.62, 10.5, 0.84, 13.0, 1.05],
      "icon-allow-overlap": true,
      "text-field": ["step", ["zoom"], "", 9.4, ["get", "shortName"]],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 9.4, 10, 12.5, 11.5],
      "text-offset": [0, 0.3],
      "text-anchor": "top",
      "text-optional": true,
      "symbol-sort-key": ["case", ["==", ["get", "active"], 1], 0, 1],
    },
    paint: {
      "text-color": p.storeLabel,
      "text-halo-color": p.storeLabelHalo,
      "text-halo-width": 2.0,
    },
  });
}

function fitScopeBounds(instant = false) {
  if (!map || !state.config?.bboxes) return;
  if (state.selectedDistrict) {
    const feat = state.districtsGeo.features.find((f) => f.properties.name === state.selectedDistrict);
    if (feat) {
      const [x0, y0, x1, y1] = feat.properties.bbox;
      map.fitBounds([[x0, y0], [x1, y1]], { padding: { top: 40, bottom: 58, left: 42, right: 42 }, duration: instant ? 0 : 680 });
      return;
    }
  }
  const b = state.config.bboxes[state.selectedCity] || state.config.bboxes.all;
  map.fitBounds([[b[0], b[1]], [b[2], b[3]]], {
    padding: { top: 28, bottom: 58, left: 32, right: 32 },
    duration: instant ? 0 : 680,
  });
}

function initMap() {
  map = new maplibregl.Map({
    container: "map",
    style: buildMapStyle(state.theme, state.useOnlineTiles),
    center: [118.6, 31.88],
    zoom: 8.8,
    minZoom: 7.8,
    maxZoom: 17.5,
    maxBounds: [[117.2, 30.7], [120.2, 33.2]],
    preserveDrawingBuffer: true,
    attributionControl: false,
  });

  map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: "metric" }), "bottom-left");
  map.addControl(
    new maplibregl.AttributionControl({ compact: true, customAttribution: "红杉树·小红本 · 宁马双城标准行政图谱" }),
    "bottom-right"
  );

  const scaleEl = document.querySelector(".maplibregl-ctrl-bottom-left");
  if (scaleEl) {
    scaleEl.style.bottom = "50px";
    scaleEl.style.left = "4px";
  }

  hoverPopup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14 });

  let tileErrors = 0;
  map.on("error", (e) => {
    if (state.useOnlineTiles && e?.sourceId === "openmaptiles") {
      tileErrors++;
      if (tileErrors >= 3) {
        state.useOnlineTiles = false;
        reloadMapTheme();
      }
    }
  });

  map.on("load", async () => {
    await addOverlaySourcesAndLayers();
    bindMapInteractions();
    fitScopeBounds(true);
    syncAllUI();
  });
}

function reloadMapTheme() {
  if (!map) return;
  const cam = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
  let restored = false;
  const restore = async () => {
    if (restored) return;
    if (map.getSource("stores")) return;
    restored = true;
    await addOverlaySourcesAndLayers();
    map.jumpTo(cam);
    updateDynamicSources();
  };
  map.once("style.load", restore);
  map.once("idle", restore);
  map.setStyle(buildMapStyle(state.theme, state.useOnlineTiles), { diff: false });
}

// =============================================================================
// Reactive Map & UI Synchronization
// =============================================================================
function updateDynamicSources() {
  if (!map || !map.isStyleLoaded() || !map.getSource("stores")) return;

  map.getSource("schools")?.setData(buildSchoolsGeoJSON(getFilteredSchools()));
  map.getSource("communities")?.setData(buildCommunitiesGeoJSON(getFilteredCommunities()));
  map.getSource("stores")?.setData(buildStoresGeoJSON(getFilteredStores()));
  map.getSource("all-rings")?.setData(buildAllRingsGeoJSON());

  const active = buildActiveRingsGeoJSON();
  map.getSource("active-rings")?.setData(active.polys);
  map.getSource("active-rings-labels")?.setData(active.labels);

  const arcs = buildSchoolArcsGeoJSON();
  map.getSource("school-arcs")?.setData(arcs.lines);
  map.getSource("school-arcs-labels")?.setData(arcs.labels);

  map.getSource("candidates")?.setData(buildCandidatesGeoJSON());

  const ruler = buildRulerGeoJSON();
  map.getSource("ruler-lines")?.setData(ruler.lines);
  map.getSource("ruler-points")?.setData(ruler.points);
  map.getSource("ruler-labels")?.setData(ruler.labels);

  if (map.getLayer("schools-gap-halo")) {
    map.setLayoutProperty(
      "schools-gap-halo",
      "visibility",
      state.mode === "ops" && state.highlightGaps ? "visible" : "none"
    );
  }

  if (map.getLayer("districts-fill")) {
    const p = PALETTES[state.theme] || PALETTES.light;
    map.setPaintProperty("districts-fill", "fill-color", [
      "case",
      ["==", ["get", "name"], state.selectedDistrict],
      p.districtSelected,
      ["boolean", ["feature-state", "hover"], false],
      p.districtHover,
      p.districtFill,
    ]);
  }
}

function syncAllUI() {
  const schools = getFilteredSchools();
  const stores = getFilteredStores();

  const scopedSchools = state.schools.filter((s) => inScope(s));
  const scopedStores = state.stores.filter((st) => inScope(st));
  const scopedComms = state.communities.filter((c) => inScope(c));

  dom.cntStores.textContent = scopedStores.length;
  dom.cntPrimary.textContent = scopedSchools.filter((s) => ["primary", "nine_year", "twelve_year"].includes(s.stage)).length;
  dom.cntMiddle.textContent = scopedSchools.filter((s) => ["middle", "nine_year", "complete_middle", "twelve_year"].includes(s.stage)).length;
  dom.cntHigh.textContent = scopedSchools.filter((s) => ["high", "complete_middle", "twelve_year"].includes(s.stage)).length;
  dom.cntUniv.textContent = scopedSchools.filter((s) => s.stage === "university").length;
  dom.cntComm.textContent = scopedComms.length;

  dom.statStores.textContent = stores.length;
  dom.statSchools.textContent = schools.length;

  // Enrollment totals & K-12 coverage
  const totalStudents = schools.reduce((sum, s) => sum + (s.students || 0), 0);
  dom.statStudents.textContent = formatStudents(totalStudents).replace("人", "");

  const k12Schools = schools.filter((s) => s.stage !== "university");
  const coveredK12 = k12Schools.filter(
    (s) => (state.spatial.nearestBySchoolId.get(s.id)?.[0]?.distKm ?? 999) <= state.radiusKm
  );
  const coveredStudents = schools
    .filter((s) => (state.spatial.nearestBySchoolId.get(s.id)?.[0]?.distKm ?? 999) <= state.radiusKm)
    .reduce((sum, s) => sum + (s.students || 0), 0);

  const uncoveredCount = k12Schools.length - coveredK12.length;
  const covPct = k12Schools.length ? Math.round((coveredK12.length / k12Schools.length) * 100) : 0;

  dom.statCoverage.textContent = `${covPct}%`;
  dom.statCoverageLabel.textContent = `${state.radiusKm}km覆盖率`;
  dom.coveredStudentsSub.textContent = `${state.radiusKm}km 圈内生源约 ${formatStudents(coveredStudents)}`;
  dom.gapCountSub.textContent = `距最近分店 > ${state.radiusKm}km · 共 ${uncoveredCount} 所中小学`;
  dom.legendGapItem.hidden = !(state.mode === "ops" && state.highlightGaps);

  document.querySelectorAll(".layer-chip").forEach((btn) => {
    btn.classList.toggle("is-off", !state.layers[btn.dataset.layer]);
  });

  dom.clearDistrictBtn.hidden = !state.selectedDistrict;
  dom.showcaseAllCityBtn.hidden = !state.selectedDistrict;

  renderDistrictTable();
  renderShowcaseCampusList();
  updateDynamicSources();
}

function renderDistrictTable() {
  const feats = state.districtsGeo.features.filter(
    (f) => state.selectedCity === "all" || f.properties.city === state.selectedCity
  );

  let lastCity = "";
  const rows = [];

  for (const f of feats) {
    const { name, city } = f.properties;
    if (state.selectedCity === "all" && city !== lastCity) {
      lastCity = city;
      const cityStores = state.stores.filter((st) => st.city === city).length;
      rows.push(`<tr class="district-city-group"><td colspan="5">${city} · ${cityStores} 家分店</td></tr>`);
    }

    const distStores = state.stores.filter((st) => st.district === name).length;
    const distSchools = state.schools.filter((s) => s.district === name && schoolMatchesStages(s.stage, state.layers));
    const distK12 = distSchools.filter((s) => s.stage !== "university");
    const distStudents = distSchools.reduce((sum, s) => sum + (s.students || 0), 0);
    const covered = distK12.filter(
      (s) => (state.spatial.nearestBySchoolId.get(s.id)?.[0]?.distKm ?? 999) <= state.radiusKm
    ).length;
    const pct = distK12.length ? Math.round((covered / distK12.length) * 100) : 0;
    const selected = state.selectedDistrict === name;

    const barW = 24;
    const fillW = Math.round((pct / 100) * barW);
    const fillColor = pct >= 60 ? "var(--brand-red)" : pct > 0 ? "var(--fg-tertiary)" : "transparent";

    rows.push(`
      <tr class="district-row ${selected ? "is-selected" : ""}" data-district="${name}">
        <td>${name}</td>
        <td class="num">${distStores}</td>
        <td class="num">${distSchools.length}</td>
        <td class="num">${formatStudentsCompact(distStudents)}</td>
        <td class="num">
          <span class="cov-bar-wrap" style="width:auto;">
            <svg class="cov-bar-svg" width="${barW}" height="4.5" viewBox="0 0 ${barW} 4.5" aria-hidden="true">
              <rect x="0" y="0" width="${barW}" height="4.5" rx="2.2" fill="var(--border-default)"/>
              <rect x="0" y="0" width="${fillW}" height="4.5" rx="2.2" fill="${fillColor}"/>
            </svg>
            <span>${pct}%</span>
          </span>
        </td>
      </tr>
    `);
  }

  dom.districtTableBody.innerHTML = rows.join("");
  dom.districtTableBody.querySelectorAll(".district-row").forEach((tr) => {
    tr.addEventListener("click", () => selectDistrict(tr.dataset.district));
  });
}

function renderShowcaseCampusList() {
  const list = state.stores.filter((st) => inScope(st));
  dom.showcaseCampusList.innerHTML = list
    .map((st) => {
      const active = state.selectedStore && state.selectedStore.id === st.id;
      const sub = st.manager ? `${st.landmark} · 店长 ${st.manager}` : st.landmark;
      return `
        <button type="button" class="campus-item ${active ? "is-selected" : ""}" data-store-id="${st.id}">
          <div>
            <div class="campus-item-name">${st.name}</div>
            <div class="campus-item-sub">${sub}</div>
          </div>
          <span class="campus-item-badge">${st.district.replace(/[区县]$/, "")}</span>
        </button>
      `;
    })
    .join("");

  dom.showcaseCampusList.querySelectorAll(".campus-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const store = state.stores.find((s) => s.id === btn.dataset.storeId);
      if (store) selectStore(store, true);
    });
  });
}

// =============================================================================
// Selection & Contextual Inspector Renderers
// =============================================================================
function selectCity(city) {
  state.selectedCity = city;
  state.selectedDistrict = "";
  dom.citySwitch.querySelectorAll(".city-btn").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.city === city);
  });
  fitScopeBounds(false);
  syncAllUI();
}

function selectDistrict(districtName) {
  if (state.selectedDistrict === districtName) {
    state.selectedDistrict = "";
  } else {
    state.selectedDistrict = districtName;
  }
  fitScopeBounds(false);
  syncAllUI();
}

function stageBadgeClass(bucket) {
  if (bucket === "university") return "stage-pill--univ";
  if (bucket === "primary" || bucket === "nine_year") return "stage-pill--primary";
  if (bucket === "middle" || bucket === "complete_middle") return "stage-pill--middle";
  return "stage-pill--high";
}

function selectStore(store, shouldFly = false) {
  state.selectedStore = store;
  state.selectedSchool = null;

  if (shouldFly && map) {
    map.flyTo({ center: [store.lng, store.lat], zoom: Math.max(map.getZoom(), 13.0), duration: 680 });
  }

  const nearAll = state.spatial.schoolsNearStoreId.get(store.id) || [];
  const within1 = nearAll.filter((x) => x.distKm <= 1);
  const within2 = nearAll.filter((x) => x.distKm <= 2);
  const within3 = nearAll.filter((x) => x.distKm <= 3);
  const activeList = nearAll.filter(
    (x) => x.distKm <= state.radiusKm && schoolMatchesStages(x.school.stage, state.layers)
  );
  const activeStudents = activeList.reduce((sum, x) => sum + (x.school.students || 0), 0);

  dom.inspectorStripe.style.background = "var(--brand-red)";
  dom.inspectorKicker.style.color = "var(--brand-red)";
  dom.inspectorKicker.textContent = `红杉树·小红本 · ${store.city.replace("市", "")} ${store.district}`;
  dom.inspectorTitle.textContent = store.name;
  dom.inspectorSub.textContent = store.address;

  dom.inspectorBody.innerHTML = `
    <div class="inspector-meta-list">
      ${store.manager ? `<div class="inspector-meta-row"><span class="inspector-meta-key">店长</span><span style="font-weight:500;">${store.manager}</span></div>` : ""}
      <div class="inspector-meta-row"><span class="inspector-meta-key">坐标点</span><span class="tabular">${store.lng.toFixed(4)}°E, ${store.lat.toFixed(4)}°N</span></div>
      <div class="inspector-meta-row"><span class="inspector-meta-key">生源池</span><span class="tabular" style="color:var(--brand-red);font-weight:600;">${state.radiusKm}km 约 ${formatStudents(activeStudents)}</span></div>
    </div>

    <div class="metric-trio">
      <div class="metric-trio-cell">
        <div class="metric-trio-val">${within1.length}</div>
        <div class="metric-trio-lbl">1km 院校</div>
      </div>
      <div class="metric-trio-cell">
        <div class="metric-trio-val">${within2.length}</div>
        <div class="metric-trio-lbl">2km 院校</div>
      </div>
      <div class="metric-trio-cell">
        <div class="metric-trio-val">${within3.length}</div>
        <div class="metric-trio-lbl">3km 院校</div>
      </div>
    </div>

    <div class="inspector-list-title">
      <span>${state.radiusKm} km 辐射圈内大中小学</span>
      <span class="tabular">${activeList.length} 所</span>
    </div>

    <div class="near-list">
      ${
        activeList.length
          ? activeList
              .slice(0, 45)
              .map(
                (item) => `
            <button type="button" class="near-row" data-school-id="${item.school.id}">
              <span class="near-left">
                <span class="stage-pill ${stageBadgeClass(item.school.bucket)}">${item.school.stage_label}</span>
                <span class="near-name" title="${item.school.name}">${item.school.name}</span>
              </span>
              <span style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <span class="enrollment-chip">${formatStudentsCompact(item.school.students)}人</span>
                <span class="near-dist">${formatDist(item.distKm)}</span>
              </span>
            </button>
          `
              )
              .join("")
          : `<div style="font-size:12px;color:var(--fg-muted);padding:8px 0;">当前 ${state.radiusKm}km 半径内暂无已筛选院校。</div>`
      }
    </div>
  `;

  dom.inspectorBody.querySelectorAll("[data-school-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sch = state.schools.find((s) => s.id === btn.dataset.schoolId);
      if (sch) selectSchool(sch, true);
    });
  });

  dom.inspector.hidden = false;
  renderShowcaseCampusList();
  updateDynamicSources();
}

function selectSchool(school, shouldFly = false) {
  state.selectedSchool = school;
  state.selectedStore = null;

  if (shouldFly && map) {
    map.flyTo({ center: [school.lng, school.lat], zoom: Math.max(map.getZoom(), 13.2), duration: 680 });
  }

  const nearest3 = (state.spatial.nearestBySchoolId.get(school.id) || []).slice(0, 3);
  const topDist = nearest3[0]?.distKm ?? 999;
  const isCovered = topDist <= state.radiusKm;

  const accentVar =
    school.bucket === "university"
      ? "var(--stage-univ)"
      : school.bucket === "primary" || school.bucket === "nine_year"
      ? "var(--stage-primary)"
      : school.bucket === "middle" || school.bucket === "complete_middle"
      ? "var(--stage-middle)"
      : "var(--stage-high)";

  dom.inspectorStripe.style.background = accentVar;
  dom.inspectorKicker.style.color = accentVar;
  dom.inspectorKicker.textContent = `${school.stage_label} · ${school.city.replace("市", "")} ${school.district}`;
  dom.inspectorTitle.textContent = school.name;
  dom.inspectorSub.textContent = school.address || `${school.city}${school.district}`;

  const opsBadge =
    state.mode === "ops" && school.stage !== "university"
      ? isCovered
        ? `<span class="stage-pill stage-pill--brand">已在 ${state.radiusKm}km 覆盖内</span>`
        : `<span class="stage-pill stage-pill--gap">空白学区（超 ${state.radiusKm}km）</span>`
      : "";

  const basisCls = school.enrollment_basis.includes("公开实查") ? "stage-pill--primary" : "stage-pill--middle";

  dom.inspectorBody.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;padding:9px 11px;background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:var(--r-md);margin-bottom:10px;">
      <div>
        <div style="font-size:10.5px;color:var(--fg-muted);">在校生规模</div>
        <div class="tabular" style="font-size:17px;font-weight:600;color:var(--fg-primary);">约 ${formatStudents(school.students)}</div>
      </div>
      <span class="stage-pill ${basisCls}">${school.enrollment_basis}</span>
    </div>

    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
      <span class="tabular" style="font-size:11.5px;color:var(--fg-muted);">${school.lng.toFixed(4)}°E, ${school.lat.toFixed(4)}°N</span>
      ${opsBadge}
    </div>

    <div class="inspector-list-title">
      <span>距离最近的 3 家小红本英语门店</span>
      <span class="tabular">直线距离</span>
    </div>

    <div class="near-list">
      ${nearest3
        .map(
          (item, i) => `
          <button type="button" class="near-row" data-store-id="${item.store.id}">
            <span class="near-left">
              <img src="assets/xhb_wordmark.png" alt="" class="sym--store-img" style="height:12px;" />
              <span class="near-name">${i + 1}. ${item.store.name}${item.store.manager ? ` (${item.store.manager})` : ""}</span>
            </span>
            <span class="near-dist">${formatDist(item.distKm)}</span>
          </button>
        `
        )
        .join("")}
    </div>
  `;

  dom.inspectorBody.querySelectorAll("[data-store-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const st = state.stores.find((s) => s.id === btn.dataset.storeId);
      if (st) selectStore(st, true);
    });
  });

  dom.inspector.hidden = false;
  updateDynamicSources();
}

function renderCandidatesInspector() {
  if (state.candidates.length === 0) {
    if (!state.selectedStore && !state.selectedSchool) dom.inspector.hidden = true;
    return;
  }
  state.selectedStore = null;
  state.selectedSchool = null;

  dom.inspectorStripe.style.background = "var(--fg-primary)";
  dom.inspectorKicker.style.color = "var(--fg-tertiary)";
  dom.inspectorKicker.textContent = `模拟新选址试算 · ${state.radiusKm} km 半径`;
  dom.inspectorTitle.textContent = `已放置 ${state.candidates.length} 个候选新店点位`;
  dom.inspectorSub.textContent = "自动核算覆盖院校、生源总量及防老店重叠距离";

  const cards = state.candidates.map((c) => {
    const within = state.schools.filter((s) => haversineKm(c.lng, c.lat, s.lng, s.lat) <= state.radiusKm);
    const k12Within = within.filter((s) => s.stage !== "university");
    const stuTotal = k12Within.reduce((sum, s) => sum + (s.students || 0), 0);
    const netNew = k12Within.filter(
      (s) => (state.spatial.nearestBySchoolId.get(s.id)?.[0]?.distKm ?? 999) > state.radiusKm
    );
    const netNewStu = netNew.reduce((sum, s) => sum + (s.students || 0), 0);

    let nearestStore = null;
    let minStoreDist = 999;
    state.stores.forEach((st) => {
      const d = haversineKm(c.lng, c.lat, st.lng, st.lat);
      if (d < minStoreDist) {
        minStoreDist = d;
        nearestStore = st;
      }
    });

    const warnHtml =
      minStoreDist < 2.0
        ? `<div class="cand-warn">⚠ 距现有「${nearestStore.name}」仅 ${formatDist(minStoreDist)}，注意辐射重叠</div>`
        : `<div style="margin-top:6px;font-size:11px;color:var(--stage-primary);">✓ 距最近老店「${nearestStore.name}」${formatDist(minStoreDist)}，无明显重叠</div>`;

    return `
      <div class="cand-card">
        <div class="cand-head">
          <span class="cand-badge">候选点 ${c.label}</span>
          <button type="button" class="cand-del" data-del-cand="${c.id}">移除</button>
        </div>
        <div class="cand-stats">
          <div>覆盖中小学：<span class="cand-stat-val">${k12Within.length} 所</span></div>
          <div>净增空白校：<span class="cand-stat-val" style="color:var(--brand-red);">+${netNew.length} 所</span></div>
          <div>圈内生源：<span class="cand-stat-val">${formatStudents(stuTotal)}</span></div>
          <div>净增生源：<span class="cand-stat-val" style="color:var(--brand-red);">+${formatStudents(netNewStu)}</span></div>
        </div>
        ${warnHtml}
      </div>
    `;
  });

  dom.inspectorBody.innerHTML =
    cards.join("") +
    `<button type="button" class="masthead-action" id="clearAllCandBtn" style="width:100%;justify-content:center;margin-top:4px;">清空全部候选点</button>`;

  dom.inspectorBody.querySelectorAll("[data-del-cand]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.candidates = state.candidates.filter((c) => c.id !== btn.dataset.delCand);
      renderCandidatesInspector();
      updateDynamicSources();
    });
  });

  document.getElementById("clearAllCandBtn")?.addEventListener("click", () => {
    state.candidates = [];
    dom.inspector.hidden = true;
    updateDynamicSources();
  });

  dom.inspector.hidden = false;
}

function closeInspector() {
  state.selectedStore = null;
  state.selectedSchool = null;
  dom.inspector.hidden = true;
  renderShowcaseCampusList();
  updateDynamicSources();
}

// =============================================================================
// Map Event Bindings
// =============================================================================
function bindMapInteractions() {
  map.on("mousemove", "districts-fill", (e) => {
    if (!e.features || !e.features.length) return;
    if (hoveredDistrictId !== null) {
      map.setFeatureState({ source: "districts", id: hoveredDistrictId }, { hover: false });
    }
    hoveredDistrictId = e.features[0].id;
    map.setFeatureState({ source: "districts", id: hoveredDistrictId }, { hover: true });
  });

  map.on("mouseleave", "districts-fill", () => {
    if (hoveredDistrictId !== null) {
      map.setFeatureState({ source: "districts", id: hoveredDistrictId }, { hover: false });
      hoveredDistrictId = null;
    }
  });

  const showTip = (layer, htmlFn) => {
    map.on("mouseenter", layer, (e) => {
      if (!state.simActive && !state.rulerActive) map.getCanvas().style.cursor = "pointer";
      const feat = e.features[0];
      hoverPopup.setLngLat(feat.geometry.coordinates.slice()).setHTML(htmlFn(feat.properties)).addTo(map);
    });
    map.on("mouseleave", layer, () => {
      if (!state.simActive && !state.rulerActive) map.getCanvas().style.cursor = "";
      hoverPopup.remove();
    });
  };

  showTip("stores-layer", (pr) => {
    const mgr = pr.manager ? ` · 店长 ${pr.manager}` : "";
    return `<strong>${pr.name}</strong><div style="color:var(--fg-muted);font-size:11px;">红杉树·小红本 · ${pr.district}${mgr}</div>`;
  });

  showTip("schools-points", (pr) => {
    const stu = pr.students ? ` · 在校生约 ${formatStudents(Number(pr.students))} (${pr.enrollment_basis})` : "";
    return `<strong>${pr.name}</strong><div style="color:var(--fg-muted);font-size:11px;">${pr.stage_label} · ${pr.district}${stu}</div>`;
  });

  showTip(
    "communities-layer",
    (pr) => `<strong>${pr.name}</strong><div style="color:var(--fg-muted);font-size:11px;">马鞍山${pr.kind} · ${pr.district}</div>`
  );

  map.on("click", "stores-layer", (e) => {
    if (state.simActive || state.rulerActive) return;
    const store = state.stores.find((s) => s.id === e.features[0].properties.id);
    if (store) selectStore(store, false);
  });

  map.on("click", "schools-points", (e) => {
    if (state.simActive || state.rulerActive) return;
    if (map.queryRenderedFeatures(e.point, { layers: ["stores-layer"] }).length > 0) return;
    const school = state.schools.find((s) => s.id === e.features[0].properties.id);
    if (school) selectSchool(school, false);
  });

  map.on("click", (e) => {
    const { lng, lat } = e.lngLat;

    if (state.rulerActive) {
      if (state.rulerPoints.length >= 2) state.rulerPoints = [[lng, lat]];
      else state.rulerPoints.push([lng, lat]);
      if (state.rulerPoints.length === 1) {
        dom.stageBannerText.textContent = "两点测距：已定起点 A，请点击终点 B";
      } else {
        const d = haversineKm(state.rulerPoints[0][0], state.rulerPoints[0][1], state.rulerPoints[1][0], state.rulerPoints[1][1]);
        dom.stageBannerText.textContent = `测距结果：${formatDist(d)}（点击地图可重新选点）`;
      }
      updateDynamicSources();
      return;
    }

    if (state.simActive && state.mode === "ops") {
      const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      state.candidates.push({
        id: `CAND-${Date.now()}`,
        label: letters[state.candidates.length % letters.length],
        lng: Number(lng.toFixed(6)),
        lat: Number(lat.toFixed(6)),
      });
      renderCandidatesInspector();
      updateDynamicSources();
    }
  });
}

// =============================================================================
// UI Controls, Search & Export Studio
// =============================================================================
function setMode(mode) {
  state.mode = mode;
  document.documentElement.setAttribute("data-mode", mode);
  dom.modeOpsBtn.classList.toggle("is-active", mode === "ops");
  dom.modeShowcaseBtn.classList.toggle("is-active", mode === "showcase");
  dom.modeOpsBtn.setAttribute("aria-selected", String(mode === "ops"));
  dom.modeShowcaseBtn.setAttribute("aria-selected", String(mode === "showcase"));
  if (mode === "showcase") {
    exitInteractiveTools();
    if (state.candidates.length > 0 && !state.selectedStore && !state.selectedSchool) dom.inspector.hidden = true;
  }
  syncAllUI();
}

function setTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  dom.themeToggleBtn.textContent = theme === "dark" ? "暖纸" : "暗室";
  dom.brandLogoImg.src = theme === "dark" ? "assets/xhb_logo_dark.png" : "assets/xhb_logo.png";
  reloadMapTheme();
}

function exitInteractiveTools() {
  state.simActive = false;
  state.rulerActive = false;
  state.rulerPoints = [];
  dom.simSiteBtn.classList.remove("is-active");
  dom.simSiteBtnText.textContent = "模拟新选址点（测算生源与防蚕食）";
  dom.rulerBtn.classList.remove("is-active");
  dom.stageBanner.hidden = true;
  if (map) map.getCanvas().style.cursor = "";
  updateDynamicSources();
}

function toggleSimulator() {
  if (state.simActive) return exitInteractiveTools();
  exitInteractiveTools();
  state.simActive = true;
  dom.simSiteBtn.classList.add("is-active");
  dom.simSiteBtnText.textContent = "模拟选址中 · 点击地图落点";
  dom.stageBannerText.textContent = "模拟选址：点击地图放置候选新店，实时测算生源与防重叠";
  dom.stageBanner.hidden = false;
  if (map) map.getCanvas().style.cursor = "crosshair";
}

function toggleRuler() {
  if (state.rulerActive) return exitInteractiveTools();
  exitInteractiveTools();
  state.rulerActive = true;
  state.rulerPoints = [];
  dom.rulerBtn.classList.add("is-active");
  dom.stageBannerText.textContent = "两点测距：请在地图上依次点击起点 A 与终点 B";
  dom.stageBanner.hidden = false;
  if (map) map.getCanvas().style.cursor = "crosshair";
}

function updateSearchDropdown() {
  const q = dom.searchInput.value.trim().toLowerCase();
  dom.searchClearBtn.classList.toggle("is-visible", q.length > 0);
  dom.searchKbd.style.display = q.length > 0 ? "none" : "";

  if (!q) {
    dom.searchDropdown.hidden = true;
    state.searchResults = [];
    state.searchIndex = -1;
    return;
  }

  const matchedStores = state.stores
    .filter(
      (st) =>
        st.name.toLowerCase().includes(q) ||
        st.district.includes(q) ||
        st.city.includes(q) ||
        (st.manager && st.manager.toLowerCase().includes(q)) ||
        st.landmark.toLowerCase().includes(q)
    )
    .slice(0, 7)
    .map((st) => ({ kind: "store", item: st }));

  const matchedSchools = state.schools
    .filter((s) => s.name.toLowerCase().includes(q) || s.district.includes(q))
    .slice(0, 8)
    .map((s) => ({ kind: "school", item: s }));

  const matchedComms = state.communities
    .filter((c) => c.name.toLowerCase().includes(q))
    .slice(0, 5)
    .map((c) => ({ kind: "comm", item: c }));

  state.searchResults = [...matchedStores, ...matchedSchools, ...matchedComms];
  state.searchIndex = state.searchResults.length > 0 ? 0 : -1;

  if (state.searchResults.length === 0) {
    dom.searchDropdown.innerHTML = `<div style="padding:12px;font-size:12px;color:var(--fg-muted);text-align:center;">未找到匹配的院校、门店、店长或社区</div>`;
    dom.searchDropdown.hidden = false;
    return;
  }

  let html = "";
  let g = 0;
  if (matchedStores.length) {
    html += `<div class="search-group-label">小红本英语门店</div>`;
    matchedStores.forEach((m) => {
      const meta = m.item.manager ? `${m.item.district} · ${m.item.manager}` : m.item.district;
      html += `<button type="button" class="search-item ${g === state.searchIndex ? "is-highlighted" : ""}" data-sidx="${g}">
        <span class="search-item-main"><img src="assets/xhb_wordmark.png" alt="" class="sym--store-img" style="height:11px;" /><span class="search-item-name">${m.item.name}</span></span>
        <span class="search-item-meta">${meta}</span></button>`;
      g++;
    });
  }
  if (matchedSchools.length) {
    html += `<div class="search-group-label">宁马大中小学</div>`;
    matchedSchools.forEach((m) => {
      const symCls =
        m.item.bucket === "university"
          ? "sym--univ"
          : m.item.bucket === "primary" || m.item.bucket === "nine_year"
          ? "sym--primary"
          : m.item.bucket === "middle" || m.item.bucket === "complete_middle"
          ? "sym--middle"
          : "sym--high";
      html += `<button type="button" class="search-item ${g === state.searchIndex ? "is-highlighted" : ""}" data-sidx="${g}">
        <span class="search-item-main"><span class="sym ${symCls}"></span><span class="search-item-name">${m.item.name}</span></span>
        <span class="search-item-meta">${m.item.stage_label} · ${formatStudentsCompact(m.item.students)}人</span></button>`;
      g++;
    });
  }
  if (matchedComms.length) {
    html += `<div class="search-group-label">马鞍山社区板块</div>`;
    matchedComms.forEach((m) => {
      html += `<button type="button" class="search-item ${g === state.searchIndex ? "is-highlighted" : ""}" data-sidx="${g}">
        <span class="search-item-main"><span class="sym sym--comm"></span><span class="search-item-name">${m.item.name}</span></span>
        <span class="search-item-meta">${m.item.district}</span></button>`;
      g++;
    });
  }

  dom.searchDropdown.innerHTML = html;
  dom.searchDropdown.hidden = false;
  dom.searchDropdown.querySelectorAll(".search-item").forEach((btn) => {
    btn.addEventListener("click", () => pickSearchResult(Number(btn.dataset.sidx)));
  });
}

function pickSearchResult(idx) {
  const rec = state.searchResults[idx];
  if (!rec) return;
  dom.searchDropdown.hidden = true;
  dom.searchInput.blur();
  if (rec.kind === "store") {
    state.layers.stores = true;
    selectStore(rec.item, true);
  } else if (rec.kind === "school") {
    state.layers.primary = true;
    state.layers.middle = true;
    state.layers.high = true;
    state.layers.university = true;
    selectSchool(rec.item, true);
  } else if (rec.kind === "comm") {
    state.layers.communities = true;
    map?.flyTo({ center: [rec.item.lng, rec.item.lat], zoom: 13.8, duration: 680 });
  }
  syncAllUI();
}

function getExportOptions(scale) {
  const schools = getFilteredSchools();
  const stores = getFilteredStores();
  const students = schools.reduce((sum, s) => sum + (s.students || 0), 0);
  const scopeLabel = state.selectedDistrict
    ? `${state.selectedCity === "all" ? "" : state.selectedCity}${state.selectedDistrict}`
    : state.selectedCity === "all"
    ? "宁马双城 17 区县"
    : state.selectedCity;

  return {
    ratio: state.exportRatio,
    scale,
    includeFrame: state.exportFrame,
    title: dom.exportTitleInput.value.trim() || "小红本英语 · 宁马双城大中小学与校区战略图谱",
    subtitle: state.config?.atlas_subtitle || "NANJING & MA'ANSHAN K-16 SCHOOLS & 76 CAMPUSES",
    theme: state.theme,
    stats: { stores: stores.length, schools: schools.length, students, scopeLabel },
    showGapLegend: state.mode === "ops" && state.highlightGaps,
    showUnivLegend: state.layers.university,
    showCommLegend: state.layers.communities,
  };
}

function refreshExportPreview() {
  if (!map) return;
  const canvas = composeAtlasPoster(map, getExportOptions(1));
  dom.exportPreviewImg.src = canvas.toDataURL("image/png");
  dom.exportStatus.textContent = `输出规格：${Math.round(canvas.width * state.exportScale)} × ${Math.round(canvas.height * state.exportScale)} px (${state.exportScale}x PNG)`;
}

function downloadExportPNG() {
  if (!map) return;
  dom.exportStatus.textContent = "正在渲染超清出版级 PNG…";
  requestAnimationFrame(() => {
    const canvas = composeAtlasPoster(map, getExportOptions(state.exportScale));
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.download = `小红本英语_宁马双城图谱_${state.exportRatio}_${state.exportScale}x_${stamp}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    dom.exportStatus.textContent = `已导出 ${canvas.width} × ${canvas.height} px 高清图`;
  });
}

function bindUIEvents() {
  dom.modeOpsBtn.addEventListener("click", () => setMode("ops"));
  dom.modeShowcaseBtn.addEventListener("click", () => setMode("showcase"));
  dom.themeToggleBtn.addEventListener("click", () => setTheme(state.theme === "light" ? "dark" : "light"));

  dom.citySwitch.querySelectorAll(".city-btn").forEach((btn) => {
    btn.addEventListener("click", () => selectCity(btn.dataset.city));
  });

  dom.sidebarToggleBtn.addEventListener("click", () => {
    dom.sidebar.classList.toggle("is-collapsed");
    setTimeout(() => map && map.resize(), 250);
  });

  document.querySelectorAll(".layer-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.layer;
      state.layers[k] = !state.layers[k];
      syncAllUI();
    });
  });

  dom.resetFiltersBtn.addEventListener("click", () => {
    state.layers = { stores: true, primary: true, middle: true, high: true, university: true, communities: true };
    state.selectedDistrict = "";
    state.showAllRings = false;
    state.highlightGaps = false;
    dom.allRingsToggle.checked = false;
    dom.gapHighlightToggle.checked = false;
    fitScopeBounds(false);
    syncAllUI();
  });

  dom.radiusPills.querySelectorAll(".pill-opt").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.radiusKm = Number(btn.dataset.km);
      dom.radiusPills.querySelectorAll(".pill-opt").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      if (state.selectedStore) selectStore(state.selectedStore, false);
      else if (state.selectedSchool) selectSchool(state.selectedSchool, false);
      else if (state.candidates.length) renderCandidatesInspector();
      syncAllUI();
    });
  });

  dom.allRingsToggle.addEventListener("change", () => {
    state.showAllRings = dom.allRingsToggle.checked;
    updateDynamicSources();
  });

  dom.gapHighlightToggle.addEventListener("change", () => {
    state.highlightGaps = dom.gapHighlightToggle.checked;
    syncAllUI();
  });

  dom.simSiteBtn.addEventListener("click", toggleSimulator);
  dom.rulerBtn.addEventListener("click", toggleRuler);
  dom.stageBannerClearBtn.addEventListener("click", exitInteractiveTools);

  const clearDist = () => {
    state.selectedDistrict = "";
    fitScopeBounds(false);
    syncAllUI();
  };
  dom.clearDistrictBtn.addEventListener("click", clearDist);
  dom.showcaseAllCityBtn.addEventListener("click", clearDist);

  dom.inspectorCloseBtn.addEventListener("click", closeInspector);
  dom.zoomInBtn.addEventListener("click", () => map && map.zoomIn({ duration: 260 }));
  dom.zoomOutBtn.addEventListener("click", () => map && map.zoomOut({ duration: 260 }));
  dom.resetViewBtn.addEventListener("click", () => fitScopeBounds(false));

  dom.searchInput.addEventListener("input", updateSearchDropdown);
  dom.searchClearBtn.addEventListener("click", () => {
    dom.searchInput.value = "";
    updateSearchDropdown();
    dom.searchInput.focus();
  });
  dom.searchInput.addEventListener("keydown", (e) => {
    if (dom.searchDropdown.hidden || state.searchResults.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      state.searchIndex = (state.searchIndex + 1) % state.searchResults.length;
      updateSearchDropdown();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.searchIndex = (state.searchIndex - 1 + state.searchResults.length) % state.searchResults.length;
      updateSearchDropdown();
    } else if (e.key === "Enter") {
      e.preventDefault();
      pickSearchResult(state.searchIndex >= 0 ? state.searchIndex : 0);
    }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) dom.searchDropdown.hidden = true;
  });

  dom.openExportBtn.addEventListener("click", () => {
    dom.exportModal.hidden = false;
    refreshExportPreview();
  });
  dom.exportCloseBtn.addEventListener("click", () => (dom.exportModal.hidden = true));
  dom.exportModal.addEventListener("click", (e) => {
    if (e.target === dom.exportModal) dom.exportModal.hidden = true;
  });
  dom.exportRatioGrid.querySelectorAll(".ratio-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.exportRatio = btn.dataset.ratio;
      dom.exportRatioGrid.querySelectorAll(".ratio-btn").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      refreshExportPreview();
    });
  });
  dom.exportScalePills.querySelectorAll(".pill-opt").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.exportScale = Number(btn.dataset.scale);
      dom.exportScalePills.querySelectorAll(".pill-opt").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      refreshExportPreview();
    });
  });
  dom.exportFrameToggle.addEventListener("change", () => {
    state.exportFrame = dom.exportFrameToggle.checked;
    refreshExportPreview();
  });
  dom.exportTitleInput.addEventListener("input", refreshExportPreview);
  dom.exportRefreshBtn.addEventListener("click", refreshExportPreview);
  dom.exportDownloadBtn.addEventListener("click", downloadExportPNG);

  document.addEventListener("keydown", (e) => {
    const typing = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
    if (e.key === "/" && !typing) {
      e.preventDefault();
      dom.sidebar.classList.remove("is-collapsed");
      dom.searchInput.focus();
    } else if (e.key === "Escape") {
      if (!dom.exportModal.hidden) dom.exportModal.hidden = true;
      else if (state.simActive || state.rulerActive) exitInteractiveTools();
      else if (!dom.inspector.hidden) closeInspector();
    } else if ((e.key === "d" || e.key === "D") && !typing) {
      setTheme(state.theme === "light" ? "dark" : "light");
    }
  });
}

async function bootstrap() {
  try {
    await loadAllData();
    bindUIEvents();
    initMap();
  } catch (err) {
    console.error("Atlas bootstrap error:", err);
    document.body.innerHTML = `<div style="padding:48px;font-family:sans-serif;max-width:560px;margin:auto;">
      <h2>小红本英语 · 宁马双城图谱加载提示</h2>
      <p>请通过 HTTP 服务打开本页面。</p>
      <pre style="font-size:12px;color:#73726c;">${String(err)}</pre>
    </div>`;
  }
}

bootstrap();
