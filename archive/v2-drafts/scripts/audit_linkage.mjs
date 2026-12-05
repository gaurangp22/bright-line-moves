import fs from 'node:fs';
import path from 'node:path';

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
      else field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ''));
    rows.push(row);
  }
  const header = rows[0];
  return rows.slice(1)
    .filter(r => r.length > 1 || (r.length === 1 && r[0] !== ''))
    .map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const allModels = parseCSV(fs.readFileSync('data/raw/ai_models_bundle/all_ai_models.csv', 'utf8'));
const frontierModels = parseCSV(fs.readFileSync('data/raw/ai_models_bundle/frontier_ai_models.csv', 'utf8'));
const modelMeta = parseCSV(fs.readFileSync('data/raw/benchmarks/model_metadata.csv', 'utf8'));
const eci = parseCSV(fs.readFileSync('data/raw/benchmarks/epoch_capabilities_index/eci_scores.csv', 'utf8'));

console.log(`allModels: ${allModels.length}`);
console.log(`frontierModels: ${frontierModels.length}`);
console.log(`modelMeta: ${modelMeta.length}`);
console.log(`eci: ${eci.length}`);

// Build compute lookup maps
const norm = s => (s || '').trim().toLowerCase();
const allByModel = new Map();
for (const m of allModels) {
  const k = norm(m['Model']);
  if (k) allByModel.set(k, m);
}
const frontierByModel = new Map();
for (const m of frontierModels) {
  const k = norm(m['Model']);
  if (k) frontierByModel.set(k, m);
}
// Also map from model_metadata model_group / display_name / model_version -> training_compute_flop
const metaByGroup = new Map();
const metaByDisplay = new Map();
const metaByVersion = new Map();
for (const m of modelMeta) {
  const c = parseFloat(m.training_compute_flop);
  if (m.model_version) metaByVersion.set(norm(m.model_version), m);
  if (!Number.isNaN(c) && c > 0) {
    if (m.model_group && !metaByGroup.has(norm(m.model_group))) metaByGroup.set(norm(m.model_group), m);
    if (m.display_name && !metaByDisplay.has(norm(m.display_name))) metaByDisplay.set(norm(m.display_name), m);
  }
}

let matchedExact = 0, matchedMeta = 0, matchedAny = 0;
const byYear = {};
const byAccess = {};
const matchedRows = [];
const unmatchedSample = [];

for (const row of eci) {
  const yr = (row.date || '').slice(0, 4) || 'unknown';
  const acc = row['Accessibility group'] || 'unknown';
  byYear[yr] = byYear[yr] || { total: 0, withCompute: 0, open: 0, openCompute: 0, closed: 0, closedCompute: 0 };
  byYear[yr].total++;
  if (acc.toLowerCase().includes('open')) byYear[yr].open++; else byYear[yr].closed++;

  const mAll = allByModel.get(norm(row.Model)) || allByModel.get(norm(row['Display name']));
  const mFront = frontierByModel.get(norm(row.Model)) || frontierByModel.get(norm(row['Display name']));
  let compute = NaN;
  let source = null;

  if (mAll && parseFloat(mAll['Training compute (FLOP)']) > 0) {
    compute = parseFloat(mAll['Training compute (FLOP)']);
    source = 'all_ai_models';
    matchedExact++;
  } else if (mFront && parseFloat(mFront['Training compute (FLOP)']) > 0) {
    compute = parseFloat(mFront['Training compute (FLOP)']);
    source = 'frontier_ai_models';
    matchedExact++;
  } else {
    // Check model_versions column
    const versions = (row.model_versions || '').split(/[,;|]/).map(norm).filter(Boolean);
    for (const v of versions) {
      const mm = metaByVersion.get(v);
      if (mm && parseFloat(mm.training_compute_flop) > 0) {
        compute = parseFloat(mm.training_compute_flop);
        source = 'model_metadata_version';
        matchedMeta++;
        break;
      }
    }
    if (Number.isNaN(compute)) {
      const mg = metaByGroup.get(norm(row.Model)) || metaByDisplay.get(norm(row['Display name']));
      if (mg && parseFloat(mg.training_compute_flop) > 0) {
        compute = parseFloat(mg.training_compute_flop);
        source = 'model_metadata_group';
        matchedMeta++;
      }
    }
  }

  if (!Number.isNaN(compute) && compute > 0) {
    matchedAny++;
    byYear[yr].withCompute++;
    if (acc.toLowerCase().includes('open')) byYear[yr].openCompute++; else byYear[yr].closedCompute++;
    matchedRows.push({
      model: row.Model,
      date: row.date,
      eci: parseFloat(row.eci),
      compute,
      log10C: Math.log10(compute),
      acc,
      org: row.Organization,
      source,
      conf: mAll?.Confidence || '',
      openWeights: mAll?.['Open model weights?'] || '',
      activeParams: mAll?.['Active parameters'] || '',
      params: mAll?.Parameters || '',
      postCompute: mAll?.['Post-training compute (FLOP)'] || '',
    });
  } else {
    if (unmatchedSample.length < 20) unmatchedSample.push(`${row.date} | ${row.Model} | ${row.Organization} | ${acc}`);
  }
}

console.log(`\nECI linkage summary: ${matchedAny}/${eci.length} matched (exact=${matchedExact}, meta=${matchedMeta})`);
console.log('\nECI compute disclosure by year:');
for (const yr of Object.keys(byYear).sort()) {
  const s = byYear[yr];
  console.log(`  ${yr}: ${s.withCompute}/${s.total} (${(100*s.withCompute/s.total).toFixed(1)}%) | Open: ${s.openCompute}/${s.open} | Closed: ${s.closedCompute}/${s.closed}`);
}

console.log('\nSample unmatched ECI models (first 15):');
for (const u of unmatchedSample.slice(0, 15)) console.log('  ', u);

// Also check individual benchmark files for rows with Training compute (FLOP)
const benchFiles = [
  ['MMLU', 'data/raw/benchmarks/mmlu_external.csv', 'EM'],
  ['GPQA Diamond', 'data/raw/benchmarks/gpqa_diamond.csv', 'Best score (across scorers)'],
  ['GSM8K', 'data/raw/benchmarks/gsm8k_external.csv', 'EM'],
  ['MATH Level 5', 'data/raw/benchmarks/math_level_5.csv', 'Best score (across scorers)'],
  ['HellaSwag', 'data/raw/benchmarks/hella_swag_external.csv', 'Overall accuracy'],
  ['Winogrande', 'data/raw/benchmarks/wino_grande_external.csv', 'Overall accuracy'],
  ['ARC-AI2', 'data/raw/benchmarks/arc_ai2_external.csv', 'Challenge accuracy'],
  ['SWE-bench Verified', 'data/raw/benchmarks/swe_bench_verified.csv', 'Best score (across scorers)'],
  ['FrontierMath', 'data/raw/benchmarks/frontiermath.csv', 'Best score (across scorers)'],
  ['Cybench', 'data/raw/benchmarks/cybench_external.csv', 'Unguided % Solved'],
  ['METR Time Horizons', 'data/raw/benchmarks/metr_time_horizons_external.csv', 'Time horizon'],
];

console.log('\nIndividual benchmark compute availability:');
for (const [name, fp, scoreCol] of benchFiles) {
  if (!fs.existsSync(fp)) continue;
  const rows = parseCSV(fs.readFileSync(fp, 'utf8'));
  let nScore = 0, nComp = 0, nCompDate = 0;
  let minYr = '9999', maxYr = '0000';
  for (const r of rows) {
    const sc = parseFloat(r[scoreCol]);
    if (Number.isNaN(sc)) continue;
    nScore++;
    let c = parseFloat(r['Training compute (FLOP)']);
    let dt = r['Release date'];
    if (Number.isNaN(c) || !dt) {
      const mv = metaByVersion.get(norm(r['Model version']));
      if (mv) {
        if (Number.isNaN(c)) c = parseFloat(mv.training_compute_flop);
        if (!dt) dt = mv.date;
      }
    }
    if (!Number.isNaN(c) && c > 0) {
      nComp++;
      if (dt && dt.length >= 4) {
        nCompDate++;
        const yr = dt.slice(0, 4);
        if (yr < minYr) minYr = yr;
        if (yr > maxYr) maxYr = yr;
      }
    }
  }
  console.log(`  ${name.padEnd(20)}: total_scored=${String(nScore).padStart(3)}, with_compute=${String(nComp).padStart(3)}, with_compute+date=${String(nCompDate).padStart(3)} (${minYr}-${maxYr})`);
}

// Check all_ai_models.csv compute threshold crossing counts over time
console.log('\nall_ai_models.csv training compute coverage & threshold crossings (1e23, 1e24, 1e25, 1e26 FLOP):');
const langByYear = {};
for (const m of allModels) {
  const dom = (m.Domain || '').toLowerCase();
  if (!dom.includes('language') && !dom.includes('multimodal')) continue;
  const dt = m['Publication date'] || '';
  const yr = dt.slice(0, 4);
  if (!/^\d{4}$/.test(yr) || yr < '2018') continue;
  const c = parseFloat(m['Training compute (FLOP)']);
  langByYear[yr] = langByYear[yr] || { total: 0, known: 0, gt23: 0, gt24: 0, gt25: 0, gt26: 0, maybe25: 0 };
  langByYear[yr].total++;
  if (!Number.isNaN(c) && c > 0) {
    langByYear[yr].known++;
    if (c >= 1e23) langByYear[yr].gt23++;
    if (c >= 1e24) langByYear[yr].gt24++;
    if (c >= 1e25) langByYear[yr].gt25++;
    if (c >= 1e26) langByYear[yr].gt26++;
  }
}
for (const yr of Object.keys(langByYear).sort()) {
  const s = langByYear[yr];
  console.log(`  ${yr}: total=${String(s.total).padStart(3)}, known_C=${String(s.known).padStart(3)} (${(100*s.known/s.total).toFixed(0).padStart(3)}%) | >=1e23:${s.gt23} >=1e24:${s.gt24} >=1e25:${s.gt25} >=1e26:${s.gt26}`);
}
