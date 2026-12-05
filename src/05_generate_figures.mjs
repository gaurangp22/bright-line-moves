import fs from 'node:fs';
import path from 'node:path';
import { readCSV } from './lib/csv.mjs';

const figDir = path.resolve('outputs/figures');
const tabDir = path.resolve('outputs/tables');
fs.mkdirSync(figDir, { recursive: true });
fs.mkdirSync(tabDir, { recursive: true });

const eciData = readCSV('data/processed/eci_harmonised.csv').records.map(r => ({
  ...r,
  year: Number(r.year),
  year_frac: parseFloat(r.year_frac),
  eci: parseFloat(r.eci),
  log10_compute: parseFloat(r.log10_compute),
  is_open_weights: Number(r.is_open_weights),
  is_moe: Number(r.is_moe),
  is_code_specialized: Number(r.is_code_specialized || 0),
  is_reasoning_proxy: Number(r.is_reasoning_proxy),
})).filter(r => r.is_code_specialized === 0);

const provenance = JSON.parse(fs.readFileSync('data/processed/data_provenance_and_cleaning.json', 'utf8'));
const emp = JSON.parse(fs.readFileSync('outputs/empirical_models_results.json', 'utf8'));
const bt = JSON.parse(fs.readFileSync('outputs/regulatory_backtest_results.json', 'utf8'));
const sc = JSON.parse(fs.readFileSync('outputs/scenario_analysis_results.json', 'utf8'));

const C = {
  navy: '#1B365D', blue: '#2B6CB0', teal: '#0D9488', amber: '#D97706',
  crimson: '#C53030', purple: '#6B46C1', slate: '#4A5568', gray: '#A0AEC0',
  lightGrid: '#E2E8F0', bg: '#FFFFFF', panelBg: '#F8FAFC', text: '#1A202C', subtext: '#4A5568',
};
const YEAR_COLORS = { 2023: '#2B6CB0', 2024: '#0D9488', 2025: '#D97706', 2026: '#C53030' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function svgHeader(w, h, title, subtitle) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="'Segoe UI', 'Helvetica Neue', Arial, sans-serif">
  <rect width="${w}" height="${h}" fill="${C.bg}"/>
  <text x="28" y="30" font-size="16" font-weight="700" fill="${C.text}">${esc(title)}</text>
  <text x="28" y="49" font-size="11.5" fill="${C.subtext}">${esc(subtitle)}</text>`;
}

// ============================================================================
// FIGURE 1: Compute-Capability Relationship by Release Cohort (Clean GPAI, N=98)
// ============================================================================
{
  const W = 920, H = 560;
  const ml = 72, mr = 190, mt = 76, mb = 68;
  const pw = W - ml - mr, ph = H - mt - mb;
  const xMin = 21.0, xMax = 27.3, yMin = 45, yMax = 175;
  const sx = x => ml + ((x - xMin) / (xMax - xMin)) * pw;
  const sy = y => mt + ph - ((y - yMin) / (yMax - yMin)) * ph;

  let svg = svgHeader(
    W, H,
    'Figure 1. Training Compute vs. Latent AI Capability (ECI) Across GPAI Cohorts (2023–2026)',
    `Clean GPAI panel (N = ${eciData.length}; 8 code-only models excluded per peer review). Statutory thresholds shown as vertical dashed lines.`
  );
  svg += `\n  <rect x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="${C.panelBg}" stroke="${C.lightGrid}"/>`;

  for (let x = 21; x <= 27; x++) {
    const px = sx(x);
    svg += `\n  <line x1="${px}" y1="${mt}" x2="${px}" y2="${mt + ph}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${px}" y="${mt + ph + 20}" text-anchor="middle" font-size="11" fill="${C.text}">10<tspan dy="-4" font-size="8.5">${x}</tspan></text>`;
  }
  for (let y = 50; y <= 170; y += 20) {
    const py = sy(y);
    svg += `\n  <line x1="${ml}" y1="${py}" x2="${ml + pw}" y2="${py}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${ml - 10}" y="${py + 4}" text-anchor="end" font-size="11" fill="${C.text}">${y}</text>`;
  }

  const x25 = sx(25.0), x26 = sx(26.0);
  svg += `\n  <line x1="${x25}" y1="${mt}" x2="${x25}" y2="${mt + ph}" stroke="${C.crimson}" stroke-width="1.8" stroke-dasharray="6,4"/>`;
  svg += `\n  <text x="${x25 - 5}" y="${mt + 15}" text-anchor="end" font-size="10" font-weight="600" fill="${C.crimson}">EU AI Act Art. 51(2)</text>`;
  svg += `\n  <text x="${x25 - 5}" y="${mt + 27}" text-anchor="end" font-size="9.5" fill="${C.crimson}">10²⁵ FLOPs</text>`;
  svg += `\n  <line x1="${x26}" y1="${mt}" x2="${x26}" y2="${mt + ph}" stroke="${C.purple}" stroke-width="1.8" stroke-dasharray="4,3"/>`;
  svg += `\n  <text x="${x26 + 5}" y="${mt + 15}" text-anchor="start" font-size="10" font-weight="600" fill="${C.purple}">CA SB 53 /</text>`;
  svg += `\n  <text x="${x26 + 5}" y="${mt + 27}" text-anchor="start" font-size="9.5" fill="${C.purple}">ex-EO 14110 (10²⁶)</text>`;

  const y140 = sy(140);
  svg += `\n  <line x1="${ml}" y1="${y140}" x2="${ml + pw}" y2="${y140}" stroke="${C.slate}" stroke-width="1" stroke-dasharray="3,3"/>`;
  svg += `\n  <text x="${ml + 6}" y="${y140 - 5}" font-size="9.5" fill="${C.slate}">ECI = 140 (Balanced backtest target; 53.6% post-mid-2024 prevalence)</text>`;

  const m1 = emp.eci_regressions.find(s => s.label === 'M1_GPAI_Clean_OLS');
  const b0 = m1.coeffs[0].estimate, bC = m1.coeffs[1].estimate, bT = m1.coeffs[2].estimate;
  for (const yr of [2023, 2024, 2025, 2026]) {
    const dt = yr + 0.5 - 2023;
    const x1 = yr === 2023 ? 21.2 : yr === 2024 ? 22.0 : 22.8;
    const x2 = yr === 2023 ? 25.5 : yr === 2024 ? 25.8 : 27.0;
    const y1 = Math.max(yMin, Math.min(yMax, b0 + bC * x1 + bT * dt));
    const y2 = Math.max(yMin, Math.min(yMax, b0 + bC * x2 + bT * dt));
    svg += `\n  <line x1="${sx(x1)}" y1="${sy(y1)}" x2="${sx(x2)}" y2="${sy(y2)}" stroke="${YEAR_COLORS[yr]}" stroke-width="1.8" opacity="0.55"/>`;
  }

  for (const r of eciData) {
    const px = sx(r.log10_compute), py = sy(r.eci), col = YEAR_COLORS[r.year] || C.slate;
    if (r.is_reasoning_proxy) {
      svg += `\n  <polygon points="${px},${py - 5.2} ${px + 5.2},${py} ${px},${py + 5.2} ${px - 5.2},${py}" fill="${r.is_open_weights ? col : '#FFFFFF'}" stroke="${col}" stroke-width="1.6" opacity="0.9"/>`;
    } else {
      svg += `\n  <circle cx="${px}" cy="${py}" r="4.3" fill="${r.is_open_weights ? col : '#FFFFFF'}" stroke="${col}" stroke-width="1.6" opacity="0.88"/>`;
    }
  }

  const subHigh = eciData.filter(r => r.eci >= 140 && r.log10_compute < 25.0).length;
  const totalHigh = eciData.filter(r => r.eci >= 140).length;
  svg += `\n  <rect x="${ml + 10}" y="${mt + 10}" width="228" height="44" rx="4" fill="#FFF5F5" stroke="#FEB2B2"/>`;
  svg += `\n  <text x="${ml + 18}" y="${mt + 27}" font-size="10.5" font-weight="700" fill="${C.crimson}">Under-Inclusion Zone (ECI ≥ 140)</text>`;
  svg += `\n  <text x="${ml + 18}" y="${mt + 43}" font-size="10" fill="${C.text}">${subHigh}/${totalHigh} (${(100 * subHigh / totalHigh).toFixed(0)}%) disclosed lie below 10²⁵ FLOPs</text>`;

  const lx = ml + pw + 18;
  svg += `\n  <text x="${lx}" y="${mt + 14}" font-size="11.5" font-weight="700" fill="${C.text}">Release Cohort</text>`;
  [2023, 2024, 2025, 2026].forEach((yr, idx) => {
    const ly = mt + 34 + idx * 22;
    svg += `\n  <circle cx="${lx + 7}" cy="${ly - 3}" r="4.5" fill="${YEAR_COLORS[yr]}"/>`;
    svg += `\n  <line x1="${lx + 16}" y1="${ly - 3}" x2="${lx + 34}" y2="${ly - 3}" stroke="${YEAR_COLORS[yr]}" stroke-width="2" opacity="0.65"/>`;
    svg += `\n  <text x="${lx + 40}" y="${ly}" font-size="11" fill="${C.text}">${yr} (n=${eciData.filter(d => d.year === yr).length})</text>`;
  });
  svg += `\n  <text x="${lx}" y="${mt + 136}" font-size="11.5" font-weight="700" fill="${C.text}">Model Type</text>`;
  svg += `\n  <circle cx="${lx + 7}" cy="${mt + 154}" r="4.3" fill="${C.slate}" stroke="${C.slate}"/>`;
  svg += `\n  <text x="${lx + 18}" y="${mt + 158}" font-size="10.5" fill="${C.text}">Open weights (filled)</text>`;
  svg += `\n  <circle cx="${lx + 7}" cy="${mt + 176}" r="4.3" fill="#FFF" stroke="${C.slate}" stroke-width="1.6"/>`;
  svg += `\n  <text x="${lx + 18}" y="${mt + 180}" font-size="10.5" fill="${C.text}">Closed weights (hollow)</text>`;
  svg += `\n  <polygon points="${lx + 7},${mt + 193} ${lx + 12},${mt + 198} ${lx + 7},${mt + 203} ${lx + 2},${mt + 198}" fill="${C.slate}"/>`;
  svg += `\n  <text x="${lx + 18}" y="${mt + 202}" font-size="10.5" fill="${C.text}">Reasoning / Thinking</text>`;

  const m2 = emp.eci_regressions.find(s => s.label === 'M2_GPAI_Full_Controls');
  svg += `\n  <rect x="${lx}" y="${mt + 224}" width="158" height="106" rx="4" fill="${C.panelBg}" stroke="${C.lightGrid}"/>`;
  svg += `\n  <text x="${lx + 8}" y="${mt + 242}" font-size="10.5" font-weight="700" fill="${C.navy}">GPAI fits</text>`;
  svg += `\n  <text x="${lx + 8}" y="${mt + 258}" font-size="9.8" fill="${C.text}">M1: β_C=${bC.toFixed(2)}, β_t=${bT.toFixed(2)}</text>`;
  svg += `\n  <text x="${lx + 8}" y="${mt + 273}" font-size="9.8" fill="${C.text}">M1 R²=${m1.r2.toFixed(3)}, T₁/₂=${m1.half_life_cr1.halving_months}m</text>`;
  svg += `\n  <text x="${lx + 8}" y="${mt + 292}" font-size="9.8" fill="${C.blue}">M2 (+MoE/Reas/Open):</text>`;
  svg += `\n  <text x="${lx + 8}" y="${mt + 307}" font-size="9.8" font-weight="700" fill="${C.blue}">R²=${m2.r2.toFixed(3)}, T₁/₂=${m2.half_life_cr1.halving_months}m</text>`;

  svg += `\n  <text x="${ml + pw / 2}" y="${H - 22}" text-anchor="middle" font-size="12" font-weight="600" fill="${C.text}">Estimated Pre-Training Compute (FLOPs, log₁₀ scale)</text>`;
  svg += `\n  <text x="20" y="${mt + ph / 2}" text-anchor="middle" font-size="12" font-weight="600" fill="${C.text}" transform="rotate(-90 20 ${mt + ph / 2})">Epoch Capabilities Index (ECI)</text>`;
  svg += `\n  <text x="28" y="${H - 5}" font-size="9.5" fill="${C.subtext}">Source: Epoch AI Models &amp; Benchmarking Hub (Dec 2026). Notable 2025 dense giants (GPT-4.5, Grok 3 at ~10²⁶·⁵ FLOP) score below smaller reasoning models.</text>`;
  svg += '\n</svg>';
  fs.writeFileSync(path.join(figDir, 'fig1_compute_capability_evolution.svg'), svg);
}

// ============================================================================
// FIGURE 2: Forest Plot of Iso-Capability Compute Half-Life (Specs & Benchmarks)
// ============================================================================
{
  const W = 920, H = 600;
  const ml = 290, mr = 105, mt = 76, mb = 64;
  const pw = W - ml - mr, ph = H - mt - mb;

  const findSpec = id => emp.eci_regressions.find(s => s.label === id);
  const findBench = name => emp.cross_benchmark_models.find(b => b.benchmark === name);
  const eiv35 = emp.eiv_attenuation_sensitivity.find(e => e.assumed_sigma_log10C === 0.35);
  const mnar255 = emp.mnar_structural_sensitivity.find(m => m.closed_2025_compute_prior_log10 === 25.5);

  const items = [
    { label: 'M1_GPAI Clean OLS (Org CR1, N=98)', val: findSpec('M1_GPAI_Clean_OLS').half_life_cr1.halving_months, lo: findSpec('M1_GPAI_Clean_OLS').half_life_cr1.halving_months_ci95[0], hi: findSpec('M1_GPAI_Clean_OLS').half_life_cr1.halving_months_ci95[1], col: C.navy },
    { label: 'M1_GPAI + Posterior/Cluster Boot (B=1000)', val: emp.bootstrap_uncertainty.gpai_cluster_plus_eci_posterior.halving_months.median, lo: emp.bootstrap_uncertainty.gpai_cluster_plus_eci_posterior.halving_months.ci95[0], hi: emp.bootstrap_uncertainty.gpai_cluster_plus_eci_posterior.halving_months.ci95[1], col: C.navy },
    { label: 'M1c Empirical-Bayes FGLS (v2 Fixed)', val: findSpec('M1c_GPAI_EmpiricalBayes_FGLS').half_life_cr1.halving_months, lo: findSpec('M1c_GPAI_EmpiricalBayes_FGLS').half_life_cr1.halving_months_ci95[0], hi: findSpec('M1c_GPAI_EmpiricalBayes_FGLS').half_life_cr1.halving_months_ci95[1], col: C.blue },
    { label: 'M2 GPAI Controls (+MoE, Reasoning, Open)', val: findSpec('M2_GPAI_Full_Controls').half_life_cr1.halving_months, lo: findSpec('M2_GPAI_Full_Controls').half_life_cr1.halving_months_ci95[0], hi: findSpec('M2_GPAI_Full_Controls').half_life_cr1.halving_months_ci95[1], col: C.blue },
    { label: 'M6 Open-Weights GPAI Only (N=82)', val: findSpec('M6_GPAI_Open_Weights_Only').half_life_cr1.halving_months, lo: findSpec('M6_GPAI_Open_Weights_Only').half_life_cr1.halving_months_ci95[0], hi: findSpec('M6_GPAI_Open_Weights_Only').half_life_cr1.halving_months_ci95[1], col: C.blue },
    { label: 'M9 IPW Disclosure-Adjusted (N=98)', val: findSpec('M9_GPAI_IPW_Adjusted').half_life_cr1.halving_months, lo: findSpec('M9_GPAI_IPW_Adjusted').half_life_cr1.halving_months_ci95[0], hi: findSpec('M9_GPAI_IPW_Adjusted').half_life_cr1.halving_months_ci95[1], col: C.blue },
    { label: 'MNAR Imputed Closed Frontier (10²⁵·⁵ prior)', val: mnar255.halving_months, lo: mnar255.halving_months_ci95[0], hi: mnar255.halving_months_ci95[1], col: C.purple },
    { label: 'EIV De-attenuated (σ_C = 0.35 dex / 2.2×)', val: eiv35.deattenuated_halving_months, lo: null, hi: null, col: C.purple },
    { label: 'MATH Level 5 (2023–2025, N=38)', val: findBench('MATH Level 5').halving_months, lo: findBench('MATH Level 5').halving_months_ci95[0], hi: findBench('MATH Level 5').halving_months_ci95[1], col: C.crimson },
    { label: 'GPQA Diamond (2023–2026, N=77)', val: findBench('GPQA Diamond').halving_months, lo: findBench('GPQA Diamond').halving_months_ci95[0], hi: findBench('GPQA Diamond').halving_months_ci95[1], col: C.crimson },
    { label: 'BBH (2023–2024, N=33)', val: findBench('BBH').halving_months, lo: findBench('BBH').halving_months_ci95[0], hi: 16, col: C.amber },
    { label: 'GSM8K (2019–2024, N=60)', val: findBench('GSM8K').halving_months, lo: findBench('GSM8K').halving_months_ci95[0], hi: findBench('GSM8K').halving_months_ci95[1], col: C.teal },
    { label: 'MMLU (2021–2024, N=80)', val: findBench('MMLU').halving_months, lo: findBench('MMLU').halving_months_ci95[0], hi: 16, col: C.teal },
    { label: 'ARC-Challenge (2019–2024, N=54)', val: findBench('ARC-Challenge').halving_months, lo: findBench('ARC-Challenge').halving_months_ci95[0], hi: 16, col: C.teal },
  ];

  const xMax = 16;
  const sx = x => ml + (Math.min(xMax, Math.max(0, x)) / xMax) * pw;
  const rowH = ph / items.length;

  let svg = svgHeader(
    W, H,
    'Iso-capability compute halving time by specification and benchmark',
    'Months required to halve pre-training FLOPs for fixed capability (95% CIs). Shaded band = Ho et al. (2024) pre-training benchmark [5–14 mo].'
  );
  svg += `\n  <rect x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="${C.panelBg}" stroke="${C.lightGrid}"/>`;
  svg += `\n  <rect x="${sx(5)}" y="${mt}" width="${sx(14) - sx(5)}" height="${ph}" fill="#E6FFFA" opacity="0.75"/>`;
  svg += `\n  <line x1="${sx(8)}" y1="${mt}" x2="${sx(8)}" y2="${mt + ph}" stroke="${C.teal}" stroke-width="1.5" stroke-dasharray="5,4"/>`;
  svg += `\n  <text x="${sx(8) + 4}" y="${mt + 14}" font-size="9.5" font-weight="600" fill="${C.teal}">Ho et al. (2024): 8 mo [5–14]</text>`;

  for (let x = 0; x <= 16; x += 2) {
    svg += `\n  <line x1="${sx(x)}" y1="${mt}" x2="${sx(x)}" y2="${mt + ph}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${sx(x)}" y="${mt + ph + 18}" text-anchor="middle" font-size="11" fill="${C.text}">${x}${x === 16 ? '+' : ''}</text>`;
  }

  const sepY = mt + 8 * rowH;
  svg += `\n  <line x1="28" y1="${sepY}" x2="${ml + pw}" y2="${sepY}" stroke="${C.slate}" stroke-width="1" stroke-dasharray="4,3"/>`;

  items.forEach((it, idx) => {
    const cy = mt + (idx + 0.5) * rowH;
    if (idx % 2 === 1) svg += `\n  <rect x="${ml}" y="${mt + idx * rowH}" width="${pw}" height="${rowH}" fill="#FFFFFF" opacity="0.45"/>`;
    svg += `\n  <text x="${ml - 10}" y="${cy + 4}" text-anchor="end" font-size="10.6" fill="${C.text}">${esc(it.label)}</text>`;
    if (it.lo !== null && it.hi !== null) {
      const x1 = sx(it.lo), x2 = sx(it.hi);
      svg += `\n  <line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="${it.col}" stroke-width="2.2"/>`;
      svg += `\n  <line x1="${x1}" y1="${cy - 4}" x2="${x1}" y2="${cy + 4}" stroke="${it.col}" stroke-width="1.8"/>`;
      if (it.hi < 16) svg += `\n  <line x1="${x2}" y1="${cy - 4}" x2="${x2}" y2="${cy + 4}" stroke="${it.col}" stroke-width="1.8"/>`;
      else svg += `\n  <polygon points="${x2},${cy} ${x2 - 6},${cy - 4} ${x2 - 6},${cy + 4}" fill="${it.col}"/>`;
    }
    svg += `\n  <circle cx="${sx(it.val)}" cy="${cy}" r="4.5" fill="${it.col}" stroke="#FFF" stroke-width="1.2"/>`;
    svg += `\n  <text x="${ml + pw + 10}" y="${cy + 4}" font-size="10.5" font-weight="600" fill="${it.col}">${it.val.toFixed(2)} mo</text>`;
  });

  svg += `\n  <text x="${ml + pw / 2}" y="${H - 22}" text-anchor="middle" font-size="12" font-weight="600" fill="${C.text}">Iso-Capability Pre-Training Compute Halving Time (Months; LOOO Jackknife Range: [2.49, 3.03] mo)</text>`;
  svg += `\n  <text x="28" y="${H - 5}" font-size="9.5" fill="${C.subtext}">Note: HellaSwag (51.6 mo) &amp; Winogrande (no time reduction) lie beyond axis range, highlighting sharp pre-2024 NLI vs. post-2023 reasoning divergence.</text>`;
  svg += '\n</svg>';
  fs.writeFileSync(path.join(figDir, 'fig2_halflife_forest_plot.svg'), svg);
}

// ============================================================================
// FIGURE 3: Compute Disclosure Collapse & Common-Support Proxy Decay (2-Panel)
// ============================================================================
{
  const W = 940, H = 445;
  let svg = svgHeader(
    W, H,
    'Figure 3. Dual Erosion of Compute Proxies: Disclosure Collapse (Left) and Common-Support Rank Decay (Right)',
    'Left: Public compute disclosure across all 264 ECI models. Right: Full GPAI vs. Common-Support (top-25 ECI band) Spearman ρ and 10²⁵ recall.'
  );

  const ml1 = 62, mt1 = 86, pw1 = 375, ph1 = 275;
  svg += `\n  <rect x="${ml1}" y="${mt1}" width="${pw1}" height="${ph1}" fill="${C.panelBg}" stroke="${C.lightGrid}"/>`;
  svg += `\n  <text x="${ml1 + pw1 / 2}" y="${mt1 - 10}" text-anchor="middle" font-size="12" font-weight="700" fill="${C.navy}">A. Public Compute Disclosure Rate (N = 264)</text>`;

  const yrs = ['2023', '2024', '2025', '2026'];
  const sy1 = v => mt1 + ph1 - (v / 100) * ph1;
  for (let pct = 0; pct <= 100; pct += 20) {
    svg += `\n  <line x1="${ml1}" y1="${sy1(pct)}" x2="${ml1 + pw1}" y2="${sy1(pct)}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${ml1 - 8}" y="${sy1(pct) + 4}" text-anchor="end" font-size="10.5" fill="${C.text}">${pct}%</text>`;
  }

  const grpW = pw1 / yrs.length;
  yrs.forEach((yr, i) => {
    const d = provenance.eci_disclosure_by_year[yr];
    const openPct = 100 * d.open_disclosed / d.open_total;
    const closedPct = 100 * d.closed_disclosed / d.closed_total;
    const gx = ml1 + i * grpW + 18, bw = 26;
    svg += `\n  <rect x="${gx}" y="${sy1(openPct)}" width="${bw}" height="${sy1(0) - sy1(openPct)}" fill="${C.teal}" rx="2"/>`;
    svg += `\n  <text x="${gx + bw / 2}" y="${sy1(openPct) - 4}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${C.teal}">${openPct.toFixed(0)}%</text>`;
    svg += `\n  <rect x="${gx + bw + 6}" y="${sy1(closedPct)}" width="${bw}" height="${Math.max(2, sy1(0) - sy1(closedPct))}" fill="${C.crimson}" rx="2"/>`;
    svg += `\n  <text x="${gx + bw + 6 + bw / 2}" y="${sy1(closedPct) - 4}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${C.crimson}">${closedPct.toFixed(1)}%</text>`;
    svg += `\n  <text x="${gx + bw + 3}" y="${mt1 + ph1 + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="${C.text}">${yr}</text>`;
    svg += `\n  <text x="${gx + bw + 3}" y="${mt1 + ph1 + 31}" text-anchor="middle" font-size="9" fill="${C.subtext}">(${d.disclosed}/${d.total})</text>`;
  });
  svg += `\n  <rect x="${ml1 + 165}" y="${mt1 + 10}" width="12" height="10" fill="${C.teal}"/>`;
  svg += `\n  <text x="${ml1 + 182}" y="${mt1 + 19}" font-size="10" fill="${C.text}">Open-weight models</text>`;
  svg += `\n  <rect x="${ml1 + 165}" y="${mt1 + 26}" width="12" height="10" fill="${C.crimson}"/>`;
  svg += `\n  <text x="${ml1 + 182}" y="${mt1 + 35}" font-size="10" fill="${C.text}">Closed-weight models</text>`;

  const ml2 = 515, mt2 = 86, pw2 = 390, ph2 = 275;
  svg += `\n  <rect x="${ml2}" y="${mt2}" width="${pw2}" height="${ph2}" fill="${C.panelBg}" stroke="${C.lightGrid}"/>`;
  svg += `\n  <text x="${ml2 + pw2 / 2}" y="${mt2 - 10}" text-anchor="middle" font-size="12" font-weight="700" fill="${C.navy}">B. Rank Validity (Controlled for Range Restriction)</text>`;

  const sy2 = v => mt2 + ph2 - v * ph2;
  for (let v = 0; v <= 1.01; v += 0.2) {
    svg += `\n  <line x1="${ml2}" y1="${sy2(v)}" x2="${ml2 + pw2}" y2="${sy2(v)}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${ml2 - 8}" y="${sy2(v) + 4}" text-anchor="end" font-size="10.5" fill="${C.text}">${v.toFixed(1)}</text>`;
  }

  const coh = emp.annual_cohort_diagnostics;
  const sx2 = i => ml2 + 45 + (i / 3) * (pw2 - 90);
  svg += `\n  <polyline points="${coh.map((c, i) => `${sx2(i)},${sy2(c.within_year_spearman_rho)}`).join(' ')}" fill="none" stroke="${C.navy}" stroke-width="2.5"/>`;
  svg += `\n  <polyline points="${coh.map((c, i) => `${sx2(i)},${sy2(c.common_support_spearman_rho)}`).join(' ')}" fill="none" stroke="${C.blue}" stroke-width="2.4" stroke-dasharray="6,3"/>`;
  coh.forEach((c, i) => {
    svg += `\n  <circle cx="${sx2(i)}" cy="${sy2(c.within_year_spearman_rho)}" r="4.8" fill="${C.navy}"/>`;
    svg += `\n  <text x="${sx2(i) - 6}" y="${sy2(c.within_year_spearman_rho) - 8}" text-anchor="end" font-size="9.5" font-weight="700" fill="${C.navy}">${c.within_year_spearman_rho.toFixed(2)}</text>`;
    svg += `\n  <rect x="${sx2(i) - 4}" y="${sy2(c.common_support_spearman_rho) - 4}" width="8" height="8" fill="${C.blue}"/>`;
    svg += `\n  <text x="${sx2(i) + 6}" y="${sy2(c.common_support_spearman_rho) + 12}" text-anchor="start" font-size="9.5" font-weight="700" fill="${C.blue}">${c.common_support_spearman_rho.toFixed(2)}</text>`;
    svg += `\n  <text x="${sx2(i)}" y="${mt2 + ph2 + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="${C.text}">${c.year}</text>`;
  });

  const covPts = coh.map((c, i) => c.coverage_eci130_at_1e25.recall !== null ? [i, c.coverage_eci130_at_1e25.recall] : null).filter(Boolean);
  svg += `\n  <polyline points="${covPts.map(([i, v]) => `${sx2(i)},${sy2(v)}`).join(' ')}" fill="none" stroke="${C.crimson}" stroke-width="2.5"/>`;
  for (const [i, v] of covPts) {
    svg += `\n  <polygon points="${sx2(i)},${sy2(v) - 6} ${sx2(i) + 6},${sy2(v) + 4} ${sx2(i) - 6},${sy2(v) + 4}" fill="${C.crimson}"/>`;
    svg += `\n  <text x="${sx2(i) + 7}" y="${sy2(v) - 3}" font-size="9.2" font-weight="700" fill="${C.crimson}">${(100 * v).toFixed(0)}%</text>`;
  }

  svg += `\n  <line x1="${ml2 + 14}" y1="${mt2 + 16}" x2="${ml2 + 34}" y2="${mt2 + 16}" stroke="${C.navy}" stroke-width="2.5"/>`;
  svg += `\n  <text x="${ml2 + 40}" y="${mt2 + 20}" font-size="9.6" fill="${C.text}">Full GPAI Spearman ρ (C vs ECI)</text>`;
  svg += `\n  <line x1="${ml2 + 14}" y1="${mt2 + 32}" x2="${ml2 + 34}" y2="${mt2 + 32}" stroke="${C.blue}" stroke-width="2.4" stroke-dasharray="5,3"/>`;
  svg += `\n  <text x="${ml2 + 40}" y="${mt2 + 36}" font-size="9.6" fill="${C.text}">Common-Support (Top-25 ECI) ρ</text>`;
  svg += `\n  <line x1="${ml2 + 14}" y1="${mt2 + 48}" x2="${ml2 + 34}" y2="${mt2 + 48}" stroke="${C.crimson}" stroke-width="2.5"/>`;
  svg += `\n  <text x="${ml2 + 40}" y="${mt2 + 52}" font-size="9.6" fill="${C.text}">Disclosed Recall of ECI ≥ 130 @ 10²⁵</text>`;

  svg += `\n  <text x="28" y="${H - 8}" font-size="9.5" fill="${C.subtext}">Note: Common-Support ρ drops monotonically (0.94 → 0.38), confirming genuine post-2024 decoupling beyond 2025–2026 range restriction.</text>`;
  svg += '\n</svg>';
  fs.writeFileSync(path.join(figDir, 'fig3_disclosure_and_proxy_decay.svg'), svg);
}

// ============================================================================
// FIGURE 4: Balanced Backtest (ECI >= 140, 53.6% Prev) + Hybrid p_detect Sweep
// ============================================================================
{
  const W = 950, H = 510;
  const regs = bt.balanced_fixed_eci140.regimes;
  let svg = svgHeader(
    W, H,
    'Figure 4. Class-Balanced Out-of-Sample Backtest (ECI ≥ 140, Prevalence = 53.6%, N_test = 56)',
    'Reports Matthews Correlation Coefficient (MCC) & Hybrid ex-officio detection sensitivity (p_det = 0.0, 0.50, 0.85).'
  );

  const ml = 285, mt = 82, pw = 300, ph = 355;
  svg += `\n  <rect x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="${C.panelBg}" stroke="${C.lightGrid}"/>`;
  svg += `\n  <text x="${ml + pw / 2}" y="${mt - 10}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.navy}">A. Asymmetric Loss L(α=3) ↓ Lower is Better</text>`;
  const sxL = v => ml + (v / 1.7) * pw;
  for (let v = 0; v <= 1.61; v += 0.4) {
    svg += `\n  <line x1="${sxL(v)}" y1="${mt}" x2="${sxL(v)}" y2="${mt + ph}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${sxL(v)}" y="${mt + ph + 16}" text-anchor="middle" font-size="10" fill="${C.text}">${v.toFixed(1)}</text>`;
  }

  const shortNames = {
    R1a_Static_Statutory_1e25: 'R1a: Static EU AI Act (10²⁵)',
    R1b_Static_Calibrated: 'R1b: Static Calibrated (10²⁵·⁴⁵)',
    R2a_Periodic_12m_Lag6m: 'R2a: Periodic (12-mo, 6-mo lag)',
    R2b_Periodic_24m_Lag6m: 'R2b: Periodic (24-mo, 6-mo lag)',
    R3a_Indexed_OOS_Lambda: 'R3a: Indexed (OOS λ, FPR=32%)',
    R3b_Indexed_Literature_045: 'R3b: Indexed (Ho λ=0.45)',
    R4_Capability_Based_Trigger: 'R4: Pure Capability (Ex-Post)',
    R5a_Hybrid_ScreenOnly_p0: 'R5a: Hybrid (Screen Only, p=0)',
    R5b_Hybrid_Realistic_p50: 'R5b: Hybrid (+Ex-Off, p=0.50)',
    R5c_Hybrid_HighCap_p85: 'R5c: Hybrid (+Ex-Off, p=0.85)',
  };
  const regCol = id => id.startsWith('R1') ? C.crimson : id.startsWith('R2') ? C.amber : id.startsWith('R3') ? C.blue : id.startsWith('R4') ? C.purple : C.teal;

  const rowH = ph / regs.length;
  regs.forEach((r, idx) => {
    const cy = mt + (idx + 0.5) * rowH;
    const m = r.mc_realistic_err;
    const col = regCol(r.id);
    svg += `\n  <text x="${ml - 8}" y="${cy + 4}" text-anchor="end" font-size="10.2" fill="${C.text}">${esc(shortNames[r.id])}</text>`;
    svg += `\n  <rect x="${ml}" y="${cy - 9}" width="${sxL(m.loss_alpha3_mean) - ml}" height="18" fill="${col}" opacity="0.82" rx="2"/>`;
    svg += `\n  <line x1="${sxL(m.loss_alpha3_ci95[0])}" y1="${cy}" x2="${sxL(m.loss_alpha3_ci95[1])}" y2="${cy}" stroke="${C.text}" stroke-width="1.5"/>`;
    svg += `\n  <text x="${sxL(m.loss_alpha3_ci95[1]) + 5}" y="${cy + 4}" font-size="9.5" font-weight="600" fill="${C.text}">${m.loss_alpha3_mean.toFixed(2)}</text>`;
  });

  // Panel B: MCC vs Administrative Burden
  const ml2 = 635, pw2 = 285;
  svg += `\n  <rect x="${ml2}" y="${mt}" width="${pw2}" height="${ph}" fill="${C.panelBg}" stroke="${C.lightGrid}"/>`;
  svg += `\n  <text x="${ml2 + pw2 / 2}" y="${mt - 10}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.navy}">B. Discrimination (MCC) vs. Admin Burden</text>`;
  const sxB = v => ml2 + ((v - 0.3) / 3.5) * pw2;
  const syM = v => mt + ph - (Math.max(0, v) / 1.0) * ph;
  for (let v = 0.5; v <= 3.5; v += 0.5) {
    svg += `\n  <line x1="${sxB(v)}" y1="${mt}" x2="${sxB(v)}" y2="${mt + ph}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${sxB(v)}" y="${mt + ph + 16}" text-anchor="middle" font-size="10" fill="${C.text}">${v.toFixed(1)}</text>`;
  }
  for (let v = 0; v <= 1.01; v += 0.2) {
    svg += `\n  <line x1="${ml2}" y1="${syM(v)}" x2="${ml2 + pw2}" y2="${syM(v)}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${ml2 - 6}" y="${syM(v) + 4}" text-anchor="end" font-size="10" fill="${C.text}">${v.toFixed(1)}</text>`;
  }
  svg += `\n  <text x="${ml2 + 8}" y="${mt + 16}" font-size="9.5" font-weight="600" fill="${C.teal}">↖ Higher MCC, Lower Burden</text>`;

  const offs = {
    R1a_Static_Statutory_1e25: [8, 4], R1b_Static_Calibrated: [8, 4],
    R2a_Periodic_12m_Lag6m: [8, -4], R2b_Periodic_24m_Lag6m: [8, 12],
    R3a_Indexed_OOS_Lambda: [-28, -10], R3b_Indexed_Literature_045: [8, 4],
    R4_Capability_Based_Trigger: [-40, 16],
    R5a_Hybrid_ScreenOnly_p0: [8, 4], R5b_Hybrid_Realistic_p50: [8, 4], R5c_Hybrid_HighCap_p85: [8, -5],
  };
  for (const r of regs) {
    const px = sxB(r.admin.composite_burden_index);
    const py = syM(r.mc_realistic_err.mcc_mean);
    const col = regCol(r.id);
    const [dx, dy] = offs[r.id] || [8, 4];
    svg += `\n  <circle cx="${px}" cy="${py}" r="6" fill="${col}" stroke="#FFF" stroke-width="1.4"/>`;
    svg += `\n  <text x="${px + dx}" y="${py + dy}" font-size="9.2" font-weight="700" fill="${col}">${r.id.split('_')[0]}</text>`;
  }

  svg += `\n  <text x="${ml + pw / 2}" y="${mt + ph + 34}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${C.text}">Asymmetric Regulatory Loss (3·FN + FP) / N</text>`;
  svg += `\n  <text x="${ml2 + pw2 / 2}" y="${mt + ph + 34}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${C.text}">Composite Admin Burden Index →</text>`;
  svg += `\n  <text x="28" y="${H - 8}" font-size="9.4" fill="${C.subtext}">Note: Hybrid rebuttal slashes FPR to 4.0–5.3% (vs 31.9% for R3a), while active ex-officio monitoring (p_det ≥ 0.50) is required for high recall.</text>`;
  svg += '\n</svg>';
  fs.writeFileSync(path.join(figDir, 'fig4_backtest_regime_comparison.svg'), svg);
}

// ============================================================================
// FIGURE 5: Forward Scenario Projections (2026.5-2031.5) Iso-Capability Fan
// ============================================================================
{
  const W = 920, H = 500;
  const ml = 74, mr = 235, mt = 76, mb = 64;
  const pw = W - ml - mr, ph = H - mt - mb;
  const xMin = 2026.5, xMax = 2031.5, yMin = 17.5, yMax = 26.5;
  const sx = x => ml + ((x - xMin) / (xMax - xMin)) * pw;
  const sy = y => mt + ph - ((y - yMin) / (yMax - yMin)) * ph;

  let svg = svgHeader(
    W, H,
    'Figure 5. Forward Scenario Projections (2027–2031): Iso-Capability Pre-Training Compute Trajectories',
    'Projected FLOPs required to match a 2026.5 10²⁵-FLOP baseline capability (median & P10–P90 Monte Carlo bands; strictly distinguished from observed data).'
  );
  svg += `\n  <rect x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="#FFFDF7" stroke="${C.lightGrid}"/>`;
  svg += `\n  <text x="${ml + pw - 8}" y="${mt + 16}" text-anchor="end" font-size="10" font-style="italic" fill="${C.subtext}">MODEL PROJECTION ZONE (NOT OBSERVED DATA)</text>`;

  for (let yr = 2026.5; yr <= 2031.5; yr += 1.0) {
    svg += `\n  <line x1="${sx(yr)}" y1="${mt}" x2="${sx(yr)}" y2="${mt + ph}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${sx(yr)}" y="${mt + ph + 18}" text-anchor="middle" font-size="11" fill="${C.text}">${yr.toFixed(1)}</text>`;
  }
  for (let y = 18; y <= 26; y += 1) {
    svg += `\n  <line x1="${ml}" y1="${sy(y)}" x2="${ml + pw}" y2="${sy(y)}" stroke="${C.lightGrid}"/>`;
    svg += `\n  <text x="${ml - 10}" y="${sy(y) + 4}" text-anchor="end" font-size="11" fill="${C.text}">10<tspan dy="-4" font-size="8.5">${y}</tspan></text>`;
  }

  svg += `\n  <line x1="${ml}" y1="${sy(25)}" x2="${ml + pw}" y2="${sy(25)}" stroke="${C.crimson}" stroke-width="1.8" stroke-dasharray="6,4"/>`;
  svg += `\n  <text x="${ml + 6}" y="${sy(25) - 5}" font-size="10" font-weight="700" fill="${C.crimson}">Static EU AI Act Threshold (10²⁵ FLOPs)</text>`;
  svg += `\n  <line x1="${ml}" y1="${sy(26)}" x2="${ml + pw}" y2="${sy(26)}" stroke="${C.purple}" stroke-width="1.5" stroke-dasharray="4,3"/>`;
  svg += `\n  <text x="${ml + 6}" y="${sy(26) - 5}" font-size="9.5" fill="${C.purple}">Static CA SB 53 / ex-EO 14110 (10²⁶ FLOPs)</text>`;

  const scCols = [C.blue, C.amber, C.crimson, C.teal, C.purple];
  sc.scenarios.forEach((s, idx) => {
    const col = scCols[idx];
    const ptsMed = [[2026.5, 25.0], ...s.iso_compute_trajectory.map(t => [t.calendar_year, t.median_log10C])];
    const ptsHi = [[2026.5, 25.0], ...s.iso_compute_trajectory.map(t => [t.calendar_year, t.p90_log10C])];
    const ptsLo = [[2026.5, 25.0], ...s.iso_compute_trajectory.map(t => [t.calendar_year, t.p10_log10C])];
    const poly = [
      ...ptsHi.map(([x, y]) => `${sx(x)},${sy(Math.max(yMin, y))}`),
      ...ptsLo.reverse().map(([x, y]) => `${sx(x)},${sy(Math.max(yMin, y))}`),
    ].join(' ');
    svg += `\n  <polygon points="${poly}" fill="${col}" opacity="0.14"/>`;
    svg += `\n  <polyline points="${ptsMed.map(([x, y]) => `${sx(x)},${sy(Math.max(yMin, y))}`).join(' ')}" fill="none" stroke="${col}" stroke-width="2.4"/>`;

    const last = ptsMed.at(-1), ly = mt + 44 + idx * 54, lx = ml + pw + 16;
    svg += `\n  <line x1="${lx}" y1="${ly}" x2="${lx + 20}" y2="${ly}" stroke="${col}" stroke-width="2.6"/>`;
    svg += `\n  <text x="${lx + 26}" y="${ly + 4}" font-size="10.5" font-weight="700" fill="${col}">${esc(s.id.split('_')[0])}: ${esc(s.label.split(': ')[1].slice(0, 26))}</text>`;
    svg += `\n  <text x="${lx + 26}" y="${ly + 18}" font-size="9.5" fill="${C.subtext}">λ=${s.parameters.lambda_dex_yr[0]} dex/yr (T₁/₂≈${s.parameters.implied_halving_months}m)</text>`;
    svg += `\n  <text x="${lx + 26}" y="${ly + 31}" font-size="9.5" fill="${C.text}">Yr-5: 10^${last[1].toFixed(1)} FLOPs</text>`;
  });

  svg += `\n  <text x="${ml + pw / 2}" y="${H - 20}" text-anchor="middle" font-size="12" font-weight="600" fill="${C.text}">Projection Year (Anchored at Mid-2026 Statutory Baseline)</text>`;
  svg += `\n  <text x="20" y="${mt + ph / 2}" text-anchor="middle" font-size="12" font-weight="600" fill="${C.text}" transform="rotate(-90 20 ${mt + ph / 2})">Iso-Capability Training Compute (FLOPs)</text>`;
  svg += `\n  <text x="28" y="${H - 5}" font-size="9.5" fill="${C.subtext}">Source: Monte Carlo scenario simulations (M = 400 draws/scenario). Shaded ribbons show P10–P90 parameter uncertainty.</text>`;
  svg += '\n</svg>';
  fs.writeFileSync(path.join(figDir, 'fig5_scenario_iso_compute_fan.svg'), svg);
}

// ============================================================================
// FIGURE 6: Dual-Objective Minimax Regret Heatmap (Fixed Floor + Moving Frontier)
// ============================================================================
{
  const W = 940, H = 480;
  const ml = 230, mr = 175, mt = 90, mb = 60;
  const pw = W - ml - mr, ph = H - mt - mb;
  const regLabels = {
    R1_Static_1e25: 'R1: Static 10²⁵ FLOP',
    R2_Periodic_24m: 'R2: Periodic (24-mo)',
    R3_Indexed_Fixed045: 'R3: Indexed (0.45 dex/yr)',
    R4_Capability_Eval: 'R4: Pure Capability Eval',
    R5a_Hybrid_p0: 'R5a: Hybrid (Screen Only, p=0)',
    R5b_Hybrid_p50: 'R5b: Hybrid (Moderate, p=0.50)',
    R5c_Hybrid_p85: 'R5c: Hybrid (High-Cap, p=0.85)',
  };
  const scShort = ['S1: Ho Pace', 'S2: ECI M2', 'S3: Decouple', 'S4: Slowdown', 'S5: Proliferate'];
  const rows = sc.minimax_regret_loss3;
  const fRows = Object.fromEntries(sc.frontier_minimax_regret_loss3.map(r => [r.regime, r]));
  const cellW = pw / 5, cellH = ph / rows.length;

  let svg = svgHeader(
    W, H,
    'Figure 6. Cross-Scenario Robustness Matrix: Fixed-Floor Loss & Dual-Objective Minimax Regret (2027–2031)',
    'Cells show 5-year Fixed-Floor asymmetric loss L(α=3). Right columns compare worst-case regret under BOTH Fixed Hazard Floor and Moving Top-25% Frontier.'
  );

  scShort.forEach((lbl, j) => {
    svg += `\n  <text x="${ml + (j + 0.5) * cellW}" y="${mt - 12}" text-anchor="middle" font-size="10.4" font-weight="700" fill="${C.navy}">${esc(lbl)}</text>`;
  });
  svg += `\n  <text x="${ml + pw + 46}" y="${mt - 12}" text-anchor="middle" font-size="9.8" font-weight="700" fill="${C.crimson}">Fixed Regret</text>`;
  svg += `\n  <text x="${ml + pw + 126}" y="${mt - 12}" text-anchor="middle" font-size="9.8" font-weight="700" fill="${C.purple}">Frontier Regret</text>`;

  const cellFill = v => v <= 0.08 ? '#CCFBF1' : v <= 0.18 ? '#E0F2FE' : v <= 0.30 ? '#FEF3C7' : v <= 0.70 ? '#FED7AA' : '#FECACA';

  rows.forEach((r, i) => {
    const y = mt + i * cellH;
    svg += `\n  <text x="${ml - 10}" y="${y + cellH / 2 + 4}" text-anchor="end" font-size="10.6" font-weight="600" fill="${C.text}">${esc(regLabels[r.regime])}</text>`;
    r.by_scenario.forEach((cell, j) => {
      const x = ml + j * cellW;
      svg += `\n  <rect x="${x + 2}" y="${y + 2}" width="${cellW - 4}" height="${cellH - 4}" rx="4" fill="${cellFill(cell.loss3)}" stroke="#FFF" stroke-width="2"/>`;
      svg += `\n  <text x="${x + cellW / 2}" y="${y + cellH / 2 + 4}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.text}">${cell.loss3.toFixed(3)}</text>`;
    });
    const isBest = r.regime.startsWith('R5');
    svg += `\n  <rect x="${ml + pw + 10}" y="${y + 6}" width="72" height="${cellH - 12}" rx="4" fill="${r.regime === 'R5c_Hybrid_p85' ? C.teal : isBest ? '#E6FFFA' : '#EDF2F7'}"/>`;
    svg += `\n  <text x="${ml + pw + 46}" y="${y + cellH / 2 + 4}" text-anchor="middle" font-size="10.8" font-weight="700" fill="${r.regime === 'R5c_Hybrid_p85' ? '#FFF' : C.text}">${r.max_regret_loss3.toFixed(3)}</text>`;

    const fr = fRows[r.regime];
    svg += `\n  <rect x="${ml + pw + 90}" y="${y + 6}" width="72" height="${cellH - 12}" rx="4" fill="${r.regime === 'R5c_Hybrid_p85' ? C.purple : isBest ? '#FAF5FF' : '#EDF2F7'}"/>`;
    svg += `\n  <text x="${ml + pw + 126}" y="${y + cellH / 2 + 4}" text-anchor="middle" font-size="10.8" font-weight="700" fill="${r.regime === 'R5c_Hybrid_p85' ? '#FFF' : C.text}">${fr.max_regret_loss3.toFixed(3)}</text>`;
  });

  svg += `\n  <text x="28" y="${H - 12}" font-size="9.5" fill="${C.subtext}">Note: Even with zero ex-officio detection (R5a, p=0), Hybrid slashes max regret by 97% (Fixed) &amp; 78% (Frontier) vs Static; R3 fails badly under Frontier targets.</text>`;
  svg += '\n</svg>';
  fs.writeFileSync(path.join(figDir, 'fig6_minimax_regret_heatmap.svg'), svg);
}

// Markdown tables
let t1 = '# Table 1. ECI Structural Scaling and Algorithmic Efficiency Regressions (2023–2026)\n\n';
t1 += '| Specification | N | R² | β_C (ECI/dex) | CR1 SE | β_t (ECI/yr) | CR1 SE | Efficiency (dex/yr) | T₁/₂ (mo) | 95% CI (mo) |\n';
t1 += '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n';
for (const s of emp.eci_regressions) {
  const bC = s.coeffs.find(c => c.name === 'log10_compute');
  const bT = s.coeffs.find(c => c.name === 't_since_2023');
  const ci = s.half_life_cr1.halving_months_ci95.map(v => v === null ? '∞' : v.toFixed(2)).join('–');
  t1 += `| ${s.label} | ${s.n} | ${s.r2.toFixed(3)} | ${bC.estimate.toFixed(2)} | ${(bC.se_cr1 ?? bC.se_hc3).toFixed(2)} | ${bT.estimate.toFixed(2)} | ${(bT.se_cr1 ?? bT.se_hc3).toFixed(2)} | ${s.half_life_cr1.dex_per_year.toFixed(3)} | ${s.half_life_cr1.halving_months.toFixed(2)} | [${ci}] |\n`;
}
fs.writeFileSync(path.join(tabDir, 'table1_eci_regressions.md'), t1);

let t2 = '# Table 2. Cross-Benchmark Bounded-Logit Scaling Models (2019–2026)\n\n';
t2 += '| Benchmark | Period | N | Orgs | Logit R² | β_C | β_t | dex/yr | T₁/₂ (mo) | 95% CI (mo) |\n';
t2 += '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|\n';
for (const b of emp.cross_benchmark_models) {
  const ci = b.halving_months_ci95.map(v => v === null ? '∞' : v.toFixed(2)).join('–');
  t2 += `| ${b.benchmark} | ${b.year_span} | ${b.n} | ${b.n_orgs} | ${b.r2_logit.toFixed(3)} | ${b.beta_C.toFixed(3)} | ${b.beta_t.toFixed(3)} | ${b.dex_per_year.toFixed(3)} | ${b.halving_months.toFixed(2)} | [${ci}] |\n`;
}
fs.writeFileSync(path.join(tabDir, 'table2_cross_benchmark.md'), t2);

let t3 = '# Table 3. Out-of-Sample Balanced Backtest (ECI ≥ 140, 53.6% Prevalence) & All-264 Moving Frontier\n\n';
t3 += '## Panel A: Fixed Capability Target (ECI ≥ 140, N_test = 56, Pos = 30)\n\n';
t3 += '| Regime | Ex-Ante? | Recall | FPR | Bal. Acc | MCC | Loss (α=3) | Admin Burden |\n';
t3 += '|---|:---:|---:|---:|---:|---:|---:|---:|\n';
for (const r of bt.balanced_fixed_eci140.regimes) {
  const m = r.mc_realistic_err;
  t3 += `| ${r.label} | ${r.ex_ante_observable ? 'Yes' : 'No'} | ${(100 * m.recall_mean).toFixed(1)}% | ${(100 * m.fpr_mean).toFixed(1)}% | ${(100 * m.balanced_accuracy_mean).toFixed(1)}% | ${m.mcc_mean.toFixed(3)} | ${m.loss_alpha3_mean.toFixed(3)} | ${r.admin.composite_burden_index.toFixed(2)} |\n`;
}
t3 += '\n## Panel B: Moving Relative Frontier (Within 10 ECI of All-264 Trailing Frontier, N_test = 56, Pos = 33)\n\n';
t3 += '| Regime | Ex-Ante? | Recall | FPR | Bal. Acc | MCC | Loss (α=3) | Admin Burden |\n';
t3 += '|---|:---:|---:|---:|---:|---:|---:|---:|\n';
for (const r of bt.counter_hypothesis_moving_frontier_all264.regimes) {
  const m = r.mc_realistic_err;
  t3 += `| ${r.label} | ${r.ex_ante_observable ? 'Yes' : 'No'} | ${(100 * m.recall_mean).toFixed(1)}% | ${(100 * m.fpr_mean).toFixed(1)}% | ${(100 * m.balanced_accuracy_mean).toFixed(1)}% | ${m.mcc_mean.toFixed(3)} | ${m.loss_alpha3_mean.toFixed(3)} | ${r.admin.composite_burden_index.toFixed(2)} |\n`;
}
fs.writeFileSync(path.join(tabDir, 'table3_backtest_comparison.md'), t3);

console.log('Generated SVG figures (outputs/figures/) and Markdown tables (outputs/tables/).');
