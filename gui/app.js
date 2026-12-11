/**
 * Main frontend controller for SocialSatisficing2023 Interactive Web GUI.
 * Manages API communication, 9x9 SuboptimaWorld canvas rendering, playback loop,
 * agent/cell inspection, live formula updates, and charts.
 */

const AGENT_COLORS = [
  "#2563eb", // A0 blue
  "#ea580c", // A1 orange
  "#16a34a", // A2 green
  "#9333ea", // A3 purple
  "#e11d48", // A4 rose
  "#0891b2", // A5 cyan
  "#ca8a04", // A6 amber
  "#4f46e5", // A7 indigo
  "#059669", // A8 emerald
  "#db2777", // A9 pink
  "#0284c7", // A10 sky
  "#65a30d", // A11 lime
  "#d97706", // A12 yellow-orange
  "#7c3aed", // A13 violet
  "#dc2626", // A14 red
  "#0d9488", // A15 teal
];

const ARROWS = ["↑", "↓", "←", "→"];
const DIR_NAMES = ["UP", "DOWN", "LEFT", "RIGHT"];

const ALGO_DEFAULTS = {
  social_satisficing: { n_agent: 4, lr: 0.1, dr: 0.9, aleph: 0.0, tau_alpha: 0.1, tau_gamma: 0.9, eg_gamma: 0.9, tg: 600, max_episodes: 1000 },
  grc:                { n_agent: 1, lr: 0.1, dr: 0.9, aleph: 6.5, tau_alpha: 0.1, tau_gamma: 0.9, eg_gamma: 0.9, tg: 600, max_episodes: 1000 },
  rs_share:           { n_agent: 4, lr: 0.1, dr: 0.9, aleph: 0.0, tau_alpha: 0.1, tau_gamma: 0.9, eg_gamma: 0.9, tg: 600, max_episodes: 1000 },
  q_share:            { n_agent: 4, lr: 0.1, dr: 0.9, aleph: 0.0, tau_alpha: 0.1, tau_gamma: 0.9, eg_gamma: 0.9, tg: 600, max_episodes: 1000 },
};

const appState = {
  data: null,
  inspectAgent: 0,
  inspectCell: null,
  followAgent: true,
  viewMode: "multi", // "multi" (1 grid per agent) | "single" (combined)
  playing: false,
  busy: false,
  timer: null,
};

// DOM Elements
const el = {
  algoSelect: document.getElementById("algo-select"),
  topAgentGroup: document.getElementById("top-agent-group"),
  topNAgent: document.getElementById("top-n-agent"),
  btnAgentMinus: document.getElementById("btn-agent-minus"),
  btnAgentPlus: document.getElementById("btn-agent-plus"),
  btnPlay: document.getElementById("btn-play"),
  btnStep: document.getElementById("btn-step"),
  btnEpi1: document.getElementById("btn-epi1"),
  btnEpi10: document.getElementById("btn-epi10"),
  btnEpi50: document.getElementById("btn-epi50"),
  btnEpi100: document.getElementById("btn-epi100"),
  btnReset: document.getElementById("btn-reset"),
  speedSelect: document.getElementById("speed-select"),
  btnToggleParams: document.getElementById("btn-toggle-params"),
  btnTheme: document.getElementById("btn-theme"),
  paramsPanel: document.getElementById("params-panel"),
  btnApplyParams: document.getElementById("btn-apply-params"),
  grcPresets: document.getElementById("grc-presets"),

  pNAgent: document.getElementById("p-n-agent"),
  pLr: document.getElementById("p-lr"),
  pDr: document.getElementById("p-dr"),
  pAleph: document.getElementById("p-aleph"),
  pTauAlpha: document.getElementById("p-tau-alpha"),
  pTauGamma: document.getElementById("p-tau-gamma"),
  pEgGamma: document.getElementById("p-eg-gamma"),
  pTg: document.getElementById("p-tg"),
  pMaxEpi: document.getElementById("p-max-epi"),
  pSeed: document.getElementById("p-seed"),

  stEpisode: document.getElementById("st-episode"),
  stTick: document.getElementById("st-tick"),
  stMeanR: document.getElementById("st-mean-r"),
  stMaxR: document.getElementById("st-max-r"),
  stRg: document.getElementById("st-rg"),
  stEps: document.getElementById("st-eps"),
  stEvent: document.getElementById("st-event"),
  pillRg: document.getElementById("pill-rg"),
  pillEps: document.getElementById("pill-eps"),

  overlaySelect: document.getElementById("overlay-select"),
  policyModeSelect: document.getElementById("policy-mode-select"),
  viewModeToggle: document.getElementById("view-mode-toggle"),
  multiGridWrap: document.getElementById("multi-grid-wrap"),
  singleGridWrap: document.getElementById("single-grid-wrap"),
  chkTrails: document.getElementById("chk-trails"),
  chkFollow: document.getElementById("chk-follow"),
  agentTabs: document.getElementById("agent-tabs"),
  gridCanvas: document.getElementById("grid-canvas"),
  agentsList: document.getElementById("agents-list"),
  cellTitle: document.getElementById("cell-inspector-title"),
  cellSub: document.getElementById("cell-inspector-sub"),
  cellBody: document.getElementById("cell-inspector-body"),

  formulaContainer: document.getElementById("formula-container"),
  formulaSubtitle: document.getElementById("formula-subtitle"),
  formulaAgentBadge: document.getElementById("formula-agent-badge"),

  maSelect: document.getElementById("ma-select"),
  chkShowAgents: document.getElementById("chk-show-agents"),
  btnSaveCompare: document.getElementById("btn-save-compare"),
  chartReward: document.getElementById("chart-reward"),
  chartEg: document.getElementById("chart-eg"),
  chartSecondTitle: document.getElementById("chart-second-title"),
  chartSecondNote: document.getElementById("chart-second-note"),
  chartSteps: document.getElementById("chart-steps"),
  chartGoals: document.getElementById("chart-goals"),

  cmpAlgo: document.getElementById("cmp-algo"),
  cmpNAgent: document.getElementById("cmp-n-agent"),
  cmpAleph: document.getElementById("cmp-aleph"),
  cmpTg: document.getElementById("cmp-tg"),
  cmpSims: document.getElementById("cmp-sims"),
  cmpEpis: document.getElementById("cmp-epis"),
  btnRunBatch: document.getElementById("btn-run-batch"),
  btnClearCompare: document.getElementById("btn-clear-compare"),
  compareStatus: document.getElementById("compare-status"),
  chartCmpMean: document.getElementById("chart-cmp-mean"),
  chartCmpMax: document.getElementById("chart-cmp-max"),
  compareList: document.getElementById("compare-list"),
};

// =========================================================================
// API HELPERS
// =========================================================================
async function apiGet(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function apiPost(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {}),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function getEffectiveInspectCell() {
  return appState.followAgent ? null : appState.inspectCell;
}

function readParamsFromUI() {
  return {
    n_agent: Number(el.pNAgent.value),
    lr: Number(el.pLr.value),
    dr: Number(el.pDr.value),
    aleph: Number(el.pAleph.value),
    tau_alpha: Number(el.pTauAlpha.value),
    tau_gamma: Number(el.pTauGamma.value),
    eg_gamma: Number(el.pEgGamma.value),
    tg: Number(el.pTg.value),
    max_episodes: Number(el.pMaxEpi.value),
  };
}

function writeParamsToUI(algo, params) {
  const p = params || ALGO_DEFAULTS[algo];
  const nVal = algo === "grc" ? 1 : p.n_agent;
  el.pNAgent.value = nVal;
  el.topNAgent.value = nVal;
  el.pLr.value = p.lr;
  el.pDr.value = p.dr;
  el.pAleph.value = p.aleph;
  el.pTauAlpha.value = p.tau_alpha;
  el.pTauGamma.value = p.tau_gamma;
  el.pEgGamma.value = p.eg_gamma;
  el.pTg.value = p.tg;
  el.pMaxEpi.value = p.max_episodes;

  const isSingle = algo === "grc";
  el.topAgentGroup.classList.toggle("dimmed", isSingle);
  el.topNAgent.disabled = isSingle;
  el.btnAgentMinus.disabled = isSingle;
  el.btnAgentPlus.disabled = isSingle;

  document.querySelectorAll(".param-item[data-algos]").forEach((node) => {
    const allowed = node.getAttribute("data-algos").split(",");
    const active = allowed.includes(algo);
    node.classList.toggle("dimmed", !active);
    const inp = node.querySelector("input");
    if (inp) inp.disabled = !active;
  });
  el.grcPresets.classList.toggle("hidden", algo !== "grc");
}

// =========================================================================
// SIMULATION ACTIONS
// =========================================================================
function stopPlayback() {
  appState.playing = false;
  if (appState.timer) {
    clearTimeout(appState.timer);
    appState.timer = null;
  }
  el.btnPlay.textContent = "▶ Play";
}

function togglePlayback() {
  if (appState.playing) {
    stopPlayback();
    return;
  }
  appState.playing = true;
  el.btnPlay.textContent = "⏸ Pause";
  scheduleNextTick();
}

function scheduleNextTick() {
  if (!appState.playing) return;
  const speed = el.speedSelect.value;
  const delayMap = {
    step_slow: 500,
    step_med: 160,
    step_fast: 40,
    epi_1: 70,
    epi_5: 55,
    epi_20: 45,
  };
  const delay = delayMap[speed] || 150;

  appState.timer = setTimeout(async () => {
    if (!appState.playing) return;
    try {
      if (speed.startsWith("step_")) {
        await doStep(1);
      } else if (speed === "epi_1") {
        await doEpisodes(1);
      } else if (speed === "epi_5") {
        await doEpisodes(5);
      } else if (speed === "epi_20") {
        await doEpisodes(20);
      }
      if (appState.data && appState.data.completed_episodes >= appState.data.params.max_episodes) {
        stopPlayback();
        return;
      }
      scheduleNextTick();
    } catch (err) {
      console.error(err);
      stopPlayback();
    }
  }, delay);
}

async function refreshState() {
  const cell = getEffectiveInspectCell();
  const url = `/api/state?inspect_agent=${appState.inspectAgent}&inspect_cell=${cell === null ? "" : cell}`;
  const data = await apiGet(url);
  applyState(data);
}

async function doReset(useAlgoDefaults = false) {
  stopPlayback();
  const algo = el.algoSelect.value;
  if (useAlgoDefaults) {
    writeParamsToUI(algo, ALGO_DEFAULTS[algo]);
  }
  const params = readParamsFromUI();
  const seed = el.pSeed.value.trim() || null;
  appState.inspectAgent = 0;
  appState.inspectCell = null;
  const data = await apiPost("/api/reset", {
    algorithm: algo,
    params,
    seed,
    keep_comparisons: true,
  });
  applyState(data);
}

async function doStep(steps = 1) {
  if (appState.busy) return;
  appState.busy = true;
  try {
    const data = await apiPost("/api/step", {
      steps,
      inspect_agent: appState.inspectAgent,
      inspect_cell: getEffectiveInspectCell(),
    });
    applyState(data);
  } finally {
    appState.busy = false;
  }
}

async function doEpisodes(count = 1) {
  if (appState.busy) return;
  appState.busy = true;
  try {
    const data = await apiPost("/api/episode", {
      count,
      inspect_agent: appState.inspectAgent,
      inspect_cell: getEffectiveInspectCell(),
    });
    applyState(data);
  } finally {
    appState.busy = false;
  }
}

// =========================================================================
// RENDER PIPELINE
// =========================================================================
function applyState(data) {
  appState.data = data;
  if (appState.inspectAgent >= data.agents.length) {
    appState.inspectAgent = 0;
  }
  el.topNAgent.value = data.agents.length;
  el.pNAgent.value = data.agents.length;
  renderStatusRibbon(data);
  renderAgentTabsAndCards(data);
  renderGridCanvas(data);
  renderCellInspector(data);
  renderFormulaPanel(data, el.formulaContainer, el.formulaSubtitle, el.formulaAgentBadge);
  renderCharts(data);
  renderComparisonTab(data);
}

function renderStatusRibbon(data) {
  el.stEpisode.textContent = `${data.completed_episodes} / ${data.params.max_episodes}`;
  el.stTick.textContent = data.tick_in_episode;

  const h = data.history;
  if (h.mean_reward.length > 0) {
    el.stMeanR.textContent = Number(h.mean_reward[h.mean_reward.length - 1]).toFixed(2);
    el.stMaxR.textContent = Number(h.max_reward[h.max_reward.length - 1]).toFixed(2);
  } else {
    el.stMeanR.textContent = "—";
    el.stMaxR.textContent = "—";
  }

  const isGRC = data.algorithm === "social_satisficing" || data.algorithm === "grc";
  el.pillRg.classList.toggle("hidden", !isGRC);
  el.pillEps.classList.toggle("hidden", data.algorithm !== "q_share");

  if (isGRC && data.agents[0]) {
    el.stRg.textContent = Number(data.agents[0].RG).toFixed(4);
  }
  if (data.algorithm === "q_share" && data.agents[0]) {
    el.stEps.textContent = Number(data.agents[0].eps).toFixed(4);
  }

  const evMap = {
    initialized: "Siap dijalankan",
    step: `Episode ${data.current_episode} berjalan`,
    episode_finished: `Episode ${data.completed_episodes} selesai + Sharing!`,
    max_episodes_reached: "Batas max episode tercapai",
  };
  el.stEvent.textContent = evMap[data.last_event] || data.last_event;
}

function renderAgentTabsAndCards(data) {
  // Tabs
  el.agentTabs.innerHTML = data.agents.map((ag) => {
    const color = AGENT_COLORS[ag.id % AGENT_COLORS.length];
    const active = ag.id === appState.inspectAgent ? "active" : "";
    return `
      <button class="agent-tab-btn ${active}" data-agent="${ag.id}">
        <span class="agent-dot" style="background:${color}"></span> A${ag.id}
      </button>`;
  }).join("");

  el.agentTabs.querySelectorAll("button").forEach((b) => {
    b.addEventListener("click", () => {
      appState.inspectAgent = Number(b.getAttribute("data-agent"));
      refreshState();
    });
  });

  // Cards
  const isGRC = data.algorithm === "social_satisficing" || data.algorithm === "grc";
  el.agentsList.innerHTML = data.agents.map((ag) => {
    const color = AGENT_COLORS[ag.id % AGENT_COLORS.length];
    const sel = ag.id === appState.inspectAgent ? "selected" : "";
    const statusBadge = ag.done
      ? `<span class="badge-sm badge-done">Goal R=${ag.reward}</span>`
      : `<span class="badge-sm badge-run">Step ${ag.steps}</span>`;

    const grcRows = isGRC
      ? `
        <div>E_G: <b>${Number(ag.EG).toFixed(3)}</b></div>
        <div>R_G: <b>${Number(ag.RG).toFixed(3)}</b></div>
        <div>D_G: <b>${Number(ag.DG).toFixed(3)}</b></div>
        <div><span class="badge-sm ${ag.satisficed ? "badge-sat" : "badge-exp"}">${ag.satisficed ? "Satisficed" : "Explore"}</span></div>
      `
      : `
        <div>Pos: (${ag.rc[0]},${ag.rc[1]})</div>
        <div>State: s=${ag.state}</div>
      `;

    return `
      <div class="agent-card ${sel}" data-agent="${ag.id}">
        <div class="agent-card-top">
          <span class="agent-name"><span class="agent-dot" style="background:${color}"></span> Agent ${ag.id}</span>
          ${statusBadge}
        </div>
        <div class="agent-metrics">
          ${isGRC ? `<div>Pos: (${ag.rc[0]},${ag.rc[1]})</div><div>Steps: ${ag.steps}</div>` : ""}
          ${grcRows}
        </div>
      </div>`;
  }).join("");

  el.agentsList.querySelectorAll(".agent-card").forEach((card) => {
    card.addEventListener("click", () => {
      appState.inspectAgent = Number(card.getAttribute("data-agent"));
      refreshState();
    });
  });
}

// =========================================================================
// GRID 9x9 CANVAS RENDERER (MULTI-GRID PER AGENT + COMBINED MODE)
// =========================================================================
function decodeMaskArrows(mask) {
  if (!mask || mask === 15) return { text: "", isUnique: false, count: mask === 15 ? 4 : 0 };
  let out = "";
  let count = 0;
  for (let a = 0; a < 4; a++) {
    if (mask & (1 << a)) {
      out += ARROWS[a];
      count++;
    }
  }
  return { text: out, isUnique: count === 1, count };
}

function drawWorldOnCanvas(canvas, data, opts = {}) {
  const agentId = opts.agentId !== undefined ? opts.agentId : null; // null = combined all agents
  const compact = Boolean(opts.compact);
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const cssSize = rect.width > 10 ? Math.round(rect.width) : (compact ? 260 : 520);
  const target = Math.round(cssSize * dpr);
  if (canvas.width !== target || canvas.height !== target) {
    canvas.width = target;
    canvas.height = target;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const dark = document.body.getAttribute("data-theme") === "dark";
  const N = 9;
  const cell = cssSize / N;
  const overlay = el.overlaySelect.value;
  const policyMode = el.policyModeSelect.value; // "rs" | "q" | "none"
  const showTrails = el.chkTrails.checked;

  ctx.clearRect(0, 0, cssSize, cssSize);
  ctx.fillStyle = dark ? "#0f172a" : "#ffffff";
  ctx.fillRect(0, 0, cssSize, cssSize);

  const gridOwnerIdx = agentId !== null ? agentId : appState.inspectAgent;
  const ownerAgent = data.agents[gridOwnerIdx] || data.agents[0];
  const g = ownerAgent.grids || data.grids;
  const qGrid = g.q_max;
  const tGrid = g.tau_sum;
  const pMaskGrid = policyMode === "rs" ? g.policy_rs_mask : g.policy_q_mask;

  let maxHeat = 0.0001;
  if (overlay === "q_max") {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) maxHeat = Math.max(maxHeat, qGrid[r][c]);
  } else if (overlay === "tau_sum") {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) maxHeat = Math.max(maxHeat, tGrid[r][c]);
  }

  // 1. Draw cells, heatmap, goals, & direction arrows
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const x = c * cell;
      const y = r * cell;
      const rew = data.world[r][c];

      if (overlay === "q_max" && qGrid[r][c] > 0) {
        const intensity = Math.min(1, qGrid[r][c] / Math.max(1, maxHeat));
        ctx.fillStyle = dark
          ? `rgba(59, 130, 246, ${0.12 + intensity * 0.55})`
          : `rgba(37, 99, 235, ${0.07 + intensity * 0.44})`;
        ctx.fillRect(x, y, cell, cell);
      } else if (overlay === "tau_sum" && tGrid[r][c] > 0) {
        const intensity = Math.min(1, Math.log1p(tGrid[r][c]) / Math.log1p(Math.max(1, maxHeat)));
        ctx.fillStyle = dark
          ? `rgba(20, 184, 166, ${0.12 + intensity * 0.55})`
          : `rgba(15, 118, 110, ${0.07 + intensity * 0.44})`;
        ctx.fillRect(x, y, cell, cell);
      }

      if (r === data.start_rc[0] && c === data.start_rc[1]) {
        ctx.fillStyle = dark ? "rgba(59,130,246,0.22)" : "rgba(59,130,246,0.12)";
        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      }

      if (rew > 0) {
        const isOpt = rew >= 8;
        ctx.fillStyle = isOpt
          ? (dark ? "rgba(22,163,74,0.34)" : "rgba(22,163,74,0.22)")
          : (dark ? "rgba(245,158,11,0.28)" : "rgba(245,158,11,0.20)");
        ctx.fillRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
        ctx.strokeStyle = isOpt ? "#16a34a" : "#d97706";
        ctx.lineWidth = isOpt ? 2 : 1.2;
        ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);

        ctx.fillStyle = isOpt ? (dark ? "#86efac" : "#15803d") : (dark ? "#fcd34d" : "#b45309");
        ctx.font = `800 ${Math.max(9, Math.round(cell * (compact ? 0.38 : 0.34)))}px Segoe UI, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(isOpt ? `★${rew}` : `${compact ? rew : "R=" + rew}`, x + cell / 2, y + cell / 2);
      } else {
        if (policyMode !== "none" && pMaskGrid) {
          const decoded = decodeMaskArrows(pMaskGrid[r][c]);
          if (decoded.text) {
            ctx.fillStyle = decoded.isUnique
              ? (dark ? "rgba(241,245,249,0.85)" : "rgba(15,23,42,0.78)")
              : (dark ? "rgba(148,163,184,0.52)" : "rgba(71,85,105,0.45)");
            const scale = decoded.isUnique ? 0.40 : (decoded.count === 2 ? 0.28 : 0.23);
            ctx.font = `${decoded.isUnique ? "800" : "600"} ${Math.max(8, Math.round(cell * scale))}px Segoe UI, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(decoded.text, x + cell / 2, y + cell / 2 - (compact ? 0 : 2));
          }
        }

        if (!compact) {
          if (overlay === "q_max" && qGrid[r][c] > 0) {
            ctx.fillStyle = dark ? "#cbd5e1" : "#1e3a8a";
            ctx.font = `600 ${Math.max(8, Math.round(cell * 0.17))}px Consolas, monospace`;
            ctx.textAlign = "right";
            ctx.textBaseline = "bottom";
            ctx.fillText(qGrid[r][c].toFixed(1), x + cell - 3, y + cell - 2);
          } else if (overlay === "tau_sum" && tGrid[r][c] > 0) {
            ctx.fillStyle = dark ? "#99f6e4" : "#115e59";
            ctx.font = `600 ${Math.max(8, Math.round(cell * 0.17))}px Consolas, monospace`;
            ctx.textAlign = "right";
            ctx.textBaseline = "bottom";
            ctx.fillText(tGrid[r][c].toFixed(0), x + cell - 3, y + cell - 2);
          }
        }

        if (r === data.start_rc[0] && c === data.start_rc[1] && !compact) {
          ctx.fillStyle = dark ? "#93c5fd" : "#1d4ed8";
          ctx.font = `700 ${Math.max(8, Math.round(cell * 0.17))}px Segoe UI, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillText("START", x + cell / 2, y + cell - 3);
        }
      }

      ctx.strokeStyle = dark ? "#25344f" : "#d8e0ec";
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, cell, cell);

      if (!compact) {
        ctx.fillStyle = dark ? "rgba(148,163,184,0.35)" : "rgba(100,116,139,0.4)";
        ctx.font = `${Math.max(7.5, Math.round(cell * 0.15))}px Consolas, monospace`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(`${r},${c}`, x + 3, y + 2);
      }
    }
  }

  // 2. Highlight inspected cell on matching grid
  if (data.cell_detail && (agentId === null || agentId === appState.inspectAgent)) {
    const [ir, ic] = data.cell_detail.rc;
    ctx.save();
    ctx.strokeStyle = "#ec4899";
    ctx.lineWidth = compact ? 2.2 : 3;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(ic * cell + 1.5, ir * cell + 1.5, cell - 3, cell - 3);
    ctx.restore();
  }

  const agentsToDraw = agentId !== null ? [ownerAgent] : data.agents;

  // 3. Draw agent trails
  if (showTrails) {
    agentsToDraw.forEach((ag) => {
      if (!ag.trail || ag.trail.length < 2) return;
      const color = AGENT_COLORS[ag.id % AGENT_COLORS.length];
      const isFocused = agentId !== null || ag.id === appState.inspectAgent;
      const offset = agentId !== null ? 0 : ((ag.id - (data.agents.length - 1) / 2) * 3.2);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = isFocused ? 0.85 : 0.35;
      ctx.lineWidth = compact ? 2.0 : (isFocused ? 2.6 : 1.5);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ag.trail.forEach(([tr, tc], idx) => {
        const px = tc * cell + cell / 2 + offset;
        const py = tr * cell + cell / 2 + offset;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    });
  }

  // 4. Draw agent tokens
  const cellGroups = {};
  agentsToDraw.forEach((ag) => {
    const key = `${ag.rc[0]}_${ag.rc[1]}`;
    if (!cellGroups[key]) cellGroups[key] = [];
    cellGroups[key].push(ag);
  });

  Object.values(cellGroups).forEach((group) => {
    const count = group.length;
    group.forEach((ag, gIdx) => {
      const [ar, ac] = ag.rc;
      const cx = ac * cell + cell / 2;
      const cy = ar * cell + cell / 2;
      let ox = 0;
      let oy = 0;
      if (count > 1) {
        const angle = (gIdx / count) * Math.PI * 2 - Math.PI / 2;
        const rad = cell * 0.24;
        ox = Math.cos(angle) * rad;
        oy = Math.sin(angle) * rad;
      }
      const rToken = compact
        ? cell * 0.27
        : (count > 2 ? cell * 0.17 : cell * 0.21);
      const color = AGENT_COLORS[ag.id % AGENT_COLORS.length];
      const isFocused = ag.id === appState.inspectAgent;

      ctx.save();
      if (isFocused && agentId === null) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, rToken + 3.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, rToken, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = `800 ${Math.max(8, Math.round(rToken * 1.05))}px Segoe UI, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(ag.id), cx + ox, cy + oy + 0.5);
      ctx.restore();
    });
  });
}

function renderGridCanvas(data) {
  const isMulti = appState.viewMode === "multi";
  el.multiGridWrap.classList.toggle("hidden", !isMulti);
  el.singleGridWrap.classList.toggle("hidden", isMulti);

  if (!isMulti) {
    drawWorldOnCanvas(el.gridCanvas, data, { agentId: null, compact: false });
    return;
  }

  // Multi-Grid mode: 1 dedicated 9x9 GridWorld per agent
  const n = data.agents.length;
  el.multiGridWrap.classList.toggle("single-col", n === 1);
  el.multiGridWrap.classList.toggle("many-cols", n > 4);

  // Rebuild DOM slots only when number of agents changes
  if (el.multiGridWrap.children.length !== n) {
    el.multiGridWrap.innerHTML = data.agents.map((ag) => `
      <div class="mini-grid-card" data-agent="${ag.id}">
        <div class="mini-grid-head" data-agent="${ag.id}">
          <span class="mini-grid-title">
            <span class="agent-dot" style="background:${AGENT_COLORS[ag.id % AGENT_COLORS.length]}"></span>
            Agent ${ag.id}
          </span>
          <span class="mini-grid-badges" data-badges="${ag.id}"></span>
        </div>
        <div class="mini-grid-sub" data-sub="${ag.id}"></div>
        <canvas class="mini-grid-canvas" data-canvas="${ag.id}" width="320" height="320"></canvas>
      </div>
    `).join("");

    el.multiGridWrap.querySelectorAll(".mini-grid-head").forEach((head) => {
      head.addEventListener("click", () => {
        appState.inspectAgent = Number(head.getAttribute("data-agent"));
        refreshState();
      });
    });

    el.multiGridWrap.querySelectorAll(".mini-grid-canvas").forEach((cvs) => {
      cvs.addEventListener("click", (ev) => {
        const agId = Number(cvs.getAttribute("data-canvas"));
        const rect = cvs.getBoundingClientRect();
        const col = Math.min(8, Math.max(0, Math.floor(((ev.clientX - rect.left) / rect.width) * 9)));
        const row = Math.min(8, Math.max(0, Math.floor(((ev.clientY - rect.top) / rect.height) * 9)));
        appState.inspectAgent = agId;
        appState.followAgent = false;
        el.chkFollow.checked = false;
        appState.inspectCell = row * 9 + col;
        refreshState();
      });
    });
  }

  const isGRC = data.algorithm === "social_satisficing" || data.algorithm === "grc";
  data.agents.forEach((ag) => {
    const card = el.multiGridWrap.querySelector(`.mini-grid-card[data-agent="${ag.id}"]`);
    if (!card) return;
    card.classList.toggle("focused", ag.id === appState.inspectAgent);

    const badgesEl = card.querySelector(`[data-badges="${ag.id}"]`);
    const subEl = card.querySelector(`[data-sub="${ag.id}"]`);
    const cvs = card.querySelector(`[data-canvas="${ag.id}"]`);

    const statusBadge = ag.done
      ? `<span class="badge-sm badge-done">R=${ag.reward}</span>`
      : `<span class="badge-sm badge-run">St:${ag.steps}</span>`;
    const satBadge = isGRC
      ? `<span class="badge-sm ${ag.satisficed ? "badge-sat" : "badge-exp"}">${ag.satisficed ? "Sat" : "Exp"}</span>`
      : "";
    badgesEl.innerHTML = `${satBadge} ${statusBadge}`;

    if (isGRC) {
      subEl.innerHTML = `<span>Pos(${ag.rc[0]},${ag.rc[1]})</span><span>E_G:${Number(ag.EG).toFixed(2)}</span><span>D_G:${Number(ag.DG).toFixed(2)}</span>`;
    } else {
      subEl.innerHTML = `<span>Pos(${ag.rc[0]},${ag.rc[1]})</span><span>State s=${ag.state}</span><span>Steps:${ag.steps}</span>`;
    }

    drawWorldOnCanvas(cvs, data, { agentId: ag.id, compact: n > 1 });
  });
}

// =========================================================================
// CELL INSPECTOR TABLE
// =========================================================================
function renderCellInspector(data) {
  const c = data.cell_detail;
  if (!c) return;
  el.cellTitle.textContent = `Inspektor Sel: State s=${c.state} (row=${c.rc[0]}, col=${c.rc[1]})`;
  const refTxt = c.ref_local !== undefined ? ` • ℵ(s) = ${Number(c.ref_local).toFixed(4)}` : "";
  el.cellSub.textContent = `Agent ${data.inspect_agent} • Reward sel = ${c.reward}${refTxt}`;

  const hasTau = c.tau !== undefined;
  let maxVal = -Infinity;
  const metricArr = hasTau ? c.RS : c.Q;
  for (const v of metricArr) maxVal = Math.max(maxVal, v);

  const rows = [0, 1, 2, 3].map((a) => {
    const isBest = metricArr[a] === maxVal;
    return `
      <tr class="${isBest ? "winner-row" : ""}">
        <td>${ARROWS[a]} ${DIR_NAMES[a]} (${a})</td>
        <td>${Number(c.Q[a]).toFixed(5)}</td>
        ${hasTau ? `
          <td>${Number(c.tau_current[a]).toFixed(2)}</td>
          <td>${Number(c.tau_post[a]).toFixed(3)}</td>
          <td>${Number(c.tau[a]).toFixed(3)}</td>
          <td><b>${Number(c.RS[a]).toFixed(4)}</b></td>
        ` : ""}
      </tr>`;
  }).join("");

  let crossHtml = "";
  if (c.across_agents && c.across_agents.length > 1) {
    const chips = c.across_agents.map((item) => {
      const rsArr = decodeMaskArrows(item.policy_rs_mask).text || "seri";
      const qArr = decodeMaskArrows(item.policy_q_mask).text || "—";
      const color = AGENT_COLORS[item.agent_id % AGENT_COLORS.length];
      const active = item.agent_id === data.inspect_agent ? "active" : "";
      const dirLabel = hasTau ? `RS:${rsArr} | Q:${qArr}` : `Q:${qArr}`;
      return `
        <button class="ca-chip ${active}" data-ca-agent="${item.agent_id}">
          <span class="agent-dot" style="background:${color}"></span>
          A${item.agent_id}: maxQ=${Number(item.max_Q).toFixed(2)} (${dirLabel})
        </button>`;
    }).join("");
    crossHtml = `
      <div class="cross-agent-block">
        <div class="cross-agent-title">Perbandingan Q &amp; Penentu Arah Antar Agen di State s=${c.state}:</div>
        <div class="cross-agent-chips">${chips}</div>
      </div>`;
  }

  el.cellBody.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Aksi</th>
          <th>Q(s,a)</th>
          ${hasTau ? "<th>τ_curr</th><th>τ_post</th><th>τ total</th><th>RS(s,a)</th>" : ""}
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    ${crossHtml}`;

  el.cellBody.querySelectorAll("[data-ca-agent]").forEach((btn) => {
    btn.addEventListener("click", () => {
      appState.inspectAgent = Number(btn.getAttribute("data-ca-agent"));
      refreshState();
    });
  });
}

// =========================================================================
// CHARTS RENDERER
// =========================================================================
function renderCharts(data) {
  const h = data.history;
  const ma = Number(el.maSelect.value) || 1;
  const showAgents = el.chkShowAgents.checked;

  // 1. Reward per Episode
  const rewardSeries = [];
  if (showAgents && data.agents.length > 1) {
    h.rewards_per_agent.forEach((arr, idx) => {
      rewardSeries.push({
        label: `A${idx}`,
        data: movingAverage(arr, ma),
        color: AGENT_COLORS[idx % AGENT_COLORS.length],
        width: 1.2,
        alpha: 0.45,
      });
    });
  }
  rewardSeries.push({
    label: "Mean Reward",
    data: movingAverage(h.mean_reward, ma),
    color: "#2563eb",
    width: 2.3,
  });
  if (data.agents.length > 1) {
    rewardSeries.push({
      label: "Max Reward",
      data: movingAverage(h.max_reward, ma),
      color: "#16a34a",
      width: 2.0,
      dashed: true,
    });
  }
  drawLineChart(el.chartReward, rewardSeries, {
    yMin: 0,
    yMax: 8.5,
    refLine: 8,
    xLabel: "Episode",
  });

  // 2. Second Chart: EG & RG (GRC/SS) OR Eps (Q-Share) OR Max-Mean Gap (RS-Share)
  if (data.algorithm === "social_satisficing" || data.algorithm === "grc") {
    el.chartSecondTitle.textContent = "Dinamika E_G per Agen & Aspirasi R_G";
    el.chartSecondNote.textContent = "Mirip Fig 5-1 paper • agen eksplorasi saat E_G < R_G";
    const egSeries = [];
    h.eg_per_agent.forEach((arr, idx) => {
      egSeries.push({
        label: `E_G A${idx}`,
        data: arr,
        color: AGENT_COLORS[idx % AGENT_COLORS.length],
        width: 1.7,
      });
    });
    egSeries.push({
      label: "R_G (Aspirasi)",
      data: h.rg,
      color: "#dc2626",
      width: 2.4,
      dashed: true,
    });
    drawLineChart(el.chartEg, egSeries, { yMin: 0, yMax: 8.5, refLine: 8, xLabel: "Episode" });
  } else if (data.algorithm === "q_share") {
    el.chartSecondTitle.textContent = "Kurva Exploration Rate (ε-Decay)";
    el.chartSecondNote.textContent = `ε = max(1 − epi / TG, 0), TG = ${data.params.tg}`;
    drawLineChart(
      el.chartEg,
      [{ label: "ε (Exploration)", data: h.eps, color: "#d97706", width: 2.3 }],
      { yMin: 0, yMax: 1.05, xLabel: "Episode" }
    );
  } else {
    el.chartSecondTitle.textContent = "Reward Rata-rata vs Maksimum (RS-Share)";
    el.chartSecondNote.textContent = "Perbandingan performa grup pada RS-Share";
    drawLineChart(
      el.chartEg,
      [
        { label: "Mean", data: movingAverage(h.mean_reward, ma), color: "#0891b2", width: 2.1 },
        { label: "Max", data: movingAverage(h.max_reward, ma), color: "#16a34a", width: 2.1 },
      ],
      { yMin: 0, yMax: 8.5, refLine: 8, xLabel: "Episode" }
    );
  }

  // 3. Steps per Episode
  const stepSeries = [];
  if (showAgents && data.agents.length > 1) {
    h.steps_per_agent.forEach((arr, idx) => {
      stepSeries.push({
        label: `A${idx}`,
        data: movingAverage(arr, ma),
        color: AGENT_COLORS[idx % AGENT_COLORS.length],
        width: 1.1,
        alpha: 0.4,
      });
    });
  }
  stepSeries.push({
    label: "Mean Steps",
    data: movingAverage(h.mean_steps, ma),
    color: "#9333ea",
    width: 2.2,
  });
  drawLineChart(el.chartSteps, stepSeries, { yMin: 0, xLabel: "Episode" });

  // 4. Goal Distribution Bar Chart
  drawGoalBarChart(el.chartGoals, h.goal_counts, h.recent_goals);
}

function renderComparisonTab(data) {
  const comps = data.comparisons || [];
  const ma = Number(el.maSelect.value) || 1;

  const meanSeries = comps.map((c, idx) => ({
    label: c.label,
    data: movingAverage(c.mean_reward, ma),
    color: CHART_PALETTE[idx % CHART_PALETTE.length],
    width: 2.1,
  }));
  const maxSeries = comps.map((c, idx) => ({
    label: c.label,
    data: movingAverage(c.max_reward, ma),
    color: CHART_PALETTE[idx % CHART_PALETTE.length],
    width: 2.1,
  }));

  drawLineChart(el.chartCmpMean, meanSeries, {
    yMin: 0,
    yMax: 8.5,
    refLine: 8,
    emptyText: "Belum ada kurva tersimpan. Klik '+ Simpan ke Perbandingan' atau 'Jalankan Batch'.",
  });
  drawLineChart(el.chartCmpMax, maxSeries, {
    yMin: 0,
    yMax: 8.5,
    refLine: 8,
    emptyText: "Belum ada kurva tersimpan.",
  });

  el.compareList.innerHTML = comps.map((c, idx) => {
    const color = CHART_PALETTE[idx % CHART_PALETTE.length];
    const lastMean = c.mean_reward.length ? c.mean_reward[c.mean_reward.length - 1].toFixed(2) : "—";
    return `
      <span class="compare-tag">
        <span class="agent-dot" style="background:${color}"></span>
        ${c.label} • ${c.episodes.length} epi • Akhir: R̄=${lastMean}
      </span>`;
  }).join("");
}

// =========================================================================
// EVENT LISTENERS
// =========================================================================
function setAgentCountAndReset(newCount) {
  if (el.algoSelect.value === "grc") return;
  const clamped = Math.max(1, Math.min(16, Math.round(Number(newCount) || 1)));
  el.topNAgent.value = clamped;
  el.pNAgent.value = clamped;
  doReset(false);
}

function bindEvents() {
  el.algoSelect.addEventListener("change", () => doReset(true));
  el.btnAgentMinus.addEventListener("click", () => setAgentCountAndReset(Number(el.topNAgent.value) - 1));
  el.btnAgentPlus.addEventListener("click", () => setAgentCountAndReset(Number(el.topNAgent.value) + 1));
  el.topNAgent.addEventListener("change", () => setAgentCountAndReset(el.topNAgent.value));
  el.pNAgent.addEventListener("input", () => { el.topNAgent.value = el.pNAgent.value; });
  el.btnPlay.addEventListener("click", togglePlayback);
  el.btnStep.addEventListener("click", () => { stopPlayback(); doStep(1); });
  el.btnEpi1.addEventListener("click", () => { stopPlayback(); doEpisodes(1); });
  el.btnEpi10.addEventListener("click", () => { stopPlayback(); doEpisodes(10); });
  el.btnEpi50.addEventListener("click", () => { stopPlayback(); doEpisodes(50); });
  el.btnEpi100.addEventListener("click", () => { stopPlayback(); doEpisodes(100); });
  el.btnReset.addEventListener("click", () => doReset(false));
  el.btnApplyParams.addEventListener("click", () => doReset(false));

  el.btnToggleParams.addEventListener("click", () => {
    el.paramsPanel.classList.toggle("collapsed");
  });

  el.btnTheme.addEventListener("click", () => {
    const cur = document.body.getAttribute("data-theme");
    const next = cur === "dark" ? "light" : "dark";
    document.body.setAttribute("data-theme", next);
    el.btnTheme.textContent = next === "dark" ? "☀" : "🌙";
    if (appState.data) {
      renderGridCanvas(appState.data);
      renderCharts(appState.data);
      renderComparisonTab(appState.data);
    }
  });

  document.querySelectorAll(".chip-btn[data-aleph]").forEach((btn) => {
    btn.addEventListener("click", () => {
      el.pAleph.value = btn.getAttribute("data-aleph");
      doReset(false);
    });
  });

  el.viewModeToggle.querySelectorAll(".vm-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      appState.viewMode = btn.getAttribute("data-mode");
      el.viewModeToggle.querySelectorAll(".vm-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      if (appState.data) renderGridCanvas(appState.data);
    });
  });

  el.overlaySelect.addEventListener("change", () => appState.data && renderGridCanvas(appState.data));
  el.policyModeSelect.addEventListener("change", () => appState.data && renderGridCanvas(appState.data));
  el.chkTrails.addEventListener("change", () => appState.data && renderGridCanvas(appState.data));
  el.chkFollow.addEventListener("change", () => {
    appState.followAgent = el.chkFollow.checked;
    if (appState.followAgent) appState.inspectCell = null;
    refreshState();
  });

  el.gridCanvas.addEventListener("click", (ev) => {
    const rect = el.gridCanvas.getBoundingClientRect();
    const col = Math.min(8, Math.max(0, Math.floor(((ev.clientX - rect.left) / rect.width) * 9)));
    const row = Math.min(8, Math.max(0, Math.floor(((ev.clientY - rect.top) / rect.height) * 9)));
    appState.followAgent = false;
    el.chkFollow.checked = false;
    appState.inspectCell = row * 9 + col;
    refreshState();
  });

  el.maSelect.addEventListener("change", () => {
    if (appState.data) {
      renderCharts(appState.data);
      renderComparisonTab(appState.data);
    }
  });
  el.chkShowAgents.addEventListener("change", () => appState.data && renderCharts(appState.data));

  // Bottom tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.getAttribute("data-tab")).classList.add("active");
      if (appState.data) {
        renderCharts(appState.data);
        renderComparisonTab(appState.data);
      }
    });
  });

  el.btnSaveCompare.addEventListener("click", async () => {
    const res = await apiPost("/api/compare/save", {
      inspect_agent: appState.inspectAgent,
      inspect_cell: getEffectiveInspectCell(),
    });
    if (res.state) applyState(res.state);
    el.compareStatus.textContent = res.saved
      ? "Run saat ini disimpan ke tab Perbandingan!"
      : "Jalankan minimal 1 episode terlebih dahulu sebelum menyimpan.";
  });

  el.btnRunBatch.addEventListener("click", async () => {
    const algo = el.cmpAlgo.value;
    const nSims = Number(el.cmpSims.value);
    const nEpis = Number(el.cmpEpis.value);
    el.btnRunBatch.disabled = true;
    el.compareStatus.textContent = `Menjalankan ${nSims} simulasi × ${nEpis} episode (${algo})... mohon tunggu sebentar.`;
    try {
      const res = await apiPost("/api/compare/batch", {
        algorithm: algo,
        params: {
          n_agent: algo === "grc" ? 1 : Number(el.cmpNAgent.value),
          aleph: Number(el.cmpAleph.value),
          tg: Number(el.cmpTg.value),
        },
        n_sims: nSims,
        n_episodes: nEpis,
        inspect_agent: appState.inspectAgent,
        inspect_cell: getEffectiveInspectCell(),
      });
      if (res.state) applyState(res.state);
      el.compareStatus.textContent = `Selesai! Ditambahkan: ${res.entry.label}`;
    } catch (err) {
      el.compareStatus.textContent = `Error: ${err.message}`;
    } finally {
      el.btnRunBatch.disabled = false;
    }
  });

  el.btnClearCompare.addEventListener("click", async () => {
    const data = await apiPost("/api/compare/clear", {
      inspect_agent: appState.inspectAgent,
      inspect_cell: getEffectiveInspectCell(),
    });
    applyState(data);
    el.compareStatus.textContent = "Semua data perbandingan telah dihapus.";
  });

  window.addEventListener("resize", () => {
    if (appState.data) {
      renderGridCanvas(appState.data);
      renderCharts(appState.data);
      renderComparisonTab(appState.data);
    }
  });
}

// =========================================================================
// INIT
// =========================================================================
(async function init() {
  bindEvents();
  writeParamsToUI("social_satisficing", ALGO_DEFAULTS.social_satisficing);
  el.paramsPanel.classList.add("collapsed");
  try {
    await refreshState();
  } catch (err) {
    console.error("Failed to load initial state:", err);
    el.stEvent.textContent = "Gagal terhubung ke server Python";
  }
})();
