/**
 * Lightweight, zero-dependency, high-DPI HTML5 Canvas charts for SocialSatisficing2023 GUI.
 * Works 100% offline with crisp typography, legends, smoothing, and auto-scaling.
 */

const CHART_PALETTE = [
  "#2563eb", // blue
  "#ea580c", // orange
  "#16a34a", // green
  "#9333ea", // purple
  "#e11d48", // rose
  "#0891b2", // cyan
  "#ca8a04", // yellow-amber
  "#4f46e5", // indigo
];

function getThemeColors() {
  const dark = document.body.getAttribute("data-theme") === "dark";
  return {
    bg: dark ? "#131c2e" : "#ffffff",
    grid: dark ? "rgba(148,163,184,0.14)" : "rgba(15,23,42,0.09)",
    axis: dark ? "#475569" : "#94a3b8",
    text: dark ? "#cbd5e1" : "#334155",
    muted: dark ? "#94a3b8" : "#64748b",
  };
}

function movingAverage(arr, win) {
  if (!arr || arr.length === 0) return [];
  if (win <= 1) return arr;
  const out = new Array(arr.length);
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (v !== null && v !== undefined) {
      sum += v;
      cnt += 1;
    }
    if (i >= win) {
      const old = arr[i - win];
      if (old !== null && old !== undefined) {
        sum -= old;
        cnt -= 1;
      }
    }
    out[i] = cnt > 0 ? sum / cnt : null;
  }
  return out;
}

function setupHiDPI(canvas) {
  if (!canvas.dataset.aspect) {
    canvas.dataset.aspect = String((canvas.height || 250) / (canvas.width || 560));
  }
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10) {
    return null; // Hidden tab — skip drawing until visible
  }
  const dpr = window.devicePixelRatio || 1;
  const aspect = Number(canvas.dataset.aspect) || (250 / 560);
  const cssW = Math.round(rect.width);
  const cssH = Math.max(180, Math.round(cssW * aspect));
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: cssW, h: cssH };
}

function drawLineChart(canvas, seriesList, options = {}) {
  const setup = setupHiDPI(canvas);
  if (!setup) return;
  const { ctx, w, h } = setup;
  const tc = getThemeColors();
  const pad = { top: 28, right: 16, bottom: 32, left: 46 };
  const plotW = Math.max(10, w - pad.left - pad.right);
  const plotH = Math.max(10, h - pad.top - pad.bottom);

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = tc.bg;
  ctx.fillRect(0, 0, w, h);

  // Determine x and y ranges
  let maxLen = 0;
  let yMin = options.yMin !== undefined ? options.yMin : Infinity;
  let yMax = options.yMax !== undefined ? options.yMax : -Infinity;

  for (const s of seriesList) {
    if (!s.data) continue;
    maxLen = Math.max(maxLen, s.data.length);
    for (const v of s.data) {
      if (v === null || v === undefined || Number.isNaN(v)) continue;
      if (options.yMin === undefined && v < yMin) yMin = v;
      if (options.yMax === undefined && v > yMax) yMax = v;
    }
  }

  if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) {
    yMin = 0;
    yMax = 8.5;
  }
  if (yMax === yMin) {
    yMax = yMin + 1;
  }
  if (options.yMax === undefined) {
    yMax = yMax * 1.06;
  }

  // Grid lines (Y)
  const yTicks = 5;
  ctx.font = "11px Consolas, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= yTicks; i++) {
    const frac = i / yTicks;
    const yVal = yMin + frac * (yMax - yMin);
    const yPos = pad.top + plotH - frac * plotH;
    ctx.strokeStyle = tc.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, yPos);
    ctx.lineTo(pad.left + plotW, yPos);
    ctx.stroke();

    ctx.fillStyle = tc.muted;
    ctx.fillText(yVal >= 100 ? Math.round(yVal) : yVal.toFixed(1), pad.left - 6, yPos);
  }

  // X ticks
  const xMax = Math.max(1, maxLen);
  const xTicks = 5;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let i = 0; i <= xTicks; i++) {
    const frac = i / xTicks;
    const xVal = Math.round(1 + frac * (xMax - 1));
    const xPos = pad.left + frac * plotW;
    ctx.strokeStyle = tc.grid;
    ctx.beginPath();
    ctx.moveTo(xPos, pad.top);
    ctx.lineTo(xPos, pad.top + plotH);
    ctx.stroke();

    ctx.fillStyle = tc.muted;
    ctx.fillText(maxLen === 0 ? i : xVal, xPos, pad.top + plotH + 6);
  }

  // Axes
  ctx.strokeStyle = tc.axis;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top);
  ctx.lineTo(pad.left, pad.top + plotH);
  ctx.lineTo(pad.left + plotW, pad.top + plotH);
  ctx.stroke();

  // Axis labels
  ctx.fillStyle = tc.muted;
  ctx.font = "11px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(options.xLabel || "Episode", pad.left + plotW / 2, h - 10);

  if (maxLen === 0) {
    ctx.fillStyle = tc.muted;
    ctx.font = "12.5px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(options.emptyText || "Belum ada data episode. Jalankan simulasi untuk melihat grafik.", pad.left + plotW / 2, pad.top + plotH / 2);
  } else {
    // Reference horizontal line if provided (e.g. Global Optimum = 8)
    if (options.refLine !== undefined) {
      const yPos = pad.top + plotH - ((options.refLine - yMin) / (yMax - yMin)) * plotH;
      if (yPos >= pad.top && yPos <= pad.top + plotH) {
        ctx.save();
        ctx.strokeStyle = "rgba(22, 163, 74, 0.45)";
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pad.left, yPos);
        ctx.lineTo(pad.left + plotW, yPos);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Plot series
    for (const s of seriesList) {
      if (!s.data || s.data.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width || 1.8;
      ctx.globalAlpha = s.alpha !== undefined ? s.alpha : 1;
      if (s.dashed) ctx.setLineDash([6, 4]);
      ctx.beginPath();

      const len = s.data.length;
      const denom = Math.max(1, maxLen - 1);
      let started = false;
      for (let i = 0; i < len; i++) {
        const v = s.data[i];
        if (v === null || v === undefined || Number.isNaN(v)) {
          started = false;
          continue;
        }
        const x = pad.left + (maxLen === 1 ? plotW / 2 : (i / denom) * plotW);
        const y = pad.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
        const yc = Math.max(pad.top, Math.min(pad.top + plotH, y));
        if (!started) {
          ctx.moveTo(x, yc);
          started = true;
        } else {
          ctx.lineTo(x, yc);
        }
      }
      ctx.stroke();

      // Single point dot if only 1 episode
      if (len === 1 && s.data[0] !== null && s.data[0] !== undefined) {
        const x = pad.left + plotW / 2;
        const y = pad.top + plotH - ((s.data[0] - yMin) / (yMax - yMin)) * plotH;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Legend top-left
  ctx.font = "11px Segoe UI, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let lx = pad.left + 4;
  const ly = 12;
  for (const s of seriesList) {
    if (!s.label) continue;
    const textW = ctx.measureText(s.label).width;
    if (lx + textW + 24 > w - 8) break;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width || 2;
    ctx.save();
    if (s.dashed) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + 14, ly);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = tc.text;
    ctx.fillText(s.label, lx + 18, ly);
    lx += textW + 28;
  }
}

function drawGoalBarChart(canvas, goalCounts, recentGoals) {
  const setup = setupHiDPI(canvas);
  if (!setup) return;
  const { ctx, w, h } = setup;
  const tc = getThemeColors();
  const pad = { top: 28, right: 16, bottom: 32, left: 42 };
  const plotW = Math.max(10, w - pad.left - pad.right);
  const plotH = Math.max(10, h - pad.top - pad.bottom);

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = tc.bg;
  ctx.fillRect(0, 0, w, h);

  const recentMap = {};
  for (let g = 1; g <= 8; g++) recentMap[g] = 0;
  for (const g of (recentGoals || [])) {
    if (recentMap[g] !== undefined) recentMap[g]++;
  }

  const totalVals = [];
  const recentVals = [];
  let maxVal = 1;
  for (let g = 1; g <= 8; g++) {
    const tv = Number((goalCounts && goalCounts[String(g)]) || 0);
    const rv = recentMap[g];
    totalVals.push(tv);
    recentVals.push(rv);
    maxVal = Math.max(maxVal, tv, rv);
  }

  // Y Grid
  ctx.font = "11px Consolas, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const yPos = pad.top + plotH - frac * plotH;
    ctx.strokeStyle = tc.grid;
    ctx.beginPath();
    ctx.moveTo(pad.left, yPos);
    ctx.lineTo(pad.left + plotW, yPos);
    ctx.stroke();
    ctx.fillStyle = tc.muted;
    ctx.fillText(Math.round(frac * maxVal), pad.left - 6, yPos);
  }

  // Axes
  ctx.strokeStyle = tc.axis;
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top);
  ctx.lineTo(pad.left, pad.top + plotH);
  ctx.lineTo(pad.left + plotW, pad.top + plotH);
  ctx.stroke();

  const groupW = plotW / 8;
  const barW = Math.max(6, groupW * 0.32);

  for (let i = 0; i < 8; i++) {
    const g = i + 1;
    const cx = pad.left + i * groupW + groupW / 2;

    const hTot = (totalVals[i] / maxVal) * plotH;
    const hRec = (recentVals[i] / maxVal) * plotH;

    // Total bar
    ctx.fillStyle = g === 8 ? "#16a34a" : "#3b82f6";
    ctx.fillRect(cx - barW - 1, pad.top + plotH - hTot, barW, hTot);

    // Recent bar
    ctx.fillStyle = g === 8 ? "#86efac" : "#f59e0b";
    ctx.fillRect(cx + 1, pad.top + plotH - hRec, barW, hRec);

    // Count label above total bar
    if (totalVals[i] > 0) {
      ctx.fillStyle = tc.text;
      ctx.font = "10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(totalVals[i], cx - barW / 2 - 1, pad.top + plotH - hTot - 2);
    }

    // X label
    ctx.fillStyle = g === 8 ? "#16a34a" : tc.text;
    ctx.font = g === 8 ? "bold 11.5px Segoe UI, sans-serif" : "11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(g === 8 ? "R=8★" : `R=${g}`, cx, pad.top + plotH + 6);
  }

  // Legend
  ctx.font = "11px Segoe UI, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#3b82f6";
  ctx.fillRect(pad.left + 4, 8, 10, 10);
  ctx.fillStyle = tc.text;
  ctx.fillText("Total Kumulatif (Hijau = R=8 Optimum)", pad.left + 18, 13);

  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(pad.left + 235, 8, 10, 10);
  ctx.fillStyle = tc.text;
  ctx.fillText("200 Terakhir", pad.left + 249, 13);
}
