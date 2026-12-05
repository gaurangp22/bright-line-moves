import fs from 'node:fs';
import path from 'node:path';
import { readCSV, writeCSV } from './lib/csv.mjs';

const outDir = path.resolve('data/processed');
fs.mkdirSync(outDir, { recursive: true });

function parseDateToYearFrac(dateStr) {
  if (!dateStr) return NaN;
  const m = String(dateStr).trim().match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/);
  if (!m) return NaN;
  const y = Number(m[1]);
  const mo = m[2] ? Number(m[2]) : 6;
  const d = m[3] ? Number(m[3]) : 15;
  const dt = Date.UTC(y, mo - 1, d);
  const start = Date.UTC(y, 0, 1);
  const end = Date.UTC(y + 1, 0, 1);
  return y + (dt - start) / (end - start);
}

const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function inferModelFamily(name, org) {
  const s = (name || '').toLowerCase();
  const familyPatterns = [
    ['gpt-6', /gpt-?6/], ['gpt-5', /gpt-?5/], ['gpt-4', /gpt-?4/], ['gpt-3', /gpt-?3/],
    ['o-series', /\bo[134](?:-|\b)/],
    ['claude-5', /claude.*5/], ['claude-4', /claude.*4/], ['claude-3', /claude.*3/], ['claude-2', /claude.*2/],
    ['gemini-4', /gemini.*4/], ['gemini-3', /gemini.*3/], ['gemini-2', /gemini.*2/], ['gemini-1', /gemini.*1/],
    ['gemma', /gemma/], ['palm', /palm/],
    ['llama-4', /llama-?4/], ['llama-3', /llama-?3/], ['llama-2', /llama-?2/], ['llama-1', /llama(?:\s|$|-1)/],
    ['qwen-3', /qwen-?3/], ['qwen-2.5', /qwen-?2\.5/], ['qwen-2', /qwen-?2(?:\b|-)/], ['qwen-1', /qwen(?:\s|-1|1\.5)/], ['qwq', /qwq/],
    ['deepseek-r1', /deepseek-?r1/], ['deepseek-v3', /deepseek-?v3/], ['deepseek-v2', /deepseek-?v2/], ['deepseek-llm', /deepseek/],
    ['mistral', /mistral|mixtral|pixtral|codestral/],
    ['grok', /grok/], ['kimi', /kimi/], ['glm', /glm/], ['phi', /\bphi-?\d/],
    ['falcon', /falcon/], ['command', /command/], ['yi', /\byi-/], ['olmo', /olmo/], ['nemotron', /nemotron/],
    ['nova', /nova/], ['granite', /granite/], ['internlm', /internlm/], ['minimax', /minimax/], ['ernie', /ernie/],
  ];
  for (const [label, re] of familyPatterns) {
    if (re.test(s)) return label;
  }
  return `${(org || 'other').toLowerCase().slice(0, 16)}_other`;
}

function isReasoningProxy(name) {
  const s = (name || '').toLowerCase();
  return /\b(o1|o3|o4|r1|qwq|thinking|reasoner|reasoning|deepseek-r1|k1\.5|kimi k2 thinking|magistral|flash thinking)\b/.test(s) ? 1 : 0;
}

/**
 * Transparently identifies non-GPAI code-specialized models (e.g., StarCoder, DeepSeek Coder,
 * Qwen-Coder, Codestral, CodeLlama) so primary GPAI regressions are not contaminated by
 * domain-narrow coding models scored on general ECI benchmarks.
 */
function isCodeSpecialized(name, domain = '') {
  const s = (name || '').toLowerCase();
  return /\b(starcoder|codellama|code\s?llama|deepseek[- ]coder|qwen.*coder|codestral|wizardcoder|codegen|codex)\b/.test(s) ? 1 : 0;
}

/**
 * Harmonised MoE indicator combining Epoch AI active/total parameter ratios with unambiguous
 * documented MoE architecture naming/family rules for metadata-linked variants.
 */
function inferIsMoE(name, params, activeParams) {
  if (params > 0 && activeParams > 0 && activeParams < params * 0.95) return 1;
  const s = (name || '').toLowerCase();
  if (/\b(moe|mixtral|8x7b|8x22b|a3b|a22b|a17b|a2b|a14b|deepseek-v2|deepseek-v3|deepseek-r1|kimi k2|llama 4 (scout|maverick)|gpt-oss|glm-4\.5|glm-4\.6|glm-4\.7|glm-5|qwen3-next|qwen3-coder-480b)\b/.test(s)) {
    return 1;
  }
  return 0;
}

// 1. Load raw Epoch AI tables
const allModels = readCSV('data/raw/ai_models_bundle/all_ai_models.csv').records;
const frontierModels = readCSV('data/raw/ai_models_bundle/frontier_ai_models.csv').records;
const modelMeta = readCSV('data/raw/benchmarks/model_metadata.csv').records;
const eciRaw = readCSV('data/raw/benchmarks/epoch_capabilities_index/eci_scores.csv').records;
const eciBoot = JSON.parse(fs.readFileSync('data/raw/benchmarks/epoch_capabilities_index/eci_bootstraps.json', 'utf8'));

const ciLevel = eciBoot.ci_level ?? 0.90;
// z-multiplier for ECI credible interval width -> approximate posterior SD
const zCI = Math.abs(ciLevel - 0.90) < 0.01 ? 1.6448536 : 1.959964;

// Build deterministic lookup indices
const allExact = new Map();
const allNorm = new Map();
for (const m of allModels) {
  const kEx = (m.Model || '').trim().toLowerCase();
  const kNo = norm(m.Model);
  const c = parseFloat(m['Training compute (FLOP)']);
  if (kEx && (!allExact.has(kEx) || (c > 0 && !(parseFloat(allExact.get(kEx)['Training compute (FLOP)']) > 0)))) {
    allExact.set(kEx, m);
  }
  if (kNo && (!allNorm.has(kNo) || (c > 0 && !(parseFloat(allNorm.get(kNo)['Training compute (FLOP)']) > 0)))) {
    allNorm.set(kNo, m);
  }
}

const frontierExact = new Map();
for (const m of frontierModels) {
  const k = (m.Model || '').trim().toLowerCase();
  if (k) frontierExact.set(k, m);
}

const metaByVer = new Map();
const metaByGroup = new Map();
for (const m of modelMeta) {
  const mv = (m.model_version || '').trim().toLowerCase();
  if (mv) metaByVer.set(mv, m);
  const c = parseFloat(m.training_compute_flop);
  if (c > 0) {
    const mg = norm(m.model_group);
    const md = norm(m.display_name);
    if (mg && !metaByGroup.has(mg)) metaByGroup.set(mg, m);
    if (md && !metaByGroup.has(md)) metaByGroup.set(md, m);
  }
}

// 2. Harmonise ECI full audit table + matched compute table
const eciAudit = [];
const linkageStats = { exact_all: 0, exact_frontier: 0, norm_all: 0, meta_version: 0, meta_group: 0, unmatched: 0 };

for (const e of eciRaw) {
  const kEx = (e.Model || '').trim().toLowerCase();
  const kDisp = (e['Display name'] || '').trim().toLowerCase();
  const kNo = norm(e.Model);
  const kDispNo = norm(e['Display name']);

  let mAll = allExact.get(kEx) || allExact.get(kDisp) || allNorm.get(kNo) || allNorm.get(kDispNo) || null;
  let mFront = frontierExact.get(kEx) || frontierExact.get(kDisp) || null;

  let compute = NaN;
  let linkageSource = 'unmatched';

  if (allExact.get(kEx) && parseFloat(allExact.get(kEx)['Training compute (FLOP)']) > 0) {
    mAll = allExact.get(kEx);
    compute = parseFloat(mAll['Training compute (FLOP)']);
    linkageSource = 'exact_all_models';
    linkageStats.exact_all++;
  } else if (mFront && parseFloat(mFront['Training compute (FLOP)']) > 0) {
    compute = parseFloat(mFront['Training compute (FLOP)']);
    linkageSource = 'exact_frontier_models';
    linkageStats.exact_frontier++;
  } else if (mAll && parseFloat(mAll['Training compute (FLOP)']) > 0) {
    compute = parseFloat(mAll['Training compute (FLOP)']);
    linkageSource = 'normalized_all_models';
    linkageStats.norm_all++;
  } else {
    const versions = (e.model_versions || '').split(/[,;|]/).map(s => s.trim().toLowerCase()).filter(Boolean);
    for (const v of versions) {
      const mm = metaByVer.get(v);
      if (mm && parseFloat(mm.training_compute_flop) > 0) {
        compute = parseFloat(mm.training_compute_flop);
        linkageSource = 'model_metadata_version';
        linkageStats.meta_version++;
        break;
      }
    }
    if (!(compute > 0)) {
      const mg = metaByGroup.get(kNo) || metaByGroup.get(kDispNo);
      if (mg && parseFloat(mg.training_compute_flop) > 0) {
        compute = parseFloat(mg.training_compute_flop);
        linkageSource = 'model_metadata_group';
        linkageStats.meta_group++;
      }
    }
  }
  if (!(compute > 0)) linkageStats.unmatched++;

  const eciScore = parseFloat(e.eci);
  const eciLo = parseFloat(e.eci_ci_low);
  const eciHi = parseFloat(e.eci_ci_high);
  const eciSE = (Number.isFinite(eciLo) && Number.isFinite(eciHi)) ? (eciHi - eciLo) / (2 * zCI) : NaN;
  const yearFrac = parseDateToYearFrac(e.date);
  const isOpen = (e['Accessibility group'] || '').toLowerCase().includes('open') ? 1 : 0;

  const params = mAll ? parseFloat(mAll.Parameters) : NaN;
  const activeParams = mAll ? parseFloat(mAll['Active parameters']) : NaN;
  const isMoE = inferIsMoE(e.Model, params, activeParams);
  const isCodeOnly = isCodeSpecialized(e.Model, mAll?.Domain || '');
  const computeLo = mAll ? parseFloat(mAll['Training compute lower bound']) : NaN;
  const computeHi = mAll ? parseFloat(mAll['Training compute upper bound']) : NaN;
  const postCompute = mAll ? parseFloat(mAll['Post-training compute (FLOP)']) : NaN;
  const conf = mAll?.Confidence || (linkageSource.startsWith('model_metadata') ? 'Metadata' : '');
  const org = e.Organization || mAll?.Organization || 'Unknown';

  eciAudit.push({
    model: e.Model,
    display_name: e['Display name'] || e.Model,
    organization: org,
    country: e['Country (of organization)'] || mAll?.['Country (of organization)'] || '',
    date: e.date,
    year: e.date ? e.date.slice(0, 4) : '',
    year_frac: Number.isFinite(yearFrac) ? Number(yearFrac.toFixed(4)) : '',
    eci: Number.isFinite(eciScore) ? eciScore : '',
    eci_ci_low: Number.isFinite(eciLo) ? eciLo : '',
    eci_ci_high: Number.isFinite(eciHi) ? eciHi : '',
    eci_se: Number.isFinite(eciSE) ? Number(eciSE.toFixed(4)) : '',
    accessibility_group: e['Accessibility group'] || '',
    is_open_weights: isOpen,
    has_compute: compute > 0 ? 1 : 0,
    compute_flop: compute > 0 ? compute : '',
    log10_compute: compute > 0 ? Number(Math.log10(compute).toFixed(4)) : '',
    log10_compute_lo: computeLo > 0 ? Number(Math.log10(computeLo).toFixed(4)) : '',
    log10_compute_hi: computeHi > 0 ? Number(Math.log10(computeHi).toFixed(4)) : '',
    compute_confidence: conf,
    compute_estimation_method: mAll?.['Training compute estimation method'] || '',
    parameters: params > 0 ? params : '',
    active_parameters: activeParams > 0 ? activeParams : '',
    is_moe: isMoE,
    is_code_specialized: isCodeOnly,
    is_reasoning_proxy: isReasoningProxy(e.Model),
    post_training_flop: postCompute > 0 ? postCompute : '',
    base_model: mAll?.['Base model'] || '',
    model_family: inferModelFamily(e.Model, org),
    linkage_source: linkageSource,
  });
}

// Sort chronologically
eciAudit.sort((a, b) => String(a.date).localeCompare(String(b.date)));

// Flag unique pretraining runs among models with compute (same org + identical log10_compute within 0.01 dex -> keep highest ECI as primary run representative)
const eciWithCompute = eciAudit.filter(r => r.has_compute === 1 && r.year_frac !== '' && r.eci !== '');
const runGroups = new Map();
for (const r of eciWithCompute) {
  const key = `${r.organization.toLowerCase()}|${Number(r.log10_compute).toFixed(2)}`;
  if (!runGroups.has(key)) runGroups.set(key, []);
  runGroups.get(key).push(r);
}
for (const group of runGroups.values()) {
  // Keep earliest or highest-ECI? Keep earliest release for base capability, and also tag max_eci_in_run
  group.sort((a, b) => a.year_frac - b.year_frac || b.eci - a.eci);
  group.forEach((r, idx) => {
    r.is_unique_training_run = idx === 0 ? 1 : 0;
    r.shared_compute_cluster_size = group.length;
  });
}
for (const r of eciAudit) {
  if (r.is_unique_training_run === undefined) {
    r.is_unique_training_run = '';
    r.shared_compute_cluster_size = '';
  }
}

const eciCols = [
  'model', 'display_name', 'organization', 'country', 'date', 'year', 'year_frac',
  'eci', 'eci_ci_low', 'eci_ci_high', 'eci_se', 'accessibility_group', 'is_open_weights',
  'has_compute', 'compute_flop', 'log10_compute', 'log10_compute_lo', 'log10_compute_hi',
  'compute_confidence', 'compute_estimation_method', 'parameters', 'active_parameters',
  'is_moe', 'is_code_specialized', 'is_reasoning_proxy', 'post_training_flop', 'base_model', 'model_family',
  'linkage_source', 'is_unique_training_run', 'shared_compute_cluster_size',
];
writeCSV(path.join(outDir, 'eci_all_disclosure_audit.csv'), eciCols, eciAudit);
writeCSV(path.join(outDir, 'eci_harmonised.csv'), eciCols, eciWithCompute);

// 3. Harmonise 8 individual benchmarks spanning 2019–2026
const benchmarkSpecs = [
  { id: 'MMLU', file: 'data/raw/benchmarks/mmlu_external.csv', scoreCol: 'EM', floor: 0.25, ceiling: 0.95 },
  { id: 'GSM8K', file: 'data/raw/benchmarks/gsm8k_external.csv', scoreCol: 'EM', floor: 0.00, ceiling: 0.98 },
  { id: 'HellaSwag', file: 'data/raw/benchmarks/hella_swag_external.csv', scoreCol: 'Overall accuracy', floor: 0.25, ceiling: 0.98 },
  { id: 'Winogrande', file: 'data/raw/benchmarks/wino_grande_external.csv', scoreCol: 'Accuracy', floor: 0.50, ceiling: 0.95 },
  { id: 'ARC-Challenge', file: 'data/raw/benchmarks/arc_ai2_external.csv', scoreCol: 'Challenge score', floor: 0.25, ceiling: 0.98 },
  { id: 'BBH', file: 'data/raw/benchmarks/bbh_external.csv', scoreCol: 'Average', floor: 0.25, ceiling: 0.98 },
  { id: 'GPQA Diamond', file: 'data/raw/benchmarks/gpqa_diamond.csv', scoreCol: 'Best score (across scorers)', floor: 0.25, ceiling: 0.97 },
  { id: 'MATH Level 5', file: 'data/raw/benchmarks/math_level_5.csv', scoreCol: 'Best score (across scorers)', floor: 0.00, ceiling: 0.99 },
];

const benchHarmonised = [];
const benchAuditSummary = {};

for (const spec of benchmarkSpecs) {
  const rows = readCSV(spec.file).records;
  const dedupMap = new Map();
  let nRaw = rows.length, nScored = 0, nMatched = 0, nDuplicatesCollapsed = 0;

  for (const r of rows) {
    const score = parseFloat(r[spec.scoreCol]);
    if (!Number.isFinite(score)) continue;
    nScored++;

    const mvKey = (r['Model version'] || '').trim().toLowerCase();
    const mv = metaByVer.get(mvKey);
    const rawName = r.Name || mv?.display_name || r['Model version'] || '';
    const mAll = allExact.get(rawName.trim().toLowerCase()) || allNorm.get(norm(rawName)) || (mv ? (allExact.get((mv.model_group || '').toLowerCase()) || allNorm.get(norm(mv.model_group))) : null);

    let compute = parseFloat(r['Training compute (FLOP)']);
    let date = r['Release date'] || '';
    let org = r.Organization || '';
    if (!(compute > 0) && mv) compute = parseFloat(mv.training_compute_flop);
    if (!date && mv) date = mv.date || '';
    if (!org && mv) org = mv.organization || '';
    if (!(compute > 0) && mAll) compute = parseFloat(mAll['Training compute (FLOP)']);
    if (!date && mAll) date = mAll['Publication date'] || '';
    if (!org && mAll) org = mAll.Organization || '';

    const yearFrac = parseDateToYearFrac(date);
    if (!(compute > 0) || !Number.isFinite(yearFrac)) continue;
    nMatched++;

    // Deduplicate identical model versions/names within same benchmark: retain highest score (standard frontier evaluation convention)
    const canonKey = norm(mv?.model_group || rawName);
    const isOpen = (mv?.accessibility || mAll?.['Open model weights?'] || '').toLowerCase().includes('open') ||
                   (mAll?.['Open model weights?'] || '').toLowerCase() === 'yes' ? 1 : 0;
    const params = mAll ? parseFloat(mAll.Parameters) : NaN;
    const activeParams = mAll ? parseFloat(mAll['Active parameters']) : NaN;
    const isMoE = (params > 0 && activeParams > 0 && activeParams < params * 0.95) ? 1 : 0;
    const isSaturated = score >= spec.ceiling - 0.03 ? 1 : 0;
    const isNearFloor = score <= spec.floor + 0.03 ? 1 : 0;

    const rec = {
      benchmark: spec.id,
      model: mv?.model_group || rawName,
      model_version: r['Model version'] || rawName,
      organization: org || 'Unknown',
      date,
      year: date.slice(0, 4),
      year_frac: Number(yearFrac.toFixed(4)),
      score: Number(score.toFixed(5)),
      floor: spec.floor,
      ceiling: spec.ceiling,
      is_saturated: isSaturated,
      is_near_floor: isNearFloor,
      compute_flop: compute,
      log10_compute: Number(Math.log10(compute).toFixed(4)),
      is_open_weights: isOpen,
      is_moe: isMoE,
      is_reasoning_proxy: isReasoningProxy(rawName || r['Model version']),
      model_family: inferModelFamily(mv?.model_group || rawName, org),
    };

    if (dedupMap.has(canonKey)) {
      nDuplicatesCollapsed++;
      if (rec.score > dedupMap.get(canonKey).score) dedupMap.set(canonKey, rec);
    } else {
      dedupMap.set(canonKey, rec);
    }
  }

  const finalRows = [...dedupMap.values()].sort((a, b) => a.year_frac - b.year_frac);
  benchHarmonised.push(...finalRows);
  benchAuditSummary[spec.id] = {
    raw_rows: nRaw,
    scored_rows: nScored,
    matched_with_compute_date: nMatched,
    duplicates_collapsed: nDuplicatesCollapsed,
    final_unique_models: finalRows.length,
    date_min: finalRows[0]?.date || null,
    date_max: finalRows.at(-1)?.date || null,
    pct_saturated: finalRows.length ? Number((100 * finalRows.filter(r => r.is_saturated).length / finalRows.length).toFixed(1)) : 0,
  };
}

const benchCols = [
  'benchmark', 'model', 'model_version', 'organization', 'date', 'year', 'year_frac',
  'score', 'floor', 'ceiling', 'is_saturated', 'is_near_floor', 'compute_flop',
  'log10_compute', 'is_open_weights', 'is_moe', 'is_reasoning_proxy', 'model_family',
];
writeCSV(path.join(outDir, 'benchmarks_harmonised.csv'), benchCols, benchHarmonised);

// 4. Safety / Autonomy Diagnostic Benchmarks (METR Time Horizons, FrontierMath, Cybench, SWE-bench Verified)
const safetySpecs = [
  { id: 'METR Time Horizons (min)', file: 'data/raw/benchmarks/metr_time_horizons_external.csv', scoreCol: 'Time horizon' },
  { id: 'FrontierMath', file: 'data/raw/benchmarks/frontiermath.csv', scoreCol: 'Best score (across scorers)' },
  { id: 'Cybench (Unguided)', file: 'data/raw/benchmarks/cybench_external.csv', scoreCol: 'Unguided % Solved' },
  { id: 'SWE-bench Verified', file: 'data/raw/benchmarks/swe_bench_verified.csv', scoreCol: 'Best score (across scorers)' },
];
const safetyRows = [];
for (const spec of safetySpecs) {
  const rows = readCSV(spec.file).records;
  for (const r of rows) {
    const score = parseFloat(r[spec.scoreCol]);
    if (!Number.isFinite(score)) continue;
    const mv = metaByVer.get((r['Model version'] || '').trim().toLowerCase());
    const date = r['Release date'] || mv?.date || '';
    const yearFrac = parseDateToYearFrac(date);
    if (!Number.isFinite(yearFrac)) continue;
    let compute = parseFloat(r['Training compute (FLOP)']);
    if (!(compute > 0) && mv) compute = parseFloat(mv.training_compute_flop);
    safetyRows.push({
      benchmark: spec.id,
      model_version: r['Model version'] || '',
      organization: r.Organization || mv?.organization || 'Unknown',
      date,
      year_frac: Number(yearFrac.toFixed(4)),
      score: Number(score.toFixed(5)),
      has_compute: compute > 0 ? 1 : 0,
      log10_compute: compute > 0 ? Number(Math.log10(compute).toFixed(4)) : '',
    });
  }
}
writeCSV(
  path.join(outDir, 'frontier_safety_benchmarks.csv'),
  ['benchmark', 'model_version', 'organization', 'date', 'year_frac', 'score', 'has_compute', 'log10_compute'],
  safetyRows
);

// 5. Macro Language/Multimodal Compute Catalog (2018-2026) from all_ai_models.csv
const macroCatalog = [];
for (const m of allModels) {
  const dom = (m.Domain || '').toLowerCase();
  if (!dom.includes('language') && !dom.includes('multimodal')) continue;
  const yf = parseDateToYearFrac(m['Publication date']);
  if (!Number.isFinite(yf) || yf < 2018) continue;
  const c = parseFloat(m['Training compute (FLOP)']);
  macroCatalog.push({
    model: m.Model,
    organization: m.Organization || 'Unknown',
    date: m['Publication date'],
    year: m['Publication date'].slice(0, 4),
    year_frac: Number(yf.toFixed(4)),
    has_compute: c > 0 ? 1 : 0,
    log10_compute: c > 0 ? Number(Math.log10(c).toFixed(4)) : '',
    confidence: m.Confidence || '',
    open_weights: m['Open model weights?'] || '',
    frontier_model: m['Frontier model'] || '',
    gt_1e23: c >= 1e23 ? 1 : 0,
    gt_1e24: c >= 1e24 ? 1 : 0,
    gt_1e25: c >= 1e25 ? 1 : 0,
    gt_1e26: c >= 1e26 ? 1 : 0,
  });
}
macroCatalog.sort((a, b) => a.year_frac - b.year_frac);
writeCSV(
  path.join(outDir, 'language_models_compute_catalog.csv'),
  ['model', 'organization', 'date', 'year', 'year_frac', 'has_compute', 'log10_compute', 'confidence', 'open_weights', 'frontier_model', 'gt_1e23', 'gt_1e24', 'gt_1e25', 'gt_1e26'],
  macroCatalog
);

// Disclosure breakdown by year & openness
const disclosureByYear = {};
for (const r of eciAudit) {
  const y = r.year || 'unknown';
  disclosureByYear[y] = disclosureByYear[y] || { total: 0, disclosed: 0, open_total: 0, open_disclosed: 0, closed_total: 0, closed_disclosed: 0 };
  const s = disclosureByYear[y];
  s.total++;
  if (r.has_compute) s.disclosed++;
  if (r.is_open_weights) { s.open_total++; if (r.has_compute) s.open_disclosed++; }
  else { s.closed_total++; if (r.has_compute) s.closed_disclosed++; }
}

const provenanceReport = {
  generated_at_utc: new Date().toISOString(),
  raw_manifest: JSON.parse(fs.readFileSync('data/raw/provenance_manifest.json', 'utf8')),
  eci_ci_level: ciLevel,
  eci_total_models: eciAudit.length,
  eci_matched_with_compute: eciWithCompute.length,
  eci_unique_training_runs: eciWithCompute.filter(r => r.is_unique_training_run === 1).length,
  eci_linkage_stats: linkageStats,
  eci_disclosure_by_year: disclosureByYear,
  benchmark_audit: benchAuditSummary,
  safety_diagnostic_rows: safetyRows.length,
  macro_catalog_rows: macroCatalog.length,
};

fs.writeFileSync(path.join(outDir, 'data_provenance_and_cleaning.json'), JSON.stringify(provenanceReport, null, 2));

console.log('=== Harmonisation Complete ===');
console.log(`ECI Audit: ${eciAudit.length} total | ${eciWithCompute.length} matched with compute | ${provenanceReport.eci_unique_training_runs} unique training runs`);
console.log('Linkage breakdown:', linkageStats);
console.log('Individual benchmarks (unique harmonised models):');
for (const [k, v] of Object.entries(benchAuditSummary)) {
  console.log(`  ${k.padEnd(15)}: N=${String(v.final_unique_models).padStart(3)} (collapsed ${v.duplicates_collapsed} dupes) | ${v.date_min}..${v.date_max} | saturated=${v.pct_saturated}%`);
}
console.log(`Safety diagnostic rows: ${safetyRows.length} | Macro catalog rows (2018-2026): ${macroCatalog.length}`);
