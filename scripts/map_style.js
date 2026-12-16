/**
 * 红杉树 · 小红本英语 · 宁马双城大中小学与校区战略图谱
 * World-Class Warm Editorial MapLibre GL Style Builder + Official 小红本 Logo Map Pins
 */

export const PALETTES = {
  light: {
    land: "#FAF9F5",
    outsideVeil: "rgba(241, 239, 231, 0.80)",
    park: "#EFEFE6",
    wood: "#EAECE2",
    water: "#DFE7E3",
    waterStroke: "#CEDAD5",
    roadMotorway: "#DAD6C9",
    roadPrimary: "#E2DFD3",
    roadSecondary: "#EAE8DF",
    roadMinor: "#F0EEE6",
    rail: "#D5D3C9",
    districtFill: "rgba(250, 249, 245, 0.0)",
    districtHover: "rgba(198, 36, 36, 0.055)",
    districtSelected: "rgba(198, 36, 36, 0.09)",
    districtBorder: "#C5C2B7",
    cityBorder: "#5E5D59",
    districtLabel: "#4D4C48",
    districtLabelHalo: "#FAF9F5",
    waterLabel: "#6B7C76",
    roadLabel: "#87867F",
    storeColor: "#C62424",
    storeRing: "#FAF9F5",
    storeLabel: "#141413",
    storeLabelHalo: "#FAF9F5",
    primaryColor: "#4E6B47",
    middleColor: "#366899",
    highColor: "#6C5D9C",
    univColor: "#9B6428",
    communityColor: "#8A7E6B",
    gapColor: "#C48A3A",
    ringStroke: "#C62424",
    ringFill: "rgba(198, 36, 36, 0.05)",
    arcColor: "#C62424",
    rulerColor: "#141413",
    schoolLabel: "#30302E",
  },
  dark: {
    land: "#141413",
    outsideVeil: "rgba(13, 13, 12, 0.82)",
    park: "#191B18",
    wood: "#181B17",
    water: "#1C2322",
    waterStroke: "#26302E",
    roadMotorway: "#2D2C29",
    roadPrimary: "#262523",
    roadSecondary: "#201F1E",
    roadMinor: "#1B1A19",
    rail: "#2B2A28",
    districtFill: "rgba(20, 20, 19, 0.0)",
    districtHover: "rgba(226, 98, 76, 0.11)",
    districtSelected: "rgba(226, 98, 76, 0.16)",
    districtBorder: "#3D3C38",
    cityBorder: "#96948B",
    districtLabel: "#C2C0B6",
    districtLabelHalo: "#141413",
    waterLabel: "#5D706B",
    roadLabel: "#73726C",
    storeColor: "#E2624C",
    storeRing: "#141413",
    storeLabel: "#FAF9F5",
    storeLabelHalo: "#141413",
    primaryColor: "#82A878",
    middleColor: "#6DA3D6",
    highColor: "#A193D6",
    univColor: "#D99F57",
    communityColor: "#ABA08E",
    gapColor: "#DFA653",
    ringStroke: "#E2624C",
    ringFill: "rgba(226, 98, 76, 0.08)",
    arcColor: "#E2624C",
    rulerColor: "#FAF9F5",
    schoolLabel: "#D1CFC5",
  },
};

export function buildMapStyle(theme = "light", useOnlineTiles = true) {
  const p = PALETTES[theme] || PALETTES.light;
  const sources = {};
  const layers = [
    { id: "bg", type: "background", paint: { "background-color": p.land } },
  ];

  if (useOnlineTiles) {
    sources.openmaptiles = {
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
    };

    layers.push(
      {
        id: "landcover-wood",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["in", "class", "wood", "forest", "grass"],
        paint: { "fill-color": p.wood, "fill-opacity": 0.65 },
      },
      {
        id: "park-fill",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "park",
        paint: { "fill-color": p.park, "fill-opacity": 0.72 },
      },
      {
        id: "water-fill",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        paint: { "fill-color": p.water },
      },
      {
        id: "water-outline",
        type: "line",
        source: "openmaptiles",
        "source-layer": "water",
        paint: { "line-color": p.waterStroke, "line-width": 0.6, "line-opacity": 0.7 },
      },
      {
        id: "waterway-line",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        minzoom: 9.2,
        paint: {
          "line-color": p.waterStroke,
          "line-width": ["interpolate", ["linear"], ["zoom"], 9.2, 0.7, 14, 2.2],
        },
      },
      {
        id: "road-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 12.5,
        filter: ["in", "class", "minor", "service", "street"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": p.roadMinor,
          "line-width": ["interpolate", ["linear"], ["zoom"], 12.5, 0.5, 16, 2.4],
        },
      },
      {
        id: "road-secondary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 10.6,
        filter: ["in", "class", "secondary", "tertiary"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": p.roadSecondary,
          "line-width": ["interpolate", ["linear"], ["zoom"], 10.6, 0.5, 15, 2.5],
        },
      },
      {
        id: "road-primary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9.2,
        filter: ["in", "class", "trunk", "primary"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": p.roadPrimary,
          "line-width": ["interpolate", ["linear"], ["zoom"], 9.2, 0.6, 14, 2.7],
        },
      },
      {
        id: "road-motorway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 8.2,
        filter: ["==", "class", "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": p.roadMotorway,
          "line-width": ["interpolate", ["linear"], ["zoom"], 8.2, 0.8, 14, 3.1],
        },
      },
      {
        id: "railway-line",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 10.5,
        filter: ["==", "class", "rail"],
        paint: {
          "line-color": p.rail,
          "line-width": 0.85,
          "line-dasharray": [4, 4],
          "line-opacity": 0.68,
        },
      },
      {
        id: "road-name-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "transportation_name",
        minzoom: 13.4,
        filter: ["in", "class", "primary", "secondary", "trunk"],
        layout: {
          "symbol-placement": "line",
          "text-field": ["coalesce", ["get", "name:zh"], ["get", "name"]],
          "text-size": 10.5,
          "text-font": ["Noto Sans Regular"],
          "text-max-angle": 30,
        },
        paint: {
          "text-color": p.roadLabel,
          "text-halo-color": p.land,
          "text-halo-width": 1.6,
        },
      },
      {
        id: "water-name-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "water_name",
        minzoom: 9.0,
        layout: {
          "text-field": ["coalesce", ["get", "name:zh"], ["get", "name"]],
          "text-size": ["interpolate", ["linear"], ["zoom"], 9.0, 10, 13, 12],
          "text-font": ["Noto Sans Regular"],
          "text-letter-spacing": 0.16,
        },
        paint: {
          "text-color": p.waterLabel,
          "text-halo-color": p.water,
          "text-halo-width": 1.2,
        },
      }
    );
  }

  return {
    version: 8,
    name: `Xiaohongben Ning-Ma Atlas (${theme})`,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources,
    layers,
  };
}

function loadImgElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function imgToImageData(img) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}

/**
 * Registers the official 小红本 calligraphy map pin PNGs AND crisp 2x Retina K-16 + Community symbols.
 */
export async function registerCartographicIcons(map, theme = "light") {
  const p = PALETTES[theme] || PALETTES.light;
  const ratio = 2;

  function makeIcon(name, w, h, drawFn) {
    const canvas = document.createElement("canvas");
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    drawFn(ctx, w, h);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (map.hasImage(name)) map.removeImage(name);
    map.addImage(name, imgData, { pixelRatio: ratio });
  }

  // 1. Official 「小红本」 Calligraphy Map Pin Badges (from user's uploaded brand logo!)
  try {
    const [pinBase, pinActive] = await Promise.all([
      loadImgElement(theme === "dark" ? "assets/xhb_pin_dark.png" : "assets/xhb_pin_light.png"),
      loadImgElement("assets/xhb_pin_active.png"),
    ]);
    if (map.hasImage("icon-store")) map.removeImage("icon-store");
    if (map.hasImage("icon-store-active")) map.removeImage("icon-store-active");
    map.addImage("icon-store", imgToImageData(pinBase), { pixelRatio: 2.35 });
    map.addImage("icon-store-active", imgToImageData(pinActive), { pixelRatio: 2.15 });
  } catch (err) {
    // Crisp fallback if PNG fails
    makeIcon("icon-store", 30, 30, (ctx, w, h) => {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 10, 0, Math.PI * 2);
      ctx.fillStyle = p.storeColor;
      ctx.fill();
    });
    makeIcon("icon-store-active", 36, 36, (ctx, w, h) => {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 13, 0, Math.PI * 2);
      ctx.fillStyle = p.storeColor;
      ctx.fill();
    });
  }

  // 2. 小学 Primary — Moss-Green Circle
  makeIcon("icon-primary", 18, 18, (ctx, w) => {
    const c = w / 2;
    ctx.beginPath();
    ctx.arc(c, c, 6.0, 0, Math.PI * 2);
    ctx.fillStyle = p.storeRing;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c, c, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = p.primaryColor;
    ctx.fill();
  });

  // 3. 初中 Junior High — Cobalt Rounded Diamond
  makeIcon("icon-middle", 20, 20, (ctx, w) => {
    const c = w / 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = p.storeRing;
    ctx.beginPath();
    ctx.roundRect(-5.4, -5.4, 10.8, 10.8, 2.0);
    ctx.fill();
    ctx.fillStyle = p.middleColor;
    ctx.beginPath();
    ctx.roundRect(-4.0, -4.0, 8.0, 8.0, 1.5);
    ctx.fill();
    ctx.restore();
  });

  const drawHex = (ctx, cx, cy, r) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  // 4. 高中 Senior High — Mineral-Plum Hexagon
  makeIcon("icon-high", 22, 22, (ctx, w) => {
    const c = w / 2;
    drawHex(ctx, c, c, 7.4);
    ctx.fillStyle = p.storeRing;
    ctx.fill();
    drawHex(ctx, c, c, 5.6);
    ctx.fillStyle = p.highColor;
    ctx.fill();
  });

  // 5. 九年一贯制
  makeIcon("icon-nine_year", 20, 20, (ctx, w) => {
    const c = w / 2;
    ctx.beginPath();
    ctx.arc(c, c, 6.8, 0, Math.PI * 2);
    ctx.fillStyle = p.storeRing;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c, c, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = p.primaryColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c, c, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = p.storeRing;
    ctx.fill();
  });

  // 6. 完全中学 & 十二年一贯制
  makeIcon("icon-complete_middle", 22, 22, (ctx, w) => {
    const c = w / 2;
    drawHex(ctx, c, c, 7.4);
    ctx.fillStyle = p.storeRing;
    ctx.fill();
    drawHex(ctx, c, c, 5.6);
    ctx.fillStyle = p.middleColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c, c, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = p.storeRing;
    ctx.fill();
  });

  makeIcon("icon-twelve_year", 22, 22, (ctx, w) => {
    const c = w / 2;
    drawHex(ctx, c, c, 7.6);
    ctx.fillStyle = p.storeRing;
    ctx.fill();
    drawHex(ctx, c, c, 5.8);
    ctx.fillStyle = p.highColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c, c, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = p.storeRing;
    ctx.fill();
  });

  // 7. 高校 University — Warm Ochre Academic Shield / Square Badge
  makeIcon("icon-university", 24, 24, (ctx, w) => {
    const c = w / 2;
    ctx.fillStyle = p.storeRing;
    ctx.beginPath();
    ctx.roundRect(c - 7.8, c - 7.8, 15.6, 15.6, 4);
    ctx.fill();
    ctx.fillStyle = p.univColor;
    ctx.beginPath();
    ctx.roundRect(c - 6.0, c - 6.0, 12.0, 12.0, 2.8);
    ctx.fill();
    // Tiny open-book / mortarboard bar inside
    ctx.fillStyle = "#FAF9F5";
    ctx.fillRect(c - 3.2, c - 1.2, 6.4, 2.4);
  });

  // 8. 马鞍山社区 Residential Community — Subtle Architectural Hollow Square
  makeIcon("icon-community", 16, 16, (ctx, w) => {
    const c = w / 2;
    ctx.fillStyle = p.storeRing;
    ctx.beginPath();
    ctx.roundRect(c - 5.2, c - 5.2, 10.4, 10.4, 2.4);
    ctx.fill();
    ctx.strokeStyle = p.communityColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(c - 3.6, c - 3.6, 7.2, 7.2, 1.5);
    ctx.stroke();
    ctx.fillStyle = p.communityColor;
    ctx.beginPath();
    ctx.arc(c, c, 1.4, 0, Math.PI * 2);
    ctx.fill();
  });

  // 9. Candidate Site Crosshair
  makeIcon("icon-candidate", 34, 34, (ctx, w) => {
    const c = w / 2;
    ctx.beginPath();
    ctx.arc(c, c, 12.5, 0, Math.PI * 2);
    ctx.fillStyle = p.storeRing;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c, c, 10.5, 0, Math.PI * 2);
    ctx.strokeStyle = p.rulerColor;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([3.5, 2.5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(c, c, 5.0, 0, Math.PI * 2);
    ctx.fillStyle = p.storeColor;
    ctx.fill();
    ctx.strokeStyle = p.rulerColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(c - 15, c); ctx.lineTo(c - 11, c);
    ctx.moveTo(c + 11, c); ctx.lineTo(c + 15, c);
    ctx.moveTo(c, c - 15); ctx.lineTo(c, c - 11);
    ctx.moveTo(c, c + 11); ctx.lineTo(c, c + 15);
    ctx.stroke();
  });
}
