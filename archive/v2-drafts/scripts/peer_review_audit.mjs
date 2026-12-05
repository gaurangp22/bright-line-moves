import fs from 'node:fs';
import { readCSV } from '../src/lib/csv.mjs';
import { fitLinearModel, mean, std, quantile } from '../src/lib/stats.mjs';

const eciAll = readCSV('data/processed/eci_all_disclosure_audit.csv').records.map(r => ({
  ...r,
  year_frac: parseFloat(r.year_frac),
  eci: parseFloat(r.eci),
  eci_se: r.eci_se !== '' ? parseFloat(r.eci_se) : NaN,
  has_compute: Number(r.has_compute),
  is_open_weights: Number(r.is_open_weights),
  log10_compute: r.log10_compute !== '' ? parseFloat(r.log10_compute) : NaN,
  is_moe: Number(r.is_moe),
  is_reasoning_proxy: Number(r.is_reasoning_proxy),
}));

const disc = eciAll.filter(r => r.has_compute === 1 && Number.isFinite(r.eci));
const undisc = eciAll.filter(r => r.has_compute === 0 && Number.isFinite(r.eci));

console.log('=== AUDIT 1: Why did M1c_Precision_WLS collapse beta_C from 12.08 to 4.90? ===');
const bySE = [...disc].sort((a, b) => a.eci_se - b.eci_se);
console.log('Lowest 10 ECI SEs (anchor/narrow-CI models getting massive 1/SE^2 weight):');
for (const r of bySE.slice(0, 10)) {
  const w = 1 / (Math.max(0.2, r.eci_se) ** 2);
  console.log(`  ${r.model.padEnd(36)} | ECI=${r.eci.toFixed(1)} | SE=${r.eci_se.toFixed(4)} | w=${w.toFixed(2)} | log10C=${r.log10_compute} | yr=${r.year}`);
}
const totalW = disc.reduce((s, r) => s + 1 / (Math.max(0.2, r.eci_se) ** 2), 0);
const top3W = bySE.slice(0, 3).reduce((s, r) => s + 1 / (Math.max(0.2, r.eci_se) ** 2), 0);
console.log(`Top 3 models share of total WLS weight: ${(100 * top3W / totalW).toFixed(1)}%!!`);

console.log('\n=== AUDIT 2: Selection Bias (Disclosed vs Undisclosed ECI gap by Year) ===');
for (const yr of ['2023', '2024', '2025', '2026']) {
  const d = disc.filter(r => r.year === yr);
  const u = undisc.filter(r => r.year === yr);
  console.log(`  ${yr}: Disclosed (n=${d.length}) mean ECI=${mean(d.map(x=>x.eci)).toFixed(1)}, max=${Math.max(...d.map(x=>x.eci)).toFixed(1)} | Undisclosed (n=${u.length}) mean ECI=${mean(u.map(x=>x.eci)).toFixed(1)}, max=${Math.max(...u.map(x=>x.eci)).toFixed(1)}`);
}

console.log('\n=== AUDIT 3: Residual Outliers, High-Leverage Points & Organization Concentration ===');
const fit1 = fitLinearModel(disc.map(r => [1, r.log10_compute, r.year_frac - 2023]), disc.map(r => r.eci));
const withRes = disc.map((r, i) => ({ ...r, yhat: fit1.yhat[i], resid: fit1.resid[i] }));
withRes.sort((a, b) => Math.abs(b.resid) - Math.abs(a.resid));
console.log('Top 10 largest absolute residuals in M1 OLS:');
for (const r of withRes.slice(0, 10)) {
  console.log(`  ${r.model.padEnd(36)} | yr=${r.date} | log10C=${r.log10_compute.toFixed(2)} | ECI=${r.eci.toFixed(1)} | yhat=${r.yhat.toFixed(1)} | resid=${r.resid >= 0 ? '+' : ''}${r.resid.toFixed(1)} | open=${r.is_open_weights} moe=${r.is_moe} reas=${r.is_reasoning_proxy}`);
}

console.log('\n=== AUDIT 4: Check Collinearity & Variance Inflation (VIF) in M1 & M2 ===');
const corrCT = (() => {
  const x = disc.map(r => r.log10_compute), y = disc.map(r => r.year_frac - 2023);
  const mx = mean(x), my = mean(y);
  const cov = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0);
  return cov / Math.sqrt(x.reduce((s, v) => s + (v - mx) ** 2, 0) * y.reduce((s, v) => s + (v - my) ** 2, 0));
})();
console.log(`Corr(log10_compute, time) = ${corrCT.toFixed(3)} -> VIF = ${(1 / (1 - corrCT * corrCT)).toFixed(2)}`);

console.log('\n=== AUDIT 5: Check Why 2025 Within-Year R^2 Dropped to 0.149 (Outliers? Narrow compute range?) ===');
for (const yr of ['2023', '2024', '2025', '2026']) {
  const sub = disc.filter(r => r.year === yr);
  const cs = sub.map(r => r.log10_compute);
  const es = sub.map(r => r.eci);
  console.log(`  ${yr} (n=${sub.length}): log10C SD=${std(cs).toFixed(2)} [${Math.min(...cs).toFixed(2)}, ${Math.max(...cs).toFixed(2)}] | ECI SD=${std(es).toFixed(1)} [${Math.min(...es).toFixed(1)}, ${Math.max(...es).toFixed(1)}]`);
}
console.log('2025 lowest-compute high-ECI or highest-compute low-ECI models:');
for (const r of disc.filter(x => x.year === '2025').sort((a, b) => a.log10_compute - b.log10_compute)) {
  console.log(`  ${r.model.padEnd(36)} | log10C=${r.log10_compute.toFixed(2)} | ECI=${r.eci.toFixed(1)} | open=${r.is_open_weights} moe=${r.is_moe} reas=${r.is_reasoning_proxy}`);
}

console.log('\n=== AUDIT 6: Check Backtest Class Imbalance (prevalence = 53/59 = 89.8%) ===');
const test59 = disc.filter(r => r.year_frac >= 2024.5);
console.log('Post-2024.5 ECI distribution quantiles:', [0.1, 0.25, 0.5, 0.75, 0.9].map(q => `${q*100}%=${quantile(test59.map(r=>r.eci), q).toFixed(1)}`).join(', '));
for (const th of [125, 130, 135, 140, 145, 150]) {
  const pos = test59.filter(r => r.eci >= th).length;
  console.log(`  Target ECI >= ${th}: ${pos}/${test59.length} (${(100*pos/test59.length).toFixed(1)}% prevalence)`);
}

console.log('\n=== AUDIT 7: Check Moving Frontier Against ALL 264 ECI Models vs Disclosed 106 ===');
const all264 = eciAll.filter(r => Number.isFinite(r.year_frac) && Number.isFinite(r.eci));
const trailAll = (t) => Math.max(...all264.filter(x => x.year_frac <= t && x.year_frac >= t - 1.0).map(x => x.eci));
const trailDisc = (t) => Math.max(...disc.filter(x => x.year_frac <= t && x.year_frac >= t - 1.0).map(x => x.eci));
let posAll10 = 0, posDisc10 = 0;
for (const r of test59) {
  if (r.eci >= trailAll(r.year_frac) - 10) posAll10++;
  if (r.eci >= trailDisc(r.year_frac) - 10) posDisc10++;
}
console.log(`Post-2024.5 models within 10 ECI of ALL-264 trailing frontier: ${posAll10}/${test59.length} (${(100*posAll10/test59.length).toFixed(1)}%) vs disclosed-only frontier: ${posDisc10}/${test59.length} (${(100*posDisc10/test59.length).toFixed(1)}%)`);
