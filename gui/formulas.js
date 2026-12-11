/**
 * Live Formula Calculation Renderer for SocialSatisficing2023 Web GUI.
 * Renders symbolic formulas + exact real-time numerical substitutions for:
 *  - Social Satisficing (Multi-Agent GRC)
 *  - Single-Agent GRC
 *  - RS-Share
 *  - Q-Learning Share (ε-Greedy)
 */

const ACTION_LABELS = ["↑ UP (0)", "↓ DOWN (1)", "← LEFT (2)", "→ RIGHT (3)"];

function fmt(v, d = 4) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
  const num = Number(v);
  return Number.isInteger(num) && Math.abs(num) < 1000 ? num.toFixed(d === 0 ? 0 : Math.min(d, 2)) : num.toFixed(d);
}

function fmtSigned(v, d = 4) {
  const n = Number(v);
  const s = n.toFixed(d);
  return n >= 0 ? `+${s}` : s;
}

function renderFormulaPanel(state, containerEl, subtitleEl, badgeEl) {
  const algo = state.algorithm;
  const idx = state.inspect_agent;
  const agent = state.agents[idx];
  const trace = agent ? agent.last_trace : null;
  const sharing = state.sharing_trace;

  badgeEl.textContent = `Agent ${idx}`;
  const algoTitles = {
    social_satisficing: "Social Satisficing (Multi-Agent GRC + Sharing R_G)",
    grc: "Single-Agent Global Reference Control (GRC)",
    rs_share: "Multi-Agent RS-Share (Sharing ℵ(s))",
    q_share: "Multi-Agent Q-Learning Share (ε-Greedy)",
  };

  if (!trace) {
    subtitleEl.innerHTML = `${algoTitles[algo]} • Belum ada langkah dijalankan. Klik <b>+1 Step</b> atau <b>Play</b>.`;
    containerEl.innerHTML = renderInitialGuide(state);
    return;
  }

  subtitleEl.innerHTML = `${algoTitles[algo]} • <b>Episode ${trace.episode}, Step ${trace.step}</b> — Transisi s=${trace.state} (${trace.state_rc[0]},${trace.state_rc[1]}) → s'=${trace.next_state} (${trace.next_state_rc[0]},${trace.next_state_rc[1]})`;

  const blocks = [];

  // =========================================================================
  // BLOCK 1: ACTION SELECTION
  // =========================================================================
  const sel = trace.selection;
  if (sel.kind === "grc") {
    const statusBadge = sel.is_satisficed
      ? `<span class="badge-sm badge-sat">SATISFICED (E_G ≥ R_G) → Eksploitasi</span>`
      : `<span class="badge-sm badge-exp">UNSATISFICED (E_G &lt; R_G) → Eksplorasi</span>`;

    const rowsHtml = sel.rs_vec.map((rsVal, a) => {
      const win = a === sel.selected_action;
      const tied = sel.tied_actions.includes(a);
      const qv = sel.q_vec[a];
      const tv = sel.tau_vec[a];
      return `
        <tr class="${win ? "winner-row" : ""}">
          <td>${ACTION_LABELS[a]} ${win ? "★" : (tied ? "(seri)" : "")}</td>
          <td>${fmt(tv, 3)}</td>
          <td>${fmt(qv, 4)}</td>
          <td>${fmt(qv - sel.ref_local, 4)}</td>
          <td>${fmt(tv, 3)} × (${fmt(qv, 4)} − ${fmt(sel.ref_local, 4)}) = <b>${fmt(rsVal, 4)}</b></td>
        </tr>`;
    }).join("");

    blocks.push(`
      <div class="f-block">
        <div class="f-block-head">
          <span class="f-step-tag">1. Pemilihan Aksi (GRC — Risk-Sensitive Satisficing)</span>
          ${statusBadge}
        </div>
        <div class="f-eq">
          D<sub>G</sub> = min(E<sub>G</sub> − R<sub>G</sub>, 0) &nbsp;|&nbsp;
          ℵ(s) = max<sub>a</sub> Q(s, a) − D<sub>G</sub> &nbsp;|&nbsp;
          RS(s, a) = τ(s, a) · (Q(s, a) − ℵ(s))
        </div>
        <div class="f-sub">D_G  = min(${fmt(sel.EG, 4)} − ${fmt(sel.RG, 4)}, 0) = <span class="${sel.DG < 0 ? "val-warn" : "val-good"}">${fmt(sel.DG, 4)}</span>
ℵ(s) = ${fmt(sel.max_Q, 4)} − (${fmt(sel.DG, 4)}) = <span class="val-hl">${fmt(sel.ref_local, 4)}</span></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Aksi a</th>
                <th>τ(s,a)</th>
                <th>Q(s,a)</th>
                <th>Q−ℵ(s)</th>
                <th>RS(s,a) = τ · (Q − ℵ)</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div class="f-note">
          Aksi terpilih: <b>a* = argmax RS(s,a) = ${trace.action_arrow} ${trace.action_name}</b>
          ${sel.tied_actions.length > 1 ? `(dipilih acak dari ${sel.tied_actions.length} aksi dengan nilai RS maksimum yang sama: ${fmt(sel.max_rs, 4)})` : `(nilai RS maksimum = ${fmt(sel.max_rs, 4)})`}
        </div>
      </div>
    `);
  } else if (sel.kind === "rs") {
    const rowsHtml = sel.rs_vec.map((rsVal, a) => {
      const win = a === sel.selected_action;
      const tied = sel.tied_actions.includes(a);
      const qv = sel.q_vec[a];
      const tv = sel.tau_vec[a];
      return `
        <tr class="${win ? "winner-row" : ""}">
          <td>${ACTION_LABELS[a]} ${win ? "★" : (tied ? "(seri)" : "")}</td>
          <td>${fmt(tv, 3)}</td>
          <td>${fmt(qv, 4)}</td>
          <td>${fmt(qv - sel.ref_local, 4)}</td>
          <td>${fmt(tv, 3)} × (${fmt(qv, 4)} − ${fmt(sel.ref_local, 4)}) = <b>${fmt(rsVal, 4)}</b></td>
        </tr>`;
    }).join("");

    blocks.push(`
      <div class="f-block">
        <div class="f-block-head">
          <span class="f-step-tag">1. Pemilihan Aksi (RS — Risk-Sensitive Satisficing)</span>
          <span class="badge-sm badge-run">ℵ(s=${trace.state}) = ${fmt(sel.ref_local, 4)}</span>
        </div>
        <div class="f-eq">
          RS(s, a) = τ(s, a) · (Q(s, a) − ℵ(s)) &nbsp;|&nbsp; a* = argmax<sub>a</sub> RS(s, a)
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Aksi a</th>
                <th>τ(s,a)</th>
                <th>Q(s,a)</th>
                <th>Q−ℵ(s)</th>
                <th>RS(s,a) = τ · (Q − ℵ)</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div class="f-note">
          Aksi terpilih: <b>${trace.action_arrow} ${trace.action_name}</b>
          ${sel.tied_actions.length > 1 ? `(tie-break acak di antara ${sel.tied_actions.length} aksi seri)` : ""}
        </div>
      </div>
    `);
  } else if (sel.kind === "eps_greedy") {
    const isExp = sel.mode === "explore";
    const rowsHtml = sel.q_vec.map((qv, a) => {
      const win = a === sel.selected_action;
      return `
        <tr class="${win ? "winner-row" : ""}">
          <td>${ACTION_LABELS[a]} ${win ? "★" : ""}</td>
          <td>${fmt(qv, 5)}</td>
          <td>${qv === sel.max_Q ? "max Q" : ""}</td>
        </tr>`;
    }).join("");

    blocks.push(`
      <div class="f-block">
        <div class="f-block-head">
          <span class="f-step-tag">1. Pemilihan Aksi (ε-Greedy Policy)</span>
          <span class="badge-sm ${isExp ? "badge-exp" : "badge-sat"}">${isExp ? "EXPLORE (Acak)" : "EXPLOIT (Greedy)"}</span>
        </div>
        <div class="f-eq">
          ε = max(1 − <span class="frac"><span class="num">episode</span><span class="den">T<sub>G</sub></span></span>, 0)
        </div>
        <div class="f-sub">ε = max(1 − ${sel.episode}/${sel.TG}, 0) = <span class="val-hl">${fmt(sel.eps, 4)}</span>
Bilangan acak u = <span class="val-hl">${fmt(sel.rand_u, 4)}</span>  →  ${fmt(sel.rand_u, 4)} ${isExp ? "&lt;" : "≥"} ${fmt(sel.eps, 4)}  ⇒  <b>${isExp ? "Pilih aksi acak" : "Pilih argmax Q(s, a)"}</b></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Aksi a</th><th>Q(s, a)</th><th>Keterangan</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `);
  }

  // =========================================================================
  // BLOCK 2: ENVIRONMENT TRANSITION
  // =========================================================================
  blocks.push(`
    <div class="f-block">
      <div class="f-block-head">
        <span class="f-step-tag">2. Transisi Lingkungan (SuboptimaWorld)</span>
        ${trace.done ? `<span class="badge-sm badge-done">GOAL TERCAPAI! Reward = ${fmt(trace.reward, 0)}</span>` : `<span class="badge-sm badge-run">Belum mencapai goal</span>`}
      </div>
      <div class="transition-strip">
        <span class="t-box">s = <b>${trace.state}</b> (${trace.state_rc[0]},${trace.state_rc[1]})</span>
        <span class="t-arrow">—[${trace.action_arrow} ${trace.action_name}]→</span>
        <span class="t-box">s' = <b>${trace.next_state}</b> (${trace.next_state_rc[0]},${trace.next_state_rc[1]})</span>
        <span class="t-box">r = <b>${fmt(trace.reward, 1)}</b></span>
        <span class="t-box">done = <b>${trace.done ? "True" : "False"}</b></span>
      </div>
    </div>
  `);

  // =========================================================================
  // BLOCK 3: Q-LEARNING TD UPDATE
  // =========================================================================
  const q = trace.q_update;
  blocks.push(`
    <div class="f-block">
      <div class="f-block-head">
        <span class="f-step-tag">3. Update Q-Value (TD Q-Learning)</span>
        <span class="badge-sm ${q.td > 0 ? "badge-done" : "badge-run"}">ΔQ = ${fmtSigned(q.lr * q.td, 5)}</span>
      </div>
      <div class="f-eq">
        TD = r + γ · max<sub>a'</sub> Q(s', a') − Q(s, a) &nbsp;|&nbsp;
        Q(s, a) ← Q(s, a) + α · TD
      </div>
      <div class="f-sub">TD = ${fmt(q.reward, 2)} + (${fmt(q.dr, 2)} × ${fmt(q.max_q_next, 5)}) − ${fmt(q.q_old, 5)} = <span class="val-hl">${fmt(q.td, 5)}</span>
Q(${trace.state}, ${trace.action_name}) = ${fmt(q.q_old, 5)} + (${fmt(q.lr, 2)} × ${fmt(q.td, 5)}) = <span class="val-good">${fmt(q.q_new, 5)}</span></div>
    </div>
  `);

  // =========================================================================
  // BLOCK 4: TAU RELIABILITY UPDATE (RS / GRC / SS)
  // =========================================================================
  if (trace.tau_update) {
    const t = trace.tau_update;
    blocks.push(`
      <div class="f-block">
        <div class="f-block-head">
          <span class="f-step-tag">4. Update Reliabilitas τ(s, a)</span>
          <span class="badge-sm badge-run">τ: ${fmt(t.tau_old, 3)} → ${fmt(t.tau_new, 3)}</span>
        </div>
        <div class="f-eq">
          τ<sub>curr</sub> ← τ<sub>curr</sub> + 1 &nbsp;|&nbsp;
          τ<sub>post</sub> ← τ<sub>post</sub> + α<sub>τ</sub> (γ<sub>τ</sub> · τ(s', a<sub>up</sub>) − τ<sub>post</sub>) &nbsp;|&nbsp;
          τ = τ<sub>curr</sub> + τ<sub>post</sub>
        </div>
        <div class="f-sub">τ_curr(${trace.state}, ${trace.action_name}) = ${fmt(t.tau_curr_old, 2)} + 1 = <span class="val-hl">${fmt(t.tau_curr_new, 2)}</span>
a_up = argmax Q(s'=${trace.next_state}) = ${t.action_up_name}  ⇒  τ(s', a_up) = ${fmt(t.tau_next_up, 4)}
τ_post = ${fmt(t.tau_post_old, 4)} + ${fmt(t.tau_alpha, 2)} × (${fmt(t.tau_gamma, 2)} × ${fmt(t.tau_next_up, 4)} − ${fmt(t.tau_post_old, 4)}) = <span class="val-hl">${fmt(t.tau_post_new, 4)}</span>
τ(${trace.state}, ${trace.action_name}) = ${fmt(t.tau_curr_new, 2)} + ${fmt(t.tau_post_new, 4)} = <span class="val-good">${fmt(t.tau_new, 4)}</span></div>
      </div>
    `);
  }

  // =========================================================================
  // BLOCK 5: END-OF-EPISODE EG UPDATE & MULTI-AGENT SHARING
  // =========================================================================
  const egTrace = agent.eg_trace || trace.eg_update;
  if (algo === "social_satisficing" || algo === "grc") {
    let egHtml = "";
    if (egTrace) {
      egHtml = `
        <div class="f-eq">
          E<sub>G</sub> ← <span class="frac"><span class="num">r + γ<sub>G</sub> · (N<sub>G</sub> · E<sub>G</sub>)</span><span class="den">1 + γ<sub>G</sub> · N<sub>G</sub></span></span>
          &nbsp;&nbsp;|&nbsp;&nbsp;
          N<sub>G</sub> ← 1 + γ<sub>G</sub> · N<sub>G</sub>
        </div>
        <div class="f-sub">E_G (Agent ${idx}) = (${fmt(egTrace.reward, 1)} + ${fmt(egTrace.gamma_g, 2)} × (${fmt(egTrace.NG_old, 3)} × ${fmt(egTrace.EG_old, 4)})) / (1 + ${fmt(egTrace.gamma_g, 2)} × ${fmt(egTrace.NG_old, 3)})
               = ${fmt(egTrace.numerator, 4)} / ${fmt(egTrace.denominator, 4)} = <span class="val-good">${fmt(egTrace.EG_new, 5)}</span>
N_G (Agent ${idx}) = 1 + ${fmt(egTrace.gamma_g, 2)} × ${fmt(egTrace.NG_old, 3)} = <span class="val-hl">${fmt(egTrace.NG_new, 4)}</span></div>
      `;
    } else {
      egHtml = `<div class="f-note">Agent ${idx} belum mencapai goal di episode ini. Update E<sub>G</sub> &amp; N<sub>G</sub> dihitung saat agen menyentuh goal (saat ini E<sub>G</sub>=${fmt(agent.EG, 4)}, N<sub>G</sub>=${fmt(agent.NG, 3)}).</div>`;
    }

    let shareHtml = "";
    if (algo === "social_satisficing") {
      if (sharing && sharing.type === "social_satisficing") {
        const chips = sharing.eg_list.map((v, i) => `
          <span class="sharing-chip ${i === sharing.winner_agent ? "winner" : ""}">
            A${i}: E_G = ${fmt(v, 4)} ${i === sharing.winner_agent ? "👑 MAX" : ""}
          </span>
        `).join("");
        shareHtml = `
          <div class="f-eq" style="margin-top:8px;">
            Social Satisficing Sharing: &nbsp; R<sub>G</sub> ← max<sub>i=0..N−1</sub> E<sub>G,i</sub>
          </div>
          <div class="sharing-agents-grid">${chips}</div>
          <div class="f-sub">R_G (Episode ${sharing.episode + 1}): ${fmt(sharing.rg_old, 4)} → <span class="val-good">${fmt(sharing.rg_new, 5)}</span> (dibagikan ke semua ${state.agents.length} agen)</div>
        `;
      } else {
        shareHtml = `<div class="f-note" style="margin-top:6px;">Sharing R<sub>G</sub> ← max<sub>i</sub> E<sub>G,i</sub> akan dijalankan setelah seluruh agen menyelesaikan episode ini.</div>`;
      }
    } else {
      shareHtml = `<div class="f-note" style="margin-top:6px;">Mode Single-Agent GRC: nilai aspirasi R<sub>G</sub> = ℵ = <b>${fmt(agent.RG, 2)}</b> bersifat tetap (tanpa sharing).</div>`;
    }

    blocks.push(`
      <div class="f-block ${state.last_event === "episode_finished" ? "highlight-block" : ""}">
        <div class="f-block-head">
          <span class="f-step-tag">5. Update Global (E_G, N_G) &amp; Sharing Aspirasi (R_G)</span>
          ${state.last_event === "episode_finished" ? `<span class="badge-sm badge-done">Baru Saja Diperbarui!</span>` : ""}
        </div>
        ${egHtml}
        ${shareHtml}
      </div>
    `);
  } else if (algo === "rs_share") {
    let shareHtml = `<div class="f-note">Sharing ℵ(s) = max<sub>i</sub> max<sub>a</sub> Q<sub>i</sub>(s,a) dijalankan di akhir episode setelah semua agen selesai.</div>`;
    if (sharing && sharing.type === "rs_share") {
      const chips = sharing.per_agent_start_maxq.map((v, i) => `<span class="sharing-chip">A${i}: max Q(40) = ${fmt(v, 4)}</span>`).join("");
      shareHtml = `
        <div class="f-eq">
          RS-Share: &nbsp; ℵ(s) ← max<sub>i</sub> (max<sub>a</sub> Q<sub>i</sub>(s, a)) &nbsp; ∀ s ∈ {0..80}
        </div>
        <div class="sharing-agents-grid">${chips}</div>
        <div class="f-sub">Contoh pada start state s=40 (Epi ${sharing.episode + 1}):
ℵ(40): ${fmt(sharing.start_ref_old, 5)} → <span class="val-good">${fmt(sharing.start_ref_new, 5)}</span>
Total state yang ℵ(s)-nya berubah: <b>${sharing.states_changed} / 81</b></div>
      `;
    }
    blocks.push(`
      <div class="f-block ${state.last_event === "episode_finished" ? "highlight-block" : ""}">
        <div class="f-block-head">
          <span class="f-step-tag">5. Sharing Reference Point (RS-Share)</span>
        </div>
        ${shareHtml}
      </div>
    `);
  } else if (algo === "q_share") {
    let shareHtml = `<div class="f-note">Sharing Q(s,a) = max<sub>i</sub> Q<sub>i</sub>(s,a) dijalankan di akhir episode setelah semua agen selesai.</div>`;
    if (sharing && sharing.type === "q_share") {
      shareHtml = `
        <div class="f-eq">
          Q-Share: &nbsp; Q(s, a) ← max<sub>i</sub> Q<sub>i</sub>(s, a) &nbsp; ∀ (s, a)
        </div>
        <div class="f-sub">Start state s=40 setelah sharing (Epi ${sharing.episode + 1}):
Q(40, [↑, ↓, ←, →]) = <span class="val-good">[${sharing.start_q_new.map(v => fmt(v, 4)).join(", ")}]</span>
Total pasangan (s, a) berubah: <b>${sharing.cells_changed} / 324</b>  |  ε = ${fmt(sharing.eps, 4)}</div>
      `;
    }
    blocks.push(`
      <div class="f-block ${state.last_event === "episode_finished" ? "highlight-block" : ""}">
        <div class="f-block-head">
          <span class="f-step-tag">4. Sharing Q-Table (Q-Share)</span>
        </div>
        ${shareHtml}
      </div>
    `);
  }

  containerEl.innerHTML = blocks.join("");
}

function renderInitialGuide(state) {
  const algo = state.algorithm;
  if (algo === "social_satisficing" || algo === "grc") {
    return `
      <div class="f-block">
        <div class="f-block-head"><span class="f-step-tag">Ringkasan Rumus Aktif (${algo === "grc" ? "Single GRC" : "Social Satisficing"})</span></div>
        <div class="f-eq">1. D<sub>G</sub> = min(E<sub>G</sub> − R<sub>G</sub>, 0) &nbsp;→&nbsp; ℵ(s) = max<sub>a</sub> Q(s,a) − D<sub>G</sub></div>
        <div class="f-eq">2. RS(s,a) = τ(s,a) · (Q(s,a) − ℵ(s)) &nbsp;→&nbsp; a* = argmax<sub>a</sub> RS(s,a)</div>
        <div class="f-eq">3. Q(s,a) ← Q(s,a) + α [r + γ max<sub>a'</sub> Q(s',a') − Q(s,a)]</div>
        <div class="f-eq">4. τ<sub>curr</sub> ← τ<sub>curr</sub> + 1, &nbsp; τ<sub>post</sub> ← τ<sub>post</sub> + α<sub>τ</sub>(γ<sub>τ</sub> τ(s',a<sub>up</sub>) − τ<sub>post</sub>), &nbsp; τ = τ<sub>curr</sub> + τ<sub>post</sub></div>
        <div class="f-eq">5. E<sub>G</sub> ← <span class="frac"><span class="num">r + γ<sub>G</sub>(N<sub>G</sub> E<sub>G</sub>)</span><span class="den">1 + γ<sub>G</sub> N<sub>G</sub></span></span>, &nbsp; N<sub>G</sub> ← 1 + γ<sub>G</sub> N<sub>G</sub> ${algo === "social_satisficing" ? ", &nbsp; R<sub>G</sub> ← max<sub>i</sub> E<sub>G,i</sub>" : ""}</div>
        <div class="f-note">Klik <b>+1 Step</b> di atas untuk melihat angka real masuk ke setiap rumus di atas secara langsung!</div>
      </div>
    `;
  }
  if (algo === "rs_share") {
    return `
      <div class="f-block">
        <div class="f-block-head"><span class="f-step-tag">Ringkasan Rumus Aktif (RS-Share)</span></div>
        <div class="f-eq">1. RS(s,a) = τ(s,a) · (Q(s,a) − ℵ(s)) &nbsp;→&nbsp; a* = argmax<sub>a</sub> RS(s,a)</div>
        <div class="f-eq">2. Update Q(s,a) (TD Q-Learning) &amp; Update reliabilitas τ(s,a)</div>
        <div class="f-eq">3. Akhir Episode: ℵ(s) ← max<sub>i</sub> max<sub>a</sub> Q<sub>i</sub>(s,a) dibagikan ke seluruh agen</div>
        <div class="f-note">Klik <b>+1 Step</b> untuk memulai simulasi perhitungan real-time.</div>
      </div>
    `;
  }
  return `
    <div class="f-block">
      <div class="f-block-head"><span class="f-step-tag">Ringkasan Rumus Aktif (Q-Learning Share)</span></div>
      <div class="f-eq">1. ε = max(1 − episode / T<sub>G</sub>, 0) &nbsp;→&nbsp; Explore jika u &lt; ε, else argmax Q(s,a)</div>
      <div class="f-eq">2. Q(s,a) ← Q(s,a) + α [r + γ max<sub>a'</sub> Q(s',a') − Q(s,a)]</div>
      <div class="f-eq">3. Akhir Episode: Q(s,a) ← max<sub>i</sub> Q<sub>i</sub>(s,a) dibagikan ke seluruh agen</div>
      <div class="f-note">Klik <b>+1 Step</b> untuk memulai simulasi perhitungan real-time.</div>
    </div>
  `;
}
