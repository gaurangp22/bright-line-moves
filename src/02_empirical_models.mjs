import fs from 'node:fs';
import path from 'node:path';
import { readCSV } from './lib/csv.mjs';
import {
  fitLinearModel, fitHuberIRLS, fitLogit, rocAUC,
  halfLifeDeltaMethod, boundedLogit, pearsonR, spearmanRho,
  mean, std, median, quantile, createRNG, randn
} from './lib/stats.mjs';

const outDir = path.resolve('outputs');
fs.mkdirSync(path.join(outDir, 'tables'), { recursive: true });

const eciAll = readCSV('data/processed/eci_all_disclosure_audit.csv').records.map(r => ({
  ...r,
  year_frac: parseFloat(r.year_frac),
  eci: parseFloat(r.eci),
  eci_ci_low: parseFloat(r.eci_ci_low),
  eci_ci_high: parseFloat(r.eci_ci_high),
  eci_se: r.eci_se !== '' ? parseFloat(r.eci_se) : NaN,
  is_open_weights: Number(r.is_open_weights),
  has_compute: Number(r.has_compute),
  log10_compute: r.log10_compute !== '' ? parseFloat(r.log10_compute) : NaN,
  is_moe: Number(r.is_moe),
  is_code_specialized: Number(r.is_code_specialized || 0),
  is_reasoning_proxy: Number(r.is_reasoning_proxy),
  is_unique_training_run: r.is_unique_training_run !== '' ? Number(r.is_unique_training_run) : 0,
}));

const eciData = eciAll.filter(r => r.has_compute === 1 && Number.isFinite(r.year_frac) && Number.isFinite(r.eci));
const eciGPAI = eciData.filter(r => r.is_code_specialized === 0);

const benchData = readCSV('data/processed/benchmarks_harmonised.csv').records.map(r => ({
  ...r,
  year_frac: parseFloat(r.year_frac),
  score: parseFloat(r.score),
  floor: parseFloat(r.floor),
  ceiling: parseFloat(r.ceiling),
  log10_compute: parseFloat(r.log10_compute),
  is_saturated: Number(r.is_saturated),
  is_open_weights: Number(r.is_open_weights),
  is_moe: Number(r.is_moe),
  is_reasoning_proxy: Number(r.is_reasoning_proxy),
}));
const safetyData = readCSV('data/processed/frontier_safety_benchmarks.csv').records.map(r => ({
  ...r,
  year_frac: parseFloat(r.year_frac),
  score: parseFloat(r.score),
  has_compute: Number(r.has_compute),
  log10_compute: r.log10_compute !== '' ? parseFloat(r.log10_compute) : NaN,
}));
const macroData = readCSV('data/processed/language_models_compute_catalog.csv').records.map(r => ({
  ...r,
  year_frac: parseFloat(r.year_frac),
  has_compute: Number(r.has_compute),
  log10_compute: r.log10_compute !== '' ? parseFloat(r.log10_compute) : NaN,
}));

const eciBootRaw = JSON.parse(fs.readFileSync('data/raw/benchmarks/epoch_capabilities_index/eci_bootstraps.json', 'utf8'));
const bootModels = eciBootRaw.model || {};

function summarizeEciSpec(label, rows, buildX, names, opts = {}) {
  const X = rows.map(buildX);
  const y = rows.map(r => r.eci);
  const clusters = rows.map(r => opts.clusterBy === 'family' ? r.model_family : r.organization);
  const fit = opts.huber
    ? fitHuberIRLS(X, y, { weights: opts.weights, clusters, names })
    : fitLinearModel(X, y, { weights: opts.weights, clusters, names });

  const idxC = names.indexOf('log10_compute');
  const idxT = names.indexOf('t_since_2023');
  const hlCR1 = halfLifeDeltaMethod(fit.beta[idxC], fit.beta[idxT], fit.primaryCov, idxC, idxT);
  const hlHC3 = halfLifeDeltaMethod(fit.beta[idxC], fit.beta[idxT], fit.covHC3, idxC, idxT);

  return {
    label,
    n: fit.n,
    k: fit.k,
    n_clusters: fit.nClusters,
    r2: Number(fit.r2.toFixed(4)),
    adj_r2: Number(fit.adjR2.toFixed(4)),
    rmse: Number(fit.rmse.toFixed(3)),
    aic: Number(fit.aic.toFixed(2)),
    bic: Number(fit.bic.toFixed(2)),
    coeffs: fit.coeffs.map(c => ({
      name: c.name,
      estimate: Number(c.estimate.toFixed(4)),
      se_ols: Number(c.se_ols.toFixed(4)),
      se_hc3: Number(c.se_hc3.toFixed(4)),
      se_cr1: c.se_cr1 !== null ? Number(c.se_cr1.toFixed(4)) : null,
      t_stat: Number(c.t_stat.toFixed(3)),
      p_value: Number(c.p_value.toPrecision(4)),
    })),
    half_life_cr1: {
      dex_per_year: Number(hlCR1.dex_per_year.toFixed(4)),
      dex_per_year_se: Number(hlCR1.dex_per_year_se.toFixed(4)),
      dex_per_year_ci95: hlCR1.dex_per_year_ci95.map(v => Number(v.toFixed(4))),
      halving_months: Number(hlCR1.halving_months.toFixed(2)),
      halving_months_ci95: hlCR1.halving_months_ci95_delta.map(v => Number.isFinite(v) ? Number(v.toFixed(2)) : null),
    },
    half_life_hc3: {
      dex_per_year: Number(hlHC3.dex_per_year.toFixed(4)),
      halving_months: Number(hlHC3.halving_months.toFixed(2)),
      halving_months_ci95: hlHC3.halving_months_ci95_delta.map(v => Number.isFinite(v) ? Number(v.toFixed(2)) : null),
    },
  };
}

const t0 = 2023.0;
const meanLogC = mean(eciData.map(r => r.log10_compute));
const meanLogCGPAI = mean(eciGPAI.map(r => r.log10_compute));

// 1. Disclosure Selection Propensity Model (on ALL 264 ECI models)
const validAudit = eciAll.filter(r => Number.isFinite(r.year_frac) && Number.isFinite(r.eci));
const Xdisc = validAudit.map(r => [1, r.year_frac - t0, (r.eci - 120) / 20, r.is_open_weights]);
const yDisc = validAudit.map(r => r.has_compute);
const discLogit = fitLogit(Xdisc, yDisc, { ridge: 1e-4 });
const discAUC = rocAUC(discLogit.probs, yDisc);

const propensityByModel = new Map();
validAudit.forEach((r, i) => propensityByModel.set(r.model, discLogit.probs[i]));
const makeIPW = (rows) => {
  const raw = rows.map(r => 1 / Math.max(0.05, Math.min(0.95, propensityByModel.get(r.model) ?? 0.5)));
  const m = mean(raw);
  return raw.map(w => w / m);
};

// Proper Variance-Component Empirical-Bayes FGLS weights w_i = 1 / (tau^2 + SE_i^2)
// replacing naive 1/SE_i^2 that let zero-SE IRT scale anchors dominate the fit.
function makeFGLSWeights(rows) {
  const validSEs = rows.map(r => r.eci_se).filter(v => Number.isFinite(v) && v > 0.5);
  const medSE = median(validSEs);
  const prelim = fitLinearModel(rows.map(r => [1, r.log10_compute, r.year_frac - t0]), rows.map(r => r.eci));
  const residVar = prelim.resid.reduce((s, e) => s + e * e, 0) / prelim.df;
  const meanMeasVar = mean(rows.map(r => {
    const se = (Number.isFinite(r.eci_se) && r.eci_se > 0.5) ? r.eci_se : medSE;
    return se * se;
  }));
  const tau2 = Math.max(1.0, residVar - meanMeasVar);
  return rows.map(r => {
    const se = (Number.isFinite(r.eci_se) && r.eci_se > 0.5) ? r.eci_se : medSE;
    return 1 / (tau2 + se * se);
  });
}

// Common-support subsets
const annualMaxEciAll = {};
for (const r of validAudit) {
  annualMaxEciAll[r.year] = Math.max(annualMaxEciAll[r.year] || -Infinity, r.eci);
}
const commonSupportECI100 = eciGPAI.filter(r => r.eci >= 100);
const commonSupportWithin25 = eciGPAI.filter(r => r.eci >= (annualMaxEciAll[r.year] - 25));

// 2. Fit v2 Main & Robustness ECI Specifications
const eciSpecs = [];

// M1: Full sample baseline OLS (for direct v1 -> v2 transparency)
eciSpecs.push(summarizeEciSpec(
  'M1_All_Models_OLS',
  eciData,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023']
));

// M1_GPAI: Co-primary GPAI-only clean sample (excludes code-specialized models per F1)
eciSpecs.push(summarizeEciSpec(
  'M1_GPAI_Clean_OLS',
  eciGPAI,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023']
));

// M1b: GPAI clustered by model family
eciSpecs.push(summarizeEciSpec(
  'M1b_GPAI_FamilyCluster',
  eciGPAI,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023'],
  { clusterBy: 'family' }
));

// M1c: Fixed Variance-Component FGLS
eciSpecs.push(summarizeEciSpec(
  'M1c_GPAI_EmpiricalBayes_FGLS',
  eciGPAI,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023'],
  { weights: makeFGLSWeights(eciGPAI) }
));

// M1d: GPAI Huber Robust IRLS
eciSpecs.push(summarizeEciSpec(
  'M1d_GPAI_Huber_Robust',
  eciGPAI,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023'],
  { huber: true }
));

// M2: GPAI Full Controls with harmonised MoE coding
eciSpecs.push(summarizeEciSpec(
  'M2_GPAI_Full_Controls',
  eciGPAI,
  r => [1, r.log10_compute, r.year_frac - t0, r.is_moe, r.is_reasoning_proxy, r.is_open_weights],
  ['intercept', 'log10_compute', 't_since_2023', 'is_moe', 'is_reasoning_proxy', 'is_open_weights']
));

// M3: GPAI Compute x Time Interaction
eciSpecs.push(summarizeEciSpec(
  'M3_GPAI_Compute_x_Time',
  eciGPAI,
  r => [1, r.log10_compute, r.year_frac - t0, (r.log10_compute - meanLogCGPAI) * (r.year_frac - t0)],
  ['intercept', 'log10_compute', 't_since_2023', 'log10C_x_t']
));

// M3b: Common-Support (Within 25 ECI of annual all-model frontier) Compute x Time check
const meanLogCS = mean(commonSupportWithin25.map(r => r.log10_compute));
eciSpecs.push(summarizeEciSpec(
  'M3b_CommonSupport25_Interaction',
  commonSupportWithin25,
  r => [1, r.log10_compute, r.year_frac - t0, (r.log10_compute - meanLogCS) * (r.year_frac - t0)],
  ['intercept', 'log10_compute', 't_since_2023', 'log10C_x_t']
));

// M3c: Common-Support (Within 25 ECI of annual frontier) Main Effect
eciSpecs.push(summarizeEciSpec(
  'M3c_CommonSupport25_Main',
  commonSupportWithin25,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023']
));

// M4: Quadratic Compute (Test diminishing returns to dense pre-training scale)
eciSpecs.push(summarizeEciSpec(
  'M4_GPAI_Quadratic_Compute',
  eciGPAI,
  r => [1, r.log10_compute, r.year_frac - t0, (r.log10_compute - meanLogCGPAI) ** 2],
  ['intercept', 'log10_compute', 't_since_2023', 'log10C_sq']
));

// M5: Unique Training Runs Only (GPAI)
const uniqueGPAI = eciGPAI.filter(r => r.is_unique_training_run === 1);
eciSpecs.push(summarizeEciSpec(
  'M5_GPAI_Unique_Runs',
  uniqueGPAI,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023']
));

// M6: Open-Weights GPAI Only
const openGPAI = eciGPAI.filter(r => r.is_open_weights === 1);
eciSpecs.push(summarizeEciSpec(
  'M6_GPAI_Open_Weights_Only',
  openGPAI,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023']
));

// M7: Confident + Likely Compute Only (GPAI)
const highConfGPAI = eciGPAI.filter(r => r.compute_confidence === 'Confident' || r.compute_confidence === 'Likely');
eciSpecs.push(summarizeEciSpec(
  'M7_GPAI_Confident_Likely',
  highConfGPAI,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023']
));

// M8: Pre-2026 GPAI Subsample
const pre2026GPAI = eciGPAI.filter(r => r.year_frac < 2026.0);
eciSpecs.push(summarizeEciSpec(
  'M8_GPAI_Pre2026_Sample',
  pre2026GPAI,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023']
));

// M9: IPW Disclosure-Adjusted (GPAI)
eciSpecs.push(summarizeEciSpec(
  'M9_GPAI_IPW_Adjusted',
  eciGPAI,
  r => [1, r.log10_compute, r.year_frac - t0],
  ['intercept', 'log10_compute', 't_since_2023'],
  { weights: makeIPW(eciGPAI) }
));

// 3. Leave-One-Organization-Out (LOOO) Jackknife Influence Analysis
const orgCounts = {};
for (const r of eciGPAI) orgCounts[r.organization] = (orgCounts[r.organization] || 0) + 1;
const majorOrgs = Object.entries(orgCounts).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]);
const loooResults = majorOrgs.map(([org, cnt]) => {
  const sub = eciGPAI.filter(r => r.organization !== org);
  const fit = summarizeEciSpec(`Drop_${org}`, sub, r => [1, r.log10_compute, r.year_frac - t0], ['intercept', 'log10_compute', 't_since_2023']);
  return {
    dropped_org: org,
    n_dropped: cnt,
    n_remaining: sub.length,
    beta_C: fit.coeffs[1].estimate,
    beta_t: fit.coeffs[2].estimate,
    dex_per_year: fit.half_life_cr1.dex_per_year,
    halving_months: fit.half_life_cr1.halving_months,
  };
});

// 4. Manski-Style Partial Identification / MNAR Bounds for Closed-Weight Undisclosed Models
// Part A: Coverage bounds for statutory 10^25 FLOP rule across ALL 264 ECI models (2024-2026)
const mnarCoverageBounds = {};
for (const target of [130, 140]) {
  const qualAll = validAudit.filter(r => r.year_frac >= 2024.0 && r.eci >= target);
  const discPos = qualAll.filter(r => r.has_compute === 1);
  const discHit = discPos.filter(r => r.log10_compute >= 25.0).length;
  const undiscClosed = qualAll.filter(r => r.has_compute === 0 && r.is_open_weights === 0).length;
  const undiscOpen = qualAll.filter(r => r.has_compute === 0 && r.is_open_weights === 1).length;

  // Sweep fraction qClosed of undisclosed closed models exceeding 10^25 FLOPs (assuming undisclosed open match disclosed open rate)
  const openRate = discPos.filter(r => r.is_open_weights === 1).length
    ? discPos.filter(r => r.is_open_weights === 1 && r.log10_compute >= 25.0).length / discPos.filter(r => r.is_open_weights === 1).length
    : 0.25;

  const bounds = [0.0, 0.25, 0.50, 0.75, 1.0].map(qClosed => {
    const estTotalHit = discHit + qClosed * undiscClosed + openRate * undiscOpen;
    return {
      assumed_closed_gt_1e25_pct: Math.round(qClosed * 100),
      implied_population_recall: Number((estTotalHit / qualAll.length).toFixed(4)),
      implied_under_inclusion_pct: Number((100 * (1 - estTotalHit / qualAll.length)).toFixed(1)),
    };
  });

  mnarCoverageBounds[`ECI_ge_${target}`] = {
    n_total_qualifying_2024_2026: qualAll.length,
    n_disclosed: discPos.length,
    n_disclosed_gt_1e25: discHit,
    disclosed_only_recall: Number((discHit / discPos.length).toFixed(4)),
    n_undisclosed_closed: undiscClosed,
    n_undisclosed_open: undiscOpen,
    manski_worst_case_bounds: [
      Number((discHit / qualAll.length).toFixed(4)),
      Number(((discHit + undiscClosed + undiscOpen) / qualAll.length).toFixed(4)),
    ],
    scenario_sweep: bounds,
  };
}

// Part B: MNAR Structural Regression Sensitivity (assigning imputed frontier compute priors 10^25.5..10^26.5
// to undisclosed closed-weight models with ECI >= 135, growing at frontier slope 0.5 dex/yr from 2024 to 2026)
const undiscClosedFrontier = validAudit.filter(r => r.has_compute === 0 && r.is_open_weights === 0 && r.eci >= 135);
const mnarStructuralSensitivity = [25.0, 25.5, 26.0, 26.5].map(basePrior => {
  const aug = [
    ...eciGPAI,
    ...undiscClosedFrontier.map(r => ({
      ...r,
      // Plausible frontier compute prior centered at basePrior in 2025 + 0.5*(yr - 2025)
      log10_compute: basePrior + 0.5 * (r.year_frac - 2025.0),
    })),
  ];
  const fit = summarizeEciSpec(`MNAR_Prior_${basePrior}`, aug, r => [1, r.log10_compute, r.year_frac - t0], ['intercept', 'log10_compute', 't_since_2023']);
  return {
    closed_2025_compute_prior_log10: basePrior,
    n_total: aug.length,
    n_imputed_closed: undiscClosedFrontier.length,
    beta_C: fit.coeffs[1].estimate,
    beta_t: fit.coeffs[2].estimate,
    dex_per_year: fit.half_life_cr1.dex_per_year,
    halving_months: fit.half_life_cr1.halving_months,
    halving_months_ci95: fit.half_life_cr1.halving_months_ci95,
  };
});

// 5. Joint Cluster + ECI Posterior Bootstrap on GPAI Clean sample (B = 1000)
function runJointBootstrap(rows, B = 1000, sigmaC = 0.0, seed = 20261205) {
  const rng = createRNG(seed);
  const orgGroups = new Map();
  for (const r of rows) {
    if (!orgGroups.has(r.organization)) orgGroups.set(r.organization, []);
    orgGroups.get(r.organization).push(r);
  }
  const orgList = [...orgGroups.values()];
  const G = orgList.length;

  const betaCs = [], betaTs = [], dexYrs = [], hlMonths = [];
  for (let b = 0; b < B; b++) {
    const sample = [];
    for (let g = 0; g < G; g++) {
      const grp = orgList[Math.floor(rng() * G)];
      for (const r of grp) sample.push(r);
    }
    const X = [], y = [];
    for (const r of sample) {
      let eciDraw = r.eci;
      const bArr = bootModels[r.model] || bootModels[r.display_name];
      if (Array.isArray(bArr) && bArr.length > 0) {
        eciDraw = bArr[Math.floor(rng() * bArr.length)];
      } else if (Number.isFinite(r.eci_se) && r.eci_se > 0) {
        eciDraw = r.eci + randn(rng) * r.eci_se;
      }
      const cDraw = r.log10_compute + (sigmaC > 0 ? randn(rng) * sigmaC : 0);
      X.push([1, cDraw, r.year_frac - t0]);
      y.push(eciDraw);
    }
    try {
      const fit = fitLinearModel(X, y);
      const bC = fit.beta[1], bT = fit.beta[2];
      if (bC > 0.5 && bT > 0) {
        const dYr = bT / bC;
        betaCs.push(bC); betaTs.push(bT); dexYrs.push(dYr); hlMonths.push((Math.log10(2) / dYr) * 12);
      }
    } catch { /* skip singular */ }
  }
  return {
    B, valid_draws: hlMonths.length, sigma_log10C_added: sigmaC,
    beta_C: { median: Number(quantile(betaCs, 0.5).toFixed(3)), ci95: [Number(quantile(betaCs, 0.025).toFixed(3)), Number(quantile(betaCs, 0.975).toFixed(3))] },
    beta_t: { median: Number(quantile(betaTs, 0.5).toFixed(3)), ci95: [Number(quantile(betaTs, 0.025).toFixed(3)), Number(quantile(betaTs, 0.975).toFixed(3))] },
    dex_per_year: { median: Number(quantile(dexYrs, 0.5).toFixed(4)), ci95: [Number(quantile(dexYrs, 0.025).toFixed(4)), Number(quantile(dexYrs, 0.975).toFixed(4))] },
    halving_months: { median: Number(quantile(hlMonths, 0.5).toFixed(2)), ci95: [Number(quantile(hlMonths, 0.025).toFixed(2)), Number(quantile(hlMonths, 0.975).toFixed(2))] },
  };
}

const bootstrapUncertainty = {
  gpai_cluster_plus_eci_posterior: runJointBootstrap(eciGPAI, 1000, 0.0, 202611),
  gpai_with_compute_err_015dex: runJointBootstrap(eciGPAI, 1000, 0.15, 202612),
  gpai_with_compute_err_030dex: runJointBootstrap(eciGPAI, 1000, 0.30, 202613),
};

// Analytical EIV Attenuation Correction on GPAI Clean sample
const cGivenT = fitLinearModel(eciGPAI.map(r => [1, r.year_frac - t0]), eciGPAI.map(r => r.log10_compute));
const varCgivenT = cGivenT.resid.reduce((s, e) => s + e * e, 0) / (eciGPAI.length - 2);
const baseGPAI = eciSpecs.find(s => s.label === 'M1_GPAI_Clean_OLS');
const baseBetaC = baseGPAI.coeffs[1].estimate;
const baseBetaT = baseGPAI.coeffs[2].estimate;
const eivSensitivity = [0.0, 0.15, 0.25, 0.35, 0.45].map(sigU => {
  const kappa = Math.max(0.1, 1 - (sigU * sigU) / varCgivenT);
  const bC_deatt = baseBetaC / kappa;
  const gammaT = cGivenT.beta[1];
  const bT_deatt = baseBetaT - (bC_deatt - baseBetaC) * gammaT;
  const dexYr = bT_deatt / bC_deatt;
  const hlMo = dexYr > 0 ? (Math.log10(2) / dexYr) * 12 : Infinity;
  return {
    assumed_sigma_log10C: sigU,
    implied_factor_error_1sigma: Number((10 ** sigU).toFixed(2)),
    reliability_kappa: Number(kappa.toFixed(4)),
    deattenuated_beta_C: Number(bC_deatt.toFixed(3)),
    deattenuated_beta_t: Number(bT_deatt.toFixed(3)),
    deattenuated_dex_per_year: Number(dexYr.toFixed(4)),
    deattenuated_halving_months: Number.isFinite(hlMo) ? Number(hlMo.toFixed(2)) : null,
  };
});

// 6. Cross-Benchmark Validation (8 Benchmarks, 2019–2026)
const benchNames = ['MMLU', 'GSM8K', 'HellaSwag', 'Winogrande', 'ARC-Challenge', 'BBH', 'GPQA Diamond', 'MATH Level 5'];
const benchmarkModels = benchNames.map(bName => {
  const rows = benchData.filter(r => r.benchmark === bName);
  const minYr = Math.min(...rows.map(r => r.year_frac));
  const fit = fitLinearModel(
    rows.map(r => [1, r.log10_compute, r.year_frac - minYr]),
    rows.map(r => boundedLogit(r.score, r.floor, r.ceiling, 0.015)),
    { clusters: rows.map(r => r.organization), names: ['intercept', 'log10_compute', 't_years'] }
  );
  const hl = halfLifeDeltaMethod(fit.beta[1], fit.beta[2], fit.primaryCov, 1, 2);
  const unsat = rows.filter(r => r.is_saturated === 0 && r.score > r.floor + 0.03);
  let hlUnsat = null;
  if (unsat.length >= 15) {
    const fU = fitLinearModel(
      unsat.map(r => [1, r.log10_compute, r.year_frac - minYr]),
      unsat.map(r => boundedLogit(r.score, r.floor, r.ceiling, 0.015)),
      { clusters: unsat.map(r => r.organization), names: ['intercept', 'log10_compute', 't_years'] }
    );
    hlUnsat = Number(halfLifeDeltaMethod(fU.beta[1], fU.beta[2], fU.primaryCov, 1, 2).halving_months.toFixed(2));
  }
  return {
    benchmark: bName,
    n: rows.length,
    n_orgs: fit.nClusters,
    year_span: `${rows[0].date.slice(0, 4)}-${rows.at(-1).date.slice(0, 4)}`,
    r2_logit: Number(fit.r2.toFixed(4)),
    beta_C: Number(fit.beta[1].toFixed(4)),
    se_C_cr1: Number(fit.coeffs[1].se_cr1.toFixed(4)),
    p_C: Number(fit.coeffs[1].p_value.toPrecision(3)),
    beta_t: Number(fit.beta[2].toFixed(4)),
    se_t_cr1: Number(fit.coeffs[2].se_cr1.toFixed(4)),
    p_t: Number(fit.coeffs[2].p_value.toPrecision(3)),
    dex_per_year: Number(hl.dex_per_year.toFixed(4)),
    halving_months: Number(hl.halving_months.toFixed(2)),
    halving_months_ci95: hl.halving_months_ci95_delta.map(v => Number.isFinite(v) ? Number(v.toFixed(2)) : null),
    halving_months_unsaturated: hlUnsat,
  };
});

// 7. Safety / Autonomy Diagnostic (METR)
const metrAll = safetyData.filter(r => r.benchmark === 'METR Time Horizons (min)' && r.score > 0);
const metrTimeFit = fitLinearModel(metrAll.map(r => [1, r.year_frac - 2019]), metrAll.map(r => Math.log2(r.score)));
const metrComp = metrAll.filter(r => r.has_compute === 1);
const metrJointFit = fitLinearModel(metrComp.map(r => [1, r.log10_compute, r.year_frac - 2019]), metrComp.map(r => Math.log2(r.score)));

// 8. Annual Cohort Diagnostics (Both Full GPAI and Common-Support Top-25 ECI Band)
const annualCohortDiagnostics = ['2023', '2024', '2025', '2026'].map(yr => {
  const sub = eciGPAI.filter(r => r.year === yr);
  const cs = commonSupportWithin25.filter(r => r.year === yr);
  const logCs = sub.map(r => r.log10_compute);
  const ecis = sub.map(r => r.eci);
  const rP = pearsonR(logCs, ecis);
  const rhoS = spearmanRho(logCs, ecis);
  const fYr = fitLinearModel(sub.map(r => [1, r.log10_compute]), ecis);
  const csRho = cs.length >= 5 ? spearmanRho(cs.map(r => r.log10_compute), cs.map(r => r.eci)) : NaN;
  const csSlope = cs.length >= 5 ? fitLinearModel(cs.map(r => [1, r.log10_compute]), cs.map(r => r.eci)).beta[1] : NaN;

  const coverageFor = (eciTarget, logTau) => {
    const pos = sub.filter(r => r.eci >= eciTarget);
    if (!pos.length) return { n_above_cap: 0, recall: null };
    const hit = pos.filter(r => r.log10_compute >= logTau).length;
    return { n_above_cap: pos.length, n_captured: hit, recall: Number((hit / pos.length).toFixed(3)) };
  };

  return {
    year: Number(yr),
    n_disclosed_gpai: sub.length,
    n_common_support25: cs.length,
    eci_sd: Number(std(ecis).toFixed(2)),
    log10C_sd: Number(std(logCs).toFixed(2)),
    within_year_r2: Number((rP * rP).toFixed(4)),
    within_year_spearman_rho: Number(rhoS.toFixed(4)),
    within_year_slope_eci_per_dex: Number(fYr.beta[1].toFixed(2)),
    common_support_spearman_rho: Number.isFinite(csRho) ? Number(csRho.toFixed(4)) : null,
    common_support_slope_eci_per_dex: Number.isFinite(csSlope) ? Number(csSlope.toFixed(2)) : null,
    coverage_eci130_at_1e25: coverageFor(130, 25),
    coverage_eci140_at_1e25: coverageFor(140, 25),
  };
});

// 9. Min-Compute Envelopes & Macro Frontier Compute Growth
const minComputeTrajectories = {};
for (const th of [115, 130, 145]) {
  const qualifying = eciGPAI.filter(r => r.eci >= th).sort((a, b) => a.year_frac - b.year_frac);
  const envelope = [];
  let curMin = Infinity;
  for (const r of qualifying) {
    if (r.log10_compute < curMin) {
      curMin = r.log10_compute;
      envelope.push({ model: r.model, organization: r.organization, date: r.date, year_frac: r.year_frac, eci: r.eci, log10_compute: r.log10_compute });
    }
  }
  const drop = envelope.length >= 2 ? Number((envelope[0].log10_compute - envelope.at(-1).log10_compute).toFixed(3)) : null;
  const span = envelope.length >= 2 ? Number((envelope.at(-1).year_frac - envelope[0].year_frac).toFixed(3)) : null;
  minComputeTrajectories[th] = {
    n_qualifying: qualifying.length,
    first_date: qualifying[0]?.date || null,
    first_log10C: qualifying[0]?.log10_compute || null,
    latest_min_log10C: envelope.at(-1)?.log10_compute || null,
    total_drop_dex: drop,
    total_reduction_factor: drop !== null ? Number((10 ** drop).toFixed(1)) : null,
    span_years: span,
    envelope_halving_months: (drop && span) ? Number(((Math.log10(2) / (drop / span)) * 12).toFixed(2)) : null,
    envelope,
  };
}

const macroKnown = macroData.filter(r => r.has_compute === 1);
const annualFrontierCompute = [];
for (let yr = 2018; yr <= 2026; yr++) {
  const sub = macroKnown.filter(r => Number(r.year) === yr);
  const sorted = sub.map(r => r.log10_compute).sort((a, b) => b - a);
  annualFrontierCompute.push({
    year: yr,
    n_with_compute: sub.length,
    max_log10C: sorted.length ? Number(sorted[0].toFixed(2)) : null,
    n_ge_1e25: sub.filter(r => r.log10_compute >= 25).length,
    n_ge_1e26: sub.filter(r => r.log10_compute >= 26).length,
  });
}
const frontierGrowthFit = fitLinearModel(
  annualFrontierCompute.filter(r => r.max_log10C !== null).map(r => [1, r.year - 2018]),
  annualFrontierCompute.filter(r => r.max_log10C !== null).map(r => r.max_log10C)
);

const results = {
  version: '3.0',
  generated_at_utc: new Date().toISOString(),
  sample_summary: {
    eci_total_audit: validAudit.length,
    eci_with_compute_all: eciData.length,
    eci_code_specialized_excluded: eciData.length - eciGPAI.length,
    eci_gpai_clean: eciGPAI.length,
    eci_gpai_moe_count: eciGPAI.filter(r => r.is_moe === 1).length,
    eci_common_support25: commonSupportWithin25.length,
    disclosure_propensity_auc: Number(discAUC.toFixed(4)),
  },
  eci_regressions: eciSpecs,
  looo_jackknife: {
    specs: loooResults,
    halving_months_range: [Math.min(...loooResults.map(r => r.halving_months)), Math.max(...loooResults.map(r => r.halving_months))],
    dex_per_year_range: [Math.min(...loooResults.map(r => r.dex_per_year)), Math.max(...loooResults.map(r => r.dex_per_year))],
  },
  mnar_coverage_bounds: mnarCoverageBounds,
  mnar_structural_sensitivity: mnarStructuralSensitivity,
  bootstrap_uncertainty: bootstrapUncertainty,
  eiv_attenuation_sensitivity: eivSensitivity,
  cross_benchmark_models: benchmarkModels,
  safety_diagnostic_metr: {
    n_total: metrAll.length,
    n_with_compute: metrComp.length,
    doubling_time_months_all: Number((12 / metrTimeFit.beta[1]).toFixed(2)),
    r2_time_only: Number(metrTimeFit.r2.toFixed(4)),
    joint_fit_beta_C: Number(metrJointFit.beta[1].toFixed(3)),
    joint_fit_beta_t: Number(metrJointFit.beta[2].toFixed(3)),
    joint_fit_r2: Number(metrJointFit.r2.toFixed(4)),
  },
  annual_cohort_diagnostics: annualCohortDiagnostics,
  min_compute_trajectories: minComputeTrajectories,
  macro_frontier_compute: {
    annual: annualFrontierCompute,
    frontier_growth_dex_per_year: Number(frontierGrowthFit.beta[1].toFixed(3)),
    frontier_growth_factor_per_year: Number((10 ** frontierGrowthFit.beta[1]).toFixed(2)),
    r2: Number(frontierGrowthFit.r2.toFixed(4)),
  },
};

fs.writeFileSync(path.join(outDir, 'empirical_models_results.json'), JSON.stringify(results, null, 2));

console.log(`\n=== ECI Structural Model Results (Excluded ${eciData.length - eciGPAI.length} code-only models -> N_GPAI=${eciGPAI.length}, MoE=${results.sample_summary.eci_gpai_moe_count}) ===`);
for (const s of eciSpecs) {
  const bC = s.coeffs.find(c => c.name === 'log10_compute');
  const bT = s.coeffs.find(c => c.name === 't_since_2023');
  console.log(`${s.label.padEnd(34)} N=${String(s.n).padStart(3)} R2=${s.r2.toFixed(3)} | bC=${bC.estimate.toFixed(2)} (SE=${(bC.se_cr1 ?? bC.se_hc3).toFixed(2)}) | bT=${bT.estimate.toFixed(2)} (SE=${(bT.se_cr1 ?? bT.se_hc3).toFixed(2)}) | dex/yr=${s.half_life_cr1.dex_per_year.toFixed(3)} | T1/2=${s.half_life_cr1.halving_months} mo [${s.half_life_cr1.halving_months_ci95.join(', ')}]`);
}

console.log('\n=== M2_GPAI_Full_Controls Coefficients (harmonised MoE coding) ===');
for (const c of eciSpecs.find(s => s.label === 'M2_GPAI_Full_Controls').coeffs) {
  console.log(`  ${c.name.padEnd(20)}: est=${c.estimate.toFixed(3)}, SE_CR1=${c.se_cr1}, p=${c.p_value}`);
}

console.log('\n=== Interaction & Quadratic Compute Tests ===');
console.log('  M3_GPAI log10C_x_t           :', eciSpecs.find(s => s.label === 'M3_GPAI_Compute_x_Time').coeffs.find(c => c.name === 'log10C_x_t'));
console.log('  M3b_CommonSupport25 log10C_x_t:', eciSpecs.find(s => s.label === 'M3b_CommonSupport25_Interaction').coeffs.find(c => c.name === 'log10C_x_t'));
console.log('  M4_GPAI log10C_sq            :', eciSpecs.find(s => s.label === 'M4_GPAI_Quadratic_Compute').coeffs.find(c => c.name === 'log10C_sq'));

console.log('\n=== Leave-One-Organization-Out (LOOO) Jackknife ===');
console.log(`  Halving time range across all ${loooResults.length} major-org exclusions: [${results.looo_jackknife.halving_months_range.join(', ')}] months`);
for (const l of loooResults.slice(0, 6)) {
  console.log(`  Drop ${l.dropped_org.padEnd(18)} (-${String(l.n_dropped).padStart(2)}): bC=${l.beta_C.toFixed(2)}, bT=${l.beta_t.toFixed(2)}, T1/2=${l.halving_months} mo`);
}

console.log('\n=== Manski MNAR Coverage Bounds (10^25 FLOP, 2024-2026 ALL 264 ECI Models) ===');
for (const [k, v] of Object.entries(mnarCoverageBounds)) {
  console.log(`  ${k}: Total=${v.n_total_qualifying_2024_2026} (disclosed=${v.n_disclosed}, undisc_closed=${v.n_undisclosed_closed}) | Disclosed-only recall=${(100*v.disclosed_only_recall).toFixed(1)}%`);
  console.log('    Sweep q_closed >= 1e25:', v.scenario_sweep.map(s => `${s.assumed_closed_gt_1e25_pct}%->Rec=${(100*s.implied_population_recall).toFixed(1)}%`).join(' | '));
}

console.log('\n=== MNAR Structural Sensitivity (Imputing Closed Frontier Compute Priors) ===');
for (const m of mnarStructuralSensitivity) {
  console.log(`  Closed 2025 Prior=10^${m.closed_2025_compute_prior_log10.toFixed(1)} (+${m.n_imputed_closed} closed): bC=${m.beta_C.toFixed(2)}, bT=${m.beta_t.toFixed(2)}, dex/yr=${m.dex_per_year}, T1/2=${m.halving_months} mo [${m.halving_months_ci95.join(', ')}]`);
}

console.log('\n=== Annual Cohort Diagnostics (full GPAI vs common-support within 25 ECI) ===');
for (const a of annualCohortDiagnostics) {
  console.log(`  ${a.year}: N_GPAI=${a.n_disclosed_gpai} (SD_ECI=${a.eci_sd}) rho=${a.within_year_spearman_rho} slope=${a.within_year_slope_eci_per_dex} | CommonSupport25 (N=${a.n_common_support25}): rho=${a.common_support_spearman_rho} slope=${a.common_support_slope_eci_per_dex}`);
}
