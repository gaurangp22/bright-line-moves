/**
 * 07 — Policy extensions (v3.0)
 *
 * Three analyses added for the policy version of the paper:
 *   A. Hazard-proxy observability and diffusion lag. Using METR 50% time horizons
 *      (autonomy) and Cybench unguided solve rates (offensive cyber), how many models
 *      that reach a hazard-relevant level have public compute, how many sit below
 *      10^25 FLOP, and how long after the first model reaches a level does the
 *      first sub-10^25 model reach it?
 *   B. Threshold bunching. Is there excess mass of models just below 10^25 / 10^26
 *      FLOP after the EU AI Act political agreement (Dec 2023) compared to before?
 *      (Descriptive. Most compute values are third-party estimates, which limits
 *      what a bunching test can detect; this is stated in the output.)
 *   C. Implied evaluator reliability. Translates the evaluator-noise sweep in
 *      03_regulatory_backtest.mjs (sigma_eval = 3, 6, 10, 15 ECI points) into the
 *      correlation between a regulator's evaluation and the target construct.
 *
 * No dependencies. Deterministic.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readCSV } from './lib/csv.mjs';
import { mean, std, spearmanRho, createRNG, quantile } from './lib/stats.mjs';

const outDir = 'outputs';
const toYearFrac = (d) => {
  if (!d) return NaN;
  const t = Date.parse(d);
  if (!Number.isFinite(t)) return NaN;
  const dt = new Date(t);
  const y = dt.getUTCFullYear();
  const start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
  return y + (t - start) / (end - start);
};
const log10c = (v) => (Number(v) > 0 ? Math.log10(Number(v)) : null);
const r2 = (x, d = 2) => (x === null || !Number.isFinite(x) ? null : Number(x.toFixed(d)));

// ---------------------------------------------------------------------------
// A. Hazard-proxy observability and diffusion lag
// ---------------------------------------------------------------------------
// Collapse scaffold / reasoning-budget variants of one model to its best run
// (e.g. "claude-opus-4-5-20251101_16K" and "claude-opus-4-5-20251101" -> one model).
const rootName = (v) => v.replace(/_(unknown|high|medium|low|xhigh|max|\d+K)$/i, '').trim();

function hazardProxyAudit({ file, scoreCol, label, unit, thresholds }) {
  const rows = readCSV(path.join('data/raw/benchmarks', file)).records
    .map(r => ({
      model: rootName(r['Model version'] || ''),
      score: Number(r[scoreCol]),
      t: toYearFrac(r['Release date']),
      date: r['Release date'],
      org: r['Organization'],
      lc: log10c(r['Training compute (FLOP)']),
    }))
    .filter(r => r.model && Number.isFinite(r.score) && Number.isFinite(r.t));

  const best = new Map();
  for (const r of rows) {
    const prev = best.get(r.model);
    if (!prev || r.score > prev.score) best.set(r.model, { ...r, lc: r.lc ?? prev?.lc ?? null });
    else if (prev.lc === null && r.lc !== null) prev.lc = r.lc;
  }
  const models = [...best.values()].sort((a, b) => a.t - b.t);
  const withC = models.filter(m => m.lc !== null);

  const levels = thresholds.map(h => {
    const reach = models.filter(m => m.score >= h);
    const disclosed = reach.filter(m => m.lc !== null);
    const above25 = disclosed.filter(m => m.lc >= 25);
    const below25 = disclosed.filter(m => m.lc < 25);
    const first = reach[0] || null;
    const firstSub = [...below25].sort((a, b) => a.t - b.t)[0] || null;
    return {
      threshold: h,
      n_models_reaching: reach.length,
      n_with_public_compute: disclosed.length,
      pct_with_public_compute: reach.length ? r2(100 * disclosed.length / reach.length, 1) : null,
      n_disclosed_at_or_above_1e25: above25.length,
      n_disclosed_below_1e25: below25.length,
      sub_1e25_models: below25.map(m => ({ model: m.model, org: m.org, date: m.date, log10_compute: r2(m.lc), score: r2(m.score, 3) })),
      first_model_reaching: first ? { model: first.model, date: first.date, log10_compute: r2(first.lc) } : null,
      first_sub_1e25_model_reaching: firstSub ? { model: firstSub.model, date: firstSub.date, log10_compute: r2(firstSub.lc) } : null,
      diffusion_lag_months: first && firstSub ? r2(12 * (firstSub.t - first.t), 1) : null,
    };
  });

  // Rank validity of compute for the hazard proxy (disclosed models, 2024+), with bootstrap CI.
  const recent = withC.filter(m => m.t >= 2024);
  let rho = null, rhoCI = null;
  if (recent.length >= 6) {
    rho = spearmanRho(recent.map(m => m.lc), recent.map(m => m.score));
    const rng = createRNG(20261205);
    const draws = [];
    for (let b = 0; b < 2000; b++) {
      const s = Array.from({ length: recent.length }, () => recent[Math.floor(rng() * recent.length)]);
      const v = spearmanRho(s.map(m => m.lc), s.map(m => m.score));
      if (Number.isFinite(v)) draws.push(v);
    }
    rhoCI = [r2(quantile(draws, 0.025), 3), r2(quantile(draws, 0.975), 3)];
  }

  return {
    proxy: label, unit, source_file: file,
    n_distinct_models: models.length,
    n_with_public_compute: withC.length,
    pct_with_public_compute: r2(100 * withC.length / models.length, 1),
    spearman_compute_vs_score_2024plus: { n: recent.length, rho: r2(rho, 3), ci95_bootstrap: rhoCI },
    levels,
  };
}

const metr = hazardProxyAudit({
  file: 'metr_time_horizons_external.csv', scoreCol: 'Time horizon',
  label: 'METR 50% autonomous task time horizon', unit: 'minutes', thresholds: [15, 30, 60, 120],
});
const cybench = hazardProxyAudit({
  file: 'cybench_external.csv', scoreCol: 'Unguided % Solved',
  label: 'Cybench unguided CTF solve rate', unit: 'fraction', thresholds: [0.2, 0.4, 0.6],
});

// ---------------------------------------------------------------------------
// B. Threshold bunching around 10^25 and 10^26 FLOP
// ---------------------------------------------------------------------------
function lnFact(n) { let s = 0; for (let i = 2; i <= n; i++) s += Math.log(i); return s; }
function hyperP(a, b, c, d) {
  const n = a + b + c + d;
  return Math.exp(lnFact(a + b) + lnFact(c + d) + lnFact(a + c) + lnFact(b + d) - lnFact(n) - lnFact(a) - lnFact(b) - lnFact(c) - lnFact(d));
}
// Two-sided Fisher exact test on a 2x2 table [[a,b],[c,d]].
function fisherExact(a, b, c, d) {
  const p0 = hyperP(a, b, c, d);
  const r1 = a + b, c1 = a + c, n = a + b + c + d;
  let p = 0;
  for (let x = Math.max(0, c1 - (n - r1)); x <= Math.min(r1, c1); x++) {
    const px = hyperP(x, r1 - x, c1 - x, n - r1 - c1 + x);
    if (px <= p0 * (1 + 1e-9)) p += px;
  }
  return Math.min(1, p);
}

const allModels = readCSV('data/raw/all_ai_models.csv').records
  .map(r => ({
    model: r['Model'], lc: log10c(r['Training compute (FLOP)']),
    t: toYearFrac(r['Publication date']), method: r['Training compute estimation method'] || '',
    domain: r['Domain'] || '',
  }))
  .filter(r => r.lc !== null && Number.isFinite(r.t));

const POLICY_DATE = 2023.94; // EU AI Act political agreement, 8 Dec 2023
function bunching(cut, width = 0.25) {
  const out = {};
  for (const [name, sel] of [['pre_policy', m => m.t < POLICY_DATE && m.t >= 2020], ['post_policy', m => m.t >= POLICY_DATE]]) {
    const s = allModels.filter(sel);
    const below = s.filter(m => m.lc >= cut - width && m.lc < cut);
    const above = s.filter(m => m.lc >= cut && m.lc < cut + width);
    // Adjacent control bands net out the general slope of the compute density.
    const belowCtl = s.filter(m => m.lc >= cut - 3 * width && m.lc < cut - width).length / 2;
    const aboveCtl = s.filter(m => m.lc >= cut + width && m.lc < cut + 3 * width).length / 2;
    out[name] = {
      n_just_below: below.length, n_just_above: above.length,
      share_below: below.length + above.length ? r2(below.length / (below.length + above.length), 3) : null,
      control_band_ratio_below_over_above: aboveCtl ? r2(belowCtl / aboveCtl, 2) : null,
      n_reported_by_developer_in_window: [...below, ...above].filter(m => /Reported/.test(m.method)).length,
      just_below_models: name === 'post_policy' ? below.map(m => m.model) : undefined,
    };
  }
  const pre = out.pre_policy, post = out.post_policy;
  out.fisher_p_two_sided = r2(fisherExact(post.n_just_below, post.n_just_above, pre.n_just_below, pre.n_just_above), 4);
  out.window_dex = width;
  out.threshold_log10 = cut;
  return out;
}
const bunch25 = bunching(25);
const bunch26 = bunching(26);
const methodShares = (() => {
  const s = allModels.filter(m => m.t >= POLICY_DATE && m.lc >= 24);
  const reported = s.filter(m => /Reported/.test(m.method)).length;
  return { n_post_policy_models_ge_1e24: s.length, n_developer_reported: reported, pct_developer_reported: r2(100 * reported / s.length, 1) };
})();

// ---------------------------------------------------------------------------
// C. Implied evaluator reliability for the evaluator-noise sweep
// ---------------------------------------------------------------------------
const eciTest = readCSV('data/processed/eci_harmonised.csv').records
  .map(r => ({ t: Number(r.year_frac), eci: Number(r.eci), se: Number(r.eci_se), code: Number(r.is_code_specialized) }))
  .filter(r => Number.isFinite(r.eci) && r.code === 0 && r.t >= 2024.5);
const sdTrue = std(eciTest.map(r => r.eci));
const meanSE2 = mean(eciTest.map(r => (Number.isFinite(r.se) ? r.se * r.se : 0)));
const reliability = [3, 6, 10, 15].map(s => ({
  sigma_eval_extra: s,
  implied_corr_eval_vs_target: r2(sdTrue / Math.sqrt(sdTrue * sdTrue + meanSE2 + s * s), 3),
}));

const results = {
  version: '3.0',
  hazard_proxy_observability: { metr, cybench },
  threshold_bunching: {
    note: 'Descriptive. Epoch compute values are mostly third-party estimates (hardware or operation counting), so developer-side bunching on true compute may not show up in estimated compute.',
    policy_date_year_frac: POLICY_DATE,
    at_1e25: bunch25, at_1e26: bunch26,
    estimation_method_post_policy: methodShares,
  },
  evaluator_reliability: { n_test_models: eciTest.length, sd_true_eci_test: r2(sdTrue, 2), sweep: reliability },
};
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'policy_extensions_results.json'), JSON.stringify(results, null, 2));

// ---------------------------------------------------------------------------
console.log('\n=== A. Hazard-proxy observability & diffusion lag ===');
for (const a of [metr, cybench]) {
  console.log(`${a.proxy}: ${a.n_distinct_models} models, ${a.n_with_public_compute} with public compute (${a.pct_with_public_compute}%); Spearman(compute, score | 2024+, n=${a.spearman_compute_vs_score_2024plus.n}) = ${a.spearman_compute_vs_score_2024plus.rho} ${JSON.stringify(a.spearman_compute_vs_score_2024plus.ci95_bootstrap)}`);
  for (const l of a.levels) {
    console.log(`  >= ${l.threshold} ${a.unit}: reach=${l.n_models_reaching}, public compute=${l.n_with_public_compute} (${l.pct_with_public_compute}%), >=1e25=${l.n_disclosed_at_or_above_1e25}, <1e25=${l.n_disclosed_below_1e25} [${l.sub_1e25_models.map(m => `${m.model} 10^${m.log10_compute}`).join('; ')}] | first: ${l.first_model_reaching?.model} (${l.first_model_reaching?.date}) | first sub-1e25: ${l.first_sub_1e25_model_reaching?.model ?? '-'} | lag ${l.diffusion_lag_months ?? '-'} mo`);
  }
}
console.log('\n=== B. Threshold bunching (window ±0.25 dex; pre = 2020–Dec 2023, post = Dec 2023+) ===');
for (const b of [bunch25, bunch26]) {
  console.log(`10^${b.threshold_log10}: pre below/above = ${b.pre_policy.n_just_below}/${b.pre_policy.n_just_above} (share ${b.pre_policy.share_below}; control ratio ${b.pre_policy.control_band_ratio_below_over_above}) | post = ${b.post_policy.n_just_below}/${b.post_policy.n_just_above} (share ${b.post_policy.share_below}; control ratio ${b.post_policy.control_band_ratio_below_over_above}) | Fisher p = ${b.fisher_p_two_sided}`);
}
console.log(`Post-policy models >=1e24 with developer-reported compute: ${methodShares.n_developer_reported}/${methodShares.n_post_policy_models_ge_1e24} (${methodShares.pct_developer_reported}%)`);
console.log('\n=== C. Implied evaluator reliability (post-2024.5 GPAI test set) ===');
console.log(`SD(ECI) = ${r2(sdTrue)}; ` + reliability.map(r => `sigma=${r.sigma_eval_extra} -> corr ${r.implied_corr_eval_vs_target}`).join(' | '));
