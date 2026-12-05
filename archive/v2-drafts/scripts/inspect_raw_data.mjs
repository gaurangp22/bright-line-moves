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
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field.replace(/\r$/, ''));
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows;
}

function summarizeCSV(relPath) {
  const full = path.resolve(relPath);
  const text = fs.readFileSync(full, 'utf8');
  const rows = parseCSV(text);
  const header = rows[0];
  const data = rows.slice(1).filter(r => r.length > 1 || (r.length === 1 && r[0] !== ''));
  console.log(`\n=== ${relPath} ===`);
  console.log(`Rows: ${data.length}, Cols: ${header.length}`);
  console.log(`Headers: ${header.join(' | ')}`);
  if (data.length > 0) {
    console.log(`Sample row 0:`, Object.fromEntries(header.slice(0, 12).map((h, i) => [h, (data[0][i] || '').slice(0, 60)])));
  }
  return { header, data };
}

summarizeCSV('data/raw/ai_models_bundle/notable_ai_models.csv');
summarizeCSV('data/raw/ai_models_bundle/all_ai_models.csv');
summarizeCSV('data/raw/ai_models_bundle/frontier_ai_models.csv');
summarizeCSV('data/raw/benchmarks/model_metadata.csv');
summarizeCSV('data/raw/benchmarks/benchmark_metadata.csv');
summarizeCSV('data/raw/benchmarks/epoch_capabilities_index/eci_scores.csv');
summarizeCSV('data/raw/benchmarks/epoch_capabilities_index/edi_scores.csv');
summarizeCSV('data/raw/benchmarks/mmlu_external.csv');
summarizeCSV('data/raw/benchmarks/gpqa_diamond.csv');
summarizeCSV('data/raw/benchmarks/gsm8k_external.csv');
summarizeCSV('data/raw/benchmarks/math_level_5.csv');
summarizeCSV('data/raw/benchmarks/hella_swag_external.csv');
summarizeCSV('data/raw/benchmarks/swe_bench_verified.csv');
summarizeCSV('data/raw/benchmarks/cybench_external.csv');
summarizeCSV('data/raw/benchmarks/metr_time_horizons_external.csv');
