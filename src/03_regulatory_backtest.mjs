import fs from 'node:fs';
import path from 'node:path';
import { readCSV } from './lib/csv.mjs';
import { fitLinearModel, mean, quantile, createRNG, randn } from './lib/stats.mjs';

const outDir = path.resolve('outputs');
fs.mkdirSync(outDir, { recursive: true });

// Load BOTH full 264-model audit panel (for true All-264 trailing frontier)
// and clean GPAI harmonised compute panel
const eciAll264 = readCSV('data/processed/eci_all_disclosure_audit.csv').records
  .map(r => ({ ...r, year_frac: parseFloat(r.year_frac), eci: parseFloat(r.eci) }))
  .filter(r => Number.isFinite(r.year_frac) && Number.isFinite(r.eci))
  .sort((a, b) => a.year_frac - b.year_frac);

const eciData = readCSV('data/processed/eci_harmonised.csv').records
  .map(r => ({
    ...r,
    year_frac: parseFloat(r.year_frac),
    eci: parseFloat(r.eci),
    eci_se: r.eci_se !== '' ? parseFloat(r.eci_se) : 2.5,
    log10_compute: parseFloat(r.log10_compute),
    is_open_weights: Number(r.is_open_weights),
    is_moe: Number(r.is_moe),
    is_code_specialized: Number(r.is_code_specialized || 0),
    is_reasoning_proxy: Number(r.is_reasoning_proxy),
  }))
  .filter(r => r.is_code_specialized === 0) // Clean GPAI sample (N = 98)
  .sort((a, b) => a.year_frac - b.year_frac);

const benchData = readCSV('data/processed/benchmarks_harmonised.csv').records.map(r => ({
  ...r,
  year_frac: parseFloat(r.year_frac),
  score: parseFloat(r.score),
  log10_compute: parseFloat(r.log10_compute),
})).sort((a, b) => a.year_frac - b.year_frac);

function calibrateComputeThreshold(trainRows, yPosFn, alpha = 3.0) {
  const candidates = [];
  for (let c = 21.5; c <= 26.5; c += 0.05) candidates.push(Number(c.toFixed(2)));
  let bestTau = 24.5;
  let bestLoss = Infinity;
  for (const tau of candidates) {
    let fn = 0, fp = 0;
    for (const r of trainRows) {
      const pos = yPosFn(r);
      const pred = r.log10_compute >= tau;
      if (pos && !pred) fn++;
      if (!pos && pred) fp++;
    }
    const loss = (alpha * fn + fp) / Math.max(1, trainRows.length);
    if (loss < bestLoss) {
      bestLoss = loss;
      bestTau = tau;
    }
  }
  return bestTau;
}

function estimatePastLambda(rows, cutoffYear, fallbackLambda = 0.50) {
  const past = rows.filter(r => r.year_frac <= cutoffYear);
  if (past.length < 15) return fallbackLambda;
  const minT = Math.min(...past.map(r => r.year_frac));
  try {
    const fit = fitLinearModel(
      past.map(r => [1, r.log10_compute, r.year_frac - minT]),
      past.map(r => r.eci)
    );
    const bC = fit.beta[1], bT = fit.beta[2];
    if (bC > 2.0 && bT > 0) return Math.max(0.1, Math.min(2.5, bT / bC));
  } catch { /* fallback */ }
  return fallbackLambda;
}

function evaluateClassification(preds, truths, alphas = [1, 3, 5, 10]) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (let i = 0; i < truths.length; i++) {
    if (truths[i] && preds[i]) tp++;
    else if (!truths[i] && preds[i]) fp++;
    else if (!truths[i] && !preds[i]) tn++;
    else fn++;
  }
  const n = truths.length;
  const recall = tp + fn > 0 ? tp / (tp + fn) : null;
  const tnr = tn + fp > 0 ? tn / (tn + fp) : null;
  const fpr = fp + tn > 0 ? fp / (fp + tn) : null;
  const precision = tp + fp > 0 ? tp / (tp + fp) : null;
  const f1 = (precision !== null && recall !== null && precision + recall > 0)
    ? (2 * precision * recall) / (precision + recall) : 0;
  const balAcc = (recall !== null && tnr !== null) ? 0.5 * (recall + tnr) : null;
  const mccDen = Math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn));
  const mcc = mccDen > 0 ? (tp * tn - fp * fn) / mccDen : 0;

  const losses = {};
  for (const a of alphas) losses[`loss_alpha_${a}`] = Number(((a * fn + fp) / n).toFixed(4));
  return {
    n, tp, fp, tn, fn,
    recall: recall !== null ? Number(recall.toFixed(4)) : null,
    fpr: fpr !== null ? Number(fpr.toFixed(4)) : null,
    precision: precision !== null ? Number(precision.toFixed(4)) : null,
    f1: Number(f1.toFixed(4)),
    balanced_accuracy: balAcc !== null ? Number(balAcc.toFixed(4)) : null,
    mcc: Number(mcc.toFixed(4)),
    ...losses,
  };
}

function runEciBacktest({
  name,
  tCal = 2024.5,
  mode = 'fixed',       // 'fixed' | 'frontier_all264'
  fixedTarget = 125,
  frontierMargin = 10,
  calAlpha = 3.0,
  mcRuns = 400,
  seed = 202610,
  evalNoiseSweep = [],
}) {
  const train = eciData.filter(r => r.year_frac < tCal);
  const test = eciData.filter(r => r.year_frac >= tCal);

  // compute trailing 12-month frontier over ALL 264 ECI models
  const trailingFrontierAll264 = (t) => {
    const win = eciAll264.filter(x => x.year_frac <= t && x.year_frac >= t - 1.0);
    return win.length ? Math.max(...win.map(x => x.eci)) : 120;
  };

  const yPosFn = (r) => mode === 'fixed'
    ? r.eci >= fixedTarget
    : r.eci >= (trailingFrontierAll264(r.year_frac) - frontierMargin);

  const testTruth = test.map(yPosFn);
  const tauCal = calibrateComputeThreshold(train, yPosFn, calAlpha);
  const lambdaPre = estimatePastLambda(eciData, tCal, 0.50);
  const testSpanYears = Math.max(0.25, test.at(-1).year_frac - tCal);

  const periodicCache = new Map();
  const periodicThreshold = (t, periodYrs, lagYrs) => {
    const nReviews = Math.floor((t - tCal) / periodYrs);
    if (nReviews <= 0) return tauCal;
    const key = `${nReviews}|${periodYrs}|${lagYrs}`;
    if (periodicCache.has(key)) return periodicCache.get(key);
    const reviewTime = tCal + nReviews * periodYrs;
    const hist = eciData.filter(x => x.year_frac <= reviewTime - lagYrs);
    const val = calibrateComputeThreshold(hist, yPosFn, calAlpha);
    periodicCache.set(key, val);
    return val;
  };

  const indexedThreshold = (t, lam) => Math.max(22.0, tauCal - lam * (t - tCal));

  // Build Hybrid helper parameterized by ex-officio detection probability pDetect
  const makeHybrid = (id, label, pDetect) => ({
    id, label,
    ex_ante_observable: true,
    predict: (r, cObs, yObs, rngDraw) => {
      const baseTau = periodicThreshold(r.year_frac, 1.0, 0.5);
      const screenTau = Math.max(23.5, baseTau - 0.5);
      const target = mode === 'fixed' ? fixedTarget : (trailingFrontierAll264(r.year_frac) - frontierMargin);
      const screenedByCompute = cObs >= screenTau;
      let flagged = false;
      if (screenedByCompute) {
        flagged = yObs >= (target - 2.0);
      } else if (pDetect > 0 && yObs >= (target + 3.0) && rngDraw < pDetect) {
        flagged = true;
      }
      return { flagged, screened: screenedByCompute, tau: screenTau };
    },
    rule_changes_per_yr: 1.0,
    admin_unit_cost: pDetect === 0 ? 1.7 : (pDetect <= 0.5 ? 2.0 : 2.3),
  });

  const regimes = [
    {
      id: 'R1a_Static_Statutory_1e25',
      label: 'Static Compute (10^25 FLOP EU AI Act)',
      ex_ante_observable: true,
      predict: (_r, cObs) => ({ flagged: cObs >= 25.0, screened: cObs >= 25.0, tau: 25.0 }),
      rule_changes_per_yr: 0, admin_unit_cost: 1.0,
    },
    {
      id: 'R1b_Static_Calibrated',
      label: `Static Compute (Calibrated 10^${tauCal.toFixed(2)})`,
      ex_ante_observable: true,
      predict: (_r, cObs) => ({ flagged: cObs >= tauCal, screened: cObs >= tauCal, tau: tauCal }),
      rule_changes_per_yr: 0, admin_unit_cost: 1.0,
    },
    {
      id: 'R2a_Periodic_12m_Lag6m',
      label: 'Periodic Review (12-mo cycle, 6-mo lag)',
      ex_ante_observable: true,
      predict: (r, cObs) => {
        const tau = periodicThreshold(r.year_frac, 1.0, 0.5);
        return { flagged: cObs >= tau, screened: cObs >= tau, tau };
      },
      rule_changes_per_yr: 1.0, admin_unit_cost: 1.4,
    },
    {
      id: 'R2b_Periodic_24m_Lag6m',
      label: 'Periodic Review (24-mo cycle, 6-mo lag)',
      ex_ante_observable: true,
      predict: (r, cObs) => {
        const tau = periodicThreshold(r.year_frac, 2.0, 0.5);
        return { flagged: cObs >= tau, screened: cObs >= tau, tau };
      },
      rule_changes_per_yr: 0.5, admin_unit_cost: 1.25,
    },
    {
      id: 'R3a_Indexed_OOS_Lambda',
      label: `Efficiency-Indexed (Pre-t0 lambda=${lambdaPre.toFixed(2)} dex/yr)`,
      ex_ante_observable: true,
      predict: (r, cObs) => {
        const tau = indexedThreshold(r.year_frac, lambdaPre);
        return { flagged: cObs >= tau, screened: cObs >= tau, tau };
      },
      rule_changes_per_yr: 4.0, admin_unit_cost: 1.6,
    },
    {
      id: 'R3b_Indexed_Literature_045',
      label: 'Efficiency-Indexed (Ho et al. 0.45 dex/yr)',
      ex_ante_observable: true,
      predict: (r, cObs) => {
        const tau = indexedThreshold(r.year_frac, 0.45);
        return { flagged: cObs >= tau, screened: cObs >= tau, tau };
      },
      rule_changes_per_yr: 4.0, admin_unit_cost: 1.5,
    },
    {
      id: 'R4_Capability_Based_Trigger',
      label: 'Pure Capability Trigger (Ex-post Eval)',
      ex_ante_observable: false,
      predict: (r, _cObs, yObs) => {
        const target = mode === 'fixed' ? fixedTarget : (trailingFrontierAll264(r.year_frac) - frontierMargin);
        return { flagged: yObs >= target, screened: true, tau: null };
      },
      rule_changes_per_yr: 0.5, admin_unit_cost: 3.5,
    },
    makeHybrid('R5a_Hybrid_ScreenOnly_p0', 'Hybrid (Compute Screen + Rebuttal Only, p_det=0.0)', 0.0),
    makeHybrid('R5b_Hybrid_Realistic_p50', 'Hybrid (+ Moderate Ex-Officio Catch, p_det=0.50)', 0.50),
    makeHybrid('R5c_Hybrid_HighCap_p85', 'Hybrid (+ High-Capacity Ex-Officio Catch, p_det=0.85)', 0.85),
  ];

  const regimeResults = [];
  for (const reg of regimes) {
    const cleanRng = createRNG(seed + 1);
    const cleanPreds = [];
    const taus = [];
    let nScreened = 0;
    for (const r of test) {
      const out = reg.predict(r, r.log10_compute, r.eci, cleanRng());
      cleanPreds.push(out.flagged);
      if (out.screened) nScreened++;
      if (out.tau !== null) taus.push(out.tau);
    }
    const cleanMetrics = evaluateClassification(cleanPreds, testTruth);
    let totalChurn = 0;
    for (let i = 1; i < taus.length; i++) totalChurn += Math.abs(taus[i] - taus[i - 1]);
    const churnPerYr = taus.length ? totalChurn / testSpanYears : 0;

    const runMC = (sigmaC, sigmaEvalExtra) => {
      const rng = createRNG(seed + Math.round(sigmaC * 1000) + reg.id.length * 17);
      const recalls = [], fprs = [], f1s = [], balAccs = [], mccs = [], loss3s = [], flipRates = [];
      for (let m = 0; m < mcRuns; m++) {
        const preds = [];
        let flips = 0;
        for (let i = 0; i < test.length; i++) {
          const r = test[i];
          const cObs = r.log10_compute + (sigmaC > 0 ? randn(rng) * sigmaC : 0);
          const evalSD = Math.sqrt(r.eci_se * r.eci_se + sigmaEvalExtra * sigmaEvalExtra);
          const yObs = r.eci + randn(rng) * evalSD;
          const out = reg.predict(r, cObs, yObs, rng());
          preds.push(out.flagged);
          if (out.flagged !== cleanPreds[i]) flips++;
        }
        const ev = evaluateClassification(preds, testTruth, [3]);
        if (ev.recall !== null) recalls.push(ev.recall);
        if (ev.fpr !== null) fprs.push(ev.fpr);
        if (ev.balanced_accuracy !== null) balAccs.push(ev.balanced_accuracy);
        mccs.push(ev.mcc);
        f1s.push(ev.f1);
        loss3s.push(ev.loss_alpha_3);
        flipRates.push(flips / test.length);
      }
      return {
        recall_mean: Number(mean(recalls).toFixed(4)),
        recall_ci95: [Number(quantile(recalls, 0.025).toFixed(4)), Number(quantile(recalls, 0.975).toFixed(4))],
        fpr_mean: Number(mean(fprs).toFixed(4)),
        f1_mean: Number(mean(f1s).toFixed(4)),
        balanced_accuracy_mean: Number(mean(balAccs).toFixed(4)),
        mcc_mean: Number(mean(mccs).toFixed(4)),
        loss_alpha3_mean: Number(mean(loss3s).toFixed(4)),
        loss_alpha3_ci95: [Number(quantile(loss3s, 0.025).toFixed(4)), Number(quantile(loss3s, 0.975).toFixed(4))],
        classification_flip_rate: Number(mean(flipRates).toFixed(4)),
      };
    };

    const mcRealistic = runMC(0.25, 3.0);
    // v3.0: Construct-circularity stress test. The capability trigger and the target share one
    // instrument (ECI). Inflating evaluator noise approximates a regulator whose own evaluation
    // suite only partially agrees with the target construct.
    const mcEvalNoiseSweep = evalNoiseSweep.map(sd => {
      const m = runMC(0.25, sd);
      return { sigma_eval_extra: sd, recall_mean: m.recall_mean, fpr_mean: m.fpr_mean, mcc_mean: m.mcc_mean, loss_alpha3_mean: m.loss_alpha3_mean };
    });
    const screenFrac = nScreened / test.length;
    regimeResults.push({
      id: reg.id,
      label: reg.label,
      ex_ante_observable: reg.ex_ante_observable,
      clean: cleanMetrics,
      mc_realistic_err: mcRealistic,
      mc_eval_noise_sweep: mcEvalNoiseSweep,
      stability: {
        dex_churn_per_year: Number(churnPerYr.toFixed(3)),
        rule_changes_per_year: reg.rule_changes_per_yr,
        tau_start: taus.length ? Number(taus[0].toFixed(2)) : null,
        tau_end: taus.length ? Number(taus.at(-1).toFixed(2)) : null,
      },
      admin: {
        models_screened_pct: Number((100 * screenFrac).toFixed(1)),
        models_flagged_pct: Number((100 * cleanPreds.filter(Boolean).length / test.length).toFixed(1)),
        composite_burden_index: Number((reg.admin_unit_cost * (0.5 + 0.5 * screenFrac)).toFixed(2)),
      },
    });
  }

  return {
    name, mode, t_cal: tCal,
    target_desc: mode === 'fixed' ? `ECI >= ${fixedTarget}` : `Within ${frontierMargin} ECI of All-264 trailing 12-mo frontier`,
    n_train: train.length, n_test: test.length,
    n_test_positive: testTruth.filter(Boolean).length,
    prevalence_test: Number((testTruth.filter(Boolean).length / test.length).toFixed(3)),
    calibrated_tau0_log10: tauCal,
    pre_t0_estimated_lambda_dex_yr: Number(lambdaPre.toFixed(4)),
    regimes: regimeResults,
  };
}

// Primary v2 Backtest Suite:
// A: Historical EU AI Act Enactment Milestone (ECI >= 125)
const backtestFixed125 = runEciBacktest({ name: 'Fixed_ECI125_Cal2024.5', tCal: 2024.5, mode: 'fixed', fixedTarget: 125 });
// B: Class-Balanced Fixed Milestone (ECI >= 140, ~52% prevalence)
const backtestBalanced140 = runEciBacktest({ name: 'Balanced_ECI140_Cal2024.5', tCal: 2024.5, mode: 'fixed', fixedTarget: 140, evalNoiseSweep: [3, 6, 10, 15] });
// C: Fixed ECI >= 135 (~69% prevalence)
const backtestFixed135 = runEciBacktest({ name: 'Fixed_ECI135_Cal2024.5', tCal: 2024.5, mode: 'fixed', fixedTarget: 135 });
// D: Corrected All-264 Moving Frontier Counter-Hypothesis (Within 10 ECI of true All-264 frontier ~57% prevalence)
const backtestFrontierAll264 = runEciBacktest({ name: 'Moving_Frontier_All264_10ECI', tCal: 2024.5, mode: 'frontier_all264', frontierMargin: 10, evalNoiseSweep: [3, 6, 10, 15] });

// Cross-benchmark holdouts (MMLU >= 0.70, GPQA >= 0.50)
function runSingleBenchmarkBacktest(benchName, scoreTarget, tCal) {
  const rows = benchData.filter(r => r.benchmark === benchName);
  const train = rows.filter(r => r.year_frac < tCal);
  const test = rows.filter(r => r.year_frac >= tCal);
  const yPos = r => r.score >= scoreTarget;
  const tau0 = calibrateComputeThreshold(train, yPos, 3.0);
  const truth = test.map(yPos);
  const minT = Math.min(...train.map(r => r.year_frac));
  const fTrain = fitLinearModel(train.map(r => [1, r.log10_compute, r.year_frac - minT]), train.map(r => r.score));
  const lam = Math.max(0.15, Math.min(2.0, fTrain.beta[2] / Math.max(0.05, fTrain.beta[1])));
  const evalReg = (fn) => evaluateClassification(test.map(fn), truth);
  return {
    benchmark: benchName, score_target: scoreTarget, t_cal: tCal,
    n_train: train.length, n_test: test.length, n_test_pos: truth.filter(Boolean).length,
    calibrated_tau0: tau0, train_lambda_dex_yr: Number(lam.toFixed(3)),
    static_1e25: evalReg(r => r.log10_compute >= 25.0),
    static_calibrated: evalReg(r => r.log10_compute >= tau0),
    periodic_12m: evalReg(r => {
      const rev = Math.floor(r.year_frac - tCal);
      const tau = rev <= 0 ? tau0 : calibrateComputeThreshold(rows.filter(x => x.year_frac <= tCal + rev - 0.25), yPos, 3.0);
      return r.log10_compute >= tau;
    }),
    indexed_oos: evalReg(r => r.log10_compute >= Math.max(21.5, tau0 - lam * (r.year_frac - tCal))),
    indexed_ho_045: evalReg(r => r.log10_compute >= Math.max(21.5, tau0 - 0.45 * (r.year_frac - tCal))),
  };
}
const mmluBacktest = runSingleBenchmarkBacktest('MMLU', 0.70, 2023.5);
const gpqaBacktest = runSingleBenchmarkBacktest('GPQA Diamond', 0.50, 2024.5);

// 6-Month Coverage Decay Trajectory (GPAI Clean)
const halfYearWindows = [
  { label: '2023 H2', lo: 2023.5, hi: 2024.0 },
  { label: '2024 H1', lo: 2024.0, hi: 2024.5 },
  { label: '2024 H2', lo: 2024.5, hi: 2025.0 },
  { label: '2025 H1', lo: 2025.0, hi: 2025.5 },
  { label: '2025 H2', lo: 2025.5, hi: 2026.0 },
  { label: '2026 H1-H2', lo: 2026.0, hi: 2027.0 },
];
const coverageDecaySeries = halfYearWindows.map(w => {
  const sub = eciData.filter(r => r.year_frac >= w.lo && r.year_frac < w.hi);
  const calc = (yMin, logTau) => {
    const pos = sub.filter(r => r.eci >= yMin);
    if (!pos.length) return { n_pos: 0, recall: null };
    const hit = pos.filter(r => r.log10_compute >= logTau).length;
    return { n_pos: pos.length, n_hit: hit, recall: Number((hit / pos.length).toFixed(3)) };
  };
  return {
    window: w.label, n_models: sub.length,
    eci125_at_1e24: calc(125, 24.0), eci125_at_1e25: calc(125, 25.0),
    eci130_at_1e25: calc(130, 25.0), eci140_at_1e25: calc(140, 25.0),
  };
});

const out = {
  version: '3.0',
  generated_at_utc: new Date().toISOString(),
  primary_fixed_eci125: backtestFixed125,
  balanced_fixed_eci140: backtestBalanced140,
  fixed_eci135: backtestFixed135,
  counter_hypothesis_moving_frontier_all264: backtestFrontierAll264,
  cross_benchmark_backtests: { mmlu: mmluBacktest, gpqa: gpqaBacktest },
  coverage_decay_half_year: coverageDecaySeries,
};
fs.writeFileSync(path.join(outDir, 'regulatory_backtest_results.json'), JSON.stringify(out, null, 2));

function printBT(bt) {
  console.log(`\n=== ${bt.name} (${bt.target_desc} | N_test=${bt.n_test}, Pos=${bt.n_test_positive} [${(100*bt.prevalence_test).toFixed(1)}%], tau0=10^${bt.calibrated_tau0_log10}) ===`);
  console.log('Regime                                   | Recall |   FPR | BalAcc |   MCC | Loss3 | Burden');
  for (const r of bt.regimes) {
    const m = r.mc_realistic_err;
    console.log(
      `${r.id.padEnd(40)} | ${String((100*m.recall_mean).toFixed(1)+'%').padStart(6)} | ${String((100*m.fpr_mean).toFixed(1)+'%').padStart(5)} | ${String((100*m.balanced_accuracy_mean).toFixed(1)+'%').padStart(6)} | ${String(m.mcc_mean.toFixed(3)).padStart(5)} | ${String(m.loss_alpha3_mean.toFixed(3)).padStart(5)} | ${r.admin.composite_burden_index.toFixed(2)}`
    );
  }
}

printBT(backtestFixed125);
printBT(backtestBalanced140);
printBT(backtestFrontierAll264);

function printNoiseSweep(bt) {
  console.log(`
=== v3.0 Evaluator-noise (construct-circularity) sweep: ${bt.name} ===`);
  console.log('Regime                                   | MCC @ sigma_eval = 3 / 6 / 10 / 15');
  for (const r of bt.regimes) {
    if (!r.mc_eval_noise_sweep.length) continue;
    console.log(`${r.id.padEnd(40)} | ${r.mc_eval_noise_sweep.map(x => x.mcc_mean.toFixed(3)).join(' / ')}`);
  }
}
printNoiseSweep(backtestBalanced140);
printNoiseSweep(backtestFrontierAll264);
