(function (global) {
  "use strict";

  const GIB = 1024 ** 3;

  const DEFAULT_MODELS = [
    {
      id: "qwen3.8-27b",
      name: "Qwen3.8-27B",
      org: "Alibaba",
      release: "2026-08",
      arch: "Dense",
      totalParamsB: 27,
      activeParamsB: 27,
      nativeKv: "GQA",
      layers: 64,
      hidden: 5120,
      nq: 40,
      nkv: 8,
      dh: 128,
      maxCtx: 131072,
      note: "Dense 27B · 5:1 GQA ratio"
    },
    {
      id: "qwen3.8-moe-235b",
      name: "Qwen3.8-MoE-235B-A22B",
      org: "Alibaba",
      release: "2026-08",
      arch: "MoE",
      totalParamsB: 235,
      activeParamsB: 22,
      nativeKv: "GQA",
      layers: 94,
      hidden: 4096,
      nq: 64,
      nkv: 4,
      dh: 128,
      maxCtx: 262144,
      note: "MoE 235B total / 22B active · 16:1 GQA"
    },
    {
      id: "qwen3.8-next-80b",
      name: "Qwen3.8-Next-80B-A3B",
      org: "Alibaba",
      release: "2026-09",
      arch: "Hybrid SSM",
      totalParamsB: 80,
      activeParamsB: 3,
      nativeKv: "Hybrid SSM",
      layers: 48,
      ssmLayers: 36,
      attnLayers: 12,
      hidden: 2048,
      nq: 16,
      nkv: 2,
      dh: 256,
      dssm: 4096,
      dstate: 128,
      maxCtx: 262144,
      note: "36 Gated DeltaNet (Stateful) + 12 GQA layers"
    },
    {
      id: "deepseek-v4",
      name: "DeepSeek-V4",
      org: "DeepSeek",
      release: "2026-09",
      arch: "MoE",
      totalParamsB: 685,
      activeParamsB: 37,
      nativeKv: "MLA",
      layers: 61,
      hidden: 7168,
      nq: 128,
      nkv: 128,
      dh: 128,
      dc: 512,
      drope: 64,
      maxCtx: 262144,
      note: "Multi-Head Latent Attention (dc=512, drope=64)"
    },
    {
      id: "llama-4-scout",
      name: "Llama-4-Scout-17B-16E",
      org: "Meta",
      release: "2026-06",
      arch: "MoE",
      totalParamsB: 109,
      activeParamsB: 17,
      nativeKv: "Hybrid SWA",
      layers: 48,
      localLayers: 36,
      globalLayers: 12,
      windowSize: 8192,
      hidden: 5120,
      nq: 40,
      nkv: 8,
      dh: 128,
      maxCtx: 1048576,
      note: "36 Local SWA (W=8K) + 12 Global iRoPE layers"
    },
    {
      id: "gemma-4-26b-a4b",
      name: "Gemma-4-26B-A4B",
      org: "Google",
      release: "2026-07",
      arch: "MoE",
      totalParamsB: 26,
      activeParamsB: 4,
      nativeKv: "Hybrid SWA",
      layers: 46,
      localLayers: 38,
      globalLayers: 8,
      windowSize: 4096,
      hidden: 4096,
      nq: 32,
      nkv: 8,
      dh: 128,
      maxCtx: 262144,
      note: "38 Local SWA (W=4K) + 8 Global layers · 4B active"
    },
    {
      id: "mistral-large-4",
      name: "Mistral-Large-4-123B",
      org: "Mistral",
      release: "2026-08",
      arch: "Dense",
      totalParamsB: 123,
      activeParamsB: 123,
      nativeKv: "GQA",
      layers: 88,
      hidden: 12288,
      nq: 96,
      nkv: 8,
      dh: 128,
      maxCtx: 262144,
      note: "Dense 123B flagship · 12:1 GQA"
    },
    {
      id: "mistral-small-4",
      name: "Mistral-Small-4-24B",
      org: "Mistral",
      release: "2026-09",
      arch: "Dense",
      totalParamsB: 24,
      activeParamsB: 24,
      nativeKv: "Hybrid SWA",
      layers: 40,
      localLayers: 30,
      globalLayers: 10,
      windowSize: 4096,
      hidden: 5120,
      nq: 32,
      nkv: 8,
      dh: 128,
      maxCtx: 131072,
      note: "30 Local SWA (W=4K) + 10 Global GQA layers"
    },
    {
      id: "kimi-k3",
      name: "Kimi-K3-1T-A32B",
      org: "Moonshot",
      release: "2026-07",
      arch: "MoE",
      totalParamsB: 1000,
      activeParamsB: 32,
      nativeKv: "MLA",
      layers: 64,
      hidden: 7168,
      nq: 128,
      nkv: 128,
      dh: 128,
      dc: 512,
      drope: 64,
      maxCtx: 1048576,
      note: "1T total / 32B active · MLA 1M context"
    },
    {
      id: "glm-5.3-flash",
      name: "GLM-5.3-Flash",
      org: "Z.ai",
      release: "2026-08",
      arch: "MoE",
      totalParamsB: 120,
      activeParamsB: 12,
      nativeKv: "MLA",
      layers: 48,
      hidden: 5120,
      nq: 64,
      nkv: 64,
      dh: 128,
      dc: 384,
      drope: 64,
      maxCtx: 262144,
      note: "Fast MoE 120B/12B · Compressed MLA (dc=384)"
    },
    {
      id: "nemotron-3-ultra",
      name: "Nemotron-3-Ultra-253B",
      org: "NVIDIA",
      release: "2026-06",
      arch: "Hybrid SSM",
      totalParamsB: 253,
      activeParamsB: 98,
      nativeKv: "Hybrid SSM",
      layers: 120,
      ssmLayers: 96,
      attnLayers: 24,
      hidden: 8192,
      nq: 64,
      nkv: 8,
      dh: 128,
      dssm: 8192,
      dstate: 128,
      maxCtx: 262144,
      note: "96 Mamba-2 SSM layers (constant state) + 24 GQA"
    }
  ];

  const KV_STYLES = [
    { id: "Native", label: "Native (Model)" },
    { id: "MHA", label: "MHA" },
    { id: "GQA", label: "GQA" },
    { id: "MQA", label: "MQA" },
    { id: "MLA", label: "MLA" },
    { id: "Hybrid SWA", label: "Hybrid SWA" },
    { id: "Hybrid SSM", label: "Hybrid SSM" }
  ];

  const PHASES = [
    { id: "Prefill", label: "Inference: Prefill" },
    { id: "Decode", label: "Inference: Decode" },
    { id: "TrainCkpt", label: "Train (Ckpt ON)" },
    { id: "TrainFull", label: "Train (Full)" }
  ];

  const GPUS = [
    { id: "h100", name: "H100 SXM", vram: 80 },
    { id: "h200", name: "H200 SXM", vram: 141 },
    { id: "b200", name: "B200", vram: 192 },
    { id: "mi300x", name: "MI300X", vram: 192 },
    { id: "rtx5090", name: "RTX 5090", vram: 32 }
  ];

  function resolveKvStyle(model, override) {
    return override === "Native" ? model.nativeKv : override;
  }

  // [EXTENSION POINT] Split Attention KV Cache vs Stateful Recurrent State + Checkpoints
  function calcKVBreakdown(model, style, B, S, kvBpp, stateOpts) {
    const L = model.layers;
    const nq = model.nq;
    const nkv = model.nkv && model.nkv < nq ? model.nkv : Math.max(1, Math.round(nq / 8));
    const dh = model.dh;

    if (style === "Hybrid SSM") {
      const lSsm = model.ssmLayers || Math.round(L * 0.8);
      const lAttn = model.attnLayers || (L - lSsm);
      const dssm = model.dssm || model.hidden;
      const dstate = model.dstate || 128;

      const sOpts = stateOpts || {};
      const ckptEnabled = Boolean(sOpts.stateCkptEnabled);
      const interval = Number(sOpts.stateCkptInterval) || 1024;
      const stateBpp = Number(sOpts.stateBpp) || 2;

      const stateSlots = ckptEnabled && interval > 0 ? 1 + Math.floor(S / interval) : 1;
      const ckptSlots = Math.max(0, stateSlots - 1);
      const singleStateBytes = lSsm * B * (dssm * dstate + dssm * 3) * stateBpp;
      const liveStateBytes = singleStateBytes;
      const ckptStateBytes = singleStateBytes * ckptSlots;
      const stateBytes = liveStateBytes + ckptStateBytes;
      const attnKvBytes = 2 * lAttn * B * S * (nkv * dh) * kvBpp;

      return {
        attnKvBytes,
        liveStateBytes,
        ckptStateBytes,
        stateBytes,
        stateSlots,
        totalCacheBytes: attnKvBytes + stateBytes
      };
    }

    let attnKvBytes = 0;
    if (style === "MHA") {
      attnKvBytes = 2 * L * B * S * (nq * dh) * kvBpp;
    } else if (style === "GQA") {
      attnKvBytes = 2 * L * B * S * (nkv * dh) * kvBpp;
    } else if (style === "MQA") {
      attnKvBytes = 2 * L * B * S * dh * kvBpp;
    } else if (style === "MLA") {
      const dc = model.dc || 512;
      const drope = model.drope || 64;
      attnKvBytes = L * B * S * (dc + drope) * kvBpp;
    } else if (style === "Hybrid SWA") {
      const lLocal = model.localLayers || Math.round(L * 0.75);
      const lGlobal = model.globalLayers || (L - lLocal);
      const W = model.windowSize || 4096;
      attnKvBytes = 2 * B * (lGlobal * S + lLocal * Math.min(S, W)) * (nkv * dh) * kvBpp;
    } else {
      attnKvBytes = 2 * L * B * S * (nkv * dh) * kvBpp;
    }

    return {
      attnKvBytes,
      liveStateBytes: 0,
      ckptStateBytes: 0,
      stateBytes: 0,
      stateSlots: 0,
      totalCacheBytes: attnKvBytes
    };
  }

  function calcKVBytes(model, style, B, S, kvBpp, stateOpts) {
    return calcKVBreakdown(model, style, B, S, kvBpp, stateOpts).totalCacheBytes;
  }

  // [EXTENSION POINT] Replace or extend Activation memory model (e.g., ZeRO, PP, EP, or custom chunked prefill).
  function calcActivationBytes(model, style, B, S, phase, flashAttn) {
    const L = model.layers;
    const h = model.hidden;
    const nq = model.nq;
    const dh = model.dh;
    const actBpp = 2;
    const dffn = Math.round(h * 2.75);
    const effS = style === "Hybrid SWA" ? Math.min(S, model.windowSize || 4096) : S;

    if (phase === "Decode") {
      return B * (12 * h + 2 * dffn) * actBpp + B * nq * S * 0.125 * actBpp;
    }
    if (phase === "Prefill") {
      const base = B * S * (6 * h + 2 * dffn) * actBpp;
      const attnBuf = flashAttn
        ? B * S * nq * dh * 2 * actBpp
        : B * nq * S * effS * actBpp;
      return base + attnBuf;
    }
    if (phase === "TrainCkpt") {
      return L * B * S * h * 2 * actBpp + B * S * (10 * h + 2 * dffn) * actBpp;
    }
    const fullBase = L * B * S * (10 * h + 2 * dffn) * actBpp;
    const fullAttn = flashAttn ? 0 : L * B * nq * S * effS * actBpp;
    return fullBase + fullAttn;
  }

  // [EXTENSION POINT] Add extra memory buckets (e.g., optimizerStatesGiB, gradientsGiB, cudaWorkspaceGiB).
  function calculateFor(model, opts) {
    const style = resolveKvStyle(model, opts.kvOverride);
    const weightBytes = model.totalParamsB * 1e9 * opts.weightBpp;
    const kvBreak = calcKVBreakdown(model, style, opts.batchSize, opts.seqLen, opts.kvBpp, opts);
    const mhaBytes = calcKVBytes(model, "MHA", opts.batchSize, opts.seqLen, opts.kvBpp, opts);
    const actBytes = calcActivationBytes(model, style, opts.batchSize, opts.seqLen, opts.phase, opts.flashAttn);
    const totalBytes = weightBytes + kvBreak.totalCacheBytes + actBytes;

    return {
      style,
      weightGiB: weightBytes / GIB,
      attnKvGiB: kvBreak.attnKvBytes / GIB,
      liveStateGiB: kvBreak.liveStateBytes / GIB,
      ckptStateGiB: kvBreak.ckptStateBytes / GIB,
      stateGiB: kvBreak.stateBytes / GIB,
      stateSlots: kvBreak.stateSlots,
      kvGiB: kvBreak.totalCacheBytes / GIB,
      mhaGiB: mhaBytes / GIB,
      actGiB: actBytes / GIB,
      totalGiB: totalBytes / GIB
    };
  }

  function fmtGiB(val) {
    if (val >= 1000) return val.toFixed(0) + " GiB";
    if (val >= 100) return val.toFixed(1) + " GiB";
    return val.toFixed(2) + " GiB";
  }

  function fmtTok(n) {
    if (n >= 1048576) return (n / 1048576).toFixed(n % 1048576 === 0 ? 0 : 1) + "M";
    if (n >= 1024) return (n / 1024).toFixed(n % 1024 === 0 ? 0 : 1) + "K";
    return String(n);
  }

  function calcMaxBatch(model, opts, clusterVram) {
    const style = resolveKvStyle(model, opts.kvOverride);
    const weightGiB = (model.totalParamsB * 1e9 * opts.weightBpp) / GIB;
    const remaining = clusterVram - weightGiB;
    if (remaining <= 0) return 0;
    const kvPerReq = calcKVBytes(model, style, 1, opts.seqLen, opts.kvBpp, opts) / GIB;
    const actPerReq = calcActivationBytes(model, style, 1, opts.seqLen, opts.phase, opts.flashAttn) / GIB;
    const marginal = kvPerReq + actPerReq;
    if (marginal <= 0) return 9999;
    return Math.floor(remaining / marginal);
  }

  function getKvSpecLabel(model) {
    if (model.nativeKv === "MLA") return `dc=${model.dc || 512}, drope=${model.drope || 64}`;
    if (model.nativeKv === "Hybrid SWA") return `W=${fmtTok(model.windowSize || 4096)} (${model.localLayers || 0}L/${model.globalLayers || 0}G)`;
    if (model.nativeKv === "Hybrid SSM") return `${model.ssmLayers || 0} SSM + ${model.attnLayers || 0} GQA`;
    return `${model.nkv} KV / ${model.nq} Q`;
  }

  function getFormulaSummary(model, res, state) {
    const nkv = model.nkv && model.nkv < model.nq ? model.nkv : Math.max(1, Math.round(model.nq / 8));
    const lSsm = model.ssmLayers || Math.round(model.layers * 0.8);
    const lAttn = model.attnLayers || (model.layers - lSsm);
    const interval = Number(state.stateCkptInterval) || 1024;
    const ckpts = Math.max(0, res.stateSlots - 1);
    const ssmSlotExpr = state.stateCkptEnabled
      ? `(1 + ⌊${fmtTok(state.seqLen)}/${fmtTok(interval)}⌋ = ${res.stateSlots})`
      : `1 (Ckpt OFF)`;

    const kvFormulaMap = {
      MHA: `2 × L(${model.layers}) × B(${state.batchSize}) × S(${fmtTok(state.seqLen)}) × n_q(${model.nq}) × d_h(${model.dh}) × ${state.kvBpp}B`,
      GQA: `2 × L(${model.layers}) × B(${state.batchSize}) × S(${fmtTok(state.seqLen)}) × n_kv(${nkv}) × d_h(${model.dh}) × ${state.kvBpp}B`,
      MQA: `2 × L(${model.layers}) × B(${state.batchSize}) × S(${fmtTok(state.seqLen)}) × 1 × d_h(${model.dh}) × ${state.kvBpp}B`,
      MLA: `L(${model.layers}) × B(${state.batchSize}) × S(${fmtTok(state.seqLen)}) × (d_c(${model.dc || 512}) + d_rope(${model.drope || 64})) × ${state.kvBpp}B`,
      "Hybrid SWA": `2 × B × [L_glob(${model.globalLayers || Math.round(model.layers * 0.25)})×S + L_loc(${model.localLayers || Math.round(model.layers * 0.75)})×min(S, ${model.windowSize || 4096})] × n_kv×d_h × ${state.kvBpp}B`,
      "Hybrid SSM": `Attn: 2×L_attn(${lAttn})×B×S×n_kv×d_h×${state.kvBpp}B + State: L_ssm(${lSsm})×B×${ssmSlotExpr}×(d_ssm·d_state+3d_ssm)×${state.stateBpp}B [${ckpts} ckpts]`
    };
    const actDesc = {
      Prefill: `B × S × (6h + 2d_ffn) × 2B + ${state.flashAttn ? "O(S) FlashAttn tile" : "O(S²) Attn matrix"}`,
      Decode: `B × (12h + 2d_ffn) × 2B (1-token step buffers)`,
      TrainCkpt: `L × B × S × h × 4B (ckpt boundaries) + 1-layer recompute`,
      TrainFull: `L × B × S × (10h + 2d_ffn) × 2B ${state.flashAttn ? "(FlashAttn)" : "+ O(L·B·n_q·S²)"}`
    };
    return {
      weight: `${model.totalParamsB}B params × ${state.weightBpp}B = ${fmtGiB(res.weightGiB)}`,
      kv: kvFormulaMap[res.style] || "",
      act: actDesc[state.phase] || ""
    };
  }

  global.MemoryCalculator = {
    GIB,
    DEFAULT_MODELS,
    KV_STYLES,
    PHASES,
    GPUS,
    resolveKvStyle,
    calcKVBreakdown,
    calcKVBytes,
    calcActivationBytes,
    calculateFor,
    calcMaxBatch,
    getKvSpecLabel,
    getFormulaSummary,
    fmtGiB,
    fmtTok
  };
})(window);
