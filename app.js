(function () {
  "use strict";

  const MC = window.MemoryCalculator;
  let MODELS = MC.DEFAULT_MODELS;

  const state = {
    theme: document.documentElement.getAttribute("data-theme") || "dark",
    tab: "calculator",
    orgFilter: "All",
    modelSearch: "",
    modelId: "nemotron-3-ultra",
    seqLen: 32768,
    batchSize: 16,
    weightBpp: 2,
    kvBpp: 1,
    kvOverride: "Native",
    stateCkptEnabled: true,
    stateCkptInterval: 1024,
    stateBpp: 2,
    phase: "Prefill",
    flashAttn: true,
    gpuId: "h100",
    tp: 8,
    chartAxis: "seq",
    tableSearch: "",
    tableOrg: "All",
    tableKv: "All",
    tableArch: "All",
    tableFit: "All",
    sortKey: "totalGiB",
    sortDir: "asc",
    checkedModels: ["qwen3.8-next-80b", "deepseek-v4", "llama-4-scout", "nemotron-3-ultra"]
  };

  function getModel() {
    return MODELS.find((m) => m.id === state.modelId) || MODELS[0];
  }

  function getGpu() {
    return MC.GPUS.find((g) => g.id === state.gpuId) || MC.GPUS[0];
  }

  function applyTheme(theme) {
    state.theme = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", state.theme);
    try {
      localStorage.setItem("mmc-theme", state.theme);
    } catch (_) {}
    document.querySelectorAll(".theme-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themeBtn === state.theme);
    });
    syncQueryUrl();
  }

  function loadStateFromQuery() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("theme") === "light" || params.get("theme") === "dark") state.theme = params.get("theme");
    if (params.get("tab") && ["calculator", "table", "kv-compare"].includes(params.get("tab"))) state.tab = params.get("tab");
    if (params.get("model")) state.modelId = params.get("model");
    if (params.get("seq")) state.seqLen = Math.max(512, Math.min(1048576, Number(params.get("seq")) || 32768));
    if (params.get("batch")) state.batchSize = Math.max(1, Math.min(256, Number(params.get("batch")) || 16));
    if (params.get("w")) state.weightBpp = Number(params.get("w")) || 2;
    if (params.get("kvd")) state.kvBpp = Number(params.get("kvd")) || 1;
    if (params.get("kv")) state.kvOverride = params.get("kv");
    if (params.has("sckpt")) {
      const iv = Number(params.get("sckpt"));
      if (iv <= 0) {
        state.stateCkptEnabled = false;
      } else {
        state.stateCkptEnabled = true;
        state.stateCkptInterval = iv;
      }
    }
    if (params.get("sbpp")) state.stateBpp = Number(params.get("sbpp")) || 2;
    if (params.get("phase")) state.phase = params.get("phase");
    if (params.get("gpu")) state.gpuId = params.get("gpu");
    if (params.get("tp")) state.tp = Number(params.get("tp")) || 8;
  }

  function syncQueryUrl() {
    try {
      const params = new URLSearchParams();
      params.set("tab", state.tab);
      params.set("model", state.modelId);
      params.set("seq", String(state.seqLen));
      params.set("batch", String(state.batchSize));
      params.set("kv", state.kvOverride);
      params.set("w", String(state.weightBpp));
      params.set("kvd", String(state.kvBpp));
      params.set("sckpt", state.stateCkptEnabled ? String(state.stateCkptInterval) : "0");
      params.set("sbpp", String(state.stateBpp));
      params.set("phase", state.phase);
      params.set("gpu", state.gpuId);
      params.set("tp", String(state.tp));
      params.set("theme", state.theme);
      window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    } catch (_) {}
  }

  function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.add("hidden"), 2200);
  }

  function getStatePolicyLabel() {
    if (!state.stateCkptEnabled) return "OFF (1 live state)";
    return `Every ${MC.fmtTok(state.stateCkptInterval)} tok (${state.stateBpp === 4 ? "FP32" : "BF16"})`;
  }

  function renderModelSelector() {
    const orgs = ["All", ...Array.from(new Set(MODELS.map((m) => m.org)))];
    const chipsEl = document.getElementById("org-chips");
    chipsEl.innerHTML = orgs
      .map((org) => `<button type="button" data-org="${org}" class="chip ${state.orgFilter === org ? "active" : ""}">${org}</button>`)
      .join("");
    chipsEl.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.orgFilter = btn.dataset.org;
        renderModelSelector();
        renderAll();
      });
    });

    document.getElementById("table-org-filter").innerHTML = orgs
      .map((org) => `<option value="${org}" ${state.tableOrg === org ? "selected" : ""}>${org === "All" ? "All Orgs" : org}</option>`)
      .join("");

    const q = state.modelSearch.trim().toLowerCase();
    const filtered = MODELS.filter((m) => {
      const matchOrg = state.orgFilter === "All" || m.org === state.orgFilter;
      const matchQ = !q || m.name.toLowerCase().includes(q) || m.org.toLowerCase().includes(q) || m.nativeKv.toLowerCase().includes(q);
      return matchOrg && matchQ;
    });

    document.getElementById("model-count-badge").textContent = `${filtered.length} / ${MODELS.length}`;
    const selectEl = document.getElementById("model-select");
    if (filtered.length === 0) {
      selectEl.innerHTML = `<option value="">검색 결과 없음</option>`;
    } else {
      if (!filtered.some((m) => m.id === state.modelId)) state.modelId = filtered[0].id;
      selectEl.innerHTML = filtered
        .map((m) => `<option value="${m.id}" ${m.id === state.modelId ? "selected" : ""}>[${m.org}] ${m.name} (${m.nativeKv})</option>`)
        .join("");
    }
  }

  function renderPresetsAndButtons() {
    const seqPresets = [2048, 8192, 32768, 131072, 524288, 1048576];
    const seqEl = document.getElementById("seq-presets");
    seqEl.innerHTML = seqPresets
      .map((val) => `<button type="button" data-seq="${val}" class="chip mono ${state.seqLen === val ? "active" : ""}">${MC.fmtTok(val)}</button>`)
      .join("");
    seqEl.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        state.seqLen = Number(b.dataset.seq);
        renderAll();
      });
    });

    const batchPresets = [1, 4, 16, 64, 128, 256];
    const batchEl = document.getElementById("batch-presets");
    batchEl.innerHTML = batchPresets
      .map((val) => `<button type="button" data-batch="${val}" class="chip mono ${state.batchSize === val ? "active" : ""}">${val}</button>`)
      .join("");
    batchEl.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        state.batchSize = Number(b.dataset.batch);
        renderAll();
      });
    });

    const kvWrap = document.getElementById("kv-style-buttons");
    kvWrap.innerHTML = MC.KV_STYLES.map(
      (st) => `<button type="button" data-kv="${st.id}" class="seg-btn ${state.kvOverride === st.id ? "active" : ""}">${st.label}</button>`
    ).join("");
    kvWrap.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        state.kvOverride = b.dataset.kv;
        renderAll();
      });
    });

    const phWrap = document.getElementById("phase-buttons");
    phWrap.innerHTML = MC.PHASES.map(
      (ph) => `<button type="button" data-phase="${ph.id}" class="seg-btn ${state.phase === ph.id ? "active" : ""}">${ph.label}</button>`
    ).join("");
    phWrap.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        state.phase = b.dataset.phase;
        renderAll();
      });
    });
  }

  function syncInputs() {
    document.getElementById("seq-input").value = state.seqLen;
    document.getElementById("seq-slider").value = Math.log2(Math.max(512, state.seqLen)).toFixed(2);
    document.getElementById("batch-input").value = state.batchSize;
    document.getElementById("batch-slider").value = state.batchSize;
    document.getElementById("weight-dtype").value = String(state.weightBpp);
    document.getElementById("kv-dtype").value = String(state.kvBpp);
    document.getElementById("state-ckpt-toggle").checked = state.stateCkptEnabled;
    document.getElementById("state-ckpt-interval").value = String(state.stateCkptInterval);
    document.getElementById("state-ckpt-interval").disabled = !state.stateCkptEnabled;
    document.getElementById("state-ckpt-bpp").value = String(state.stateBpp);
    document.getElementById("flash-attn-toggle").checked = state.flashAttn;
    document.getElementById("gpu-select").value = state.gpuId;
    document.getElementById("tp-select").value = String(state.tp);

    const tblSeq = document.getElementById("tbl-seq-select");
    if (![...tblSeq.options].some((o) => Number(o.value) === state.seqLen)) {
      const customOpt = tblSeq.querySelector('option[data-custom="1"]') || document.createElement("option");
      customOpt.value = String(state.seqLen);
      customOpt.textContent = `${MC.fmtTok(state.seqLen)} (${state.seqLen.toLocaleString()})`;
      customOpt.dataset.custom = "1";
      if (!customOpt.parentNode) tblSeq.appendChild(customOpt);
    }
    tblSeq.value = String(state.seqLen);
    document.getElementById("tbl-batch-input").value = state.batchSize;
    document.getElementById("tbl-weight-dtype").value = String(state.weightBpp);
    document.getElementById("tbl-kv-dtype").value = String(state.kvBpp);
    const ckptVal = state.stateCkptEnabled ? String(state.stateCkptInterval) : "0";
    document.getElementById("tbl-state-ckpt").value = ckptVal;
    document.getElementById("kv-cmp-state-ckpt").value = ckptVal;
    document.getElementById("tbl-phase-select").value = state.phase;
    document.getElementById("tbl-gpu-select").value = state.gpuId;
    document.getElementById("tbl-tp-select").value = String(state.tp);

    document.querySelectorAll(".axis-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.axis === state.chartAxis);
    });
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tabBtn === state.tab);
    });
  }

  function renderCalculator() {
    const model = getModel();
    const gpu = getGpu();
    const res = MC.calculateFor(model, state);
    const clusterVram = gpu.vram * state.tp;
    const perGpuGiB = res.totalGiB / state.tp;
    const isOverMaxCtx = state.seqLen > model.maxCtx;
    const isStateful = res.style === "Hybrid SSM";

    document.getElementById("model-spec-banner").innerHTML = `
      <div class="row-between" style="margin-bottom: 6px;">
        <span style="font-weight: 600;">${model.org} · ${model.release}</span>
        <span class="badge mono" style="color: ${isStateful ? "var(--series-4)" : "var(--series-kv)"};">${model.nativeKv}</span>
      </div>
      <div class="grid-2 mono muted" style="gap: 4px 8px; margin-bottom: 6px;">
        <span>Arch: <strong style="color: var(--text-main);">${model.arch}</strong></span>
        <span>Params: <strong style="color: var(--text-main);">${model.totalParamsB}B / ${model.activeParamsB}B</strong></span>
        <span>Layers: <strong style="color: var(--text-main);">${model.layers}</strong></span>
        <span>Hidden: <strong style="color: var(--text-main);">${model.hidden}</strong></span>
        <span>Heads: <strong style="color: var(--text-main);">${model.nq}Q / ${model.nkv}KV</strong></span>
        <span>Max Ctx: <strong style="color: ${isOverMaxCtx ? "var(--status-warn)" : "var(--text-main)"};">${MC.fmtTok(model.maxCtx)}</strong></span>
      </div>
      <div class="muted">${model.note}${isOverMaxCtx ? ` · <span style="color: var(--status-warn);">SeqLen이 MaxCtx 초과</span>` : ""}</div>
    `;

    document.getElementById("active-kv-label").textContent =
      state.kvOverride === "Native" ? `Native (${res.style})` : `${res.style} (Override)`;

    // Update State Checkpoint Box
    const ckptBox = document.getElementById("state-ckpt-box");
    const ckptBadge = document.getElementById("state-ckpt-badge");
    const ckptSummary = document.getElementById("state-ckpt-summary");
    ckptBox.classList.toggle("is-active", isStateful);
    ckptBox.classList.toggle("is-inactive", !isStateful);

    if (isStateful) {
      const ckpts = Math.max(0, res.stateSlots - 1);
      ckptBadge.style.color = "var(--series-4)";
      ckptBadge.textContent = `Active · ${res.stateSlots} states/req`;
      ckptSummary.innerHTML = state.stateCkptEnabled
        ? `1 live + <strong>${ckpts} ckpts</strong> = ${res.stateSlots} states/req (State ${MC.fmtGiB(res.stateGiB)})`
        : `OFF · 1 live state only (${MC.fmtGiB(res.stateGiB)}) · No rollback`;
    } else {
      ckptBadge.style.color = "var(--text-muted)";
      ckptBadge.textContent = "Non-Stateful";
      ckptSummary.textContent = "Hybrid SSM 선택 시 State + Checkpoint 메모리 반영";
    }

    const ratio = res.totalGiB / clusterVram;
    const fitBadge = document.getElementById("fit-badge");
    fitBadge.className = "status-pill " + (ratio <= 0.85 ? "status-ok" : ratio <= 1.0 ? "status-warn" : "status-err");
    fitBadge.textContent = (ratio <= 0.85 ? "Fits" : ratio <= 1.0 ? "Tight" : "OOM") + ` (${(ratio * 100).toFixed(0)}%)`;

    document.getElementById("kpi-total").textContent = MC.fmtGiB(res.totalGiB);
    document.getElementById("kpi-per-gpu").textContent = `${MC.fmtGiB(perGpuGiB)} / GPU (TP=${state.tp})`;

    const wPct = (res.weightGiB / res.totalGiB) * 100;
    const kvPct = (res.kvGiB / res.totalGiB) * 100;
    const attnPct = (res.attnKvGiB / res.totalGiB) * 100;
    const statePct = (res.stateGiB / res.totalGiB) * 100;
    const aPct = (res.actGiB / res.totalGiB) * 100;

    document.getElementById("kpi-weight").textContent = MC.fmtGiB(res.weightGiB);
    document.getElementById("kpi-weight-pct").textContent = `${wPct.toFixed(1)}%`;
    document.getElementById("kpi-weight-note").textContent =
      model.arch === "MoE" ? `All ${model.totalParamsB}B experts loaded` : `${model.totalParamsB}B dense weights`;

    document.getElementById("kpi-kv-title").textContent = res.stateGiB > 0 ? "KV + State Cache" : "KV Cache";
    document.getElementById("kpi-kv").textContent = MC.fmtGiB(res.kvGiB);
    document.getElementById("kpi-kv-pct").textContent = `${kvPct.toFixed(1)}%`;
    const kvSavingPct = res.mhaGiB > 0 ? (1 - res.kvGiB / res.mhaGiB) * 100 : 0;
    if (res.stateGiB > 0) {
      document.getElementById("kpi-kv-saving").innerHTML =
        `<span style="color: var(--series-kv);">KV ${MC.fmtGiB(res.attnKvGiB)}</span> + <span style="color: var(--series-4);">State ${MC.fmtGiB(res.stateGiB)} (${res.stateSlots}×)</span>`;
    } else {
      document.getElementById("kpi-kv-saving").textContent =
        res.style === "MHA"
          ? `Baseline MHA (${MC.fmtGiB(res.mhaGiB)})`
          : `${kvSavingPct >= 0 ? "-" + kvSavingPct.toFixed(1) : "+" + Math.abs(kvSavingPct).toFixed(1)}% vs MHA (${MC.fmtGiB(res.mhaGiB)})`;
    }

    document.getElementById("kpi-act").textContent = MC.fmtGiB(res.actGiB);
    document.getElementById("kpi-act-pct").textContent = `${aPct.toFixed(1)}%`;
    document.getElementById("kpi-act-note").textContent = `${state.phase} · ${state.flashAttn ? "FlashAttn ON" : "Standard Attn"}`;

    const maxScale = Math.max(clusterVram, res.totalGiB);
    const wBarPct = (res.weightGiB / maxScale) * 100;
    const kvBarPct = (res.attnKvGiB / maxScale) * 100;
    const stBarPct = (res.stateGiB / maxScale) * 100;
    const aBarPct = (res.actGiB / maxScale) * 100;

    const barW = document.getElementById("bar-weight");
    const barK = document.getElementById("bar-kv");
    const barS = document.getElementById("bar-state");
    const barA = document.getElementById("bar-act");

    barW.style.width = `${wBarPct}%`;
    barW.textContent = wBarPct > 11 ? `${wPct.toFixed(0)}%` : "";
    barK.style.width = `${kvBarPct}%`;
    barK.textContent = kvBarPct > 10 ? `${attnPct.toFixed(0)}%` : "";
    barS.style.width = `${stBarPct}%`;
    barS.textContent = stBarPct > 10 ? `${statePct.toFixed(0)}%` : "";
    barA.style.width = `${aBarPct}%`;
    barA.textContent = aBarPct > 10 ? `${aPct.toFixed(0)}%` : "";

    document.getElementById("legend-state").style.opacity = res.stateGiB > 0 ? "1" : "0.45";

    const minGpusNeeded = Math.ceil(res.totalGiB / gpu.vram);
    document.getElementById("vram-fit-summary").textContent =
      ratio <= 1
        ? `${state.tp}× ${gpu.name} (${clusterVram} GiB) 내 적재 가능 · 여유 VRAM ${MC.fmtGiB(clusterVram - res.totalGiB)}`
        : `클러스터 한계(${clusterVram} GiB) 초과 · 최소 ${minGpusNeeded}× ${gpu.name} 필요 (+${MC.fmtGiB(res.totalGiB - clusterVram)} 부족)`;

    document.getElementById("bar-scale-labels").innerHTML = `
      <span>0 GiB</span>
      <span>Used: ${MC.fmtGiB(res.totalGiB)}</span>
      <span>Limit: ${clusterVram} GiB (${state.tp}× ${gpu.vram}GB)</span>
    `;

    renderScalingChart(model, clusterVram, res);

    const formulas = MC.getFormulaSummary(model, res, state);
    document.getElementById("formula-breakdown").innerHTML = `
      <div class="subpanel">
        <div style="font-weight: 600; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
          <span class="dot" style="background: var(--series-weight);"></span>Weight Formula
        </div>
        <div class="mono muted" style="word-break: break-word;">${formulas.weight}</div>
      </div>
      <div class="subpanel">
        <div style="font-weight: 600; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
          <span class="dot" style="background: ${isStateful ? "var(--series-4)" : "var(--series-kv)"};"></span>${isStateful ? "KV + State Checkpoints" : `KV Cache (${res.style})`}
        </div>
        <div class="mono muted" style="word-break: break-word;">${formulas.kv}</div>
      </div>
      <div class="subpanel">
        <div style="font-weight: 600; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
          <span class="dot" style="background: var(--series-act);"></span>Activation (${state.phase})
        </div>
        <div class="mono muted" style="word-break: break-word;">${formulas.act}</div>
      </div>
    `;
  }

  function renderScalingChart(model, clusterVram, currentRes) {
    const wrap = document.getElementById("scaling-chart-wrap");
    const isSeq = state.chartAxis === "seq";
    const points = isSeq
      ? [1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072, 262144, 524288, 1048576]
      : [1, 2, 4, 8, 16, 32, 64, 128, 256];

    const data = points.map((x) => {
      const r = MC.calculateFor(model, {
        ...state,
        seqLen: isSeq ? x : state.seqLen,
        batchSize: isSeq ? state.batchSize : x
      });
      return { x, label: isSeq ? MC.fmtTok(x) : String(x), ...r };
    });

    const hasState = currentRes.style === "Hybrid SSM";
    const maxY = Math.max(clusterVram * 1.12, ...data.map((d) => d.totalGiB)) * 1.05;
    const W = 680;
    const H = 250;
    const pad = { top: 18, right: 20, bottom: 34, left: 60 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const xPos = (i) => pad.left + (i / (data.length - 1)) * plotW;
    const yPos = (val) => pad.top + plotH - (val / maxY) * plotH;
    const buildPath = (key) => data.map((d, i) => `${i === 0 ? "M" : "L"}${xPos(i).toFixed(1)},${yPos(d[key]).toFixed(1)}`).join(" ");

    const currentVal = isSeq ? state.seqLen : state.batchSize;
    let currentIdx = data.findIndex((d) => d.x >= currentVal);
    if (currentIdx === -1) currentIdx = data.length - 1;
    let markerX = xPos(currentIdx);
    if (currentIdx > 0 && data[currentIdx].x !== currentVal) {
      const prev = data[currentIdx - 1];
      const next = data[currentIdx];
      const frac = isSeq
        ? (Math.log2(currentVal) - Math.log2(prev.x)) / (Math.log2(next.x) - Math.log2(prev.x))
        : (currentVal - prev.x) / (next.x - prev.x);
      markerX = xPos(currentIdx - 1) + Math.max(0, Math.min(1, frac)) * (xPos(currentIdx) - xPos(currentIdx - 1));
    }

    const crossover = data.find((d) => d.kvGiB > d.weightGiB);
    const maxFitPoint = [...data].reverse().find((d) => d.totalGiB <= clusterVram);
    const insightEl = document.getElementById("scaling-insight");
    if (isSeq) {
      if (hasState) {
        insightEl.textContent = state.stateCkptEnabled
          ? `Checkpoint 주기(${MC.fmtTok(state.stateCkptInterval)})마다 State 저장으로 긴 컨텍스트에서 보라색 State 선이 선형 증가 · 최대 수용 SeqLen ≈ ${maxFitPoint ? maxFitPoint.label : "< 1K"}`
          : `Checkpoint OFF로 State 메모리 고정 · 최대 수용 SeqLen ≈ ${maxFitPoint ? maxFitPoint.label : "< 1K"}`;
      } else {
        insightEl.textContent = crossover
          ? `KV Cache가 ${crossover.label}부터 Weight(${MC.fmtGiB(data[0].weightGiB)})를 추월 · 최대 수용 SeqLen ≈ ${maxFitPoint ? maxFitPoint.label : "< 1K"}`
          : `전 구간에서 Weight(${MC.fmtGiB(data[0].weightGiB)}) 비중이 KV보다 큼 · 최대 수용 SeqLen ≈ ${maxFitPoint ? maxFitPoint.label : "< 1K"}`;
      }
    } else {
      insightEl.textContent = `Batch Size 증가 시 Weight는 고정되고 KV/State/Activation이 선형 증가 · 최대 수용 Batch ≈ ${maxFitPoint ? maxFitPoint.label : "0 (OOM)"}`;
    }

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxY * t);
    const limitY = yPos(clusterVram);

    wrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" style="width: 100%; height: auto; display: block; user-select: none;">
        ${yTicks
          .map((val) => {
            const y = yPos(val);
            return `
              <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--border-sub)" stroke-width="1" />
              <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="12" fill="var(--text-muted)" class="mono">${Math.round(val)}G</text>
            `;
          })
          .join("")}
        <line x1="${pad.left}" y1="${limitY}" x2="${W - pad.right}" y2="${limitY}" stroke="var(--status-err)" stroke-width="1.5" stroke-dasharray="5,4" />
        <text x="${W - pad.right - 4}" y="${Math.max(pad.top + 12, limitY - 5)}" text-anchor="end" font-size="12" fill="var(--status-err)" class="mono">VRAM Limit (${clusterVram} GiB)</text>

        <path d="${buildPath("weightGiB")}" fill="none" stroke="var(--series-weight)" stroke-width="2" />
        <path d="${buildPath("attnKvGiB")}" fill="none" stroke="var(--series-kv)" stroke-width="2.2" />
        ${hasState ? `<path d="${buildPath("stateGiB")}" fill="none" stroke="var(--series-4)" stroke-width="2.2" stroke-dasharray="6,3" />` : ""}
        <path d="${buildPath("actGiB")}" fill="none" stroke="var(--series-act)" stroke-width="2" />
        <path d="${buildPath("totalGiB")}" fill="none" stroke="var(--text-main)" stroke-width="2.5" />

        <line x1="${markerX}" y1="${pad.top}" x2="${markerX}" y2="${H - pad.bottom}" stroke="var(--text-muted)" stroke-width="1.5" stroke-dasharray="3,3" />
        <text x="${Math.min(W - pad.right - 42, Math.max(pad.left + 42, markerX))}" y="${pad.top + 12}" text-anchor="middle" font-size="12" fill="var(--text-main)" font-weight="600" class="mono">Now (${isSeq ? MC.fmtTok(state.seqLen) : "B=" + state.batchSize})</text>

        ${data
          .map((d, i) => {
            const x = xPos(i);
            const showLabel = !isSeq || i % 2 === 0 || i === data.length - 1;
            return `
              ${showLabel ? `<text x="${x}" y="${H - 10}" text-anchor="middle" font-size="12" fill="var(--text-muted)" class="mono">${d.label}</text>` : ""}
              <circle cx="${x}" cy="${yPos(d.totalGiB)}" r="3.5" fill="var(--text-main)" />
              <rect data-idx="${i}" x="${x - plotW / (data.length * 2)}" y="${pad.top}" width="${plotW / data.length}" height="${plotH}" fill="transparent" style="cursor: crosshair;" class="chart-hit" />
            `;
          })
          .join("")}
      </svg>
      <div id="chart-tooltip" class="subpanel mono hidden" style="margin-top: 8px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; font-size: 12px;"></div>
      <div class="legend-row" style="margin-top: 8px;">
        <span class="legend-item"><span class="dot" style="background: var(--text-main); height: 2px; width: 12px;"></span>Total</span>
        <span class="legend-item"><span class="dot" style="background: var(--series-weight); height: 2px; width: 12px;"></span>Weights</span>
        <span class="legend-item"><span class="dot" style="background: var(--series-kv); height: 2px; width: 12px;"></span>Attn KV</span>
        ${hasState ? `<span class="legend-item"><span class="dot" style="background: var(--series-4); height: 2px; width: 12px;"></span>State + Ckpts</span>` : ""}
        <span class="legend-item"><span class="dot" style="background: var(--series-act); height: 2px; width: 12px;"></span>Activation</span>
      </div>
    `;

    const tooltip = wrap.querySelector("#chart-tooltip");
    wrap.querySelectorAll(".chart-hit").forEach((rect) => {
      rect.addEventListener("mouseenter", () => {
        const d = data[Number(rect.dataset.idx)];
        tooltip.classList.remove("hidden");
        tooltip.innerHTML = `
          <strong>${isSeq ? "SeqLen=" + d.label : "Batch=" + d.label}</strong>
          <span>Total: <strong>${MC.fmtGiB(d.totalGiB)}</strong></span>
          <span style="color: var(--series-weight);">W: ${MC.fmtGiB(d.weightGiB)}</span>
          <span style="color: var(--series-kv);">KV: ${MC.fmtGiB(d.attnKvGiB)}</span>
          ${hasState ? `<span style="color: var(--series-4);">State: ${MC.fmtGiB(d.stateGiB)} (${d.stateSlots}×)</span>` : ""}
          <span style="color: var(--series-act);">Act: ${MC.fmtGiB(d.actGiB)}</span>
        `;
      });
    });
  }

  function computeTableRows() {
    const gpu = getGpu();
    const clusterVram = gpu.vram * state.tp;
    return MODELS.map((m) => {
      const calcOpts = { ...state, kvOverride: "Native" };
      const r = MC.calculateFor(m, calcOpts);
      const perGpuGiB = r.totalGiB / state.tp;
      const fitRatio = r.totalGiB / clusterVram;
      const minGpus = Math.ceil(r.totalGiB / gpu.vram);
      const maxBatch = MC.calcMaxBatch(m, calcOpts, clusterVram);
      const mhaSavingPct = r.mhaGiB > 0 ? (1 - r.kvGiB / r.mhaGiB) * 100 : 0;
      return {
        model: m,
        name: m.name,
        arch: m.arch,
        totalParamsB: m.totalParamsB,
        nativeKv: m.nativeKv,
        maxCtx: m.maxCtx,
        weightGiB: r.weightGiB,
        attnKvGiB: r.attnKvGiB,
        stateGiB: r.stateGiB,
        stateSlots: r.stateSlots,
        kvGiB: r.kvGiB,
        mhaSavingPct,
        actGiB: r.actGiB,
        totalGiB: r.totalGiB,
        perGpuGiB,
        fitRatio,
        minGpus,
        maxBatch
      };
    });
  }

  function getFilteredSortedTableRows() {
    const q = state.tableSearch.trim().toLowerCase();
    const all = computeTableRows();
    const filtered = all.filter((row) => {
      const m = row.model;
      const matchQ = !q || m.name.toLowerCase().includes(q) || m.org.toLowerCase().includes(q) || m.nativeKv.toLowerCase().includes(q) || m.arch.toLowerCase().includes(q);
      const matchOrg = state.tableOrg === "All" || m.org === state.tableOrg;
      const matchKv = state.tableKv === "All" || m.nativeKv === state.tableKv;
      const matchArch = state.tableArch === "All" || m.arch === state.tableArch;
      const matchFit = state.tableFit === "All" || (state.tableFit === "Fits" ? row.fitRatio <= 1.0 : row.fitRatio > 1.0);
      return matchQ && matchOrg && matchKv && matchArch && matchFit;
    });

    const dir = state.sortDir === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      const va = a[state.sortKey];
      const vb = b[state.sortKey];
      if (typeof va === "string") return va.localeCompare(vb) * dir;
      return (va - vb) * dir;
    });
    return { all, filtered };
  }

  function renderAllModelsTable() {
    const gpu = getGpu();
    const clusterVram = gpu.vram * state.tp;
    document.getElementById("catalog-subtitle").textContent =
      `현재 조건(Batch=${state.batchSize}, SeqLen=${MC.fmtTok(state.seqLen)}, Weight=${state.weightBpp}B, KV=${state.kvBpp}B, State Ckpt=${getStatePolicyLabel()}, ${state.phase}) 기준 전체 모델 비교`;

    const checked = MODELS.filter((m) => state.checkedModels.includes(m.id));
    document.getElementById("catalog-checked-count").textContent = `${checked.length} / 4 selected`;
    const checkedCalc = checked.map((m) => ({ m, r: MC.calculateFor(m, { ...state, kvOverride: "Native" }) }));
    const maxCatGiB = Math.max(...checkedCalc.map((x) => x.r.totalGiB), 1);

    document.getElementById("catalog-compare-bars").innerHTML = checkedCalc
      .map(({ m, r }) => {
        const wP = (r.weightGiB / maxCatGiB) * 100;
        const kP = (r.attnKvGiB / maxCatGiB) * 100;
        const sP = (r.stateGiB / maxCatGiB) * 100;
        const aP = (r.actGiB / maxCatGiB) * 100;
        const kvTxt = r.stateGiB > 0
          ? `KV ${MC.fmtGiB(r.attnKvGiB)} · State ${MC.fmtGiB(r.stateGiB)}`
          : `KV ${MC.fmtGiB(r.kvGiB)}`;
        return `
          <div style="display: flex; flex-direction: column; gap: 4px;">
            <div class="row-between" style="flex-wrap: wrap; font-size: 12px;">
              <span><strong>${m.name}</strong> <span class="muted">(${m.org} · ${m.nativeKv})</span></span>
              <span class="mono">${MC.fmtGiB(r.totalGiB)} <span class="muted">(W ${MC.fmtGiB(r.weightGiB)} · ${kvTxt})</span></span>
            </div>
            <div class="stacked-bar" style="height: 16px;">
              <div class="stacked-seg" style="width: ${wP}%; background: var(--series-weight);"></div>
              <div class="stacked-seg" style="width: ${kP}%; background: var(--series-kv);"></div>
              <div class="stacked-seg state-stripe" style="width: ${sP}%;"></div>
              <div class="stacked-seg" style="width: ${aP}%; background: var(--series-act);"></div>
            </div>
          </div>
        `;
      })
      .join("");

    const { all, filtered } = getFilteredSortedTableRows();
    const fitsCount = filtered.filter((r) => r.fitRatio <= 1.0).length;
    document.getElementById("table-stats-strip").innerHTML = `
      <span>표시 중: <strong style="color: var(--text-main);">${filtered.length}</strong> / ${all.length} 모델</span>
      <span>적재 가능(Fits): <strong style="color: var(--status-ok);">${fitsCount}개</strong> · OOM: <strong style="color: var(--status-err);">${filtered.length - fitsCount}개</strong></span>
      <span>State Ckpt: <strong style="color: var(--series-4);">${getStatePolicyLabel()}</strong></span>
      <span>타깃 클러스터: <strong style="color: var(--text-main);">${state.tp}× ${gpu.name} (${clusterVram} GiB)</strong></span>
    `;

    const cols = [
      { key: null, label: "Cmp", align: "left", sticky: false },
      { key: "name", label: "Model", align: "left", sticky: true },
      { key: "arch", label: "Arch", align: "left" },
      { key: "totalParamsB", label: "Params (Tot/Act)", align: "left" },
      { key: "nativeKv", label: "Attention / KV", align: "left" },
      { key: "maxCtx", label: "Max Ctx", align: "right" },
      { key: "weightGiB", label: "Weights", align: "right" },
      { key: "kvGiB", label: "KV / State", align: "right" },
      { key: "actGiB", label: "Activation", align: "right" },
      { key: "totalGiB", label: "Total Memory", align: "right" },
      { key: "perGpuGiB", label: "Per-GPU", align: "right" },
      { key: "fitRatio", label: "Cluster Fit", align: "right" },
      { key: "maxBatch", label: "Max Batch", align: "right" },
      { key: null, label: "Action", align: "right" }
    ];

    const thead = document.getElementById("all-models-thead");
    thead.innerHTML = `<tr>${cols
      .map((c) => {
        const cls = [c.align === "right" ? "num-right" : "", c.sticky ? "col-sticky" : ""].filter(Boolean).join(" ");
        if (!c.key) return `<th class="${cls}">${c.label}</th>`;
        const isSorted = state.sortKey === c.key;
        const arrow = isSorted ? (state.sortDir === "asc" ? "↑" : "↓") : "↕";
        return `<th class="${cls}"><button type="button" class="sort-btn ${isSorted ? "is-sorted" : ""}" data-sort="${c.key}">${c.label} <span style="opacity: ${isSorted ? "1" : "0.45"};">${arrow}</span></button></th>`;
      })
      .join("")}</tr>`;

    thead.querySelectorAll(".sort-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.sort;
        if (state.sortKey === k) {
          state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
        } else {
          state.sortKey = k;
          state.sortDir = k === "name" || k === "arch" || k === "nativeKv" ? "asc" : "desc";
        }
        renderAllModelsTable();
      });
    });

    const tbody = document.getElementById("catalog-tbody");
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="14" class="muted" style="text-align: center; padding: 24px;">조건에 맞는 모델이 없습니다.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((row) => {
        const m = row.model;
        const isChecked = state.checkedModels.includes(m.id);
        const isLoaded = m.id === state.modelId;
        const overCtx = state.seqLen > m.maxCtx;
        const fitCls = row.fitRatio <= 0.85 ? "status-ok" : row.fitRatio <= 1.0 ? "status-warn" : "status-err";
        const fitLabel = row.fitRatio <= 0.85 ? "Fits" : row.fitRatio <= 1.0 ? "Tight" : "OOM";
        const wP = (row.weightGiB / row.totalGiB) * 100;
        const kP = (row.attnKvGiB / row.totalGiB) * 100;
        const sP = (row.stateGiB / row.totalGiB) * 100;
        const aP = (row.actGiB / row.totalGiB) * 100;

        const kvSubLine = row.stateGiB > 0
          ? `<div style="color: var(--series-4);">State ${MC.fmtGiB(row.stateGiB)} (${row.stateSlots}×)</div>`
          : `<div class="muted">${row.mhaSavingPct >= 0 ? "-" + row.mhaSavingPct.toFixed(0) : "+" + Math.abs(row.mhaSavingPct).toFixed(0)}% MHA</div>`;

        return `
          <tr class="${isLoaded ? "is-loaded" : ""}">
            <td><input type="checkbox" data-cmp-id="${m.id}" ${isChecked ? "checked" : ""} class="cmp-check" style="accent-color: var(--text-main); cursor: pointer;" /></td>
            <td class="col-sticky">
              <div style="font-weight: 600; white-space: nowrap;">${m.name}</div>
              <div class="muted" style="white-space: nowrap;">${m.org} · ${m.release}</div>
            </td>
            <td style="white-space: nowrap;"><span class="badge">${m.arch}</span></td>
            <td class="mono" style="white-space: nowrap;">${m.totalParamsB}B / ${m.activeParamsB}B</td>
            <td style="white-space: nowrap;">
              <span class="badge mono" style="color: ${row.stateGiB > 0 ? "var(--series-4)" : "var(--series-kv)"};">${m.nativeKv}</span>
              <div class="muted mono" style="margin-top: 2px;">${MC.getKvSpecLabel(m)}</div>
            </td>
            <td class="num-right mono" style="color: ${overCtx ? "var(--status-warn)" : "inherit"};">${MC.fmtTok(m.maxCtx)}</td>
            <td class="num-right mono">${MC.fmtGiB(row.weightGiB)}</td>
            <td class="num-right mono">
              <div>${MC.fmtGiB(row.kvGiB)}</div>
              ${kvSubLine}
            </td>
            <td class="num-right mono">${MC.fmtGiB(row.actGiB)}</td>
            <td class="num-right mono">
              <div><strong>${MC.fmtGiB(row.totalGiB)}</strong></div>
              <div class="mini-bar" title="W ${wP.toFixed(0)}% / AttnKV ${kP.toFixed(0)}% / State ${sP.toFixed(0)}% / Act ${aP.toFixed(0)}%">
                <span style="width: ${wP}%; background: var(--series-weight);"></span>
                <span style="width: ${kP}%; background: var(--series-kv);"></span>
                <span class="state-stripe" style="width: ${sP}%;"></span>
                <span style="width: ${aP}%; background: var(--series-act);"></span>
              </div>
            </td>
            <td class="num-right mono">${MC.fmtGiB(row.perGpuGiB)}</td>
            <td class="num-right mono">
              <span class="status-pill ${fitCls}">${fitLabel} ${(row.fitRatio * 100).toFixed(0)}%</span>
              <div class="muted" style="margin-top: 2px;">Min ${row.minGpus}× ${gpu.vram}G</div>
            </td>
            <td class="num-right mono"><strong>${row.maxBatch}</strong></td>
            <td class="num-right">
              <button type="button" data-load-id="${m.id}" class="btn ${isLoaded ? "btn-primary" : ""} load-model-btn">${isLoaded ? "Loaded" : "Load"}</button>
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll(".cmp-check").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.dataset.cmpId;
        if (cb.checked) {
          if (state.checkedModels.length >= 4) state.checkedModels.shift();
          state.checkedModels.push(id);
        } else if (state.checkedModels.length > 1) {
          state.checkedModels = state.checkedModels.filter((x) => x !== id);
        }
        renderAllModelsTable();
      });
    });

    tbody.querySelectorAll(".load-model-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.modelId = btn.dataset.loadId;
        state.orgFilter = "All";
        state.tab = "calculator";
        switchTabs();
        renderModelSelector();
        renderAll();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  }

  function exportCsv() {
    const { filtered } = getFilteredSortedTableRows();
    const header = ["Model", "Org", "Release", "Arch", "TotalParamsB", "ActiveParamsB", "KVStyle", "MaxCtx", "WeightsGiB", "AttnKVGiB", "StateGiB", "StateSlots", "TotalCacheGiB", "ActivationGiB", "TotalGiB", "PerGPUGiB", "FitPct", "MinGPUs", "MaxBatch"];
    const lines = [header.join(",")];
    filtered.forEach((r) => {
      const m = r.model;
      lines.push([
        `"${m.name}"`,
        `"${m.org}"`,
        m.release,
        `"${m.arch}"`,
        m.totalParamsB,
        m.activeParamsB,
        `"${m.nativeKv}"`,
        m.maxCtx,
        r.weightGiB.toFixed(2),
        r.attnKvGiB.toFixed(2),
        r.stateGiB.toFixed(2),
        r.stateSlots,
        r.kvGiB.toFixed(2),
        r.actGiB.toFixed(2),
        r.totalGiB.toFixed(2),
        r.perGpuGiB.toFixed(2),
        (r.fitRatio * 100).toFixed(1) + "%",
        r.minGpus,
        r.maxBatch
      ].join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "model-memory-comparison.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("CSV 파일이 다운로드되었습니다.");
  }

  async function copyMarkdownTable() {
    const { filtered } = getFilteredSortedTableRows();
    const header = `| Model | Org | Arch | Params (Tot/Act) | KV Style | Weights | Attn KV | State (Ckpt) | Act | Total | Min GPUs | Max Batch |`;
    const sep = `| :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`;
    const rows = filtered.map((r) => {
      const m = r.model;
      const stTxt = r.stateGiB > 0 ? `${MC.fmtGiB(r.stateGiB)} (${r.stateSlots}×)` : "-";
      return `| ${m.name} | ${m.org} | ${m.arch} | ${m.totalParamsB}B/${m.activeParamsB}B | ${m.nativeKv} | ${MC.fmtGiB(r.weightGiB)} | ${MC.fmtGiB(r.attnKvGiB)} | ${stTxt} | ${MC.fmtGiB(r.actGiB)} | **${MC.fmtGiB(r.totalGiB)}** | ${r.minGpus}× | ${r.maxBatch} |`;
    });
    const md = [header, sep, ...rows].join("\n");
    try {
      await navigator.clipboard.writeText(md);
      showToast("Markdown 비교표가 클립보드에 복사되었습니다.");
    } catch (_) {
      showToast("클립보드 복사 권한이 없습니다.");
    }
  }

  function renderKvCompare() {
    const model = getModel();
    const gpu = getGpu();
    const clusterVram = gpu.vram * state.tp;
    const ckptLabel = state.stateCkptEnabled ? `Ckpt ${MC.fmtTok(state.stateCkptInterval)}` : "Ckpt OFF";

    const entries = [
      { id: "MHA", label: "MHA", style: "MHA", ckpt: false, color: "var(--series-weight)" },
      { id: "GQA", label: "GQA", style: "GQA", ckpt: false, color: "var(--series-kv)" },
      { id: "MQA", label: "MQA", style: "MQA", ckpt: false, color: "var(--series-act)" },
      { id: "MLA", label: "MLA", style: "MLA", ckpt: false, color: "var(--series-5)" },
      { id: "Hybrid SWA", label: "Hybrid SWA", style: "Hybrid SWA", ckpt: false, color: "var(--series-6)" },
      { id: "Hybrid SSM (No Ckpt)", label: "Hybrid SSM (No Ckpt)", style: "Hybrid SSM", ckpt: false, color: "var(--text-muted)" },
      { id: "Hybrid SSM (Ckpt)", label: `Hybrid SSM (${ckptLabel})`, style: "Hybrid SSM", ckpt: true, color: "var(--series-4)" }
    ];

    document.getElementById("kv-compare-subtitle").textContent =
      `기준 모델: ${model.name} (L=${model.layers}, h=${model.hidden}) · Batch=${state.batchSize} · SeqLen=${MC.fmtTok(state.seqLen)} · KV=${state.kvBpp}B · State=${state.stateBpp}B`;

    const results = entries.map((e) => {
      const sOpts = { stateCkptEnabled: e.ckpt ? state.stateCkptEnabled : false, stateCkptInterval: state.stateCkptInterval, stateBpp: state.stateBpp };
      const kvBreak = MC.calcKVBreakdown(model, e.style, state.batchSize, state.seqLen, state.kvBpp, sOpts);
      const kvGiB = kvBreak.totalCacheBytes / MC.GIB;
      const attnGiB = kvBreak.attnKvBytes / MC.GIB;
      const stateGiB = kvBreak.stateBytes / MC.GIB;
      const weightGiB = (model.totalParamsB * 1e9 * state.weightBpp) / MC.GIB;
      const actGiB = MC.calcActivationBytes(model, e.style, state.batchSize, state.seqLen, state.phase, state.flashAttn) / MC.GIB;
      const remaining = clusterVram - weightGiB;
      const maxBatch = remaining > 0 ? Math.floor(remaining / Math.max(0.0001, (kvGiB + actGiB) / Math.max(1, state.batchSize))) : 0;
      const isNative = e.style === model.nativeKv && (e.style !== "Hybrid SSM" || e.ckpt === state.stateCkptEnabled);
      return { ...e, kvGiB, attnGiB, stateGiB, stateSlots: kvBreak.stateSlots, maxBatch, isNative };
    });

    const maxKV = Math.max(...results.map((r) => r.kvGiB), 0.01);
    const mhaKV = results[0].kvGiB;

    document.getElementById("kv-style-bars").innerHTML = results
      .map((r) => {
        const pct = Math.max(2, (r.kvGiB / maxKV) * 100);
        const ratioTxt = r.kvGiB > 0 ? `${(mhaKV / r.kvGiB).toFixed(1)}× smaller` : "-";
        const barContent = r.stateGiB > 0
          ? `<div style="display: flex; width: ${pct}%; height: 100%;">
               <div style="width: ${(r.attnGiB / r.kvGiB) * 100}%; background: var(--series-kv);"></div>
               <div class="state-stripe" style="width: ${(r.stateGiB / r.kvGiB) * 100}%;"></div>
             </div>`
          : `<div class="bar-fill" style="width: ${pct}%; background: ${r.color};"></div>`;

        return `
          <div style="display: flex; flex-direction: column; gap: 5px;">
            <div class="row-between" style="flex-wrap: wrap; font-size: 12px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <strong style="min-width: 155px;">${r.label}</strong>
                ${r.isNative ? `<span class="badge" style="color: var(--series-kv);">Native</span>` : ""}
                ${r.stateGiB > 0 ? `<span class="mono muted">(${r.stateSlots} states/req)</span>` : ""}
              </div>
              <div class="mono muted" style="display: flex; align-items: center; gap: 14px;">
                <span>${r.id === "MHA" ? "1.0× baseline" : ratioTxt}</span>
                <span>Max Batch: <strong style="color: var(--text-main);">${r.maxBatch}</strong></span>
                <strong style="color: var(--text-main); min-width: 86px; text-align: right;">${MC.fmtGiB(r.kvGiB)}</strong>
              </div>
            </div>
            <div class="bar-track">${barContent}</div>
          </div>
        `;
      })
      .join("");

    const seqPts = [2048, 4096, 8192, 16384, 32768, 65536, 131072, 262144];
    const curveData = entries.map((e) => {
      const sOpts = { stateCkptEnabled: e.ckpt ? state.stateCkptEnabled : false, stateCkptInterval: state.stateCkptInterval, stateBpp: state.stateBpp };
      return {
        label: e.label,
        color: e.color,
        dashed: e.id === "Hybrid SSM (No Ckpt)",
        vals: seqPts.map((s) => MC.calcKVBytes(model, e.style, state.batchSize, s, state.kvBpp, sOpts) / MC.GIB)
      };
    });

    const maxY = Math.max(...curveData.flatMap((c) => c.vals), 1);
    const W = 680;
    const H = 250;
    const pad = { top: 16, right: 20, bottom: 34, left: 64 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const xPos = (i) => pad.left + (i / (seqPts.length - 1)) * plotW;
    const yPos = (v) => pad.top + plotH - (v / maxY) * plotH;
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxY * t);

    document.getElementById("kv-multi-curve-wrap").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" style="width: 100%; height: auto; display: block;">
        ${yTicks
          .map((val) => {
            const y = yPos(val);
            return `
              <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--border-sub)" stroke-width="1" />
              <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="12" fill="var(--text-muted)" class="mono">${Math.round(val)}G</text>
            `;
          })
          .join("")}
        ${curveData
          .map((c) => {
            const d = c.vals.map((v, i) => `${i === 0 ? "M" : "L"}${xPos(i).toFixed(1)},${yPos(v).toFixed(1)}`).join(" ");
            return `<path d="${d}" fill="none" stroke="${c.color}" stroke-width="2.2" ${c.dashed ? 'stroke-dasharray="5,4"' : ""} />`;
          })
          .join("")}
        ${seqPts
          .map((s, i) => `<text x="${xPos(i)}" y="${H - 10}" text-anchor="middle" font-size="12" fill="var(--text-muted)" class="mono">${MC.fmtTok(s)}</text>`)
          .join("")}
      </svg>
      <div class="legend-row" style="margin-top: 8px;">
        ${curveData.map((c) => `<span class="legend-item"><span class="dot" style="background: ${c.color};"></span>${c.label}</span>`).join("")}
      </div>
    `;
  }

  function switchTabs() {
    document.getElementById("tab-calculator").classList.toggle("hidden", state.tab !== "calculator");
    document.getElementById("all-models-section").classList.toggle("hidden", state.tab !== "calculator" && state.tab !== "table");
    document.getElementById("table-inline-controls").classList.toggle("hidden", state.tab !== "table");
    document.getElementById("tab-kv-compare").classList.toggle("hidden", state.tab !== "kv-compare");
  }

  function renderAll() {
    syncInputs();
    renderPresetsAndButtons();
    if (state.tab === "calculator") renderCalculator();
    if (state.tab === "calculator" || state.tab === "table") renderAllModelsTable();
    if (state.tab === "kv-compare") renderKvCompare();
    syncQueryUrl();
  }

  function applyStateCkptSelectValue(val) {
    const n = Number(val);
    if (n <= 0) {
      state.stateCkptEnabled = false;
    } else {
      state.stateCkptEnabled = true;
      state.stateCkptInterval = n;
    }
    renderAll();
  }

  function bindEvents() {
    document.querySelectorAll(".theme-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyTheme(btn.dataset.themeBtn));
    });

    document.getElementById("copy-link-btn").addEventListener("click", async () => {
      syncQueryUrl();
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast("현재 계산 조건 링크가 복사되었습니다.");
      } catch (_) {
        showToast("주소창의 URL을 복사해주세요.");
      }
    });

    document.getElementById("jump-to-table-btn").addEventListener("click", () => {
      document.getElementById("all-models-section").scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("model-search").addEventListener("input", (e) => {
      state.modelSearch = e.target.value;
      renderModelSelector();
      renderAll();
    });

    document.getElementById("model-select").addEventListener("change", (e) => {
      if (e.target.value) {
        state.modelId = e.target.value;
        renderAll();
      }
    });

    document.getElementById("seq-slider").addEventListener("input", (e) => {
      const raw = Math.round(Math.pow(2, Number(e.target.value)));
      state.seqLen = Math.max(512, Math.min(1048576, Math.round(raw / 512) * 512));
      renderAll();
    });

    document.getElementById("seq-input").addEventListener("change", (e) => {
      state.seqLen = Math.max(512, Math.min(1048576, Number(e.target.value) || 32768));
      renderAll();
    });

    document.getElementById("batch-slider").addEventListener("input", (e) => {
      state.batchSize = Number(e.target.value);
      renderAll();
    });

    document.getElementById("batch-input").addEventListener("change", (e) => {
      state.batchSize = Math.max(1, Math.min(256, Number(e.target.value) || 1));
      renderAll();
    });

    document.getElementById("weight-dtype").addEventListener("change", (e) => {
      state.weightBpp = Number(e.target.value);
      renderAll();
    });

    document.getElementById("kv-dtype").addEventListener("change", (e) => {
      state.kvBpp = Number(e.target.value);
      renderAll();
    });

    document.getElementById("state-ckpt-toggle").addEventListener("change", (e) => {
      state.stateCkptEnabled = e.target.checked;
      renderAll();
    });

    document.getElementById("state-ckpt-interval").addEventListener("change", (e) => {
      state.stateCkptInterval = Number(e.target.value) || 1024;
      renderAll();
    });

    document.getElementById("state-ckpt-bpp").addEventListener("change", (e) => {
      state.stateBpp = Number(e.target.value) || 2;
      renderAll();
    });

    document.getElementById("flash-attn-toggle").addEventListener("change", (e) => {
      state.flashAttn = e.target.checked;
      renderAll();
    });

    document.getElementById("gpu-select").addEventListener("change", (e) => {
      state.gpuId = e.target.value;
      renderAll();
    });

    document.getElementById("tp-select").addEventListener("change", (e) => {
      state.tp = Number(e.target.value);
      renderAll();
    });

    // Inline controls on All Models Table & KV Compare
    document.getElementById("tbl-seq-select").addEventListener("change", (e) => {
      state.seqLen = Number(e.target.value);
      renderAll();
    });
    document.getElementById("tbl-batch-input").addEventListener("change", (e) => {
      state.batchSize = Math.max(1, Math.min(256, Number(e.target.value) || 1));
      renderAll();
    });
    document.getElementById("tbl-weight-dtype").addEventListener("change", (e) => {
      state.weightBpp = Number(e.target.value);
      renderAll();
    });
    document.getElementById("tbl-kv-dtype").addEventListener("change", (e) => {
      state.kvBpp = Number(e.target.value);
      renderAll();
    });
    document.getElementById("tbl-state-ckpt").addEventListener("change", (e) => applyStateCkptSelectValue(e.target.value));
    document.getElementById("kv-cmp-state-ckpt").addEventListener("change", (e) => applyStateCkptSelectValue(e.target.value));
    document.getElementById("tbl-phase-select").addEventListener("change", (e) => {
      state.phase = e.target.value;
      renderAll();
    });
    document.getElementById("tbl-gpu-select").addEventListener("change", (e) => {
      state.gpuId = e.target.value;
      renderAll();
    });
    document.getElementById("tbl-tp-select").addEventListener("change", (e) => {
      state.tp = Number(e.target.value);
      renderAll();
    });

    document.querySelectorAll(".axis-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.chartAxis = btn.dataset.axis;
        renderAll();
      });
    });

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tab = btn.dataset.tabBtn;
        switchTabs();
        renderAll();
      });
    });

    document.querySelectorAll("[data-goto-calc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tab = "calculator";
        switchTabs();
        renderAll();
      });
    });

    document.getElementById("table-search").addEventListener("input", (e) => {
      state.tableSearch = e.target.value;
      renderAllModelsTable();
    });
    document.getElementById("table-org-filter").addEventListener("change", (e) => {
      state.tableOrg = e.target.value;
      renderAllModelsTable();
    });
    document.getElementById("table-kv-filter").addEventListener("change", (e) => {
      state.tableKv = e.target.value;
      renderAllModelsTable();
    });
    document.getElementById("table-arch-filter").addEventListener("change", (e) => {
      state.tableArch = e.target.value;
      renderAllModelsTable();
    });
    document.getElementById("table-fit-filter").addEventListener("change", (e) => {
      state.tableFit = e.target.value;
      renderAllModelsTable();
    });
    document.getElementById("export-csv-btn").addEventListener("click", exportCsv);
    document.getElementById("copy-md-btn").addEventListener("click", copyMarkdownTable);
  }

  async function init() {
    loadStateFromQuery();
    applyTheme(state.theme);

    if (window.location.protocol !== "file:") {
      try {
        const res = await fetch("./models.json", { cache: "no-store" });
        if (res.ok) {
          const loaded = await res.json();
          if (Array.isArray(loaded) && loaded.length > 0) MODELS = loaded;
        }
      } catch (_) {}
    }

    document.getElementById("table-tab-label").textContent = `All Models Table (${MODELS.length})`;
    bindEvents();
    renderModelSelector();
    switchTabs();
    renderAll();
  }

  init();
})();
