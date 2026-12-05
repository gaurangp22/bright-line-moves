import fs from 'node:fs';

/**
 * RFC-4180 compliant CSV parser handling embedded commas, quotes, and CRLF/LF newlines.
 */
export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  // Strip UTF-8 BOM if present
  const start = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (let i = start; i < text.length; i++) {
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
  if (rows.length === 0) return { header: [], records: [] };
  const header = rows[0];
  const records = rows
    .slice(1)
    .filter(r => r.length > 1 || (r.length === 1 && r[0] !== ''))
    .map(r => {
      const obj = {};
      for (let i = 0; i < header.length; i++) {
        obj[header[i]] = r[i] ?? '';
      }
      return obj;
    });
  return { header, records };
}

export function readCSV(filePath) {
  return parseCSV(fs.readFileSync(filePath, 'utf8'));
}

function escapeCSVField(val) {
  if (val === null || val === undefined) return '';
  const s = String(val);
  if (/[",\r\n]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

export function writeCSV(filePath, columns, records) {
  const lines = [columns.map(escapeCSVField).join(',')];
  for (const rec of records) {
    lines.push(columns.map(c => escapeCSVField(rec[c])).join(','));
  }
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');
}
