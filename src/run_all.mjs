import { execFileSync } from 'node:child_process';

const steps = [
  ['Statistical library unit tests', 'tests/test_stats.mjs'],
  ['01. Data harmonisation and provenance audit', 'src/01_harmonise_data.mjs'],
  ['02. Compute–capability regressions', 'src/02_empirical_models.mjs'],
  ['03. Out-of-sample backtests', 'src/03_regulatory_backtest.mjs'],
  ['04. Scenario simulations', 'src/04_scenario_analysis.mjs'],
  ['05. Figures and tables', 'src/05_generate_figures.mjs'],
  ['06. Build interactive data explorer', 'src/06_build_explorer.mjs'],
  ['07. Hazard proxies, bunching, evaluator reliability', 'src/07_policy_extensions.mjs'],
];

console.log('Running the full pipeline\n');

for (const [label, script] of steps) {
  console.log(`> ${label} (${script})`);
  execFileSync(process.execPath, [script], { stdio: 'inherit' });
  console.log('');
}

console.log('Done.');
