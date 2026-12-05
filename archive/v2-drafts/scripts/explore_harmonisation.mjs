import fs from 'node:fs';

function parseCSV(text) {
  const rows = []; let row = []; let field = ''; let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') { if (text[i+1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
      else field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field.replace(/\r$/, '')); rows.push(row); }
  const header = rows[0];
  return rows.slice(1).filter(r => r.length > 1).map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const allM = parseCSV(fs.readFileSync('data/raw/ai_models_bundle/all_ai_models.csv', 'utf8'));
const eci = parseCSV(fs.readFileSync('data/raw/benchmarks/epoch_capabilities_index/eci_scores.csv', 'utf8'));
const meta = parseCSV(fs.readFileSync('data/raw/benchmarks/model_metadata.csv', 'utf8'));

// Inspect ECI models matched vs unmatched, check if base models or normalized names match
const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const allByNorm = new Map();
for (const m of allM) {
  const k = norm(m.Model);
  if (k && (!allByNorm.has(k) || parseFloat(m['Training compute (FLOP)']) > 0)) {
    allByNorm.set(k, m);
  }
}

let exactC = 0, normC = 0, metaC = 0, unmatchedWithAllEntry = 0;
const extraMatches = [];
const metaByGroup = new Map();
const metaByVer = new Map();
for (const m of meta) {
  if (m.model_version) metaByVer.set(m.model_version.trim().toLowerCase(), m);
  if (m.model_group && parseFloat(m.training_compute_flop) > 0 && !metaByGroup.has(norm(m.model_group))) {
    metaByGroup.set(norm(m.model_group), m);
  }
}

for (const e of eci) {
  const exact = allM.find(m => m.Model.toLowerCase() === e.Model.toLowerCase() && parseFloat(m['Training compute (FLOP)']) > 0);
  if (exact) { exactC++; continue; }
  const nm = allByNorm.get(norm(e.Model)) || allByNorm.get(norm(e['Display name']));
  if (nm && parseFloat(nm['Training compute (FLOP)']) > 0) {
    normC++;
    extraMatches.push(`${e.Model} -> ${nm.Model} (${nm['Training compute (FLOP)']})`);
    continue;
  }
  const mg = metaByGroup.get(norm(e.Model)) || metaByGroup.get(norm(e['Display name']));
  if (mg) {
    metaC++;
    extraMatches.push(`${e.Model} -> [meta] ${mg.model_group} (${mg.training_compute_flop})`);
    continue;
  }
  if (nm) unmatchedWithAllEntry++;
}

console.log(`exactC=${exactC}, normC=${normC}, metaC=${metaC}, total=${exactC+normC+metaC}, in_all_without_compute=${unmatchedWithAllEntry}`);
console.log('Extra matches:', extraMatches);

// Check organizations, date range, ECI range, compute range among matched ECI
const matched = [];
for (const e of eci) {
  const m = allM.find(x => x.Model.toLowerCase() === e.Model.toLowerCase()) || allByNorm.get(norm(e.Model));
  let c = m ? parseFloat(m['Training compute (FLOP)']) : NaN;
  if (!(c > 0)) {
    const mg = metaByGroup.get(norm(e.Model)) || metaByGroup.get(norm(e['Display name']));
    if (mg) c = parseFloat(mg.training_compute_flop);
  }
  if (c > 0 && e.date && parseFloat(e.eci) > 0) {
    matched.push({
      model: e.Model,
      org: e.Organization,
      date: e.date,
      eci: parseFloat(e.eci),
      log10C: Math.log10(c),
      acc: e['Accessibility group'],
      params: m ? parseFloat(m.Parameters) : NaN,
      activeParams: m ? parseFloat(m['Active parameters']) : NaN,
      postCompute: m ? parseFloat(m['Post-training compute (FLOP)']) : NaN,
      conf: m ? m.Confidence : '',
    });
  }
}

console.log('\nMatched ECI count:', matched.length);
console.log('Date range:', matched.map(x=>x.date).sort()[0], 'to', matched.map(x=>x.date).sort().at(-1));
console.log('ECI range:', Math.min(...matched.map(x=>x.eci)).toFixed(1), 'to', Math.max(...matched.map(x=>x.eci)).toFixed(1));
console.log('log10(FLOP) range:', Math.min(...matched.map(x=>x.log10C)).toFixed(2), 'to', Math.max(...matched.map(x=>x.log10C)).toFixed(2));
console.log('With MoE (activeParams < params):', matched.filter(x => x.activeParams > 0 && x.params > 0 && x.activeParams < x.params).length);
console.log('With post-training compute:', matched.filter(x => x.postCompute > 0).length);
console.log('By compute threshold in matched ECI:');
for (const th of [23, 24, 25, 26]) {
  console.log(`  >= 1e${th}: ${matched.filter(x => x.log10C >= th).length}`);
}

// Check top organizations in matched ECI
const orgCounts = {};
for (const x of matched) orgCounts[x.org] = (orgCounts[x.org] || 0) + 1;
console.log('Top orgs:', Object.entries(orgCounts).sort((a,b)=>b[1]-a[1]).slice(0, 12));

// Check individual benchmarks (MMLU, GSM8K, HellaSwag, Winogrande, ARC-AI2, GPQA, MATH L5)
const bSpecs = [
  ['MMLU', 'data/raw/benchmarks/mmlu_external.csv', 'EM'],
  ['GSM8K', 'data/raw/benchmarks/gsm8k_external.csv', 'EM'],
  ['HellaSwag', 'data/raw/benchmarks/hella_swag_external.csv', 'Overall accuracy'],
  ['Winogrande', 'data/raw/benchmarks/wino_grande_external.csv', 'Accuracy'],
  ['ARC-Challenge', 'data/raw/benchmarks/arc_ai2_external.csv', 'Challenge score'],
  ['BBH', 'data/raw/benchmarks/bbh_external.csv', 'Average'],
  ['GPQA Diamond', 'data/raw/benchmarks/gpqa_diamond.csv', 'Best score (across scorers)'],
  ['MATH Level 5', 'data/raw/benchmarks/math_level_5.csv', 'Best score (across scorers)'],
];
console.log('\nIndividual benchmark usable N (score + compute + date):');
for (const [name, fp, col] of bSpecs) {
  const rows = parseCSV(fs.readFileSync(fp, 'utf8'));
  const valid = [];
  for (const r of rows) {
    const sc = parseFloat(r[col]);
    if (Number.isNaN(sc)) continue;
    let c = parseFloat(r['Training compute (FLOP)']);
    let dt = r['Release date'];
    const mv = metaByVer.get((r['Model version'] || '').trim().toLowerCase());
    if (!(c > 0) && mv) c = parseFloat(mv.training_compute_flop);
    if (!dt && mv) dt = mv.date;
    if (!(c > 0) || !dt) {
      const m = allByNorm.get(norm(r.Name || r['Model version']));
      if (m) {
        if (!(c > 0)) c = parseFloat(m['Training compute (FLOP)']);
        if (!dt) dt = m['Publication date'];
      }
    }
    if (c > 0 && dt && /^\d{4}-\d{2}/.test(dt)) {
      valid.push({ name: r.Name || r['Model version'], dt, sc, log10C: Math.log10(c) });
    }
  }
  const dts = valid.map(x=>x.dt).sort();
  console.log(`  ${name.padEnd(15)}: N=${String(valid.length).padStart(3)} | ${dts[0] || 'n/a'} to ${dts.at(-1) || 'n/a'} | score [${Math.min(...valid.map(x=>x.sc)).toFixed(2)}, ${Math.max(...valid.map(x=>x.sc)).toFixed(2)}] | log10C [${Math.min(...valid.map(x=>x.log10C)).toFixed(1)}, ${Math.max(...valid.map(x=>x.log10C)).toFixed(1)}]`);
}
