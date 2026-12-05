import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const rawDir = path.resolve('data/raw');
fs.mkdirSync(rawDir, { recursive: true });

const targets = [
  { name: 'notable_ai_models.csv', url: 'https://epoch.ai/data/notable_ai_models.csv' },
  { name: 'all_ai_models.csv', url: 'https://epoch.ai/data/all_ai_models.csv' },
  { name: 'benchmark_data.zip', url: 'https://epoch.ai/data/benchmark_data.zip' },
  { name: 'ai_models.zip', url: 'https://epoch.ai/data/ai_models.zip' },
];

const manifest = {
  retrieved_at_utc: new Date().toISOString(),
  source_organization: 'Epoch AI (https://epoch.ai/data)',
  license: 'CC-BY 4.0 (per Epoch AI documentation)',
  files: [],
};

for (const t of targets) {
  try {
    console.log(`Fetching ${t.url} ...`);
    const res = await fetch(t.url, { redirect: 'follow' });
    if (!res.ok) {
      console.log(`  HTTP ${res.status} for ${t.url} (skipping)`);
      manifest.files.push({ name: t.name, url: t.url, status: res.status, downloaded: false });
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const outPath = path.join(rawDir, t.name);
    fs.writeFileSync(outPath, buf);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    console.log(`  Saved ${outPath} (${buf.length} bytes, sha256=${sha256.slice(0, 12)}...)`);
    manifest.files.push({
      name: t.name,
      url: t.url,
      final_url: res.url,
      status: res.status,
      bytes: buf.length,
      sha256,
      last_modified: res.headers.get('last-modified'),
      etag: res.headers.get('etag'),
      downloaded: true,
    });
  } catch (err) {
    console.error(`  Error fetching ${t.url}:`, err.message);
    manifest.files.push({ name: t.name, url: t.url, error: err.message, downloaded: false });
  }
}

fs.writeFileSync(
  path.join(rawDir, 'provenance_manifest.json'),
  JSON.stringify(manifest, null, 2)
);
console.log('Wrote data/raw/provenance_manifest.json');
