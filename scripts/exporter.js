/**
 * 红杉树 · 小红本英语 · 高清出版级地图出图工作室
 * Composes 2x / 3x PNG maps with official 红杉树·小红本 logo, enrollment totals,
 * geometric K-16 + Ma'anshan community legend, metric scale bar, north arrow & colophon.
 */

import { PALETTES } from "./map_style.js";
import { formatStudents, haversineKm } from "./geo_math.js";

const RATIO_DIMENSIONS = {
  "16:9": { w: 1280, h: 720 },
  "3:4": { w: 900, h: 1200 },
  A3: { w: 1400, h: 990 },
};

const logoCache = {};
function getLogoImage(theme) {
  const key = theme === "dark" ? "dark" : "light";
  if (logoCache[key]) return logoCache[key];
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = key === "dark" ? "assets/xhb_logo_dark.png" : "assets/xhb_logo.png";
  logoCache[key] = img;
  return img;
}
// Pre-warm logo cache
getLogoImage("light");
getLogoImage("dark");

function computeMetersPerPixel(map) {
  const canvas = map.getCanvas();
  const rect = canvas.getBoundingClientRect();
  const p1 = map.unproject([rect.width / 2 - 50, rect.height / 2]);
  const p2 = map.unproject([rect.width / 2 + 50, rect.height / 2]);
  return (haversineKm(p1.lng, p1.lat, p2.lng, p2.lat) * 1000) / 100;
}

function niceScaleLengthMeters(targetMeters) {
  const steps = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
  let best = steps[0];
  for (const s of steps) {
    if (s <= targetMeters * 1.25) best = s;
  }
  return best;
}

function drawNorthArrow(ctx, cx, cy, r, inkColor, accentColor) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.72);
  ctx.lineTo(r * 0.28, 0);
  ctx.lineTo(0, -r * 0.15);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = inkColor;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.72);
  ctx.lineTo(-r * 0.28, 0);
  ctx.lineTo(0, -r * 0.15);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, r * 0.72);
  ctx.lineTo(r * 0.2, 0);
  ctx.lineTo(-r * 0.2, 0);
  ctx.closePath();
  ctx.stroke();

  ctx.font = `600 ${Math.round(r * 0.56)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = inkColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText("N", 0, -r - 3);
  ctx.restore();
}

export function composeAtlasPoster(map, options) {
  const {
    ratio = "16:9",
    scale = 2,
    includeFrame = true,
    title = "小红本英语 · 宁马双城大中小学与校区战略图谱",
    subtitle = "NANJING & MA'ANSHAN K-16 SCHOOLS, COMMUNITIES & 76 CAMPUSES",
    theme = "light",
    stats = { stores: 76, schools: 0, students: 0, scopeLabel: "宁马双城 17 区县" },
    showGapLegend = false,
    showUnivLegend = true,
    showCommLegend = true,
  } = options;

  const p = PALETTES[theme] || PALETTES.light;
  const srcCanvas = map.getCanvas();
  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;

  let baseW, baseH;
  if (ratio === "viewport") {
    const rect = srcCanvas.getBoundingClientRect();
    baseW = Math.max(960, Math.round(rect.width));
    baseH = Math.max(600, Math.round(rect.height));
  } else {
    const dim = RATIO_DIMENSIONS[ratio] || RATIO_DIMENSIONS["16:9"];
    baseW = dim.w;
    baseH = dim.h;
  }

  const outCanvas = document.createElement("canvas");
  outCanvas.width = Math.round(baseW * scale);
  outCanvas.height = Math.round(baseH * scale);
  const ctx = outCanvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  ctx.fillStyle = p.land;
  ctx.fillRect(0, 0, baseW, baseH);

  const padX = includeFrame ? 36 : 0;
  const headerH = includeFrame ? 80 : 0;
  const footerH = includeFrame ? 66 : 0;
  const mapX = padX;
  const mapY = headerH;
  const mapW = baseW - padX * 2;
  const mapH = baseH - headerH - footerH;

  const srcAspect = srcW / srcH;
  const dstAspect = mapW / mapH;
  let sx = 0, sy = 0, sw = srcW, sh = srcH;
  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstAspect;
    sy = (srcH - sh) / 2;
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, includeFrame ? 4 : 0);
  ctx.clip();
  ctx.drawImage(srcCanvas, sx, sy, sw, sh, mapX, mapY, mapW, mapH);
  ctx.restore();

  if (!includeFrame) return outCanvas;

  ctx.strokeStyle = theme === "dark" ? "#30302E" : "#DEDCD1";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(mapX + 0.5, mapY + 0.5, mapW - 1, mapH - 1, 4);
  ctx.stroke();

  const fgPrimary = theme === "dark" ? "#FAF9F5" : "#141413";
  const fgMuted = theme === "dark" ? "#9C9A92" : "#73726C";
  const hairline = theme === "dark" ? "#2A2927" : "#E8E6DC";

  // Official 红杉树 · 小红本 Logo in Poster Header
  const logoImg = getLogoImage(theme);
  let titleLeft = padX;
  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    const lh = 34;
    const lw = (logoImg.naturalWidth / logoImg.naturalHeight) * lh;
    ctx.drawImage(logoImg, padX, 22, lw, lh);
    // Subtle hairline separator
    ctx.strokeStyle = theme === "dark" ? "#3D3D3A" : "#C2C0B6";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX + lw + 12, 24);
    ctx.lineTo(padX + lw + 12, 54);
    ctx.stroke();
    titleLeft = padX + lw + 24;
  }

  ctx.fillStyle = fgPrimary;
  ctx.font = `600 18.5px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(title, titleLeft, 21);

  ctx.fillStyle = fgMuted;
  ctx.font = `400 10px "JetBrains Mono", monospace`;
  ctx.fillText(`${subtitle}  ·  ${stats.scopeLabel}`, titleLeft, 46);

  // Right-aligned live counts + enrollment scale
  ctx.textAlign = "right";
  ctx.fillStyle = p.storeColor;
  ctx.font = `600 14px "JetBrains Mono", monospace`;
  ctx.fillText(`${stats.stores} 家小红本分店`, baseW - padX, 21);
  ctx.fillStyle = fgMuted;
  ctx.font = `400 11px "Noto Sans SC", sans-serif`;
  const stuStr = stats.students ? ` · 约 ${formatStudents(stats.students)}` : "";
  ctx.fillText(`${stats.schools} 所大中小学${stuStr}`, baseW - padX, 42);

  // Footer
  const footTop = mapY + mapH + 14;
  ctx.strokeStyle = hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, footTop);
  ctx.lineTo(baseW - padX, footTop);
  ctx.stroke();

  const legendY = footTop + 24;
  let lx = padX;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  const drawLegendItem = (label, drawSym) => {
    drawSym(lx + 6, legendY);
    ctx.fillStyle = fgPrimary;
    ctx.font = `500 11px "Noto Sans SC", sans-serif`;
    ctx.fillText(label, lx + 17, legendY + 0.5);
    lx += ctx.measureText(label).width + 32;
  };

  drawLegendItem("小红本分店", (cx, cy) => {
    ctx.fillStyle = "#FAF9F5";
    ctx.strokeStyle = p.storeColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cx - 7, cy - 5, 14, 10, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.storeColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  });

  drawLegendItem("小学", (cx, cy) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = p.primaryColor;
    ctx.fill();
  });

  drawLegendItem("初中", (cx, cy) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = p.middleColor;
    ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
    ctx.restore();
  });

  drawLegendItem("高中", (cx, cy) => {
    ctx.fillStyle = p.highColor;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const px = cx + 4.8 * Math.cos(a);
      const py = cy + 4.8 * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  });

  if (showUnivLegend) {
    drawLegendItem("高校", (cx, cy) => {
      ctx.fillStyle = p.univColor;
      ctx.beginPath();
      ctx.roundRect(cx - 4.2, cy - 4.2, 8.4, 8.4, 2);
      ctx.fill();
    });
  }

  if (showCommLegend) {
    drawLegendItem("马鞍山社区", (cx, cy) => {
      ctx.strokeStyle = p.communityColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cx - 3.8, cy - 3.8, 7.6, 7.6, 1.5);
      ctx.stroke();
    });
  }

  if (showGapLegend) {
    drawLegendItem("空白学区", (cx, cy) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 4.4, 0, Math.PI * 2);
      ctx.strokeStyle = p.gapColor;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    });
  }

  // Scale bar + North Arrow + Colophon
  const dpr = window.devicePixelRatio || 1;
  const cssScaleRatio = mapW / (sw / dpr);
  const metersPerOutPx = computeMetersPerPixel(map) / Math.max(0.1, cssScaleRatio);
  const scaleMeters = niceScaleLengthMeters(metersPerOutPx * 85);
  const scaleBarPx = Math.max(36, Math.min(125, scaleMeters / metersPerOutPx));
  const scaleLabel = scaleMeters >= 1000 ? `${scaleMeters / 1000} km` : `${scaleMeters} m`;

  const compassX = baseW - padX - 14;
  drawNorthArrow(ctx, compassX, legendY + 2, 11, fgMuted, p.storeColor);

  const barRight = compassX - 26;
  const barLeft = barRight - scaleBarPx;
  ctx.strokeStyle = fgPrimary;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(barLeft, legendY + 2);
  ctx.lineTo(barLeft, legendY + 7);
  ctx.lineTo(barRight, legendY + 7);
  ctx.lineTo(barRight, legendY + 2);
  ctx.stroke();

  ctx.fillStyle = fgMuted;
  ctx.font = `500 10px "JetBrains Mono", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(scaleLabel, (barLeft + barRight) / 2, legendY + 4);

  const dateStr = new Date().toISOString().slice(0, 10);
  ctx.fillStyle = fgMuted;
  ctx.font = `400 10px "JetBrains Mono", monospace`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`红杉树·小红本 · WGS-84 · ${dateStr}`, barLeft - 18, legendY + 1);

  return outCanvas;
}
