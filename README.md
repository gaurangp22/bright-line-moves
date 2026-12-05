# Compute thresholds in AI regulation

The EU AI Act presumes that a general-purpose AI model has high-impact capabilities once its training compute exceeds 10^25 floating-point operations (FLOPs). California's SB 53 uses 10^26. This repository tests how well such thresholds identify the models regulators care about, and how quickly that changes.

It contains the data, the analysis code and the paper:

**[When the Bright Line Moves: Compute Thresholds and the Limits of Frontier AI Regulation](paper/compute-thresholds-paper.pdf)** (working paper, 2026)

## Findings

Based on Epoch AI data for 264 models on the Epoch Capabilities Index (ECI), 2023–2026:

- **The compute needed for a fixed capability level falls fast.** The estimated halving time is 4.2 months after controlling for architecture, reasoning variants and open weights (2.6 months without controls). Rates differ widely by benchmark, from about 7.5 months on MMLU to about one month on MATH Level 5.
- **Compute is a weaker ranking signal than it was.** Among models near each year's frontier, the rank correlation between training compute and capability fell from 0.94 in 2023 to 0.38 in 2026.
- **Public compute figures are disappearing for closed models.** In 2026, 1 of 60 closed-weight models on the ECI has a public compute estimate, down from 5 of 17 in 2023.
- **The 10^25 threshold has discriminated poorly since mid-2024.** Calibrated on earlier models and tested on 56 later ones, it identifies about 36% of models above a fixed capability floor (Matthews correlation 0.16).
- **Combining a compute screen with capability evaluation works better, if the evaluations are good.** The advantage narrows sharply once the regulator's evaluations correlate with the target at about 0.8 or less.

These results concern measured capability, not risk. See the paper's limitations section before citing any single number.

## Repository layout

| Path | Contents |
|---|---|
| `paper/` | The paper (PDF and HTML) and its licence |
| `explorer/index.html` | Interactive charts of the data and results; open it in a browser, no server needed |
| `src/` | The analysis pipeline, in run order (`01_` to `07_`) |
| `src/lib/` | Statistics and CSV utilities, written without external dependencies |
| `tests/` | Checks of the statistical routines against known results |
| `data/raw/` | Epoch AI source data, unmodified, with checksums |
| `data/processed/` | Cleaned and linked datasets produced by the pipeline |
| `outputs/` | Results as JSON, plus figures (SVG) and tables (Markdown) |
| `archive/v2-drafts/` | An earlier, more technical draft and the internal review that led to the current version |

## Reproducing the results

You need [Node.js](https://nodejs.org) 20 or later. There are no packages to install.

```bash
node src/run_all.mjs
```

This runs the tests and every stage below in a few seconds, regenerating everything in `data/processed/`, `outputs/` and `explorer/`. Results are deterministic: the random seeds are fixed.

| Stage | Script | What it does |
|---|---|---|
| Tests | `tests/test_stats.mjs` | Checks the regression, logit, ROC and delta-method code against analytical results |
| 1 | `01_harmonise_data.mjs` | Links ECI scores to training-compute estimates and codes model characteristics |
| 2 | `02_empirical_models.mjs` | Compute–capability regressions, halving times and robustness checks |
| 3 | `03_regulatory_backtest.mjs` | Out-of-sample tests of ten screening rules, including the evaluator-noise test |
| 4 | `04_scenario_analysis.mjs` | Simulations of 2027–2031 under five scenarios |
| 5 | `05_generate_figures.mjs` | Figures and tables |
| 6 | `06_build_explorer.mjs` | Builds `explorer/index.html` |
| 7 | `07_policy_extensions.mjs` | Autonomy and cyber evaluations, bunching test, evaluator reliability |

Each stage can also be run on its own, for example `npm run backtest`.

## Method in brief

- **Halving time.** ECI is regressed on log training compute and release date, with standard errors clustered by developer. The ratio of the two coefficients gives how quickly the compute associated with a fixed score falls. Robustness checks drop one developer at a time, resample developers and Epoch's posterior ECI draws, correct for error in compute estimates, and impute compute for models that lack it.
- **Missing data.** Compute is missing mostly for closed-weight models, which also score higher. Threshold coverage is therefore reported as a range under explicit assumptions (Manski-style bounds) rather than a single estimate.
- **Backtests.** Each rule is calibrated on models released before July 2024 and tested only on later releases. Targets are a fixed capability floor (ECI 140) and a moving frontier (within 10 points of the best model of the previous 12 months).
- **Scenarios.** Rules are compared by maximum regret across five simulated futures, including one in which algorithmic progress slows.

## Limitations

- Benchmark capability is not risk. ECI measures broad performance, and the autonomy (METR) and cyber (Cybench) evaluations cover few models.
- The models with known compute are a selected group: mostly open-weight.
- The post-2024 test set has 56 models.
- The capability-based rules are scored against a target from the same measurement system. The evaluator-noise test explores this but does not remove it.
- The backtests assume developers do not change behaviour in response to the rules.

## Citation

> Pant, G. (2026). *When the Bright Line Moves: Compute Thresholds and the Limits of Frontier AI Regulation*. Working paper.

GitHub's "Cite this repository" button uses [`CITATION.cff`](CITATION.cff). If you use the data, please also cite [Epoch AI](data/README.md).

## Licence

- Code: [MIT](LICENSE)
- Paper: [CC BY 4.0](paper/LICENSE.md)
- Data: Epoch AI, [CC BY 4.0](data/README.md), redistributed unmodified

## Use of AI tools

AI tools were used in writing the code and the paper. The paper's closing statement describes how.
