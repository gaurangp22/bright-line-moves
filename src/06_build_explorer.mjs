import fs from 'node:fs';
import path from 'node:path';
import { readCSV } from './lib/csv.mjs';

/**
 * Builds the standalone data explorer (explorer/index.html) from the harmonised
 * CSVs and JSON outputs. Works offline from disk.
 */

const eciClean = readCSV('data/processed/eci_harmonised.csv').records
  .map(r => ({
    model: r.model,
    org: r.organization,
    date: r.date,
    year: Number(r.year),
    yf: parseFloat(r.year_frac),
    eci: parseFloat(r.eci),
    lo: r.eci_ci_low !== '' ? parseFloat(r.eci_ci_low) : null,
    hi: r.eci_ci_high !== '' ? parseFloat(r.eci_ci_high) : null,
    logC: parseFloat(r.log10_compute),
    open: Number(r.is_open_weights),
    moe: Number(r.is_moe),
    code: Number(r.is_code_specialized || 0),
    reas: Number(r.is_reasoning_proxy),
    conf: r.compute_confidence || 'Unspecified',
  }))
  .filter(r => r.code === 0);

const prov = JSON.parse(fs.readFileSync('data/processed/data_provenance_and_cleaning.json', 'utf8'));
const emp = JSON.parse(fs.readFileSync('outputs/empirical_models_results.json', 'utf8'));
const bt = JSON.parse(fs.readFileSync('outputs/regulatory_backtest_results.json', 'utf8'));
const sc = JSON.parse(fs.readFileSync('outputs/scenario_analysis_results.json', 'utf8'));

const payload = {
  models: eciClean,
  disclosure: prov.eci_disclosure_by_year,
  m1: emp.eci_regressions.find(s => s.label === 'M1_GPAI_Clean_OLS'),
  m2: emp.eci_regressions.find(s => s.label === 'M2_GPAI_Full_Controls'),
  specs: emp.eci_regressions.map(s => ({
    label: s.label, n: s.n, r2: s.r2,
    bC: s.coeffs.find(c => c.name === 'log10_compute')?.estimate,
    bT: s.coeffs.find(c => c.name === 't_since_2023')?.estimate,
    hl: s.half_life_cr1.halving_months,
    ci: s.half_life_cr1.halving_months_ci95,
  })),
  benchmarks: emp.cross_benchmark_models,
  eiv: emp.eiv_attenuation_sensitivity,
  looo: emp.looo_jackknife,
  mnar: emp.mnar_coverage_bounds,
  mnarStruct: emp.mnar_structural_sensitivity,
  cohorts: emp.annual_cohort_diagnostics,
  covDecay: bt.coverage_decay_half_year,
  backtests: {
    balanced140: bt.balanced_fixed_eci140,
    fixed125: bt.primary_fixed_eci125,
    frontier264: bt.counter_hypothesis_moving_frontier_all264,
    mmlu: bt.cross_benchmark_backtests.mmlu,
    gpqa: bt.cross_benchmark_backtests.gpqa,
  },
  minimaxFixed: sc.minimax_regret_loss3,
  minimaxFrontier: sc.frontier_minimax_regret_loss3,
  scenarios: sc.scenarios,
};

const html = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Compute thresholds in AI regulation: data explorer</title>
  <style>
    :root {
      --bg: #FBFAF7;
      --surface: #FFFFFF;
      --surface-alt: #F5F3EE;
      --border: #E4E0D8;
      --border-strong: #C9C3B7;
      --text: #1C1B19;
      --text-secondary: #4A4741;
      --text-muted: #77736B;
      --navy: #1C1B19;
      --accent: #2F5D8C;
      --accent-soft: #E6EDF4;
      --blue: #2F5D8C;
      --indigo: #6B4E7A;
      --amber: #A8741F;
      --amber-soft: #F6EEDD;
      --crimson: #A8423A;
      --crimson-soft: #F5E4E1;
      --serif: Charter, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif;
      --sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif;
      --mono: ui-monospace, 'Cascadia Code', Consolas, monospace;
    }
    [data-theme="dark"] {
      --bg: #161513;
      --surface: #1D1C1A;
      --surface-alt: #24231F;
      --border: #34322D;
      --border-strong: #4A4740;
      --text: #ECE9E2;
      --text-secondary: #C4C0B6;
      --text-muted: #8F8A80;
      --navy: #ECE9E2;
      --accent: #8DB3DA;
      --accent-soft: rgba(141,179,218,0.12);
      --blue: #8DB3DA;
      --indigo: #B79AC6;
      --amber: #D9AA55;
      --amber-soft: rgba(217,170,85,0.12);
      --crimson: #D9837A;
      --crimson-soft: rgba(217,131,122,0.12);
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--bg); color: var(--text); font-family: var(--sans); line-height: 1.55; font-size: 15px; }
    a { color: var(--accent); }
    code { font-family: var(--mono); font-size: 0.86em; }

    .topbar { background: var(--bg); border-bottom: 1px solid var(--border); }
    .topbar-inner { max-width: 1180px; margin: 0 auto; padding: 0 28px; display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; flex-wrap: wrap; }
    .brand { font-family: var(--serif); font-size: 1rem; padding: 16px 0 12px; color: var(--text); }
    .nav-tabs { display: flex; gap: 22px; overflow-x: auto; }
    .nav-tab { background: none; border: none; border-bottom: 2px solid transparent; color: var(--text-muted); padding: 16px 0 11px; font: inherit; font-size: 0.88rem; cursor: pointer; white-space: nowrap; }
    .nav-tab:hover { color: var(--text); }
    .nav-tab.active { color: var(--text); border-bottom-color: var(--text); }
    .theme-btn { background: none; border: 1px solid var(--border-strong); color: var(--text-secondary); border-radius: 3px; padding: 4px 10px; font: inherit; font-size: 0.8rem; cursor: pointer; margin-bottom: 10px; }
    .theme-btn:hover { color: var(--text); border-color: var(--text-muted); }

    .hero { padding: 44px 28px 8px; }
    .hero-inner { max-width: 1180px; margin: 0 auto; }
    .hero h1 { font-family: var(--serif); font-weight: 400; font-size: clamp(1.7rem, 3vw, 2.3rem); line-height: 1.2; margin: 0 0 14px; max-width: 820px; letter-spacing: -0.01em; }
    .hero p { margin: 0 0 30px; color: var(--text-secondary); max-width: 700px; font-size: 1rem; }
    .hero-kpis { display: grid; grid-template-columns: repeat(4, 1fr); border-top: 1px solid var(--text); border-bottom: 1px solid var(--border); }
    @media (max-width: 860px) { .hero-kpis { grid-template-columns: repeat(2, 1fr); } .hkpi:nth-child(3) { padding-left: 0; border-left: none; } .hkpi:nth-child(n+3) { border-top: 1px solid var(--border); } }
    .hkpi { padding: 14px 18px 16px 0; }
    .hkpi + .hkpi { padding-left: 18px; border-left: 1px solid var(--border); }
    .hkpi-label { font-size: 0.8rem; color: var(--text-muted); }
    .hkpi-val { font-family: var(--serif); font-size: 1.9rem; font-variant-numeric: tabular-nums; margin: 2px 0; }
    .hkpi-sub { font-size: 0.8rem; color: var(--text-secondary); }

    .main { max-width: 1180px; margin: 0 auto; padding: 30px 28px 64px; }
    .view { display: none; }
    .view.active { display: block; }

    .section-head { margin: 6px 0 22px; }
    .section-head h2 { margin: 0 0 6px; font-family: var(--serif); font-weight: 400; font-size: 1.55rem; }
    .section-head p { margin: 0; color: var(--text-secondary); max-width: 720px; }

    .grid-2 { display: grid; grid-template-columns: 1.45fr 1fr; gap: 36px; align-items: start; }
    .grid-2-eq { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; align-items: start; }
    .grid-sim { display: grid; grid-template-columns: 320px 1fr; gap: 36px; align-items: start; }
    @media (max-width: 1020px) { .grid-2, .grid-2-eq, .grid-sim { grid-template-columns: 1fr; } }

    .card { margin-bottom: 36px; }
    .card-title { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin: 0 0 12px; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
    .card-title h3 { margin: 0; font-size: 0.98rem; font-weight: 600; }
    .pill-tag { font-size: 0.8rem; color: var(--text-muted); white-space: nowrap; }
    .pill-emp, .pill-proj { color: var(--text-muted); }

    .toolbar { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; align-items: center; }
    .chip { border: 1px solid var(--border-strong); background: var(--surface); color: var(--text-secondary); padding: 4px 10px; border-radius: 3px; font: inherit; font-size: 0.82rem; cursor: pointer; }
    .chip:hover { border-color: var(--text-muted); color: var(--text); }
    .chip.active { background: var(--text); color: var(--bg); border-color: var(--text); }
    .sep { width: 1px; height: 18px; background: var(--border-strong); margin: 0 6px; }
    select { font: inherit; }

    .control { margin-bottom: 16px; }
    .control label { display: flex; justify-content: space-between; font-size: 0.86rem; margin-bottom: 4px; }
    .control label span { font-family: var(--mono); color: var(--text-secondary); font-size: 0.82rem; }
    .control input[type="range"] { width: 100%; accent-color: var(--accent); }
    .control small { display: block; color: var(--text-muted); font-size: 0.78rem; line-height: 1.4; }

    .callout { padding: 10px 0 10px 14px; font-size: 0.88rem; margin-bottom: 18px; border-left: 2px solid var(--border-strong); color: var(--text-secondary); }
    .callout strong { color: var(--text); font-weight: 600; }
    .callout.warn { border-left-color: var(--amber); }

    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.86rem; font-variant-numeric: tabular-nums; }
    th, td { padding: 7px 10px; text-align: right; }
    th:first-child, td:first-child { text-align: left; padding-left: 0; }
    thead th { border-top: 1px solid var(--text); border-bottom: 1px solid var(--text-muted); font-weight: 600; color: var(--text); }
    tbody tr:last-child td { border-bottom: 1px solid var(--text); }
    tbody td { border-bottom: 1px solid var(--surface-alt); }
    tr.highlight td { background: var(--accent-soft); }

    .badge { font-size: 0.8rem; }
    .b-good { color: var(--accent); }
    .b-warn { color: var(--amber); }
    .b-bad { color: var(--crimson); }

    .chart-box { position: relative; width: 100%; }
    canvas { width: 100%; display: block; }
    .tooltip { position: absolute; pointer-events: none; z-index: 30; display: none; background: var(--surface); color: var(--text); padding: 9px 12px; border: 1px solid var(--border-strong); border-radius: 3px; font-size: 0.8rem; min-width: 220px; line-height: 1.45; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
    .tooltip .tt-title { font-weight: 600; margin-bottom: 4px; color: var(--text) !important; }
    .tooltip .tt-row { display: flex; justify-content: space-between; gap: 14px; }
    .tooltip .tt-k { color: var(--text-muted); }
    .tooltip .tt-v { font-family: var(--mono); }

    .mini-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; margin-bottom: 18px; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    @media (max-width: 720px) { .mini-kpis { grid-template-columns: repeat(2, 1fr); } .mkpi:nth-child(3) { padding-left: 0; border-left: none; } }
    .mkpi { padding: 10px 12px 10px 0; }
    .mkpi + .mkpi { padding-left: 12px; border-left: 1px solid var(--border); }
    .mkpi-l { font-size: 0.78rem; color: var(--text-muted); }
    .mkpi-v { font-family: var(--serif); font-size: 1.35rem; font-variant-numeric: tabular-nums; margin-top: 2px; }
    .mkpi-s { font-size: 0.76rem; color: var(--text-secondary); }

    pre.bibtex { background: var(--surface-alt); color: var(--text); padding: 14px; border: 1px solid var(--border); font-family: var(--mono); font-size: 0.8rem; overflow-x: auto; line-height: 1.5; }
    .btn-primary { background: none; color: var(--text); border: 1px solid var(--border-strong); border-radius: 3px; padding: 4px 10px; font: inherit; font-size: 0.82rem; cursor: pointer; }
    .btn-primary:hover { border-color: var(--text-muted); }
    .prose p { font-size: 0.92rem; color: var(--text-secondary); }
    .prose p strong { color: var(--text); font-weight: 600; }

    footer { max-width: 1180px; margin: 0 auto; border-top: 1px solid var(--border); padding: 20px 28px 40px; font-size: 0.82rem; color: var(--text-muted); }
  </style>
</head>
<body>

<nav class="topbar">
  <div class="topbar-inner">
    <div class="brand">Compute thresholds in AI regulation</div>
    <div class="nav-tabs" role="tablist">
      <button class="nav-tab active" onclick="switchTab('empirical', this)">Compute and capability</button>
      <button class="nav-tab" onclick="switchTab('mnar', this)">Disclosure</button>
      <button class="nav-tab" onclick="switchTab('backtest', this)">Backtests</button>
      <button class="nav-tab" onclick="switchTab('simulator', this)">Scenarios</button>
      <button class="nav-tab" onclick="switchTab('manuscript', this)">Paper and code</button>
    </div>
    <button class="theme-btn" id="themeBtn" onclick="toggleTheme()">Dark</button>
  </div>
</nav>

<header class="hero">
  <div class="hero-inner">
    <h1>How quickly do compute thresholds in AI regulation go out of date?</h1>
    <p>The EU AI Act presumes systemic risk above 10<sup>25</sup> training FLOP; California's SB 53 uses 10<sup>26</sup>. This page lets you explore the data behind a paper testing whether those lines still pick out the most capable models, using Epoch AI records for 2019–2026.</p>
    <div class="hero-kpis">
      <div class="hkpi">
        <div class="hkpi-label">Compute needed for a fixed capability halves every</div>
        <div class="hkpi-val">${payload.m2 ? payload.m2.half_life_cr1.halving_months.toFixed(1) : '4.2'} months</div>
        <div class="hkpi-sub">with architecture controls (2.6 without)</div>
      </div>
      <div class="hkpi">
        <div class="hkpi-label">Closed-weight models with public compute, 2026</div>
        <div class="hkpi-val">1 of 60</div>
        <div class="hkpi-sub">down from 5 of 17 in 2023</div>
      </div>
      <div class="hkpi">
        <div class="hkpi-label">Accuracy of the 10²⁵ rule since mid-2024</div>
        <div class="hkpi-val">MCC 0.16</div>
        <div class="hkpi-sub">0 is chance, 1 is perfect</div>
      </div>
      <div class="hkpi">
        <div class="hkpi-label">Two-tier rule, worst-case regret vs. static</div>
        <div class="hkpi-val">−78 to −97%</div>
        <div class="hkpi-sub">across five 2027–2031 scenarios</div>
      </div>
    </div>
  </div>
</header>

<main class="main">

  <!-- ====================================================================== -->
  <!-- TAB 1: EMPIRICAL LANDSCAPE -->
  <!-- ====================================================================== -->
  <section id="tab-empirical" class="view active">
    <div class="section-head">
      <div>
        <h2>Training compute and measured capability</h2>
        <p>98 general-purpose models with a known training-compute estimate, plotted against the Epoch Capabilities Index (ECI). Colour shows release year: <span style="color:#2F5D8C">2023</span>, <span style="color:#3A7D6B">2024</span>, <span style="color:#B8862B">2025</span>, <span style="color:#A8423A">2026</span>. Filled points are open-weight, hollow points closed-weight, diamonds reasoning models. Hover a point for details.</p>
      </div>
      
    </div>

    <div class="card">
      <div class="card-title">
        <h3>Compute vs. ECI</h3>
        <span id="scatterStats" class="pill-tag">Showing 98 models</span>
      </div>
      <div class="toolbar">
        <button class="chip active" data-filter="all" onclick="setScatterFilter('all', this)">All (98)</button>
        <button class="chip" data-filter="2023" onclick="setScatterFilter('2023', this)">2023</button>
        <button class="chip" data-filter="2024" onclick="setScatterFilter('2024', this)">2024</button>
        <button class="chip" data-filter="2025" onclick="setScatterFilter('2025', this)">2025</button>
        <button class="chip" data-filter="2026" onclick="setScatterFilter('2026', this)">2026</button>
        <span class="sep"></span>
        <button class="chip" data-filter="open" onclick="setScatterFilter('open', this)">Open weights</button>
        <button class="chip" data-filter="closed" onclick="setScatterFilter('closed', this)">Closed weights</button>
        <button class="chip" data-filter="moe" onclick="setScatterFilter('moe', this)">Mixture-of-experts (38)</button>
        <button class="chip" data-filter="reas" onclick="setScatterFilter('reas', this)">Reasoning models</button>
        <span class="sep"></span>
        <label style="font-size:0.79rem;font-weight:600;color:var(--text-secondary);display:flex;align-items:center;gap:6px;">
          Threshold line
          <select id="statLineSel" onchange="drawScatter()" style="padding:4px 8px;border-radius:6px;border:1px solid var(--border-strong);background:var(--surface);color:var(--text);font-weight:600;font-size:0.78rem;">
            <option value="25">10²⁵ FLOP (EU AI Act)</option>
            <option value="26">10²⁶ FLOP (CA SB 53)</option>
            <option value="24">10²⁴ FLOP</option>
          </select>
        </label>
      </div>
      <div class="chart-box">
        <canvas id="scatterCanvas" height="430"></canvas>
        <div id="scatterTooltip" class="tooltip"></div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">
          <h3>Halving time of compute needed for a fixed capability</h3>
          <span class="pill-tag">months, 95% CI</span>
        </div>
        <canvas id="forestCanvas" height="410"></canvas>
      </div>

      <div class="card">
        <div class="card-title">
          <h3>What if compute estimates are noisy?</h3>
          
        </div>
        <p style="font-size:0.84rem;color:var(--text-secondary);margin-top:0;">
          Error in compute estimates biases the halving time downward. Set the assumed error to see the corrected estimate.
        </p>
        <div class="control">
          <label>Assumed compute error (σ<sub>u</sub>) <span id="eivLabel">0.25 dex (1.78×)</span></label>
          <input id="eivSlider" type="range" min="0" max="4" step="1" value="2" oninput="updateEIV()" />
          <small>Epoch AI estimates typically carry 1.5–3× uncertainty (0.18–0.45 dex).</small>
        </div>
        <div class="mini-kpis" style="grid-template-columns:1fr 1fr;">
          <div class="mkpi"><div class="mkpi-l">Reliability κ</div><div class="mkpi-v" id="eivKappa">—</div></div>
          <div class="mkpi"><div class="mkpi-l">Corrected halving time</div><div class="mkpi-v" id="eivHL" style="color:var(--accent)">—</div></div>
          <div class="mkpi"><div class="mkpi-l">Corrected β<sub>C</sub></div><div class="mkpi-v" id="eivBC">—</div></div>
          <div class="mkpi"><div class="mkpi-l">Corrected β<sub>t</sub></div><div class="mkpi-v" id="eivBT">—</div></div>
        </div>
        <div class="callout" style="margin-bottom:0;font-size:0.81rem;">
          Dropping any one of the 12 largest developers changes the uncontrolled estimate only within <strong>2.5–3.0 months</strong>.
        </div>
      </div>
    </div>
  </section>

  <!-- ====================================================================== -->
  <!-- TAB 2: OBSERVABILITY CRISIS & MANSKI MNAR BOUNDS -->
  <!-- ====================================================================== -->
  <section id="tab-mnar" class="view">
    <div class="section-head">
      <div>
        <h2>Who still discloses compute?</h2>
        <p>Public compute figures have almost disappeared for closed-weight models. Because the missing models are not a random subset, the coverage of the 10<sup>25</sup> rule can only be bounded, not estimated. The slider below shows how the answer depends on what you assume about them.</p>
      </div>
      
    </div>

    <div class="grid-2-eq">
      <div class="card">
        <div class="card-title">
          <h3>Share of models with a public compute estimate</h3>
          
        </div>
        <canvas id="discCanvas" height="310"></canvas>
      </div>

      <div class="card">
        <div class="card-title">
          <h3>Bounding coverage of the 10²⁵ rule, 2024–2026</h3>
          
        </div>
        <p style="font-size:0.84rem;color:var(--text-secondary);margin-top:0;">
          Of the 165 models scoring ECI ≥ 130 in 2024–2026, 100 are closed-weight with no public compute. What share of them do you assume is above 10²⁵ FLOP?
        </p>
        <div class="control">
          <label>Assumed share above 10²⁵ <span id="qClosedVal">50%</span></label>
          <input id="qClosedSlider" type="range" min="0" max="100" step="5" value="50" oninput="updateManski()" />
          <small>0% gives the lower bound and 100% the upper bound. Many closed releases are small "mini" or "flash" tiers, so the truth is likely in between.</small>
        </div>
        <div class="mini-kpis" style="grid-template-columns:1fr 1fr;">
          <div class="mkpi">
            <div class="mkpi-l">Coverage of ECI ≥ 130</div>
            <div class="mkpi-v" id="mRec130" style="color:var(--crimson)">—</div>
            <div class="mkpi-s" id="mMiss130">—</div>
          </div>
          <div class="mkpi">
            <div class="mkpi-l">Coverage of ECI ≥ 140</div>
            <div class="mkpi-v" id="mRec140" style="color:var(--amber)">—</div>
            <div class="mkpi-s" id="mMiss140">—</div>
          </div>
        </div>
        <div class="callout" style="margin-bottom:0;font-size:0.81rem;">
          Even if every undisclosed closed model were above 10²⁵ FLOP, coverage would reach only <strong>70%</strong>, because many documented open-weight models score highly with less compute.
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <h3>Does more compute still mean more capability?</h3>
        <span class="pill-tag">rank correlation by year</span>
      </div>
      <canvas id="rankCanvas" height="290"></canvas>
    </div>
  </section>

  <!-- ====================================================================== -->
  <!-- TAB 3: HISTORICAL BACKTESTS -->
  <!-- ====================================================================== -->
  <section id="tab-backtest" class="view">
    <div class="section-head">
      <div>
        <h2>How would each rule have performed since the AI Act?</h2>
        <p>Each rule is set using only models released before July 2024, then scored on the 56 models released afterwards. Results average 400 draws of measurement noise.</p>
      </div>
      
    </div>

    <div class="toolbar">
      <button class="chip active" onclick="setBacktestMode('balanced140', this)">Fixed bar: ECI ≥ 140</button>
      <button class="chip" onclick="setBacktestMode('frontier264', this)">Moving frontier</button>
      <button class="chip" onclick="setBacktestMode('fixed125', this)">Fixed bar: ECI ≥ 125</button>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">
          <h3 id="btTableTitle">Out-of-sample performance</h3>
          <span class="pill-tag" id="btPrevBadge">—</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rule</th>
                <th>Before deployment?</th>
                <th>Recall</th>
                <th>FPR</th>
                <th>Bal. Acc</th>
                <th>MCC</th>
                <th>Loss (α=3)</th>
                <th>Burden</th>
              </tr>
            </thead>
            <tbody id="btTbody"></tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title">
          <h3>Accuracy against administrative burden</h3>
          <span class="pill-tag">top-left is best</span>
        </div>
        <canvas id="paretoCanvas" height="350"></canvas>
        <div class="callout" style="margin-top:14px;margin-bottom:0;font-size:0.8rem;">
          Static thresholds were not always poor. On MMLU in 2023–24, a threshold calibrated on earlier data caught <strong>84%</strong> of qualifying models. On GPQA, where reasoning post-training matters, it caught <strong>18%</strong>.
        </div>
      </div>
    </div>
    <div class="card" id="noiseCard">
      <div class="card-title">
        <h3>What if the regulator's own tests are imperfect?</h3>
        <span class="pill-tag">accuracy (MCC) as evaluation noise grows</span>
      </div>
      <p style="font-size:0.9rem;color:var(--text-secondary);margin-top:0;max-width:760px">The table above assumes the regulator measures capability about as well as Epoch does. Here, extra noise is added to the regulator's evaluation. Columns give the noise in ECI points and the resulting correlation between the regulator's test and the true target. Compute-only rules are unaffected; rules that rely on evaluation lose much of their advantage once that correlation drops to about 0.8.</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Rule</th><th>3 pts (r = 0.97)</th><th>6 pts (0.90)</th><th>10 pts (0.79)</th><th>15 pts (0.66)</th></tr></thead>
          <tbody id="noiseTbody"></tbody>
        </table>
      </div>
    </div>
  </section>

  <!-- TAB 4 -->
  <!-- ====================================================================== -->
  <section id="tab-simulator" class="view">
    <div class="section-head">
      <div>
        <h2>Scenarios for 2027–2031</h2>
        <p>These are simulations, not observations. Adjust the assumptions and see which rule holds up, including in a future where algorithmic progress slows down.</p>
      </div>
      
    </div>

    <div class="callout warn">
      Each change re-runs 160 simulated worlds in your browser. A <em>fixed floor</em> targets an absolute capability level (for example a given cyber capability); the <em>moving frontier</em> targets the top quarter of models each year.
    </div>

    <div class="grid-sim">
      <div class="card">
        <div class="card-title">
          <h3>Assumptions</h3>
          
        </div>
        <div class="toolbar" style="margin-bottom:12px;">
          <button class="chip active" id="objFixed" onclick="setSimObjective('fixed')">Fixed floor</button>
          <button class="chip" id="objFront" onclick="setSimObjective('frontier')">Moving frontier</button>
        </div>
        <div class="toolbar" style="margin-bottom:14px;">
          <button class="chip" onclick="applyPreset('s1')">S1: Ho</button>
          <button class="chip" onclick="applyPreset('s2')">S2: ECI M2</button>
          <button class="chip" onclick="applyPreset('s3')">S3: Decouple</button>
          <button class="chip" onclick="applyPreset('s4')">S4: Slowdown</button>
          <button class="chip" onclick="applyPreset('s5')">S5: Proliferate</button>
        </div>

        <div class="control">
          <label>Algorithmic efficiency gain (λ) <span id="v_lam">0.85 dex/yr</span></label>
          <input id="lam" type="range" min="0.10" max="1.60" step="0.05" value="0.85" oninput="runSim()" />
          <small>Implied T₁/₂ = <strong id="v_hl">4.2 mo</strong> (Ho et al. = 0.45; Slowdown = 0.20)</small>
        </div>
        <div class="control">
          <label>Spread from post-training (σ<sub>ν</sub>) <span id="v_sigEff">0.35 dex</span></label>
          <input id="sigEff" type="range" min="0.05" max="0.80" step="0.05" value="0.35" oninput="runSim()" />
          <small>Reasoning, RL post-training, mixture-of-experts and distillation</small>
        </div>
        <div class="control">
          <label>Frontier compute growth (g<sub>C</sub>) <span id="v_gC">0.72 dex/yr</span></label>
          <input id="gC" type="range" min="0.20" max="1.00" step="0.04" value="0.72" oninput="runSim()" />
          <small>2018–2026 historical frontier growth = 0.72 dex/yr (5.3×/yr)</small>
        </div>
        <div class="control">
          <label>Compute measurement error (σ<sub>C</sub>) <span id="v_sigC">0.25 dex</span></label>
          <input id="sigC" type="range" min="0.00" max="0.50" step="0.05" value="0.25" oninput="runSim()" />
        </div>
        <div class="control">
          <label>Regulator catches sub-threshold models (p<sub>det</sub>) <span id="v_pdet">50%</span></label>
          <input id="pdet" type="range" min="0" max="95" step="5" value="50" oninput="runSim()" />
          <small>Probability that monitoring catches a capable model below the line</small>
        </div>
        <div class="control">
          <label>Review cycle <span id="v_per">24 mo</span></label>
          <input id="per" type="range" min="6" max="36" step="6" value="24" oninput="runSim()" />
        </div>
        <div class="control" style="margin-bottom:0;">
          <label>Cost of a miss vs. a false alarm (α) <span id="v_alpha">3.0×</span></label>
          <input id="alpha" type="range" min="1" max="10" step="0.5" value="3" oninput="runSim()" />
        </div>
      </div>

      <div>
        <div class="mini-kpis">
          <div class="mkpi"><div class="mkpi-l">Year-5 compute for fixed capability</div><div class="mkpi-v" id="k_iso">—</div></div>
          <div class="mkpi"><div class="mkpi-l">Static 10²⁵ recall</div><div class="mkpi-v" id="k_stat" style="color:var(--crimson)">—</div></div>
          <div class="mkpi"><div class="mkpi-l">Two-tier recall / FPR</div><div class="mkpi-v" id="k_hyb" style="color:var(--accent)">—</div></div>
          <div class="mkpi"><div class="mkpi-l">Lowest-loss rule</div><div class="mkpi-v" id="k_win" style="font-size:1.02rem">—</div></div>
        </div>

        <div class="card">
          <div class="card-title">
            <h3>Recall by year</h3>
            <span class="pill-tag" id="simObjTag">Fixed Hazard Floor</span>
          </div>
          <canvas id="simCanvas" height="270"></canvas>
        </div>

        <div class="card">
          <div class="card-title">
            <h3>Summary</h3>
            
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Rule</th><th>Before deployment?</th><th>5-year recall</th><th>Year-5 recall</th><th>FPR</th><th>F1</th><th>Weighted loss</th></tr>
              </thead>
              <tbody id="simTbody"></tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <h3>Worst-case regret across the five scenarios</h3>
        <span class="pill-tag">400 worlds each; lower is better</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Rule</th>
              <th>S1: Ho</th><th>S2: ECI</th><th>S3: Decouple</th><th>S4: Slowdown</th><th>S5: Proliferate</th>
              <th>Max regret, fixed</th>
              <th>Max regret, frontier</th>
            </tr>
          </thead>
          <tbody id="regretTbody"></tbody>
        </table>
      </div>
    </div>
  </section>

  <!-- ====================================================================== -->
  <!-- TAB 5: PAPER & REPRODUCIBILITY -->
  <!-- ====================================================================== -->
  <section id="tab-manuscript" class="view">
    <div class="section-head">
      <div>
        <h2>Paper and code</h2>
        <p>Every number on this page is generated from Epoch AI&#8217;s public data by <code>node src/run_all.mjs</code>.</p>
      </div>
      
    </div>

    <div class="grid-2-eq">
      <div class="card prose">
        <div class="card-title"><h3>Two results worth knowing</h3></div>
        <p style="font-size:0.86rem;"><strong>Noisy compute estimates make thresholds look like they decay faster than they do.</strong> Measurement error weakens the estimated effect of compute and pushes some of it onto the time trend, so the uncorrected halving time is too short.</p>
        <p style="font-size:0.86rem;"><strong>Coverage does not decay smoothly.</strong> Efficiency gains push capable models below the line while growing budgets pull new flagships back above it. That is why coverage went 100% → 20% → 35% across 2024–2026.</p>
        <p style="font-size:0.86rem;margin-bottom:0;">Files: <code>paper/compute-thresholds-paper.pdf</code> (the paper), <code>outputs/</code> (figures, tables and JSON results), <code>archive/v2-drafts/</code> (earlier technical draft).</p>
      </div>

      <div class="card">
        <div class="card-title">
          <h3>Citation</h3>
          <button class="btn-primary" onclick="copyBib()" id="copyBibBtn">Copy</button>
        </div>
        <pre class="bibtex" id="bibBlock">@techreport{halflife2026airegulation,
  title       = {When the Bright Line Moves: Compute Thresholds and the
                 Limits of Frontier AI Regulation},
  year        = {2026},
  month       = {December},
  author      = {Pant, Gaurang},
  type        = {Working Paper},
  note        = {Empirical pipeline built on Epoch AI Models and Capabilities
                 Hub (2019--2026, CC-BY 4.0)}
}</pre>
      </div>
    </div>
  </section>

</main>

<footer>
  Data: Epoch AI (CC-BY 4.0). Code: MIT. Benchmark capability is not the same thing as risk; compute is evaluated here only as a screening proxy.
</footer>

<script>
const DATA = ${JSON.stringify(payload)};

const YEAR_COLS = { 2023: '#2F5D8C', 2024: '#3A7D6B', 2025: '#B8862B', 2026: '#A8423A' };
let scatterFilter = 'all';
let scatterPoints = [];
let btMode = 'balanced140';
let simObjective = 'fixed';

function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

function setupCanvas(canvas, cssHeight) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.parentElement.clientWidth || 720;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  canvas.style.height = cssHeight + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h: cssHeight };
}

function toggleTheme() {
  const html = document.documentElement;
  const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  document.getElementById('themeBtn').textContent = next === 'dark' ? 'Light' : 'Dark';
  redrawActive();
}

function switchTab(id, btn) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + id).classList.add('active');
  if (btn) btn.classList.add('active');
  setTimeout(redrawActive, 20);
}

function redrawActive() {
  const active = document.querySelector('.view.active')?.id;
  if (active === 'tab-empirical') { drawScatter(); drawForest(); updateEIV(); }
  if (active === 'tab-mnar') { drawDisclosure(); updateManski(); drawRankDecay(); }
  if (active === 'tab-backtest') { renderBacktest(); }
  if (active === 'tab-simulator') { runSim(); renderRegretTable(); }
}

// ======================= TAB 1: SCATTER & FOREST =======================
function setScatterFilter(f, btn) {
  scatterFilter = f;
  btn.parentElement.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  drawScatter();
}

function drawScatter() {
  const canvas = document.getElementById('scatterCanvas');
  const { ctx, w, h } = setupCanvas(canvas, 430);
  const ml = 58, mr = 24, mt = 24, mb = 48;
  const pw = w - ml - mr, ph = h - mt - mb;
  const xMin = 21.0, xMax = 27.3, yMin = 48, yMax = 175;
  const sx = x => ml + ((x - xMin) / (xMax - xMin)) * pw;
  const sy = y => mt + ph - ((y - yMin) / (yMax - yMin)) * ph;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssVar('--surface-alt');
  ctx.fillRect(ml, mt, pw, ph);

  // Grid
  ctx.strokeStyle = cssVar('--border');
  ctx.lineWidth = 1;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = cssVar('--text-muted');
  for (let x = 21; x <= 27; x++) {
    const px = sx(x);
    ctx.beginPath(); ctx.moveTo(px, mt); ctx.lineTo(px, mt + ph); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillText('10^' + x, px, mt + ph + 18);
  }
  for (let y = 60; y <= 170; y += 20) {
    const py = sy(y);
    ctx.beginPath(); ctx.moveTo(ml, py); ctx.lineTo(ml + pw, py); ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(String(y), ml - 8, py + 4);
  }

  // Statutory vertical rule
  const tau = parseFloat(document.getElementById('statLineSel').value);
  const pxTau = sx(tau);
  ctx.save();
  ctx.strokeStyle = cssVar('--crimson');
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath(); ctx.moveTo(pxTau, mt); ctx.lineTo(pxTau, mt + ph); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = cssVar('--crimson');
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = tau >= 26 ? 'right' : 'left';
  ctx.fillText('10^' + tau + ' FLOP', pxTau + (tau >= 26 ? -8 : 8), mt + 16);

  // ECI 140 reference
  ctx.save();
  ctx.strokeStyle = cssVar('--text-muted');
  ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(ml, sy(140)); ctx.lineTo(ml + pw, sy(140)); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = cssVar('--text-muted');
  ctx.font = '10.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ECI 140', ml + 8, sy(140) - 5);

  // M1 OLS cohort lines
  const b0 = DATA.m1.coeffs[0].estimate, bC = DATA.m1.coeffs[1].estimate, bT = DATA.m1.coeffs[2].estimate;
  for (const yr of [2023, 2024, 2025, 2026]) {
    if (['2023','2024','2025','2026'].includes(scatterFilter) && Number(scatterFilter) !== yr) continue;
    const dt = yr + 0.5 - 2023;
    const x1 = yr === 2023 ? 21.3 : yr === 2024 ? 22.2 : 23.0;
    const x2 = yr <= 2024 ? 25.6 : 27.0;
    const y1 = Math.max(yMin, Math.min(yMax, b0 + bC * x1 + bT * dt));
    const y2 = Math.max(yMin, Math.min(yMax, b0 + bC * x2 + bT * dt));
    ctx.strokeStyle = YEAR_COLS[yr];
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx(x1), sy(y1)); ctx.lineTo(sx(x2), sy(y2)); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Filter points
  const pts = DATA.models.filter(m => {
    if (scatterFilter === 'all') return true;
    if (['2023','2024','2025','2026'].includes(scatterFilter)) return m.year === Number(scatterFilter);
    if (scatterFilter === 'open') return m.open === 1;
    if (scatterFilter === 'closed') return m.open === 0;
    if (scatterFilter === 'moe') return m.moe === 1;
    if (scatterFilter === 'reas') return m.reas === 1;
    return true;
  });

  const hiCap = pts.filter(m => m.eci >= 140);
  const captured = hiCap.filter(m => m.logC >= tau).length;
  document.getElementById('scatterStats').textContent =
    pts.length + ' models shown; ' + captured + ' of ' + hiCap.length + ' scoring ECI ≥ 140 are above 10^' + tau;

  scatterPoints = [];
  for (const m of pts) {
    const px = sx(m.logC), py = sy(m.eci), col = YEAR_COLS[m.year] || '#64748B';
    scatterPoints.push({ px, py, m, tau });
    ctx.beginPath();
    if (m.reas) {
      ctx.moveTo(px, py - 6.5); ctx.lineTo(px + 6.5, py); ctx.lineTo(px, py + 6.5); ctx.lineTo(px - 6.5, py); ctx.closePath();
    } else {
      ctx.arc(px, py, 5.2, 0, Math.PI * 2);
    }
    ctx.fillStyle = m.open ? col : cssVar('--surface');
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = col;
    ctx.stroke();
  }

  // Axis titles
  ctx.fillStyle = cssVar('--text');
  ctx.font = '600 11.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Estimated training compute (FLOP, log scale)', ml + pw / 2, h - 10);
  ctx.save();
  ctx.translate(16, mt + ph / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('Epoch Capabilities Index (ECI)', 0, 0);
  ctx.restore();
}

// Hover tooltip on scatter
document.getElementById('scatterCanvas').addEventListener('mousemove', (e) => {
  const canvas = e.currentTarget;
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left, my = e.clientY - rect.top;
  let best = null, bestD = 15;
  for (const p of scatterPoints) {
    const d = Math.hypot(p.px - mx, p.py - my);
    if (d < bestD) { bestD = d; best = p; }
  }
  const tt = document.getElementById('scatterTooltip');
  if (!best) { tt.style.display = 'none'; return; }
  const m = best.m;
  const cap = m.logC >= best.tau;
  tt.innerHTML =
    '<div class="tt-title">' + m.model + '</div>' +
    '<div class="tt-row"><span class="tt-k">Developer</span><span class="tt-v">' + m.org + '</span></div>' +
    '<div class="tt-row"><span class="tt-k">Released</span><span class="tt-v">' + m.date + '</span></div>' +
    '<div class="tt-row"><span class="tt-k">Training compute</span><span class="tt-v">10^' + m.logC.toFixed(2) + ' FLOP</span></div>' +
    '<div class="tt-row"><span class="tt-k">ECI (90% CI)</span><span class="tt-v">' + m.eci.toFixed(1) + (m.lo ? ' [' + m.lo.toFixed(1) + ', ' + m.hi.toFixed(1) + ']' : '') + '</span></div>' +
    '<div class="tt-row"><span class="tt-k">Architecture</span><span class="tt-v">' + (m.open ? 'Open' : 'Closed') + (m.moe ? ' · MoE' : '') + (m.reas ? ' · Reasoning' : '') + '</span></div>' +
    '<div class="tt-row"><span class="tt-k">10^' + best.tau + ' threshold</span><span class="tt-v" style="color:' + (cap ? '#3A7D6B' : '#A8423A') + '">' + (cap ? 'Above' : 'Below') + '</span></div>';
  tt.style.display = 'block';
  const left = Math.min(rect.width - 245, Math.max(8, best.px + 14));
  const top = Math.max(8, best.py - 60);
  tt.style.left = left + 'px';
  tt.style.top = top + 'px';
});
document.getElementById('scatterCanvas').addEventListener('mouseleave', () => {
  document.getElementById('scatterTooltip').style.display = 'none';
});

function drawForest() {
  const canvas = document.getElementById('forestCanvas');
  const { ctx, w, h } = setupCanvas(canvas, 410);
  const ml = 195, mr = 64, mt = 24, mb = 36;
  const pw = w - ml - mr, ph = h - mt - mb;
  const xMax = 16;
  const sx = x => ml + (Math.min(xMax, Math.max(0, x)) / xMax) * pw;

  const findS = id => DATA.specs.find(s => s.label === id);
  const findB = id => DATA.benchmarks.find(b => b.benchmark === id);
  const items = [
    { lbl: 'M1_GPAI Clean OLS (N=98)', val: findS('M1_GPAI_Clean_OLS').hl, ci: findS('M1_GPAI_Clean_OLS').ci, col: '#2F5D8C' },
    { lbl: 'M1c Empirical-Bayes FGLS', val: findS('M1c_GPAI_EmpiricalBayes_FGLS').hl, ci: findS('M1c_GPAI_EmpiricalBayes_FGLS').ci, col: '#2F5D8C' },
    { lbl: 'M2 Full Controls (+MoE/Reas)', val: findS('M2_GPAI_Full_Controls').hl, ci: findS('M2_GPAI_Full_Controls').ci, col: '#3A7D6B' },
    { lbl: 'M6 Open-Weights Only', val: findS('M6_GPAI_Open_Weights_Only').hl, ci: findS('M6_GPAI_Open_Weights_Only').ci, col: '#2F5D8C' },
    { lbl: 'M9 IPW Adjusted', val: findS('M9_GPAI_IPW_Adjusted').hl, ci: findS('M9_GPAI_IPW_Adjusted').ci, col: '#6B4E7A' },
    { lbl: 'MATH Level 5 (2023–25)', val: findB('MATH Level 5').halving_months, ci: findB('MATH Level 5').halving_months_ci95, col: '#A8423A' },
    { lbl: 'GPQA Diamond (2023–26)', val: findB('GPQA Diamond').halving_months, ci: findB('GPQA Diamond').halving_months_ci95, col: '#A8423A' },
    { lbl: 'BBH (2023–24)', val: findB('BBH').halving_months, ci: findB('BBH').halving_months_ci95, col: '#B8862B' },
    { lbl: 'GSM8K (2019–24)', val: findB('GSM8K').halving_months, ci: findB('GSM8K').halving_months_ci95, col: '#3A7D6B' },
    { lbl: 'MMLU (2021–24)', val: findB('MMLU').halving_months, ci: findB('MMLU').halving_months_ci95, col: '#3A7D6B' },
    { lbl: 'ARC-Challenge (2019–24)', val: findB('ARC-Challenge').halving_months, ci: findB('ARC-Challenge').halving_months_ci95, col: '#3A7D6B' },
  ];

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssVar('--surface-alt');
  ctx.fillRect(ml, mt, pw, ph);

  // Ho et al. band [5, 14]
  ctx.fillStyle = 'rgba(13, 148, 136, 0.12)';
  ctx.fillRect(sx(5), mt, sx(14) - sx(5), ph);
  ctx.save(); ctx.strokeStyle = '#3A7D6B'; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(sx(8), mt); ctx.lineTo(sx(8), mt + ph); ctx.stroke(); ctx.restore();
  ctx.fillStyle = '#3A7D6B'; ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('Ho et al. (8 mo)', sx(8) + 4, mt + 13);

  ctx.strokeStyle = cssVar('--border'); ctx.lineWidth = 1;
  ctx.font = '10.5px system-ui, sans-serif'; ctx.fillStyle = cssVar('--text-muted');
  for (let x = 0; x <= 16; x += 2) {
    ctx.beginPath(); ctx.moveTo(sx(x), mt); ctx.lineTo(sx(x), mt + ph); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillText(x + (x === 16 ? '+' : ''), sx(x), mt + ph + 16);
  }

  const rh = ph / items.length;
  items.forEach((it, i) => {
    const cy = mt + (i + 0.5) * rh;
    ctx.fillStyle = cssVar('--text'); ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(it.lbl, ml - 8, cy + 4);
    if (it.ci && it.ci[0] !== null) {
      const hi = it.ci[1] === null ? xMax : Math.min(xMax, it.ci[1]);
      ctx.strokeStyle = it.col; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(sx(it.ci[0]), cy); ctx.lineTo(sx(hi), cy); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(sx(it.val), cy, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = it.col; ctx.fill();
    ctx.fillStyle = it.col; ctx.font = 'bold 10.5px ui-monospace, monospace'; ctx.textAlign = 'left';
    ctx.fillText(it.val.toFixed(2) + 'm', ml + pw + 8, cy + 4);
  });
  ctx.fillStyle = cssVar('--text-muted'); ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Iso-Capability Compute Halving Time (Months)', ml + pw / 2, h - 4);
}

function updateEIV() {
  const idx = Number(document.getElementById('eivSlider').value);
  const row = DATA.eiv[idx];
  document.getElementById('eivLabel').textContent = row.assumed_sigma_log10C.toFixed(2) + ' dex (' + row.implied_factor_error_1sigma + '×)';
  document.getElementById('eivKappa').textContent = row.reliability_kappa.toFixed(3);
  document.getElementById('eivHL').textContent = row.deattenuated_halving_months.toFixed(2) + ' mo';
  document.getElementById('eivBC').textContent = row.deattenuated_beta_C.toFixed(2);
  document.getElementById('eivBT').textContent = row.deattenuated_beta_t.toFixed(2);
}

// ======================= TAB 2: DISCLOSURE & MANSKI =======================
function drawDisclosure() {
  const canvas = document.getElementById('discCanvas');
  const { ctx, w, h } = setupCanvas(canvas, 310);
  const ml = 46, mr = 20, mt = 28, mb = 44;
  const pw = w - ml - mr, ph = h - mt - mb;
  const sy = v => mt + ph - (v / 100) * ph;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssVar('--surface-alt'); ctx.fillRect(ml, mt, pw, ph);
  ctx.strokeStyle = cssVar('--border'); ctx.font = '10.5px system-ui, sans-serif'; ctx.fillStyle = cssVar('--text-muted');
  for (let p = 0; p <= 100; p += 20) {
    ctx.beginPath(); ctx.moveTo(ml, sy(p)); ctx.lineTo(ml + pw, sy(p)); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText(p + '%', ml - 6, sy(p) + 4);
  }
  const yrs = ['2023', '2024', '2025', '2026'];
  const gw = pw / yrs.length, bw = Math.min(34, gw * 0.30);
  yrs.forEach((yr, i) => {
    const d = DATA.disclosure[yr];
    const op = 100 * d.open_disclosed / d.open_total;
    const cl = 100 * d.closed_disclosed / d.closed_total;
    const cx = ml + (i + 0.5) * gw;
    ctx.fillStyle = '#3A7D6B';
    ctx.fillRect(cx - bw - 3, sy(op), bw, sy(0) - sy(op));
    ctx.fillStyle = '#A8423A';
    ctx.fillRect(cx + 3, sy(cl), bw, Math.max(3, sy(0) - sy(cl)));
    ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#3A7D6B'; ctx.fillText(op.toFixed(0) + '%', cx - bw / 2 - 3, sy(op) - 5);
    ctx.fillStyle = '#A8423A'; ctx.fillText(cl.toFixed(1) + '%', cx + bw / 2 + 3, sy(cl) - 5);
    ctx.fillStyle = cssVar('--text'); ctx.font = '600 11.5px system-ui, sans-serif';
    ctx.fillText(yr, cx, mt + ph + 18);
    ctx.fillStyle = cssVar('--text-muted'); ctx.font = '9.5px system-ui, sans-serif';
    ctx.fillText(d.disclosed + '/' + d.total + ' total', cx, mt + ph + 32);
  });
  ctx.fillStyle = '#3A7D6B'; ctx.fillRect(ml + 12, mt + 8, 10, 10);
  ctx.fillStyle = cssVar('--text'); ctx.font = '10.5px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('Open-Weight', ml + 26, mt + 17);
  ctx.fillStyle = '#A8423A'; ctx.fillRect(ml + 115, mt + 8, 10, 10);
  ctx.fillStyle = cssVar('--text'); ctx.fillText('Closed-Weight', ml + 129, mt + 17);
}

function updateManski() {
  const q = Number(document.getElementById('qClosedSlider').value) / 100;
  document.getElementById('qClosedVal').textContent = Math.round(q * 100) + '%';
  const calc = (obj) => {
    const openRate = obj.disclosed_only_recall; // close approximation; exact interpolation between 0% & 100% sweep:
    const s0 = obj.scenario_sweep[0].implied_population_recall;
    const s1 = obj.scenario_sweep[4].implied_population_recall;
    return s0 + q * (s1 - s0);
  };
  const r130 = calc(DATA.mnar.ECI_ge_130);
  const r140 = calc(DATA.mnar.ECI_ge_140);
  document.getElementById('mRec130').textContent = (100 * r130).toFixed(1) + '%';
  document.getElementById('mMiss130').textContent = (100 * (1 - r130)).toFixed(1) + '% missed (' + Math.round((1 - r130) * DATA.mnar.ECI_ge_130.n_total_qualifying_2024_2026) + '/165 models)';
  document.getElementById('mRec140').textContent = (100 * r140).toFixed(1) + '%';
  document.getElementById('mMiss140').textContent = (100 * (1 - r140)).toFixed(1) + '% missed (' + Math.round((1 - r140) * DATA.mnar.ECI_ge_140.n_total_qualifying_2024_2026) + '/133 models)';
}

function drawRankDecay() {
  const canvas = document.getElementById('rankCanvas');
  const { ctx, w, h } = setupCanvas(canvas, 290);
  const ml = 50, mr = 24, mt = 32, mb = 38;
  const pw = w - ml - mr, ph = h - mt - mb;
  const sy = v => mt + ph - v * ph;
  const sx = i => ml + 50 + (i / 3) * (pw - 100);

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssVar('--surface-alt'); ctx.fillRect(ml, mt, pw, ph);
  ctx.strokeStyle = cssVar('--border'); ctx.font = '10.5px system-ui, sans-serif'; ctx.fillStyle = cssVar('--text-muted');
  for (let v = 0; v <= 1.01; v += 0.2) {
    ctx.beginPath(); ctx.moveTo(ml, sy(v)); ctx.lineTo(ml + pw, sy(v)); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText(v.toFixed(1), ml - 8, sy(v) + 4);
  }
  const drawSeries = (vals, col, dash, label, lx) => {
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2.6; if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    let started = false;
    vals.forEach((v, i) => {
      if (v === null) return;
      if (!started) { ctx.moveTo(sx(i), sy(v)); started = true; } else ctx.lineTo(sx(i), sy(v));
    });
    ctx.stroke(); ctx.restore();
    vals.forEach((v, i) => {
      if (v === null) return;
      ctx.beginPath(); ctx.arc(sx(i), sy(v), 5, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      ctx.fillStyle = col; ctx.font = 'bold 10.5px ui-monospace, monospace'; ctx.textAlign = 'center';
      ctx.fillText(v.toFixed(2), sx(i), sy(v) - 10);
    });
    ctx.fillStyle = col; ctx.fillRect(lx, 10, 14, 4);
    ctx.fillStyle = cssVar('--text'); ctx.font = '600 10.5px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(label, lx + 20, 16);
  };

  drawSeries(DATA.cohorts.map(c => c.within_year_spearman_rho), cssVar('--text'), null, 'Full GPAI Spearman ρ', ml);
  drawSeries(DATA.cohorts.map(c => c.common_support_spearman_rho), '#2F5D8C', [6, 3], 'Common-Support (Top-25 ECI) ρ', ml + 175);
  drawSeries(DATA.cohorts.map(c => c.coverage_eci130_at_1e25.recall), '#A8423A', null, 'Disclosed 10²⁵ Recall (ECI ≥ 130)', ml + 410);

  DATA.cohorts.forEach((c, i) => {
    ctx.fillStyle = cssVar('--text'); ctx.font = '600 11.5px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(c.year) + ' (n=' + c.n_disclosed_gpai + ')', sx(i), mt + ph + 20);
  });
}

// ======================= TAB 3: HISTORICAL BACKTESTS =======================
function setBacktestMode(mode, btn) {
  btMode = mode;
  btn.parentElement.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  renderBacktest();
}

const RULE_NAMES = {
  R1a_Static_Statutory_1e25: 'Static 10²⁵ FLOP (AI Act)',
  R1b_Static_Calibrated: 'Static, calibrated on pre-2024 data',
  R2a_Periodic_12m_Lag6m: 'Reviewed every 12 months',
  R2b_Periodic_24m_Lag6m: 'Reviewed every 24 months',
  R3a_Indexed_OOS_Lambda: 'Indexed to past efficiency trend',
  R3b_Indexed_Literature_045: 'Indexed at 0.45 dex/yr (Ho et al.)',
  R4_Capability_Based_Trigger: 'Capability evaluation only',
  R5a_Hybrid_ScreenOnly_p0: 'Two-tier, no monitoring',
  R5b_Hybrid_Realistic_p50: 'Two-tier, monitoring p = 0.5',
  R5c_Hybrid_HighCap_p85: 'Two-tier, monitoring p = 0.85',
};
const ruleName = r => RULE_NAMES[r.id] || r.label;

function renderNoiseSweep() {
  const b = DATA.backtests[btMode];
  const card = document.getElementById('noiseCard');
  const rows = b.regimes.filter(r => r.mc_eval_noise_sweep && r.mc_eval_noise_sweep.length);
  if (!rows.length) { card.style.display = 'none'; return; }
  card.style.display = '';
  document.getElementById('noiseTbody').innerHTML = rows.map(r =>
    '<tr><td>' + ruleName(r) + '</td>' + r.mc_eval_noise_sweep.map(x => '<td>' + x.mcc_mean.toFixed(2) + '</td>').join('') + '</tr>'
  ).join('');
}

function renderBacktest() {
  renderNoiseSweep();
  const b = DATA.backtests[btMode];
  document.getElementById('btTableTitle').textContent = b.target_desc.replace('>=', '≥').replace('All-264 trailing 12-mo frontier', 'the best model of the previous 12 months') + ' (' + b.n_test + ' models)';
  document.getElementById('btPrevBadge').textContent = (100 * b.prevalence_test).toFixed(0) + '% of test models qualify; best row shaded';
  const bestLoss = Math.min(...b.regimes.map(r => r.mc_realistic_err.loss_alpha3_mean));

  document.getElementById('btTbody').innerHTML = b.regimes.map(r => {
    const m = r.mc_realistic_err;
    const isBest = Math.abs(m.loss_alpha3_mean - bestLoss) < 1e-6;
    const fprCls = m.fpr_mean > 0.30 ? 'b-bad' : m.fpr_mean > 0.15 ? 'b-warn' : 'b-good';
    return '<tr class="' + (isBest ? 'highlight' : '') + '">' +
      '<td>' + ruleName(r) + '</td>' +
      '<td>' + (r.ex_ante_observable ? 'Yes' : 'No') + '</td>' +
      '<td>' + (100 * m.recall_mean).toFixed(1) + '%</td>' +
      '<td>' + (100 * m.fpr_mean).toFixed(1) + '%</td>' +
      '<td>' + (100 * m.balanced_accuracy_mean).toFixed(1) + '%</td>' +
      '<td>' + m.mcc_mean.toFixed(3) + '</td>' +
      '<td>' + m.loss_alpha3_mean.toFixed(3) + '</td>' +
      '<td>' + r.admin.composite_burden_index.toFixed(2) + '</td></tr>';
  }).join('');

  // Pareto canvas: MCC vs Admin Burden
  const canvas = document.getElementById('paretoCanvas');
  const { ctx, w, h } = setupCanvas(canvas, 350);
  const ml = 46, mr = 24, mt = 24, mb = 40;
  const pw = w - ml - mr, ph = h - mt - mb;
  const sx = v => ml + ((v - 0.3) / 3.5) * pw;
  const sy = v => mt + ph - Math.max(0, v) * ph;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssVar('--surface-alt'); ctx.fillRect(ml, mt, pw, ph);
  ctx.strokeStyle = cssVar('--border'); ctx.font = '10.5px system-ui, sans-serif'; ctx.fillStyle = cssVar('--text-muted');
  for (let x = 0.5; x <= 3.5; x += 0.5) {
    ctx.beginPath(); ctx.moveTo(sx(x), mt); ctx.lineTo(sx(x), mt + ph); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillText(x.toFixed(1), sx(x), mt + ph + 16);
  }
  for (let y = 0; y <= 1.01; y += 0.2) {
    ctx.beginPath(); ctx.moveTo(ml, sy(y)); ctx.lineTo(ml + pw, sy(y)); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText(y.toFixed(1), ml - 6, sy(y) + 4);
  }
  const rCol = id => id.startsWith('R1') ? '#A8423A' : id.startsWith('R2') ? '#B8862B' : id.startsWith('R3') ? '#2F5D8C' : id.startsWith('R4') ? '#6B4E7A' : '#3A7D6B';
  for (const r of b.regimes) {
    const px = sx(r.admin.composite_burden_index), py = sy(r.mc_realistic_err.mcc_mean), col = rCol(r.id);
    ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#FFF'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = col; ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = px > ml + pw - 50 ? 'right' : 'left';
    ctx.fillText(r.id.split('_')[0], px + (px > ml + pw - 50 ? -9 : 9), py + 4);
  }
  ctx.fillStyle = cssVar('--text'); ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Composite Administrative Burden Index →', ml + pw / 2, h - 6);
}

// ======================= TAB 4: FORWARD SCENARIO LAB =======================
function mulberry32(a) {
  return function() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randn(rng) { let u = 0; while (u <= 1e-12) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); }

const PRESETS = {
  s1: { lam: 0.45, sigEff: 0.20, gC: 0.60, sigC: 0.25, per: 24, pdet: 50, alpha: 3 },
  s2: { lam: 0.85, sigEff: 0.35, gC: 0.72, sigC: 0.25, per: 24, pdet: 50, alpha: 3 },
  s3: { lam: 1.25, sigEff: 0.65, gC: 0.40, sigC: 0.30, per: 24, pdet: 50, alpha: 3 },
  s4: { lam: 0.20, sigEff: 0.15, gC: 0.55, sigC: 0.25, per: 24, pdet: 50, alpha: 3 },
  s5: { lam: 0.60, sigEff: 0.30, gC: 0.65, sigC: 0.25, per: 18, pdet: 50, alpha: 3 },
};
function applyPreset(k) {
  const p = PRESETS[k];
  for (const [id, val] of Object.entries(p)) document.getElementById(id).value = val;
  runSim();
}
function setSimObjective(obj) {
  simObjective = obj;
  document.getElementById('objFixed').classList.toggle('active', obj === 'fixed');
  document.getElementById('objFront').classList.toggle('active', obj === 'frontier');
  document.getElementById('simObjTag').textContent = obj === 'fixed' ? 'Fixed Hazard Floor' : 'Moving Top-25% Frontier';
  runSim();
}

function runSim() {
  const lam = parseFloat(document.getElementById('lam').value);
  const sigEff = parseFloat(document.getElementById('sigEff').value);
  const gC = parseFloat(document.getElementById('gC').value);
  const sigC = parseFloat(document.getElementById('sigC').value);
  const pdet = parseFloat(document.getElementById('pdet').value) / 100;
  const perMo = parseFloat(document.getElementById('per').value);
  const alpha = parseFloat(document.getElementById('alpha').value);

  document.getElementById('v_lam').textContent = lam.toFixed(2) + ' dex/yr';
  document.getElementById('v_hl').textContent = ((Math.log10(2) / lam) * 12).toFixed(1) + ' mo';
  document.getElementById('v_sigEff').textContent = sigEff.toFixed(2) + ' dex';
  document.getElementById('v_gC').textContent = gC.toFixed(2) + ' dex/yr';
  document.getElementById('v_sigC').textContent = sigC.toFixed(2) + ' dex';
  document.getElementById('v_pdet').textContent = Math.round(pdet * 100) + '%';
  document.getElementById('v_per').textContent = perMo + ' mo';
  document.getElementById('v_alpha').textContent = alpha.toFixed(1) + '×';

  const rng = mulberry32(20261205);
  const defs = [
    { id: 'R1', name: 'Static 10²⁵ FLOP', ex: 'Yes', col: '#A8423A' },
    { id: 'R2', name: 'Reviewed every ' + perMo + ' months', ex: 'Yes', col: '#B8862B' },
    { id: 'R3', name: 'Indexed at 0.45 dex/yr', ex: 'Yes', col: '#2F5D8C' },
    { id: 'R4', name: 'Capability evaluation only', ex: 'No', col: '#6B4E7A' },
    { id: 'R5', name: 'Two-tier (monitoring ' + Math.round(pdet * 100) + '%)', ex: 'Yes', col: '#3A7D6B' },
  ];
  const agg = Object.fromEntries(defs.map(r => [r.id, { tp:0, fp:0, tn:0, fn:0, yrRec:[0,0,0,0,0] }]));
  const M = 160, N = 45, perYr = perMo / 12;

  for (let m = 0; m < M; m++) {
    const lamD = Math.max(0.05, lam + randn(rng) * 0.08);
    const estLam = Math.max(0.08, lamD + randn(rng) * 0.10);
    for (let y = 1; y <= 5; y++) {
      const meanC = 23.6 + 0.65 * gC * y, sdC = 1.05;
      const sdTot = Math.sqrt(sdC * sdC + sigEff * sigEff);
      const targetEff = simObjective === 'fixed' ? 25.0 : (meanC + lamD * y + 0.67 * sdTot);
      const idealRaw = targetEff - lamD * y;
      const lastRev = Math.floor(y / perYr) * perYr;
      const tauR2 = simObjective === 'fixed'
        ? (lastRev === 0 ? 25.0 : Math.max(22.0, 25.0 - estLam * Math.max(0, lastRev - 0.5)))
        : (lastRev === 0 ? 25.0 : (23.6 + 0.65 * gC * Math.max(0, lastRev - 0.5) + 0.67 * sdTot));
      const tauR3 = Math.max(22.0, 25.0 - 0.45 * y);
      const tauR5 = simObjective === 'fixed' ? Math.max(22.0, 25.0 - estLam * Math.max(0, y - 0.5) - 0.45) : (idealRaw - 0.45);
      const yc = { R1:[0,0], R2:[0,0], R3:[0,0], R4:[0,0], R5:[0,0] };
      for (let i = 0; i < N; i++) {
        const cTrue = meanC + randn(rng) * sdC;
        const cObs = cTrue + randn(rng) * sigC;
        const effC = cTrue + lamD * y + randn(rng) * sigEff;
        const yRelT = 13.5 * (effC - targetEff);
        const yRelO = yRelT + randn(rng) * 3.0;
        const pos = yRelT >= 0;
        const flags = {
          R1: cObs >= 25.0,
          R2: cObs >= tauR2,
          R3: cObs >= tauR3,
          R4: yRelO >= 0,
          R5: (cObs >= tauR5) ? (yRelO >= -2.0) : (pdet > 0 && yRelO >= 3.0 && rng() < pdet),
        };
        for (const k of Object.keys(flags)) {
          const f = flags[k];
          if (pos && f) { agg[k].tp++; yc[k][0]++; }
          else if (!pos && f) agg[k].fp++;
          else if (!pos && !f) agg[k].tn++;
          else { agg[k].fn++; yc[k][1]++; }
        }
      }
      for (const k of Object.keys(yc)) agg[k].yrRec[y - 1] += (yc[k][0] + yc[k][1]) > 0 ? yc[k][0] / (yc[k][0] + yc[k][1]) : 1;
    }
  }

  const rows = defs.map(r => {
    const a = agg[r.id], n = a.tp + a.fp + a.tn + a.fn;
    const rec = a.tp / Math.max(1, a.tp + a.fn);
    const fpr = a.fp / Math.max(1, a.fp + a.tn);
    const prec = a.tp / Math.max(1, a.tp + a.fp);
    return { ...r, rec, fpr, f1: prec + rec > 0 ? 2 * prec * rec / (prec + rec) : 0, loss: (alpha * a.fn + a.fp) / n, yrRec: a.yrRec.map(v => v / M) };
  });
  const best = Math.min(...rows.map(r => r.loss));
  const win = rows.find(r => r.loss === best);

  document.getElementById('k_iso').textContent = '10^' + (25 - 5 * lam).toFixed(1);
  document.getElementById('k_stat').textContent = (100 * rows[0].rec).toFixed(1) + '%';
  document.getElementById('k_hyb').textContent = (100 * rows[4].rec).toFixed(1) + '% / ' + (100 * rows[4].fpr).toFixed(1) + '%';
  document.getElementById('k_win').textContent = win.id + ' (' + win.loss.toFixed(3) + ')';

  document.getElementById('simTbody').innerHTML = rows.map(r => {
    const fCls = r.fpr > 0.25 ? 'b-bad' : r.fpr > 0.12 ? 'b-warn' : 'b-good';
    return '<tr class="' + (r.loss === best ? 'highlight' : '') + '">' +
      '<td><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + r.col + ';margin-right:7px;"></span>' + r.name + '</td>' +
      '<td>' + r.ex + '</td>' +
      '<td>' + (100 * r.rec).toFixed(1) + '%</td>' +
      '<td>' + (100 * r.yrRec[4]).toFixed(1) + '%</td>' +
      '<td><span class="badge ' + fCls + '">' + (100 * r.fpr).toFixed(1) + '%</span></td>' +
      '<td>' + r.f1.toFixed(3) + '</td>' +
      '<td><strong>' + r.loss.toFixed(3) + '</strong></td></tr>';
  }).join('');

  const canvas = document.getElementById('simCanvas');
  const { ctx, w, h } = setupCanvas(canvas, 270);
  const ml = 48, mr = 20, mt = 18, mb = 32;
  const pw = w - ml - mr, ph = h - mt - mb;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssVar('--surface-alt'); ctx.fillRect(ml, mt, pw, ph);
  ctx.strokeStyle = cssVar('--border'); ctx.font = '10.5px system-ui, sans-serif'; ctx.fillStyle = cssVar('--text-muted');
  for (let i = 0; i <= 5; i++) {
    const y = mt + ph - (i / 5) * ph;
    ctx.beginPath(); ctx.moveTo(ml, y); ctx.lineTo(ml + pw, y); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText((i * 20) + '%', ml - 6, y + 4);
  }
  for (let i = 0; i < 5; i++) {
    const x = ml + (i / 4) * pw;
    ctx.textAlign = 'center'; ctx.fillStyle = cssVar('--text');
    ctx.fillText('Yr ' + (i + 1) + ' (' + (2027 + i) + ')', x, mt + ph + 18);
  }
  for (const r of rows) {
    ctx.strokeStyle = r.col; ctx.lineWidth = r.id === 'R5' ? 3.2 : 2.2;
    ctx.beginPath();
    r.yrRec.forEach((v, i) => {
      const x = ml + (i / 4) * pw, y = mt + ph - v * ph;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    r.yrRec.forEach((v, i) => {
      const x = ml + (i / 4) * pw, y = mt + ph - v * ph;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = r.col; ctx.fill();
    });
  }
}

function renderRegretTable() {
  const fMap = Object.fromEntries(DATA.minimaxFrontier.map(r => [r.regime, r]));
  const names = {
    R1_Static_1e25: 'R1: Static 10²⁵ FLOP',
    R2_Periodic_24m: 'R2: Periodic (24-mo)',
    R3_Indexed_Fixed045: 'R3: Fixed Indexed (0.45/yr)',
    R4_Capability_Eval: 'R4: Pure Capability Eval',
    R5a_Hybrid_p0: 'R5a: Hybrid (Screen Only, p=0)',
    R5b_Hybrid_p50: 'R5b: Hybrid (Moderate, p=50%)',
    R5c_Hybrid_p85: 'R5c: Hybrid (High-Cap, p=85%)',
  };
  document.getElementById('regretTbody').innerHTML = DATA.minimaxFixed.map(r => {
    const fr = fMap[r.regime];
    const isHyb = r.regime.startsWith('R5');
    return '<tr class="' + (r.regime === 'R5c_Hybrid_p85' ? 'highlight' : '') + '">' +
      '<td>' + names[r.regime] + '</td>' +
      r.by_scenario.map(s => '<td>' + s.loss3.toFixed(3) + '</td>').join('') +
      '<td><span class="badge ' + (isHyb ? 'b-good' : r.max_regret_loss3 > 0.4 ? 'b-bad' : 'b-warn') + '">' + r.max_regret_loss3.toFixed(3) + '</span></td>' +
      '<td><span class="badge ' + (isHyb ? 'b-good' : fr.max_regret_loss3 > 0.25 ? 'b-bad' : 'b-warn') + '">' + fr.max_regret_loss3.toFixed(3) + '</span></td></tr>';
  }).join('');
}

function copyBib() {
  const txt = document.getElementById('bibBlock').textContent;
  navigator.clipboard?.writeText(txt);
  const b = document.getElementById('copyBibBtn');
  b.textContent = 'Copied';
  setTimeout(() => b.textContent = 'Copy', 1500);
}

window.addEventListener('resize', () => redrawActive());
redrawActive();
</script>
</body>
</html>
`;

fs.mkdirSync(path.resolve('explorer'), { recursive: true });
fs.writeFileSync(path.resolve('explorer/index.html'), html, 'utf8');
console.log(`Built data explorer at explorer/index.html (${html.length} bytes, ${eciClean.length} GPAI models embedded).`);
