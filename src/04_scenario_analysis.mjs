import fs from 'node:fs';
import path from 'node:path';
import { createRNG, randn, mean, quantile } from './lib/stats.mjs';

const outDir = path.resolve('outputs');
fs.mkdirSync(outDir, { recursive: true });

/**
 * Forward Scenario Analysis (2027-2031) — Explicitly Distinguished from Historical Empirics.
 * Incorporates (Hybrid p_detect sweep: 0.0, 0.50, 0.85) and M3 (dual Fixed-Floor
 * and Moving-Frontier regulatory targets to prevent Year-5 prevalence saturation).
 */

const scenarios = [
  {
    id: 'S1_Ho_Pretraining_Baseline',
    label: 'S1: Historical Pre-Training Pace (Ho et al. / MMLU)',
    description: 'Algorithmic efficiency halves compute every ~8 mo (0.45 dex/yr); frontier compute grows 4x/yr; modest test-time variance.',
    lambda_mean: 0.45, lambda_sd: 0.08,
    frontier_growth_mean: 0.60, frontier_growth_sd: 0.08,
    non_pretrain_sd_dex: 0.20, beta_C: 14.0,
    models_per_year_base: 80, proliferation_rate: 1.20,
  },
  {
    id: 'S2_Controlled_ECI_Pace',
    label: 'S2: Controlled 2023-2026 ECI Pace (M2 GPAI)',
    description: 'Efficiency continues at controlled GPAI ECI pace (~4.2 mo halving, 0.85 dex/yr); frontier compute grows 5.3x/yr; moderate reasoning variance.',
    lambda_mean: 0.85, lambda_sd: 0.14,
    frontier_growth_mean: 0.72, frontier_growth_sd: 0.10,
    non_pretrain_sd_dex: 0.35, beta_C: 13.5,
    models_per_year_base: 80, proliferation_rate: 1.30,
  },
  {
    id: 'S3_Inference_Distillation_Decoupling',
    label: 'S3: Inference-Time & Distillation Decoupling',
    description: 'Heavy test-time compute (Snell et al.) + distillation decouple capability from pre-training FLOPs (1.25 dex/yr, high dispersion).',
    lambda_mean: 1.25, lambda_sd: 0.20,
    frontier_growth_mean: 0.40, frontier_growth_sd: 0.10,
    non_pretrain_sd_dex: 0.65, beta_C: 11.0,
    models_per_year_base: 90, proliferation_rate: 1.40,
  },
  {
    id: 'S4_Algorithmic_Slowdown',
    label: 'S4: Algorithmic Slowdown (Stress Test Favoring Static)',
    description: 'Post-2025 reasoning gains prove a one-off shift; algorithmic progress slows to ~18-mo halving (0.20 dex/yr); pre-training compute dominates.',
    lambda_mean: 0.20, lambda_sd: 0.06,
    frontier_growth_mean: 0.55, frontier_growth_sd: 0.08,
    non_pretrain_sd_dex: 0.15, beta_C: 15.0,
    models_per_year_base: 75, proliferation_rate: 1.15,
  },
  {
    id: 'S5_Hardware_Commoditization',
    label: 'S5: Hardware Commoditization & Proliferation Shock',
    description: '6-mo algorithmic halving (0.60 dex/yr) + rapid hardware cost declines drive a 1.75x/yr surge in model releases.',
    lambda_mean: 0.60, lambda_sd: 0.10,
    frontier_growth_mean: 0.65, frontier_growth_sd: 0.10,
    non_pretrain_sd_dex: 0.30, beta_C: 13.5,
    models_per_year_base: 100, proliferation_rate: 1.75,
  },
];

const YEARS = [1, 2, 3, 4, 5];
const M = 400;
const TAU0 = 25.0;
const SIGMA_C_OBS = 0.25;
const SIGMA_EVAL = 3.0;

const regIds = [
  'R1_Static_1e25',
  'R2_Periodic_24m',
  'R3_Indexed_Fixed045',
  'R4_Capability_Eval',
  'R5a_Hybrid_p0',
  'R5b_Hybrid_p50',
  'R5c_Hybrid_p85',
];

function simulateScenario(sc, seed, objective = 'fixed') {
  const rng = createRNG(seed);
  const isoComputeByYear = YEARS.map(() => []);
  const regMetrics = Object.fromEntries(regIds.map(id => [id, {
    recalls: [], fprs: [], loss3: [], f1s: [], screened_yr5: [],
    byYearRecall: YEARS.map(() => []),
    byYearFPR: YEARS.map(() => []),
  }]));

  for (let m = 0; m < M; m++) {
    const lam = Math.max(0.05, sc.lambda_mean + randn(rng) * sc.lambda_sd);
    const gC = Math.max(0.10, sc.frontier_growth_mean + randn(rng) * sc.frontier_growth_sd);
    const estLamNoisy = Math.max(0.10, lam + randn(rng) * 0.12);
    const totals = Object.fromEntries(regIds.map(id => [id, { tp: 0, fp: 0, tn: 0, fn: 0 }]));

    for (let yi = 0; yi < YEARS.length; yi++) {
      const dt = YEARS[yi];
      isoComputeByYear[yi].push(TAU0 - lam * dt);

      const nModels = Math.min(400, Math.round(sc.models_per_year_base * (sc.proliferation_rate ** (dt - 1))));
      const meanC = 23.6 + 0.65 * gC * dt;
      const sdC = 1.05;

      // For 'fixed': target effective compute = 25.0 (fixed mid-2026 hazard floor).
      // For 'frontier': target effective compute tracks top ~25% of contemporary effective compute (meanC + lam*dt + 0.67*sdTotal),
      // preventing Year-5 prevalence saturation.
      const sdEffTotal = Math.sqrt(sdC * sdC + sc.non_pretrain_sd_dex * sc.non_pretrain_sd_dex);
      const targetEffC = objective === 'fixed'
        ? TAU0
        : (meanC + lam * dt + 0.67 * sdEffTotal);

      // Corresponding expected raw compute threshold for target
      const idealRawC = targetEffC - lam * dt;
      const lastReviewDt = Math.floor(dt / 2) * 2;
      const tauR1 = TAU0;
      const tauR2 = objective === 'fixed'
        ? (lastReviewDt === 0 ? TAU0 : Math.max(22.0, TAU0 - estLamNoisy * Math.max(0, lastReviewDt - 0.5)))
        : (lastReviewDt === 0 ? TAU0 : (23.6 + 0.65 * gC * Math.max(0, lastReviewDt - 0.5) + 0.67 * sdEffTotal));
      const tauR3 = Math.max(22.0, TAU0 - 0.45 * dt);
      const tauR5Screen = objective === 'fixed'
        ? Math.max(22.0, TAU0 - estLamNoisy * Math.max(0, dt - 0.5) - 0.45)
        : (idealRawC - 0.45);

      const yrCount = Object.fromEntries(regIds.map(id => [id, { tp: 0, fp: 0, tn: 0, fn: 0, screened: 0 }]));

      for (let i = 0; i < nModels; i++) {
        const cTrue = meanC + randn(rng) * sdC;
        const cObs = cTrue + randn(rng) * SIGMA_C_OBS;
        const effC = cTrue + lam * dt + randn(rng) * sc.non_pretrain_sd_dex;
        const yRelTrue = sc.beta_C * (effC - targetEffC);
        const yRelObs = yRelTrue + randn(rng) * SIGMA_EVAL;
        const isPos = yRelTrue >= 0;
        const uDet = rng();

        const evalHyb = (pDet) => {
          const scr = cObs >= tauR5Screen;
          let fl = false;
          if (scr) fl = yRelObs >= -2.0;
          else if (pDet > 0 && yRelObs >= 3.0 && uDet < pDet) fl = true;
          return { flag: fl, screen: scr };
        };

        const preds = {
          R1_Static_1e25: { flag: cObs >= tauR1, screen: cObs >= tauR1 },
          R2_Periodic_24m: { flag: cObs >= tauR2, screen: cObs >= tauR2 },
          R3_Indexed_Fixed045: { flag: cObs >= tauR3, screen: cObs >= tauR3 },
          R4_Capability_Eval: { flag: yRelObs >= 0, screen: true },
          R5a_Hybrid_p0: evalHyb(0.0),
          R5b_Hybrid_p50: evalHyb(0.50),
          R5c_Hybrid_p85: evalHyb(0.85),
        };

        for (const id of regIds) {
          const p = preds[id];
          if (p.screen) yrCount[id].screened++;
          if (isPos && p.flag) { yrCount[id].tp++; totals[id].tp++; }
          else if (!isPos && p.flag) { yrCount[id].fp++; totals[id].fp++; }
          else if (!isPos && !p.flag) { yrCount[id].tn++; totals[id].tn++; }
          else { yrCount[id].fn++; totals[id].fn++; }
        }
      }

      for (const id of regIds) {
        const c = yrCount[id];
        regMetrics[id].byYearRecall[yi].push(c.tp + c.fn > 0 ? c.tp / (c.tp + c.fn) : 1);
        regMetrics[id].byYearFPR[yi].push(c.fp + c.tn > 0 ? c.fp / (c.fp + c.tn) : 0);
        if (yi === YEARS.length - 1) regMetrics[id].screened_yr5.push(c.screened);
      }
    }

    for (const id of regIds) {
      const t = totals[id];
      const nTot = t.tp + t.fp + t.tn + t.fn;
      const rec = t.tp + t.fn > 0 ? t.tp / (t.tp + t.fn) : 1;
      const fpr = t.fp + t.tn > 0 ? t.fp / (t.fp + t.tn) : 0;
      const prec = t.tp + t.fp > 0 ? t.tp / (t.tp + t.fp) : 0;
      regMetrics[id].recalls.push(rec);
      regMetrics[id].fprs.push(fpr);
      regMetrics[id].f1s.push(prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0);
      regMetrics[id].loss3.push((3 * t.fn + t.fp) / nTot);
    }
  }

  return {
    id: sc.id, label: sc.label, description: sc.description, objective,
    parameters: {
      lambda_dex_yr: [sc.lambda_mean, sc.lambda_sd],
      implied_halving_months: Number(((Math.log10(2) / sc.lambda_mean) * 12).toFixed(1)),
      frontier_growth_dex_yr: sc.frontier_growth_mean,
      non_pretrain_sd_dex: sc.non_pretrain_sd_dex,
    },
    iso_compute_trajectory: YEARS.map((dt, i) => ({
      horizon_years: dt,
      calendar_year: 2026.5 + dt,
      median_log10C: Number(quantile(isoComputeByYear[i], 0.5).toFixed(2)),
      p10_log10C: Number(quantile(isoComputeByYear[i], 0.1).toFixed(2)),
      p90_log10C: Number(quantile(isoComputeByYear[i], 0.9).toFixed(2)),
    })),
    regimes: Object.fromEntries(regIds.map(id => {
      const rm = regMetrics[id];
      return [id, {
        recall_mean: Number(mean(rm.recalls).toFixed(4)),
        recall_p10_p90: [Number(quantile(rm.recalls, 0.1).toFixed(4)), Number(quantile(rm.recalls, 0.9).toFixed(4))],
        fpr_mean: Number(mean(rm.fprs).toFixed(4)),
        f1_mean: Number(mean(rm.f1s).toFixed(4)),
        loss_alpha3_mean: Number(mean(rm.loss3).toFixed(4)),
        yr5_recall_mean: Number(mean(rm.byYearRecall[4]).toFixed(4)),
        yr5_fpr_mean: Number(mean(rm.byYearFPR[4]).toFixed(4)),
        yr5_screened_models_mean: Number(mean(rm.screened_yr5).toFixed(1)),
      }];
    })),
  };
}

function buildRegret(scenarioList) {
  return regIds.map(id => {
    const regrets = scenarioList.map(sc => {
      const best = Math.min(...regIds.map(r => sc.regimes[r].loss_alpha3_mean));
      return { scenario: sc.id, loss3: sc.regimes[id].loss_alpha3_mean, regret: Number((sc.regimes[id].loss_alpha3_mean - best).toFixed(4)) };
    });
    return {
      regime: id,
      mean_loss3: Number(mean(regrets.map(x => x.loss3)).toFixed(4)),
      max_loss3: Number(Math.max(...regrets.map(x => x.loss3)).toFixed(4)),
      max_regret_loss3: Number(Math.max(...regrets.map(x => x.regret)).toFixed(4)),
      by_scenario: regrets,
    };
  });
}

const fixedScenarios = scenarios.map((sc, i) => simulateScenario(sc, 2026500 + i * 101, 'fixed'));
const frontierScenarios = scenarios.map((sc, i) => simulateScenario(sc, 2026900 + i * 101, 'frontier'));

const fullOut = {
  version: '3.0',
  generated_at_utc: new Date().toISOString(),
  note: 'Forward Monte Carlo projections (2027-2031) strictly separated from observed 2019-2026 empirical data. Includes both Fixed Hazard Floor and Moving Top-25% Frontier targets.',
  mc_draws_per_scenario: M,
  scenarios: fixedScenarios,
  minimax_regret_loss3: buildRegret(fixedScenarios),
  frontier_scenarios: frontierScenarios,
  frontier_minimax_regret_loss3: buildRegret(frontierScenarios),
};

fs.writeFileSync(path.join(outDir, 'scenario_analysis_results.json'), JSON.stringify(fullOut, null, 2));

console.log('\n=== Minimax regret: FIXED HAZARD FLOOR (2027-2031, Loss alpha=3) ===');
for (const r of fullOut.minimax_regret_loss3) {
  console.log(`  ${r.regime.padEnd(22)}: MeanLoss3=${r.mean_loss3.toFixed(4)} | MaxLoss3=${r.max_loss3.toFixed(4)} | MaxRegret=${r.max_regret_loss3.toFixed(4)}`);
}

console.log('\n=== Minimax regret: MOVING TOP-25% FRONTIER TARGET (2027-2031, Loss alpha=3) ===');
for (const r of fullOut.frontier_minimax_regret_loss3) {
  console.log(`  ${r.regime.padEnd(22)}: MeanLoss3=${r.mean_loss3.toFixed(4)} | MaxLoss3=${r.max_loss3.toFixed(4)} | MaxRegret=${r.max_regret_loss3.toFixed(4)}`);
}
