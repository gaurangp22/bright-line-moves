/**
 * Core econometric, statistical, and numerical routines for reproducible empirical modeling.
 * No external dependencies; verified by tests/test_stats.mjs against analytical identities.
 */

// Seeded PRNG (Mulberry32) for 100% deterministic bootstraps & Monte Carlo simulations
export function createRNG(seed = 20261205) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randn(rng) {
  // Box-Muller transform
  let u1 = 0, u2 = 0;
  while (u1 <= 1e-12) u1 = rng();
  u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export function mean(arr) {
  if (!arr.length) return NaN;
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}

export function variance(arr, ddof = 1) {
  if (arr.length <= ddof) return NaN;
  const m = mean(arr);
  let s = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - m;
    s += d * d;
  }
  return s / (arr.length - ddof);
}

export function std(arr, ddof = 1) {
  return Math.sqrt(variance(arr, ddof));
}

export function quantile(arr, q) {
  const sorted = [...arr].filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function median(arr) {
  return quantile(arr, 0.5);
}

export function pearsonR(x, y) {
  const n = x.length;
  if (n < 2) return NaN;
  const mx = mean(x), my = mean(y);
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  return num / Math.sqrt(dx2 * dy2);
}

export function spearmanRho(x, y) {
  const rank = (arr) => {
    const idx = arr.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const r = new Array(arr.length);
    let i = 0;
    while (i < idx.length) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const avgRank = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k][1]] = avgRank;
      i = j + 1;
    }
    return r;
  };
  return pearsonR(rank(x), rank(y));
}

// Standard normal CDF (Abramowitz & Stegun 7.1.26, max err < 1.5e-7)
export function normalCDF(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1.0 / (1.0 + 0.3275911 * ax);
  const y = 1.0 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-ax * ax);
  return 0.5 * (1.0 + sign * y);
}

// Student-t two-sided p-value via regularized incomplete beta function
function logGamma(z) {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a, b, x) {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-30;
  let qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function regIncBeta(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
  return 1 - bt * betacf(b, a, 1 - x) / b;
}

export function tTwoSidedP(tStat, df) {
  if (!Number.isFinite(tStat) || df <= 0) return NaN;
  const x = df / (df + tStat * tStat);
  return regIncBeta(df / 2, 0.5, x);
}

// Matrix utilities (dense row-major arrays of arrays)
export function matTranspose(A) {
  const m = A.length, n = A[0].length;
  const T = Array.from({ length: n }, () => new Array(m));
  for (let i = 0; i < m; i++)
    for (let j = 0; j < n; j++) T[j][i] = A[i][j];
  return T;
}

export function matMul(A, B) {
  const m = A.length, k = A[0].length, n = B[0].length;
  const C = Array.from({ length: m }, () => new Array(n).fill(0));
  for (let i = 0; i < m; i++) {
    for (let t = 0; t < k; t++) {
      const ait = A[i][t];
      if (ait === 0) continue;
      for (let j = 0; j < n; j++) C[i][j] += ait * B[t][j];
    }
  }
  return C;
}

export function matVec(A, v) {
  return A.map(row => row.reduce((s, a, j) => s + a * v[j], 0));
}

// Gauss-Jordan matrix inversion with partial pivoting
export function matInv(M) {
  const n = M.length;
  const A = M.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    let maxVal = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > maxVal) {
        maxVal = Math.abs(A[r][col]);
        pivot = r;
      }
    }
    if (maxVal < 1e-14) throw new Error(`Singular matrix at column ${col}`);
    if (pivot !== col) {
      const tmp = A[col]; A[col] = A[pivot]; A[pivot] = tmp;
    }
    const diag = A[col][col];
    for (let j = 0; j < 2 * n; j++) A[col][j] /= diag;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) A[r][j] -= factor * A[col][j];
    }
  }
  return A.map(row => row.slice(n));
}

/**
 * OLS / WLS regression with Classical, HC3 heteroskedasticity-robust,
 * and CR1 cluster-robust (Liang-Zeger) covariance estimators.
 *
 * @param {number[][]} X - N x K design matrix (include leading 1 for intercept)
 * @param {number[]} y - N outcome vector
 * @param {object} opts - { weights?: number[], clusters?: string[], names?: string[] }
 */
export function fitLinearModel(X, y, opts = {}) {
  const n = X.length;
  const k = X[0].length;
  const weights = opts.weights || new Array(n).fill(1);
  const names = opts.names || Array.from({ length: k }, (_, i) => `x${i}`);
  const clusters = opts.clusters || null;

  // X' W X and X' W y
  const XtWX = Array.from({ length: k }, () => new Array(k).fill(0));
  const XtWy = new Array(k).fill(0);
  for (let i = 0; i < n; i++) {
    const w = weights[i];
    const xi = X[i];
    for (let a = 0; a < k; a++) {
      XtWy[a] += w * xi[a] * y[i];
      for (let b = a; b < k; b++) {
        XtWX[a][b] += w * xi[a] * xi[b];
      }
    }
  }
  for (let a = 0; a < k; a++)
    for (let b = 0; b < a; b++) XtWX[a][b] = XtWX[b][a];

  const bread = matInv(XtWX);
  const beta = matVec(bread, XtWy);
  const yhat = X.map(xi => xi.reduce((s, v, j) => s + v * beta[j], 0));
  const resid = y.map((yi, i) => yi - yhat[i]);

  // Weighted R^2 and RMSE
  const sumW = weights.reduce((a, b) => a + b, 0);
  const yBarW = y.reduce((s, yi, i) => s + weights[i] * yi, 0) / sumW;
  let rssW = 0, tssW = 0, rssRaw = 0;
  for (let i = 0; i < n; i++) {
    rssW += weights[i] * resid[i] * resid[i];
    tssW += weights[i] * (y[i] - yBarW) * (y[i] - yBarW);
    rssRaw += resid[i] * resid[i];
  }
  const df = n - k;
  const r2 = 1 - rssW / tssW;
  const adjR2 = 1 - (1 - r2) * (n - 1) / df;
  const sigma2 = rssW / df;
  const rmse = Math.sqrt(rssRaw / n);

  // Classical covariance
  const covOLS = bread.map(row => row.map(v => v * sigma2));

  // Leverage h_ii = w_i * x_i' (X'WX)^-1 x_i for HC3
  const meatHC3 = Array.from({ length: k }, () => new Array(k).fill(0));
  for (let i = 0; i < n; i++) {
    const xi = X[i];
    const wi = weights[i];
    const bxi = matVec(bread, xi);
    const hii = Math.min(0.99, wi * xi.reduce((s, v, j) => s + v * bxi[j], 0));
    const eAdj = resid[i] / (1 - hii);
    const scale = wi * wi * eAdj * eAdj;
    for (let a = 0; a < k; a++)
      for (let b = 0; b < k; b++) meatHC3[a][b] += scale * xi[a] * xi[b];
  }
  const covHC3 = matMul(matMul(bread, meatHC3), bread);

  // CR1 Cluster-robust covariance (if clusters supplied)
  let covCR1 = null;
  let nClusters = null;
  if (clusters) {
    const groups = new Map();
    for (let i = 0; i < n; i++) {
      const g = clusters[i] || `singleton_${i}`;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(i);
    }
    nClusters = groups.size;
    const meatCR = Array.from({ length: k }, () => new Array(k).fill(0));
    for (const idxs of groups.values()) {
      const scoreG = new Array(k).fill(0);
      for (const i of idxs) {
        const wi = weights[i];
        const ei = resid[i];
        for (let a = 0; a < k; a++) scoreG[a] += wi * X[i][a] * ei;
      }
      for (let a = 0; a < k; a++)
        for (let b = 0; b < k; b++) meatCR[a][b] += scoreG[a] * scoreG[b];
    }
    // Small-sample CR1 correction: (G / (G - 1)) * ((N - 1) / (N - K))
    const crScale = nClusters > 1 ? (nClusters / (nClusters - 1)) * ((n - 1) / df) : 1;
    covCR1 = matMul(matMul(bread, meatCR), bread).map(row => row.map(v => v * crScale));
  }

  const primaryCov = covCR1 || covHC3;
  const primaryDf = covCR1 ? Math.max(1, nClusters - 1) : df;
  const seOLS = covOLS.map((r, i) => Math.sqrt(Math.max(0, r[i])));
  const seHC3 = covHC3.map((r, i) => Math.sqrt(Math.max(0, r[i])));
  const seCR1 = covCR1 ? covCR1.map((r, i) => Math.sqrt(Math.max(0, r[i]))) : null;
  const sePrimary = primaryCov.map((r, i) => Math.sqrt(Math.max(0, r[i])));

  const coeffs = names.map((name, j) => {
    const est = beta[j];
    const se = sePrimary[j];
    const tStat = est / se;
    const pVal = tTwoSidedP(tStat, primaryDf);
    return {
      name,
      estimate: est,
      se_ols: seOLS[j],
      se_hc3: seHC3[j],
      se_cr1: seCR1 ? seCR1[j] : null,
      se_primary: se,
      t_stat: tStat,
      p_value: pVal,
    };
  });

  // Information criteria (Gaussian log-likelihood)
  const ll = -0.5 * n * (Math.log(2 * Math.PI) + Math.log(rssRaw / n) + 1);
  const aic = 2 * k - 2 * ll;
  const bic = k * Math.log(n) - 2 * ll;

  return {
    n, k, df, nClusters,
    beta, names, coeffs,
    covOLS, covHC3, covCR1, primaryCov,
    yhat, resid,
    r2, adjR2, rmse, aic, bic,
  };
}

/**
 * Huber M-estimator via Iteratively Reweighted Least Squares (IRLS), robust to outliers.
 */
export function fitHuberIRLS(X, y, opts = {}) {
  const c = opts.huberK ?? 1.345;
  const maxIter = opts.maxIter ?? 50;
  let fit = fitLinearModel(X, y, opts);
  const baseW = opts.weights || new Array(y.length).fill(1);

  for (let iter = 0; iter < maxIter; iter++) {
    const absRes = fit.resid.map(Math.abs);
    const mad = median(absRes) / 0.67448975;
    const scale = Math.max(mad, 1e-6);
    const w = fit.resid.map((r, i) => {
      const u = Math.abs(r) / scale;
      const hw = u <= c ? 1 : c / u;
      return baseW[i] * hw;
    });
    const nextFit = fitLinearModel(X, y, { ...opts, weights: w });
    const diff = Math.max(...nextFit.beta.map((b, j) => Math.abs(b - fit.beta[j])));
    fit = nextFit;
    if (diff < 1e-8) break;
  }
  return fit;
}

/**
 * Logistic regression (MLE via Newton-Raphson / IRLS with optional L2 ridge penalty for stability).
 */
export function fitLogit(X, y, opts = {}) {
  const n = X.length;
  const k = X[0].length;
  const ridge = opts.ridge ?? 1e-6;
  const maxIter = opts.maxIter ?? 50;
  let beta = new Array(k).fill(0);

  for (let iter = 0; iter < maxIter; iter++) {
    const g = new Array(k).fill(0);
    const H = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let i = 0; i < n; i++) {
      const eta = X[i].reduce((s, v, j) => s + v * beta[j], 0);
      const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, eta))));
      const w = Math.max(1e-8, p * (1 - p));
      const diff = y[i] - p;
      for (let a = 0; a < k; a++) {
        g[a] += X[i][a] * diff;
        for (let b = a; b < k; b++) H[a][b] += w * X[i][a] * X[i][b];
      }
    }
    for (let a = 0; a < k; a++) {
      if (a > 0) {
        g[a] -= ridge * beta[a];
        H[a][a] += ridge;
      }
      for (let b = 0; b < a; b++) H[a][b] = H[b][a];
    }
    const Hinv = matInv(H);
    const step = matVec(Hinv, g);
    let maxStep = 0;
    for (let j = 0; j < k; j++) {
      beta[j] += step[j];
      maxStep = Math.max(maxStep, Math.abs(step[j]));
    }
    if (maxStep < 1e-8) break;
  }

  const probs = X.map(xi => {
    const eta = xi.reduce((s, v, j) => s + v * beta[j], 0);
    return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, eta))));
  });
  return { beta, probs };
}

/**
 * ROC AUC using exact Mann-Whitney U / Wilcoxon rank statistic (handles ties cleanly).
 */
export function rocAUC(scores, labels) {
  const pos = [];
  const neg = [];
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] === 1 || labels[i] === true) pos.push(scores[i]);
    else neg.push(scores[i]);
  }
  if (pos.length === 0 || neg.length === 0) return NaN;
  let concordant = 0;
  for (const p of pos) {
    for (const q of neg) {
      if (p > q) concordant += 1;
      else if (p === q) concordant += 0.5;
    }
  }
  return concordant / (pos.length * neg.length);
}

/**
 * Delta-method variance of ratio R = beta_t / beta_C and halving time T_{1/2} = log10(2) / R.
 */
export function halfLifeDeltaMethod(betaC, betaT, covMatrix, idxC, idxT) {
  const ratio = betaT / betaC; // dex of compute saved per year
  const log10_2 = Math.log10(2);
  const hlYears = log10_2 / ratio;
  const hlMonths = hlYears * 12;

  const vC = covMatrix[idxC][idxC];
  const vT = covMatrix[idxT][idxT];
  const covCT = covMatrix[idxC][idxT];

  // Var(R) ≈ (1/bC)^2 vT + (bT/bC^2)^2 vC - 2 (bT/bC^3) covCT
  const dR_dT = 1 / betaC;
  const dR_dC = -betaT / (betaC * betaC);
  const varR = dR_dT * dR_dT * vT + dR_dC * dR_dC * vC + 2 * dR_dT * dR_dC * covCT;
  const seR = Math.sqrt(Math.max(0, varR));

  // For T_{1/2} = log10(2) / R, Fieller/asymmetric CI from R ± 1.96*seR is better behaved than symmetric Wald on 1/R
  const rLo = ratio - 1.96 * seR;
  const rHi = ratio + 1.96 * seR;
  const hlMonthsLo = rHi > 0 ? (log10_2 / rHi) * 12 : NaN;
  const hlMonthsHi = rLo > 0 ? (log10_2 / rLo) * 12 : Infinity;

  return {
    dex_per_year: ratio,
    dex_per_year_se: seR,
    dex_per_year_ci95: [rLo, rHi],
    halving_years: hlYears,
    halving_months: hlMonths,
    halving_months_ci95_delta: [hlMonthsLo, hlMonthsHi],
  };
}

/**
 * Logit transformation for bounded benchmark accuracies with floor (random chance) and ceiling.
 */
export function boundedLogit(score, floor = 0, ceiling = 1, eps = 0.01) {
  const scaled = (score - floor) / (ceiling - floor);
  const clamped = Math.max(eps, Math.min(1 - eps, scaled));
  return Math.log(clamped / (1 - clamped));
}

export function inverseBoundedLogit(eta, floor = 0, ceiling = 1) {
  const p = 1 / (1 + Math.exp(-eta));
  return floor + p * (ceiling - floor);
}
