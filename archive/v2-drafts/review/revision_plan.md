# Prioritised Revision Plan (v1.0 → v2.0)

This plan prioritizes all methodological, econometric, experimental, and scholarly revisions identified in [`peer_review_report.md`](file:///c:/Users/Acer/Desktop/tpc-1/review/peer_review_report.md), ranked strictly by impact on scientific validity.

---

## Priority 1 — Fundamental Econometric & Data Validity Fixes (Must Implement)

1. **[F1] Clean GPAI-Only Sample & Range-Restriction / Common-Support De-Confounding (`01_harmonise_data.mjs`, `02_empirical_models.mjs`)**
   - Flag non-GPAI code-specialized models (`is_code_specialized`, e.g., StarCoder, DeepSeek Coder, Qwen-Coder, Codestral) transparently in `01_harmonise_data.mjs`.
   - Add **M1_GPAI_Clean** (excluding code-specialized models) as a co-primary specification alongside the full sample.
   - Add **M_CommonSupport** (restricting to $\text{ECI} \ge 100$ or within 25 ECI of annual frontier) AND compute a **Frontier-Gap / Quantile check** to quantify how much of the 2025 within-year $R^2$ decline and Compute × Time slope flattening is genuine post-training decoupling vs. Epoch AI's 2025–2026 left-truncation of weak models.
   - Test a quadratic compute term $(\log_{10} C)^2$ (`M_Quadratic_Compute`) for diminishing returns to pre-training scale [M2].

2. **[F2] Fix Precision WLS with Proper Variance-Component Empirical-Bayes FGLS (`02_empirical_models.mjs`)**
   - Replace broken $1/\text{SE}^2$ weighting (which gave IRT anchors $150\times$ excess leverage) with DerSimonian-Laird / FGLS weighting $w_i = 1 / (\hat{\tau}^2 + \text{SE}_i^2)$ where $\hat{\tau}^2$ is estimated from M1 residual variance minus mean measurement variance, assigning median SE to zero-SE IRT anchors.

3. **[F6] Harmonise Architectural MoE Coding (`01_harmonise_data.mjs`)**
   - Fix `is_moe` so metadata-linked variants (`Qwen3-30B-A3B-*`, `Qwen3-235B-A22B-*`, `DeepSeek-V2/V3/R1*`, `Mixtral`, `Kimi K2*`, `Llama 4*`, `gpt-oss-*`, `GLM-4.7*`) inherit accurate MoE flags consistently, eliminating attenuation bias in $\hat{\gamma}_{\text{MoE}}$.

4. **[F5] Manski-Style Partial-Identification Bounds for MNAR Closed-Weight Compute (`02_empirical_models.mjs`)**
   - Using ALL 264 ECI models (`eci_all_disclosure_audit.csv`), compute explicit **MNAR coverage bounds** for $10^{25}$ FLOPs on $\text{ECI} \ge 130$ and $\text{ECI} \ge 140$ across 2024–2026 under counterfactual closed-model compute compliance rates ($q_{\text{closed}} \in \{0\%, 25\%, 50\%, 75\%, 100\%\}$ of undisclosed closed models exceeding $10^{25}$ FLOPs).
   - Run **MNAR Structural Sensitivity Regressions** assigning plausible frontier compute priors ($10^{25.5}$, $10^{26.0}$, $10^{26.5}$ FLOPs) to undisclosed closed-weight frontier models (ECI $\ge 135$) to test whether the halving time and decoupling findings survive extreme MNAR assumptions.

5. **[M1] Leave-One-Organization-Out (LOOO) Jackknife Influence Check (`02_empirical_models.mjs`)**
   - Drop each major developer (Alibaba, Meta AI, DeepSeek, OpenAI, Moonshot, Google DeepMind, Microsoft, Mistral AI, xAI, Anthropic) one at a time and report the full LOOO range of $\hat{\beta}_C$, $\hat{\beta}_t$, and $T_{1/2}^{\text{comp}}$ to rule out single-lab dominance.

---

## Priority 2 — Experimental Backtesting & Scenario Validity Fixes (Must Implement)

6. **[F3] Fix Backtest Class Imbalance & All-264 Moving Frontier Definition (`03_regulatory_backtest.mjs`)**
   - Add balanced-prevalence fixed capability targets: **`ECI >= 135`** (67.8% pos) and **`ECI >= 140`** (50.8% pos — 30 pos / 29 neg!), reporting **Balanced Accuracy** and **Matthews Correlation Coefficient (MCC)** alongside Recall, FPR, F1, and Asymmetric Loss.
   - Fix `Moving_Frontier` backtest so the trailing 12-month frontier is computed against **ALL 264 ECI models** (`eci_all_disclosure_audit.csv`), testing both 10-ECI (55.9% prevalence) and 15-ECI bands.

7. **[F4] Ex-Officio Detection Sensitivity Sweep for Hybrid Regime (`03_regulatory_backtest.mjs`, `04_scenario_analysis.mjs`)**
   - Sweep $p_{\text{detect}} \in \{0.0, 0.25, 0.50, 0.75, 0.85\}$ in BOTH historical backtesting and 5-scenario minimax regret analysis.
   - Explicitly separate **`R5a: Hybrid (Compute Screen + Rebuttal Only, p_detect=0)`** from **`R5b: Hybrid + Realistic Ex-Officio Monitoring (p_detect=0.50)`** and **`R5c: Hybrid + High-Capacity Monitoring (p_detect=0.85)`** so no headline conclusion relies on an optimistic detection assumption!

8. **[M3] Prevent Year-5 Prevalence Saturation in Forward Scenario Analysis (`04_scenario_analysis.mjs`)**
   - Add a **Moving-Frontier Scenario Metric** alongside the fixed-floor scenario so forward regimes are evaluated under *both* fixed hazard floors and contemporary frontier tracking!

---

## Priority 3 — Manuscript, Figures, Citations & Transparency Upgrades (Must Implement)

9. **[M4, M5] Update Figures, Tables, Working Paper (v2.0), Policy Brief (v2.0), and Explorer**
   - Regenerate all SVG figures and Markdown tables strictly from the upgraded v2.0 pipeline outputs.
   - Revise `paper/working_paper.md` to **Version 2.0**, integrating:
     - Clean GPAI-only & Common-Support results, FGLS fix, LOOO jackknife bounds, and Manski MNAR closed-model bounds;
     - Balanced-prevalence (`ECI >= 140`) and corrected All-264 Moving-Frontier backtests;
     - Explicit $p_{\text{detect}}$ sensitivity table for the Hybrid regime;
     - Dedicated **Section 7.4: Addressing Counterarguments** (Frontier-Only Intent, Open-Weight Distillation Fast-Follower Hypothesis, Political Economy of Regulatory Certainty, Capability-to-Risk Disconnect);
     - Explicit **Appendix A: Summary of Peer-Review Revisions (v1.0 → v2.0)** comparing v1.0 vs. v2.0 numbers transparently;
     - Complete verified bibliography (adding `arXiv:2502.15715`, `arXiv:1907.10641`, `arXiv:2103.03874`).
   - Update `paper/policy_brief.md` to reflect calibrated v2.0 findings (never overstating results!) and add a clean `README.md` with one-command verification (`npm run all`).
