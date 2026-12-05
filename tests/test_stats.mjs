import assert from 'node:assert/strict';
import {
  fitLinearModel, fitHuberIRLS, fitLogit, rocAUC,
  halfLifeDeltaMethod, normalCDF, tTwoSidedP, spearmanRho, createRNG, randn
} from '../src/lib/stats.mjs';

console.log('Running statistical library verification tests...');

// 1. Exact analytical OLS recovery on noiseless linear plane
{
  const X = [
    [1, 1, 0],
    [1, 2, 1],
    [1, 3, 0],
    [1, 4, 2],
    [1, 5, 1],
    [1, 6, 3],
  ];
  const trueBeta = [10.0, 2.5, -1.25];
  const y = X.map(r => r[0] * trueBeta[0] + r[1] * trueBeta[1] + r[2] * trueBeta[2]);
  const fit = fitLinearModel(X, y, { names: ['intercept', 'x1', 'x2'] });
  for (let j = 0; j < 3; j++) {
    assert.ok(Math.abs(fit.beta[j] - trueBeta[j]) < 1e-10, `OLS beta[${j}] mismatch`);
  }
  assert.ok(Math.abs(fit.r2 - 1.0) < 1e-10, 'OLS R^2 should be 1');
  console.log('  [PASS] OLS exact linear recovery');
}

// 2. Classic textbook OLS with noise + SE verification (Anscombe-like small dataset)
{
  const x = [1, 2, 3, 4, 5];
  const y = [2.1, 3.9, 6.2, 7.8, 10.1];
  const X = x.map(v => [1, v]);
  const fit = fitLinearModel(X, y);
  // Manual closed-form slope = sum((x-3)(y-6.02)) / sum((x-3)^2)
  const mx = 3, my = 6.02;
  const slope = x.reduce((s, xi, i) => s + (xi - mx) * (y[i] - my), 0) / 10;
  const intercept = my - slope * mx;
  const rss = x.reduce((s, xi, i) => s + (y[i] - (intercept + slope * xi)) ** 2, 0);
  const seSlope = Math.sqrt((rss / 3) / 10);
  assert.ok(Math.abs(fit.beta[1] - slope) < 1e-12);
  assert.ok(Math.abs(fit.beta[0] - intercept) < 1e-12);
  assert.ok(Math.abs(fit.coeffs[1].se_ols - seSlope) < 1e-12);
  assert.ok(fit.coeffs[1].se_hc3 > 0);
  console.log('  [PASS] OLS closed-form slope, intercept, and classical SE');
}

// 3. Cluster-robust SE increases when errors are perfectly correlated within clusters
{
  const rng = createRNG(42);
  const X = [], y = [], clusters = [];
  for (let g = 0; g < 20; g++) {
    const clusterShock = randn(rng) * 3.0;
    const xBase = randn(rng);
    for (let m = 0; m < 4; m++) {
      const xi = xBase + randn(rng) * 0.2;
      X.push([1, xi]);
      y.push(1.0 + 2.0 * xi + clusterShock + randn(rng) * 0.1);
      clusters.push(`org_${g}`);
    }
  }
  const fit = fitLinearModel(X, y, { clusters });
  assert.ok(fit.coeffs[1].se_cr1 > fit.coeffs[1].se_ols * 1.3, 'CR1 SE must reflect strong intra-cluster correlation');
  console.log(`  [PASS] CR1 cluster-robust SE inflation (${fit.coeffs[1].se_ols.toFixed(3)} -> ${fit.coeffs[1].se_cr1.toFixed(3)})`);
}

// 4. Huber IRLS resists severe outlier contamination
{
  const X = [], y = [];
  for (let i = 1; i <= 30; i++) {
    X.push([1, i]);
    y.push(5 + 2 * i + (i === 30 ? 500 : 0));
  }
  const ols = fitLinearModel(X, y);
  const huber = fitHuberIRLS(X, y);
  assert.ok(Math.abs(ols.beta[1] - 2) > 1.5, 'OLS should be pulled by extreme outlier');
  assert.ok(Math.abs(huber.beta[1] - 2) < 0.2, `Huber should resist outlier (got ${huber.beta[1]})`);
  console.log(`  [PASS] Huber IRLS outlier resistance (OLS slope=${ols.beta[1].toFixed(2)}, Huber=${huber.beta[1].toFixed(3)})`);
}

// 5. Logit MLE recovery & ROC AUC
{
  const rng = createRNG(123);
  const X = [], y = [], scores = [];
  for (let i = 0; i < 400; i++) {
    const x1 = randn(rng);
    const p = 1 / (1 + Math.exp(-(0.5 + 2.0 * x1)));
    X.push([1, x1]);
    y.push(rng() < p ? 1 : 0);
    scores.push(x1);
  }
  const logit = fitLogit(X, y);
  assert.ok(Math.abs(logit.beta[1] - 2.0) < 0.35, `Logit slope off: ${logit.beta[1]}`);
  const auc = rocAUC(scores, y);
  assert.ok(auc > 0.8 && auc < 0.95, `Unexpected AUC: ${auc}`);
  assert.equal(rocAUC([1, 2, 3, 4], [0, 0, 1, 1]), 1.0);
  assert.equal(rocAUC([4, 3, 2, 1], [0, 0, 1, 1]), 0.0);
  console.log(`  [PASS] Logit MLE (beta1=${logit.beta[1].toFixed(2)}) & exact ROC AUC (${auc.toFixed(3)})`);
}

// 6. Half-life delta method identity check
{
  // If beta_C = 10 ECI/dex and beta_t = 5 ECI/yr -> dex/yr = 0.5 -> halving time = log10(2)/0.5 yr = 7.2247 months
  const cov = [[0, 0, 0], [0, 0.25, 0], [0, 0, 0.25]];
  const hl = halfLifeDeltaMethod(10, 5, cov, 1, 2);
  assert.ok(Math.abs(hl.dex_per_year - 0.5) < 1e-12);
  assert.ok(Math.abs(hl.halving_months - (Math.log10(2) / 0.5) * 12) < 1e-10);
  assert.ok(hl.halving_months_ci95_delta[0] < hl.halving_months && hl.halving_months < hl.halving_months_ci95_delta[1]);
  console.log(`  [PASS] Half-life delta method (${hl.halving_months.toFixed(2)} mo, 95% CI [${hl.halving_months_ci95_delta[0].toFixed(2)}, ${hl.halving_months_ci95_delta[1].toFixed(2)}])`);
}

// 7. Distribution functions & Spearman rho
{
  assert.ok(Math.abs(normalCDF(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(normalCDF(1.95996398) - 0.975) < 1e-5);
  assert.ok(Math.abs(tTwoSidedP(2.228139, 10) - 0.05) < 1e-4);
  assert.ok(Math.abs(spearmanRho([1, 2, 3, 4], [10, 20, 30, 40]) - 1.0) < 1e-12);
  console.log('  [PASS] Normal CDF, Student-t p-values, and Spearman rho');
}

console.log('All statistical verification tests PASSED.');
