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
  return { header, rows: rows.slice(1).filter(r => r.length > 1).map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? '']))) };
}

for (const fp of [
  'data/raw/benchmarks/wino_grande_external.csv',
  'data/raw/benchmarks/arc_ai2_external.csv',
  'data/raw/benchmarks/bbh_external.csv',
  'data/raw/benchmarks/bool_q_external.csv',
  'data/raw/benchmarks/trivia_qa_external.csv',
  'data/raw/benchmarks/epoch_capabilities_index/processed_data_for_eci.csv',
]) {
  const { header, rows } = parseCSV(fs.readFileSync(fp, 'utf8'));
  console.log(fp, '| rows:', rows.length, '| cols:', header.slice(0, 8).join(', '));
}

// Inspect eci_bootstraps.json structure
const boot = JSON.parse(fs.readFileSync('data/raw/benchmarks/epoch_capabilities_index/eci_bootstraps.json', 'utf8'));
console.log('\neci_bootstraps.json top-level keys:', Object.keys(boot).slice(0, 10), 'total keys:', Object.keys(boot).length);
const firstKey = Object.keys(boot)[0];
console.log('sample entry:', firstKey, Array.isArray(boot[firstKey]) ? `array len=${boot[firstKey].length}, first 5=${boot[firstKey].slice(0,5)}` : typeof boot[firstKey]);

// Check how many frontier_ai_models have Training compute vs ECI
const frontier = parseCSV(fs.readFileSync('data/raw/ai_models_bundle/frontier_ai_models.csv', 'utf8')).rows;
console.log('\nFrontier models with compute:', frontier.filter(r => parseFloat(r['Training compute (FLOP)']) > 0).length, '/', frontier.length);
const eci = parseCSV(fs.readFileSync('data/raw/benchmarks/epoch_capabilities_index/eci_scores.csv', 'utf8')).rows;
const eciNames = new Set(eci.map(r => r.Model.toLowerCase()));
const frontInEci = frontier.filter(r => eciNames.has(r.Model.toLowerCase()));
console.log('Frontier models in ECI:', frontInEci.length, '| with compute:', frontInEci.filter(r => parseFloat(r['Training compute (FLOP)']) > 0).length);

// Check all_ai_models lower/upper bounds for models missing point compute
const allM = parseCSV(fs.readFileSync('data/raw/ai_models_bundle/all_ai_models.csv', 'utf8')).rows;
const allMap = new Map(allM.map(r => [r.Model.toLowerCase(), r]));
let hasBoundsOnly = 0, hasPointAndBounds = 0, hasConf = {};
for (const r of eci) {
  const m = allMap.get(r.Model.toLowerCase());
  if (!m) continue;
  const pt = parseFloat(m['Training compute (FLOP)']);
  const lo = parseFloat(m['Training compute lower bound']);
  const hi = parseFloat(m['Training compute upper bound']);
  if (pt > 0) {
    const c = m.Confidence || 'Unspecified';
    hasConf[c] = (hasConf[c] || 0) + 1;
    if (lo > 0 || hi > 0) hasPointAndBounds++;
  } else if (lo > 0 || hi > 0) {
    hasBoundsOnly++;
  }
}
console.log('ECI matched in all_ai_models: point+bounds=', hasPointAndBounds, 'boundsOnly=', hasBoundsOnly, 'Confidence breakdown:', hasConf);
