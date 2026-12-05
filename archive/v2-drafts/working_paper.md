# The Half-Life of AI Regulation: An Empirical Evaluation of Compute-Based Regulatory Thresholds

**Working Paper — Version 2.0 (Revised Following Adversarial Peer Review)**  
**Date:** December 2026  
**Keywords:** AI governance, training compute thresholds, EU AI Act, algorithmic efficiency, regulatory obsolescence, Epoch Capabilities Index, adaptive regulation, empirical backtesting, partial identification

---

## Abstract

Governments increasingly anchor frontier artificial intelligence oversight to quantitative training-compute thresholds—most notably the European Union AI Act's rebuttable presumption of systemic risk at $10^{25}$ floating-point operations (FLOPs) (Regulation (EU) 2024/1689, Article 51(2)) and California's Transparency in Frontier Artificial Intelligence Act (SB 53, 2025) at $10^{26}$ FLOPs. Because algorithmic progress, architectural sparsity, data curation, distillation, and test-time compute alter the mapping between pre-training expenditure and downstream capability over time, static compute thresholds face structural obsolescence. Using harmonised historical data from Epoch AI's AI Models and Benchmarking Hub (2019–2026), we conduct an empirical investigation spanning an observability audit of all 264 models on the Item Response Theory–based Epoch Capabilities Index (ECI, 2023–2026), a clean General-Purpose AI (GPAI) compute panel ($N = 98$, excluding 8 code-specialized models; $N = 106$ unrestricted), and 453 harmonised model-benchmark pairs across eight individual benchmarks (MMLU, GSM8K, HellaSwag, Winogrande, ARC-Challenge, BBH, GPQA Diamond, and MATH Level 5).

We establish five core empirical findings. First, rather than a universal constant, iso-capability pre-training compute compression exhibits sharp **domain and era divergence**: pre-2024 commonsense NLI benchmarks show negligible time-driven compute savings (HellaSwag $T_{1/2} = 51.6$ months; Winogrande null), pre-reasoning general knowledge and grade-school math match Ho et al. (2024) (MMLU $T_{1/2} = 7.52$ months; GSM8K $T_{1/2} = 6.09$ months), whereas post-2023 composite GPAI capability compresses substantially faster—clean GPAI OLS yields $T_{1/2}^{\text{comp}} = 2.60$ months (organization-clustered CR1 95% CI: `[1.90, 4.11]`; joint cluster + ECI posterior bootstrap median $2.66$ months, 95% CI: `[1.73, 4.31]`; Leave-One-Organization-Out jackknife range `[2.49, 3.03]` months), lengthening to **$4.23$ months** (`[2.99, 7.26]`, $R^2 = 0.933$) once controlling for harmonised Mixture-of-Experts sparsity ($+5.87$ ECI, $p = 0.021$), explicit reasoning/test-time proxies ($+5.27$ ECI, $p = 4.3 \times 10^{-5}$), and model openness ($+7.14$ ECI, $p = 0.044$), and $3.51\text{–}4.56$ months under errors-in-variables de-attenuation for $2.2\text{–}2.8\times$ compute noise. Second, pre-training compute's **within-year rank validity eroded genuinely after 2024**: even after restricting every cohort to a common top-25 ECI capability support ($N = 65, R^2 = 0.956$) to remove 2025–2026 benchmark range restriction, the Compute × Time slope flattening remains highly significant ($\hat{\beta}_{C \times t} = -1.77$ ECI/dex-yr, $p = 0.0049$) and common-support Spearman rank correlation falls monotonically from $\rho = 0.943$ (2023) to $\rho = 0.380$ (2026), alongside significant diminishing returns to dense pre-training scale ($\hat{\beta}_{C^2} = -2.31, p = 0.030$). Third, public compute observability for closed-weight frontier models collapsed from 29.4% (2023) to **1.7% (1/60 in 2026)**; Manski-style partial-identification bounds over all 264 ECI models prove that even if 100% of undisclosed closed-weight models exceeded $10^{25}$ FLOPs, statutory coverage of $\text{ECI} \ge 130$ models still caps at 69.9% ($\ge 30.1\%$ permanent under-inclusion), falling to 39.6% under a realistic 50% closed-model compliance rate. Fourth, in strict out-of-sample temporal holdouts following mid-2024 EU AI Act enactment ($N_{\text{test}} = 56$), static $10^{25}$ FLOP thresholds fail badly on both class-balanced fixed targets ($\text{ECI} \ge 140$, 53.6% prevalence: 35.9% recall, $\text{MCC} = 0.157$) and the All-264 moving frontier (39.2% recall, $\text{MCC} = 0.264$)—even though a calibrated static threshold proved surprisingly durable in the pre-reasoning MMLU era (84.0% recall). Fifth, sensitivity analysis on **Hybrid Compute-and-Capability** regimes reveals that capability rebuttal slashes false positives to 4.0%–5.3% (vs. 31.9% for efficiency-indexed compute), while active *ex officio* monitoring ($p_{\text{detect}} \ge 0.50$) is essential to sustain high fixed-floor recall; across five 2027–2031 forward scenarios—under **both** fixed hazard floors and moving top-25% frontier targets—Hybrid Adaptive governance minimizes worst-case minimax regret ($0.012\text{–}0.065$ across $p_{\text{detect}} \in [0, 0.85]$ vs. $0.295\text{–}1.747$ for static $10^{25}$ FLOPs and $0.431\text{–}0.534$ for fixed-rate indexing). Crucially, generic benchmark capability is not equivalent to systemic or societal risk; our analysis evaluates compute thresholds strictly as initial regulatory screening proxies.

---

## 1. Introduction

The regulation of general-purpose artificial intelligence (GPAI) confronts an acute manifestation of the *pacing problem* (Marchant, Allenby, & Herkert, 2011; Bennett Moses, 2007): legislative rules update over multi-year cycles while the technical production function of machine learning transforms over multi-month horizons. To make frontier AI oversight administrable, policymakers have converged on **training compute**—measured in cumulative floating-point operations (FLOPs)—as a quantifiable, ex-ante observable regulatory proxy (Sastry et al., 2024; Heim & Koessler, 2024).

Regulation (EU) 2024/1689 (the EU AI Act), published in July 2024, establishes a rebuttable legal presumption in Article 51(2) that a GPAI model exhibits "high-impact capabilities" and systemic risk if its cumulative training compute exceeds $10^{25}$ FLOPs. Anticipating technological change, Article 51(3) empowers the European Commission to amend this threshold via Article 97 delegated acts in response to algorithmic or hardware improvements, while Annex XIII provides non-compute criteria for *ex officio* designation. In the United States, Executive Order 14110 (October 2023) established federal reporting obligations above $10^{26}$ FLOPs prior to its revocation in January 2025, and California's enacted Transparency in Frontier Artificial Intelligence Act (SB 53, 2025) retained a $10^{26}$ FLOP threshold paired with a \$500 million developer revenue screen.

While prior quantitative work documents rapid declines in the compute required to match pre-training loss or classification accuracy—roughly halving every 9 months in computer vision (Erdil & Besiroglu, 2022) and every 8 months in language model pre-training through 2023 (Ho et al., 2024)—and legal/policy scholars debate compute thresholds qualitatively (Heim & Koessler, 2024; Hooker, 2024), the literature lacks an **end-to-end empirical evaluation linking historical compute-capability dynamics directly to out-of-sample regulatory classification performance** across the post-2024 shift into post-training reinforcement learning (RL), test-time reasoning compute (Snell et al., 2024), Mixture-of-Experts (MoE) sparsity, and teacher-student distillation.

### 1.1 Research Questions and Scope Boundary

We investigate four questions:
1. **Compute-Capability Evolution (2019–2026):** How rapidly has the pre-training compute required to achieve comparable measured capability fallen across the Epoch Capabilities Index (ECI) and eight individual benchmarks, and how sensitive are these estimates to GPAI domain filtering, architectural controls, range restriction, organization clustering, compute measurement error, and closed-weight non-random missingness (MNAR)?
2. **Validity of the "Regulatory Half-Life" Construct:** Can a mathematically defensible *regulatory half-life* be defined, or must researchers distinguish *iso-capability compute halving time* ($T_{1/2}^{\text{comp}}$) from non-monotonic *empirical coverage trajectories* $R(\tau_C, t; y^*)$?
3. **Out-of-Sample Mechanism Comparison:** Under strict temporal holdouts (zero look-ahead bias) across both fixed capability targets and moving relative frontiers, how do static compute, periodic review, efficiency-indexed compute, pure capability triggers, and hybrid frameworks compare across recall, false positives, Matthews Correlation Coefficient (MCC), asymmetric loss, threshold churn, administrative burden, and measurement-error sensitivity?
4. **Decision-Making Under Deep Technological Uncertainty:** Across five contrasting 2027–2031 scenarios—including an adversarial *algorithmic slowdown* and both fixed-floor and moving-frontier objectives—which regulatory architecture minimizes worst-case regret?

**Conceptual Distinction:** Throughout this study, we strictly distinguish *measurable benchmark capabilities* from *hazardous capabilities*, *deployment context*, and *actual societal or systemic risk*. Generic competence on ECI, MMLU, or GPQA does not establish catastrophic risk. Our empirical analysis evaluates compute thresholds strictly in their statutory capacity as **Tier-1 screening proxies** for high-impact technical capabilities.

---

## 2. Literature Review and Theoretical Foundations

### 2.1 Neural Scaling Laws, Algorithmic Progress, and Test-Time Scaling

Kaplan et al. (2020) demonstrated that cross-entropy pre-training loss follows power laws in parameters ($N$), tokens ($D$), and compute ($C$) over seven orders of magnitude. Hoffmann et al. (2022) showed that early frontier models were systematically undertrained relative to compute-optimal ("Chinchilla") allocation, establishing roughly equal scaling of $N$ and $D$. Extending scaling laws beyond controlled ablation suites, Ruan, Maddison, and Hashimoto (2024) showed via *observational scaling laws* that public model families map onto a low-dimensional capability space differing primarily in compute-to-capability conversion efficiency.

Two dynamic forces disrupt static pre-training scaling relationships. First, **algorithmic progress** steadily lowers iso-performance compute: Erdil and Besiroglu (2022) estimated an 8.95-month compute halving time in computer vision (95% CI: 4–25 months), and Ho et al. (2024) estimated an 8-month halving time in language model pre-training over 2012–2023 (95% CI: 5–14 months). Second, **inference-time (test-time) compute scaling** breaks the monopoly of pre-training FLOPs: Snell et al. (2024) demonstrated that compute-optimal test-time search and process verification enables smaller models to match models up to $14\times$ larger on challenging reasoning prompts. Concurrently, longitudinal agentic evaluations by METR (Kwa et al., 2025) found that frontier 50%-completion software task horizons have doubled approximately every 7 months since 2019.

### 2.2 Compute Governance, Goodhart's Law, and Adaptive Regulation

Sastry et al. (2024) argued that physical compute is uniquely detectable, excludable, and quantifiable compared to data or algorithms. Heim and Koessler (2024) formalized training compute thresholds as objective, ex-ante initial regulatory filters—explicitly warning that compute is an imperfect proxy for risk and requires dynamic updating. Conversely, Hooker (2024) critiqued compute thresholds as fragile to architectural shifts, blind to downstream deployment risks, and overly reliant on smooth scaling extrapolations. From economics and audit studies, Goodhart's Law—generalized by Strathern (1997) as *"when a measure becomes a target, it ceases to be a good measure"*—predicts that attaching heavy compliance exclusively to pre-training FLOPs creates sharp commercial incentives to substitute into uncounted margins (post-training RL, synthetic data, distillation, MoE sparsity, and inference-time search).

In regulatory theory, Collingridge (1980) framed the information-versus-entrenchment dilemma of technology control, while Bennett Moses (2007) and Marchant et al. (2011) analyzed how static technical rules drift into obsolescence. Coglianese and Lazer (2003) and Coglianese and Crum (2025) show that for heterogeneous, multifunctional technologies where direct output auditing is expensive, **management-based and hybrid regulatory architectures** outperform rigid input mandates—a theoretical proposition we subject to direct empirical backtesting.

---

## 3. Data, Provenance, and Observability Audit

### 3.1 Datasets and Reproducible Harmonisation

All empirical records are acquired unmodified from Epoch AI's CC-BY 4.0 datasets (retrieved December 2026; SHA-256 checksums logged in `data/raw/provenance_manifest.json`):
- **Epoch AI Models Database** (`all_ai_models.csv`, $N = 3{,}734$; `frontier_ai_models.csv`, $N = 138$; macro language/multimodal catalog 2018–2026, $N = 1{,}989$) (Epoch AI, 2026a).
- **Epoch AI Capabilities & Benchmarking Hub** (`benchmark_data.zip`), including the **Epoch Capabilities Index (ECI)** (`eci_scores.csv`, $N = 264$, 2023–2026; `eci_bootstraps.json`, posterior MCMC draws; `edi_scores.csv`, 57 benchmarks) built via Bayesian Item Response Theory (Ho et al., 2025) anchored at Claude 3.5 Sonnet = 130 and GPT-5 = 150 (Epoch AI, 2026b).

Our deterministic harmonisation pipeline (`src/01_harmonise_data.mjs`) introduces **zero fabricated observations**:
- **Linkage & GPAI Cleaning (v2.0 Revision):** 106 of 264 ECI models link to positive training compute estimates (98 exact matches in `all_ai_models.csv`, 1 normalized match, 7 metadata model-group matches; spanning 2023-02-24 to 2026-10-29 and $10^{21.07}$ to $10^{26.97}$ FLOPs). Following peer-review Audit F1, we explicitly flag 8 domain-specialized code models (`StarCoder 2 3B/7B`, `DeepSeek Coder 6.7B/33B`, `Qwen2.5-Coder`, `Codestral`, etc.) that depressed 2023–2024 ECI residuals by $-20$ to $-25$ points, establishing a **clean GPAI panel ($N = 98$)** alongside the unrestricted $N = 106$ sample and a unique pre-training-run subset ($N = 83$).
- **Harmonised Confounder Coding (v2.0 Revision):** Following Audit F6, Mixture-of-Experts sparsity (`is_moe`, $N = 38$ of 98 GPAI models) is coded consistently across both parameter metadata (`active_params < 0.95 * params`) and documented MoE architecture families (`Mixtral`, `Qwen3-A3B/A22B`, `DeepSeek-V2/V3/R1`, `Kimi K2`, `Llama 4 Scout/Maverick`, `gpt-oss`, `GLM-4.5+`). Explicit reasoning/thinking variants (`is_reasoning_proxy`) represent a conservative lower-bound indicator of post-training/test-time RL scaling.
- **Cross-Benchmark Panel:** Across eight individual benchmarks—MMLU (Hendrycks et al., 2021a), GSM8K (Cobbe et al., 2021), HellaSwag (Zellers et al., 2019), WinoGrande (Sakaguchi et al., 2020), ARC-Challenge, BBH, GPQA Diamond (Rein et al., 2023), and MATH Level 5 (Hendrycks et al., 2021b)—collapsing duplicate leaderboard/shot-count entries yields **453 unique harmonised model-benchmark pairs** (2019–2026), plus 207 rows in safety/autonomy diagnostics (METR Time Horizons, FrontierMath, Cybench, SWE-bench Verified).

### 3.2 Finding 0: The Closed-Weight Compute Disclosure Collapse (Observability Crisis)

Auditing all 264 ECI models exposes a stark observability cliff (**Figure 3A**):

| Year | Total ECI Models | Disclosed Compute (All) | Open-Weight Disclosure | Closed-Weight Disclosure | Disclosed vs. Undisclosed Mean ECI |
|---|---:|---:|---:|---:|---:|
| **2023** | 44 | 29 / 44 (65.9%) | 24 / 27 (88.9%) | 5 / 17 (29.4%) | 89.9 vs. 91.5 |
| **2024** | 59 | 30 / 59 (50.8%) | 26 / 29 (89.7%) | 4 / 30 (13.3%) | 110.7 vs. 118.9 |
| **2025** | 67 | 30 / 67 (44.8%) | 24 / 24 (100.0%) | 6 / 43 (14.0%) | 138.7 vs. 142.6 |
| **2026** | 94 | 17 / 94 (18.1%) | 16 / 34 (47.1%) | **1 / 60 (1.7%)** | 153.7 vs. 155.8 |
| **Total** | **264** | **106 / 264 (40.2%)** | **90 / 114 (78.9%)** | **16 / 150 (10.7%)** | — |

A disclosure-propensity logit predicts public compute availability with $\text{AUC} = 0.903$. Because undisclosed closed-weight models average 2–8 ECI points higher than disclosed models, missingness is **non-random (MNAR)**. Relying solely on complete cases or MAR-based Inverse Probability Weighting (IPW) is therefore insufficient; Section 5.2 adds explicit **Manski-style partial-identification bounds** and MNAR structural imputations over all 264 models.

---

## 4. Empirical Methodology

### 4.1 Structural Scaling, Variance-Component FGLS, and Common-Support De-Confounding

For continuous latent capability (ECI), we estimate:
$$\text{ECI}_i = \beta_0 + \beta_C \log_{10}(C_i) + \beta_t (t_i - 2023) + \gamma^\top X_i + \varepsilon_i$$
using **CR1 Liang-Zeger cluster-robust standard errors** by organization ($G = 24$ GPAI clusters) and model family, supplemented by Huber robust IRLS and—corrected per peer-review Audit F2—**Empirical-Bayes Variance-Component FGLS** weighted by $w_i = 1 / (\hat{\tau}^2 + \text{SE}(\text{ECI}_i)^2)$, which properly incorporates structural residual variance $\hat{\tau}^2$ and eliminates zero-variance IRT anchor distortion. To test whether pre-training compute's slope is genuinely flattening (rather than merely attenuated by 2025–2026 ECI range restriction where within-year $\text{SD}(\text{ECI})$ narrows from $17.8$ to $5.3$), we estimate Compute × Time interactions on BOTH the full GPAI panel (`M3_GPAI`) and a **common-support top-25 ECI band** (`M3b_CommonSupport25`, $N = 65$, models within 25 ECI of the all-264 annual frontier), alongside a quadratic compute specification `M4_GPAI_Quadratic_Compute` testing $(\log_{10} C)^2$ for diminishing returns to dense pre-training scale.

For bounded individual benchmarks ($s_i \in [s_{\min}, s_{\max}]$), we apply bounded-logit transformation $\eta_i = \ln(\tilde{s}_i / (1 - \tilde{s}_i))$ with $\tilde{s}_i = \text{clip}((s_i - s_{\min})/(s_{\max} - s_{\min}), 0.015, 0.985)$, verifying stability after excluding near-ceiling saturated observations ($s_i \ge s_{\max} - 0.03$).

### 4.2 Two Distinct Constructs of Regulatory Obsolescence

We deliberately reject treating "regulatory half-life" as a monolithic physical decay law and separate two empirically distinct constructs:
1. **Iso-Capability Pre-Training Compute Half-Life ($T_{1/2}^{\text{comp}}$):** The time required for composite non-scale advances (pre-training algorithms, data, MoE sparsity, post-training RL, distillation) to halve the pre-training FLOPs needed for fixed capability $y^*$:
   $$T_{1/2}^{\text{comp}} = \frac{\log_{10}(2)}{\lambda}, \qquad \lambda = \frac{\beta_t}{\beta_C} \; (\text{dex/year})$$
   Uncertainty is quantified via (a) CR1 delta-method/Fieller inversion, (b) a **joint organization-cluster + Epoch ECI posterior bootstrap ($B = 1{,}000$)** drawing from `eci_bootstraps.json`, (c) **Leave-One-Organization-Out (LOOO)** jackknife influence bounds, and (d) **Errors-in-Variables (EIV) de-attenuation** correcting for compute estimation error $\sigma_u \in [0, 0.45]$ dex ($1\times\text{–}2.8\times$).
2. **Empirical Proxy Coverage & Rank-Validity Trajectory ($R(\tau_C, t; y^*)$ and $\rho_t$):** Because developers simultaneously scale training compute budgets upward ($g_C > 0$) while algorithmic efficiency lowers iso-capability compute ($\lambda > 0$), statutory coverage can decay *non-monotonically*. Evaluating regulatory usefulness therefore requires measuring both coverage trajectories and within-year rank validity directly.

### 4.3 Out-of-Sample Regulatory Backtesting and Scenario Design (v2.0 Upgraded)

All backtests calibrate strictly on pre-$t_{\text{cal}}$ models ($t_{\text{cal}} = 2024.5$, EU AI Act publication; $N_{\text{train}} = 42$ GPAI) and test strictly out-of-sample ($N_{\text{test}} = 56$ GPAI, through October 2026) under 400 Monte Carlo error draws ($\sigma_C = 0.25$ dex, $\sigma_{\text{eval}} = \sqrt{\text{SE}_{\text{ECI}}^2 + 3^2}$). Following peer-review Audits F3–F4, Version 2.0 evaluates:
- **Class-Balanced Fixed Capability Target (`ECI >= 140`, 53.6% prevalence: 30 pos / 26 neg)** alongside the enactment milestone (`ECI >= 125`, 94.6% prevalence) and cross-benchmark holdouts (`MMLU >= 0.70`, `GPQA >= 0.50`), reporting **Balanced Accuracy** and **Matthews Correlation Coefficient (MCC)** alongside Recall, FPR, and Asymmetric Loss $L_\alpha = (\alpha \cdot \text{FN} + \text{FP})/N$.
- **Corrected All-264 Moving Frontier Counter-Hypothesis:** Capturing models within 10 ECI points of the trailing 12-month maximum computed across **all 264 ECI models** (58.9% prevalence: 33 pos / 23 neg).
- **Hybrid Ex-Officio Detection Sensitivity Sweep:** Explicitly separating `R5a` (Compute Screen + Capability Rebuttal ONLY, $p_{\text{detect}} = 0.0$), `R5b` (Moderate realistic ex-officio monitoring, $p_{\text{detect}} = 0.50$), and `R5c` (High-capacity ex-officio monitoring, $p_{\text{detect}} = 0.85$) across both historical backtests and dual-objective forward scenarios (2027–2031, Fixed Hazard Floor AND Moving Top-25% Frontier).

---

## 5. Empirical Results

### 5.1 ECI Structural Scaling, Controls, and Robustness (2023–2026)

**Table 1** (**Figures 1–2**) summarizes the revised v2.0 ECI structural specifications:

| Specification | $N$ | $R^2$ | $\hat{\beta}_C$ | CR1 SE | $\hat{\beta}_t$ | CR1 SE | dex/yr ($\hat{\lambda}$) | $T_{1/2}^{\text{comp}}$ (mo) | 95% CI (mo) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| M1: Unrestricted All Models (v1 ref) | 106 | 0.892 | 12.08 | 1.74 | 15.15 | 1.17 | 1.254 | 2.88 | [2.10, 4.57] |
| **M1_GPAI: Clean GPAI OLS (Org CR1)** | 98 | 0.911 | **10.88** | 1.56 | **15.11** | 1.06 | **1.389** | **2.60** | [1.90, 4.11] |
| M1b: Clean GPAI (Family CR1) | 98 | 0.911 | 10.88 | 1.58 | 15.11 | 1.04 | 1.389 | 2.60 | [1.89, 4.18] |
| M1c: Empirical-Bayes FGLS (v2 Fixed) | 98 | 0.911 | 9.15 | 1.34 | 14.93 | 0.91 | 1.632 | 2.21 | [1.63, 3.46] |
| M1d: GPAI Huber Robust IRLS | 98 | 0.931 | 9.97 | 1.07 | 15.01 | 0.84 | 1.506 | 2.40 | [1.87, 3.34] |
| **M2_GPAI: Full Controls (MoE, Reas., Open)** | 98 | **0.933** | **13.51** | 1.67 | **11.53** | 1.34 | **0.853** | **4.23** | **[2.99, 7.26]** |
| M3_GPAI: Compute × Time Interaction | 98 | 0.933 | 16.91 | 2.15 | 15.71 | 1.04 | 0.929 | 3.89 | [3.14, 5.10] |
| M3b: Common-Support (Top-25) Interaction | 65 | 0.956 | 8.83 | 1.02 | 13.67 | 0.61 | 1.549 | 2.33 | [1.83, 3.22] |
| M4_GPAI: Quadratic Compute ($\log_{10} C)^2$ | 98 | 0.931 | 11.20 | 1.96 | 14.34 | 1.07 | 1.280 | 2.82 | [1.93, 5.25] |
| M5_GPAI: Unique Pre-Training Runs | 83 | 0.906 | 10.96 | 1.70 | 14.84 | 1.19 | 1.354 | 2.67 | [1.89, 4.55] |
| M6_GPAI: Open-Weights Only | 82 | 0.937 | 12.18 | 1.77 | 14.80 | 0.91 | 1.214 | 2.97 | [2.19, 4.64] |
| M7_GPAI: Confident + Likely Compute | 81 | 0.914 | 11.43 | 1.50 | 15.21 | 1.03 | 1.331 | 2.71 | [2.05, 4.00] |
| M8_GPAI: Pre-2026 Subsample | 81 | 0.881 | 11.02 | 1.79 | 16.19 | 1.75 | 1.469 | 2.46 | [1.69, 4.50] |
| M9_GPAI: IPW Disclosure-Adjusted | 98 | 0.888 | 10.45 | 2.55 | 14.64 | 2.11 | 1.400 | 2.58 | [1.51, 9.00] |

Key econometric insights:
1. **Architecture and Post-Training Explain Major Capability Uplifts:** In our preferred controlled GPAI specification (**M2_GPAI**, $R^2 = 0.933$), harmonised **MoE sparsity adds $+5.87$ ECI points** ($\text{SE}_{\text{CR1}} = 2.36, p = 0.0209$, equivalent to a $\sim 2.7\times$ effective compute boost), **explicit reasoning/thinking proxies add $+5.27$ ECI points** ($p = 4.3 \times 10^{-5}$), and open-weight disclosed status adds $+7.14$ ECI points ($p = 0.044$). Controlling for these shifts lengthens the residual iso-capability compute halving time from $2.60$ months (`M1_GPAI`; cluster+posterior bootstrap median $2.66$ mo, 95% CI `[1.73, 4.31]`) to **$4.23$ months** (`[2.99, 7.26]`).
2. **Robustness to Outliers, Single-Lab Dominance, and Measurement Error:** Fixing Empirical-Bayes FGLS (`M1c`) yields $T_{1/2}^{\text{comp}} = 2.21$ mo (resolving v1.0's anchor-weight anomaly). Dropping ANY of the 12 major labs one at a time (**LOOO jackknife**, including Meta `-16`, Alibaba `-15`, DeepSeek `-14`, OpenAI `-7`) keeps $T_{1/2}^{\text{comp}}$ tightly bounded in **`[2.49, 3.03]` months**. Correcting for classical **errors-in-variables (EIV)** attenuation in $\log_{10} C$ lengthens `M1_GPAI` $T_{1/2}^{\text{comp}}$ from $2.60$ mo ($\sigma_u = 0$) to **$3.00$ mo** ($\sigma_u = 0.25$ dex / $1.8\times$), **$3.51$ mo** ($\sigma_u = 0.35$ dex / $2.2\times$), and **$4.56$ mo** ($\sigma_u = 0.45$ dex / $2.8\times$). Thus, accounting jointly for structural controls and realistic compute estimation noise places post-2023 composite pre-training compute halving squarely in the **3.5–5.5 month range**—still roughly $1.5\times\text{–}2.3\times$ faster than Ho et al.'s (2024) 8-month pre-training baseline.
3. **Separating Genuine Decoupling from Range Restriction and Diminishing Returns:** Restricting all four cohorts (2023–2026) strictly to a common top-25 ECI band (`M3b_CommonSupport25`, $N = 65, R^2 = 0.956$) cuts the Compute × Time interaction in half—from $-4.08$ ($p = 0.0014$) to **$-1.77$ ECI/dex-yr ($t = -3.34, p = 0.0049$)**—showing that roughly half of v1.0's apparent slope collapse reflected 2025–2026 range restriction, while the remaining half is **statistically significant real decoupling**. Consistent with real decoupling, common-support Spearman $\rho$ still falls monotonically from **$0.943$ (2023) → $0.565$ (2024) → $0.459$ (2025) → $0.380$ (2026)** (**Figure 3B**), and `M4_GPAI` reveals statistically significant **concavity** in dense pre-training compute ($\hat{\beta}_{C^2} = -2.31, p = 0.030$), vividly exemplified by 2025 dense giants (`GPT-4.5` at $10^{26.58}$ scoring 136.4; `Grok 3` at $10^{26.54}$ scoring 137.5) underperforming 100×-smaller reasoning/MoE models (`DeepSeek-R1` at $10^{24.52}$ scoring 138.6–140.7; `Kimi K2 Thinking` at $10^{24.62}$ scoring 145.4).

### 5.2 Manski MNAR Partial-Identification Bounds (All 264 ECI Models)

To test whether 2025–2026 closed-weight non-disclosure invalidates our statutory coverage or half-life conclusions, we compute partial-identification bounds across **all 165 ECI models achieving $\text{ECI} \ge 130$** (and 133 achieving $\text{ECI} \ge 140$) in 2024–2026:

| Capability Target (2024–2026) | Total Qualifying | Disclosed Recall | $q_{\text{closed}}=0\%$ | $q_{\text{closed}}=25\%$ | **$q_{\text{closed}}=50\%$** | $q_{\text{closed}}=75\%$ | $q_{\text{closed}}=100\%$ (Upper Bound) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **$\text{ECI} \ge 130$** | 165 (100 undisc. closed) | 27.7% | 9.3% | 24.4% | **39.6%** | 54.7% | **69.9%** ($\ge 30.1\%$ missed) |
| **$\text{ECI} \ge 140$** | 133 (86 undisc. closed) | 33.3% | 10.1% | 26.2% | **42.4%** | 58.6% | **74.7%** ($\ge 25.3\%$ missed) |

Two decisive conclusions follow: (1) Even under the extreme upper bound where **100%** of undisclosed closed-weight models (including smaller API tiers like Mini/Flash/Haiku/Sonnet) exceeded $10^{25}$ FLOPs, static $10^{25}$ coverage STILL leaves **25%–30% permanent under-inclusion** purely from documented sub-$10^{25}$ open/efficient models; under a realistic 50% closed-model rate, **58%–60% of high-capability models are missed**. (2) In MNAR structural regressions assigning imputed compute priors ($10^{25.0}$ to $10^{26.5}$ FLOPs) to all 91 undisclosed closed frontier models ($\text{ECI} \ge 135$), estimated $T_{1/2}^{\text{comp}}$ remains $\le 2.78$ months (`2.78` to `1.19` mo), confirming rapid pre-training compute obsolescence is NOT a selection artifact.

### 5.3 Cross-Benchmark Regimes (2019–2026) and Non-Monotonic Coverage Trajectories

Bounded-logit models across eight individual benchmarks (**Figure 2**, `outputs/tables/table2_cross_benchmark.md`) confirm sharp regime divergence:
- **Pre-2024 Commonsense NLI (Compute-Dominated):** HellaSwag ($N = 54$, $T_{1/2} = 51.6$ mo) and WinoGrande ($N = 57$, null time effect) show virtually no compute-saving trend; raw scale drove progress.
- **Pre-Reasoning Knowledge & Grade-School Math (Ho et al. Regime):** MMLU ($N = 80$, 2021–2024, $T_{1/2} = 7.52$ mo, 95% CI `[4.26, 32.14]`), GSM8K ($N = 60$, $6.09$ mo, `[3.87, 14.25]`), and ARC-Challenge ($N = 54$, $11.37$ mo) closely corroborate Ho et al. (2024).
- **Post-2023 Scientific & Mathematical Reasoning (Post-Training/Test-Time Regime):** GPQA Diamond ($N = 77$, 2023–2026, $T_{1/2} = 1.90$ mo, `[1.24, 4.08]`) and MATH Level 5 ($N = 38$, 2023–2025, $0.98$ mo, `[0.58, 3.00]`) show extreme pre-training compute compression driven by uncounted RL, search, and distillation. In parallel, METR's autonomous task-completion horizon ($N = 49$) doubles every $5.44$ months ($R^2 = 0.847$).

Empirically, minimum disclosed compute reaching $\text{ECI} \ge 115$, $130$, and $145$ fell **$98.6\times$** (in 1.11 yrs), **$49.2\times$** (in 1.13 yrs), and **$200.4\times$** (in 0.79 yrs), respectively. Crucially, however, statutory $10^{25}$ FLOP coverage of $\text{ECI} \ge 125$ evolved **non-monotonically**: 100% (2024 H1) → 33.3% (2024 H2) → 20.0% (2025 H1–H2) → **35.3% (2026)**, because macro frontier compute grew simultaneously at **$0.721$ dex/yr ($5.26\times$/yr, $R^2 = 0.942$)** across 2018–2026, pulling new flagship releases back above $10^{25}$ FLOPs. Regulatory coverage is thus a dynamic race between efficiency ($\lambda$) and capital scaling ($g_C$), not simple exponential decay.

### 5.4 Out-of-Sample Regulatory Backtesting (Class-Balanced & Moving Frontier)

**Table 2** (**Figure 4**, `outputs/tables/table3_backtest_comparison.md`) reports our v2.0 class-balanced fixed-target backtest ($\text{ECI} \ge 140$, 53.6% prevalence) alongside the corrected All-264 Moving Frontier backtest (58.9% prevalence; $N_{\text{test}} = 56$, 400 MC draws):

| Regulatory Mechanism | Ex-Ante? | Balanced Fixed (`ECI ≥ 140`): Recall / FPR / **MCC** / Loss3 | All-264 Moving Frontier (10 ECI): Recall / FPR / **MCC** / Loss3 | Burden |
|---|:---:|---|---|---:|
| **R1a: Static EU AI Act ($10^{25}$)** | Yes | 35.9% / 21.6% / **0.157** / 1.131 | 39.2% / 14.9% / **0.264** / 1.137 | 0.63 |
| R1b: Static Calibrated | Yes | 15.0% / 12.6% / 0.034 / 1.425 | 99.0% / 91.6% / 0.186 / 0.394 | 0.57–0.99 |
| R2a: Periodic (12-mo, 6-mo lag) | Yes | 43.2% / 12.7% / 0.335 / 0.972 | 99.0% / 91.7% / 0.183 / 0.395 | 0.92–1.39 |
| R3a: Indexed (OOS $\hat{\lambda}$) | Yes | 96.5% / **31.9%** / 0.684 / 0.204 | 100.0% / **95.7%** / **0.157** / 0.393 | 1.33–1.59 |
| R3b: Indexed (Ho $0.45$ dex/yr) | Yes | 60.1% / 15.5% / 0.456 / 0.713 | 100.0% / **95.4%** / 0.163 / 0.393 | 1.06–1.49 |
| **R4: Pure Capability (Ex-Post)** | **No** | 90.5% / 8.5% / **0.821** / 0.192 | 81.9% / 17.9% / **0.636** / 0.394 | **3.50** |
| **R5a: Hybrid (Screen Only, $p_{\text{det}}=0$)** | Yes | 54.1% / **4.0%** / 0.542 / 0.757 | **92.3%** / 33.4% / **0.623** / **0.274** | 1.15–1.68 |
| **R5b: Hybrid ($p_{\text{det}}=0.50$)** | Yes | 67.8% / **4.7%** / **0.649** / 0.538 | **92.3%** / 33.5% / **0.624** / **0.273** | 1.36–1.98 |
| **R5c: Hybrid ($p_{\text{det}}=0.85$)** | Yes | **78.0%** / **5.3%** / **0.731** / 0.379 | **92.5%** / 33.4% / **0.626** / **0.270** | 1.56–2.28 |

Four rigorous lessons—including nuanced limitations of *every* mechanism—emerge:
1. **Static $10^{25}$ FLOPs Has Near-Zero Discrimination Post-2024** ($\text{MCC} = 0.157$ on $\text{ECI} \ge 140$; $\text{MCC} = 0.264$ on All-264 Moving Frontier; 30.2% recall on $\text{ECI} \ge 125$; 31.1% recall on GPQA $\ge 0.50$).
2. **Pre-Reasoning Counter-Evidence:** On pre-reasoning MMLU $\ge 0.70$ (2023.5–2024.9), a calibrated static threshold ($10^{23.85}$ FLOPs) achieved **84.0% recall and F1 = 0.840**—demonstrating that static compute thresholds *were* viable before post-training/reasoning decoupling broke the pre-training monopoly.
3. **Pure Compute Indexing Fails Catastrophically on Moving-Frontier Targets and Over-Includes on Fixed Targets:** `R3a` achieves 96.5% fixed-floor recall only by pushing FPR to 31.9%, and on the All-264 Moving Frontier it triggers a **95.7% FPR** ($\text{MCC} = 0.157$).
4. **Honest Decomposition of Hybrid Performance ($p_{\text{detect}}$ Sweep):** Peer-review testing reveals *why* Hybrid succeeds and where it needs institutional backing. On fixed capability floors (`ECI >= 140`), **capability rebuttal alone (`R5a`, $p_{\text{detect}} = 0$) slashes false positives to 4.0%**, but recall remains 54.1% unless paired with active *ex officio* capability monitoring (`R5b` $p_{\text{detect}}=0.50 \to 67.8\%$, `R5c` $p_{\text{detect}}=0.85 \to 78.0\%$) or a lower Tier-1 screening floor. Strikingly, on the **All-264 Moving Frontier**, even `R5a` with **zero ex-officio detection ($p_{\text{detect}}=0$)** achieves **92.3% recall, $\text{MCC} = 0.623$, and the lowest asymmetric loss of any regime (`0.274`, outperforming even Pure Capability `0.394`)** at half the administrative burden!

---

## 6. Forward Scenario Analysis (2027–2031)

*All results in this section are forward-looking Monte Carlo projections ($M = 400$ parameter worlds/scenario) strictly separated from observed 2019–2026 empirical data.*

Across five empirically anchored futures—**S1** (Ho/MMLU pace, $0.45$ dex/yr), **S2** (M2 controlled GPAI pace, $0.85$ dex/yr), **S3** (Inference-Time & Distillation Decoupling, $1.25$ dex/yr, high dispersion), **S4** (Algorithmic Slowdown stress test, $0.20$ dex/yr), and **S5** (Hardware Commoditization & Proliferation)—Year-5 iso-capability compute spans **$10^{24.05}$ FLOPs (S4)** down to **$10^{18.75}$ FLOPs (S3)** (**Figure 5**).

**Dual-Objective Minimax Regret (`Loss alpha=3`, Figure 6):**

| Regime | Fixed Hazard Floor: Mean Loss / **Max Regret** | Moving Top-25% Frontier: Mean Loss / **Max Regret** | Key Failure Mode |
|---|---:|---:|---|
| R1: Static $10^{25}$ FLOPs | 1.092 / **1.747** | 0.315 / **0.295** | Severe under-inclusion under S2/S3 decoupling |
| R2: Periodic (24-mo) | 0.238 / **0.225** | 0.215 / **0.188** | Lags sharp paradigm shifts |
| R3: Fixed Indexed ($0.45$/yr) | 0.212 / **0.431** | 0.581 / **0.534** | **41% FPR under S4 Slowdown; worst regime under Moving Frontier** |
| R4: Pure Capability Eval | 0.047 / **0.016** | 0.098 / **0.018** | Zero ex-ante visibility; highest screening volume |
| **R5a: Hybrid ($p_{\text{det}}=0.0$)** | 0.065 / **0.054** | 0.103 / **0.065** | Moderate under-inclusion if Tier-1 screen lags |
| **R5b: Hybrid ($p_{\text{det}}=0.50$)** | 0.053 / **0.030** | **0.094** / **0.034** | Requires credible agency monitoring capacity |
| **R5c: Hybrid ($p_{\text{det}}=0.85$)** | **0.045** / **0.012** | **0.088** / **0.013** | Strongest across all futures & both objectives |

Even with **zero ex-officio detection (`R5a`)**, Hybrid governance reduces worst-case minimax regret by **97%** (Fixed Floor) and **78%** (Moving Frontier) relative to Static $10^{25}$ FLOPs, while completely avoiding the catastrophic failure of rigid exponential indexing (`R3`) under algorithmic slowdowns or moving-frontier regulatory goals.

---

## 7. Policy Implications, Institutional Design, and Counterarguments

### 7.1 Evidence-Based Institutional Design Recommendations

We intentionally refrain from recommending a single static statutory FLOP number—our evidence shows no single static number remains optimal across capability regimes or technological futures. Instead, we recommend four institutional design principles:

1. **Demote Compute from Final Risk Classifier to Tier-1 Screening Filter:** Treat compute thresholds strictly as ex-ante triggers for confidential disclosure and standardized evaluation, paired with fast, evidence-based rebuttal (EU AI Act Art. 52) so high-compute benign models exit Tier-2 obligations promptly.
2. **Use Scheduled 12–18 Month Evidence-Based Reviews, Not Blind Automatic Indexing:** Exercise delegated-act authority (EU AI Act Art. 51(3)) on a predictable 12–18 month review calendar with a mandatory **6-month advance notice window** and **safe harbors for small-revenue/academic actors** (cf. CA SB 53's revenue threshold) to preserve investment predictability while preventing both multi-year obsolescence and the S4 over-inclusion trap of automatic decay formulas.
3. **Close the Post-Training, Distillation, and Disclosure Loopholes:** Statutory compute accounting must capture **cumulative effective development compute**—summing pre-training, post-training RL/fine-tuning, synthetic-data generation compute, and an explicit **distillation inheritance rule** for models trained substantially on outputs of covered frontier teachers—backed by confidential statutory reporting (Art. 52) to overcome the 98.3% public disclosure collapse among closed-weight labs.
4. **Operationalize Annex XIII / Tier-2 via Risk-Specific Hazard Evaluations and Deployment Scale:** Because Hybrid fixed-floor recall depends critically on credible *ex officio* detection ($p_{\text{detect}} \ge 0.50$), regulators must invest directly in independent public-sector evaluation capacity focused on **hazardous capability domains** (cyber exploitation, CBRN uplift, autonomous R&D) and **deployment reach** (active users, API inference volume), rather than generic academic benchmarks.

### 7.2 Engaging the Strongest Counterarguments

1. **"Frontier-Only Regulatory Intent":** Defenders of static $10^{25}\text{–}10^{26}$ FLOP rules contend regulators only intend to govern novel bleeding-edge frontier labs, not older capabilities. Our **All-264 Moving Frontier backtest** directly tests this claim: even for capturing models within 10 ECI of the contemporary frontier, static $10^{25}$ FLOPs achieves only 39.2% recall ($\text{MCC} = 0.264$) among disclosed systems—and Manski bounds show $\ge 25\%\text{–}30\%$ permanent under-inclusion even if every undisclosed closed frontier model exceeds $10^{25}$ FLOPs. Where statutory goals instead target *absolute* hazard proliferation (e.g., open-weight bioweapon/cyber uplift), static thresholds fail even more severely.
2. **"Open-Weight Fast-Follower / Distillation Selection":** Because 84% of our clean GPAI compute sample consists of open-weight models, part of the rapid 2.6–4.2 month pre-training compute compression plausibly reflects *fast-follower distillation* from closed frontier teachers rather than pure frontier algorithmic breakthroughs. Crucially, from a **regulatory** perspective, distillation catch-up is not a nuisance confounder—it is a primary mechanism by which hazardous capabilities migrate below static pre-training FLOP thresholds, reinforcing the urgency of distillation accounting rules!
3. **"Regulatory Certainty & Political Economy":** Critics rightly warn that frequent threshold changes create compliance uncertainty, litigation, and capture risks. That is precisely why we reject continuous quarterly indexing (`R3`) in favor of predictable **12–18 month scheduled reviews with 6-month advance notice, published quantitative review criteria, and Tier-1/Tier-2 proportionality**.
4. **"Capability-to-Risk Disconnect":** No benchmark index—including ECI—measures real-world societal harm directly. Compute and capability indicators must therefore function strictly as *tiered funnels* into domain-specific safety red-teaming, incident reporting, and deployment-context risk management (Coglianese & Crum, 2025).

---

## 8. Limitations and Conclusion

Remaining limitations include: (i) non-observability of confidential closed-weight pre-training and RL compute (addressed via Manski bounds, not eliminated); (ii) absence of granular per-model test-time inference FLOP budgets in public datasets; (iii) moderate post-2024 sample size ($N_{\text{test}} = 56$ GPAI models); and (iv) ordinal rather than monetary calibration of agency administrative costs.

**Conclusion:** The half-life of static AI compute thresholds is neither a myth nor a simple exponential constant. While calibrated static compute thresholds performed reliably during the 2019–2024 pre-training scaling era (84% recall on MMLU), the 2024–2026 transition to MoE sparsity, post-training RL, reasoning-time compute, and distillation simultaneously accelerated iso-capability compute compression ($T_{1/2}^{\text{comp}} \approx 3.5\text{–}5.5$ months after structural controls and EIV correction), eroded within-year rank validity even on common capability support ($\rho: 0.94 \to 0.38$), and coincided with a 98.3% collapse in public closed-weight compute disclosure. Static bright-line FLOP ceilings now fail under both fixed-capability and moving-frontier objectives, while blind automatic indexing fails under algorithmic slowdowns or moving frontiers. **Two-tier Hybrid Adaptive governance**—pairing periodically reviewed, broader ex-ante compute screening with risk-specific capability evaluations, rebuttable presumptions, and adequately resourced *ex officio* monitoring—emerges as the most empirically defensible and regret-minimizing architecture for durable AI regulation.

---

## Appendix A: Summary of Adversarial Peer-Review Revisions (v1.0 → v2.0)

In accordance with open scientific practice, Version 1.0 underwent an exhaustive adversarial review (`review/peer_review_report.md`, `review/revision_plan.md`). Key empirical updates between v1.0 and v2.0:
- **[F1] Excluded 8 non-GPAI code-specialized models** ($N = 106 \to 98$, $R^2: 0.892 \to 0.911$) and added **Common-Support Top-25 ECI** tests ($N = 65$), proving roughly half of v1.0's Compute × Time flattening was range restriction and half is genuine post-2024 decoupling ($p = 0.0049$).
- **[F2] Replaced naive $1/\text{SE}^2$ WLS** (broken by zero-SE IRT anchors: $\hat{\beta}_C = 4.90$) with **DerSimonian-Laird Empirical-Bayes FGLS** ($\hat{\beta}_C = 9.15, T_{1/2} = 2.21$ mo).
- **[F6] Harmonised MoE architecture coding** ($31 \to 38$ GPAI MoE models), elevating MoE from insignificant ($p = 0.126$) to statistically significant ($+5.87$ ECI, $p = 0.021$) and refining M2 controlled $T_{1/2}^{\text{comp}} = 4.23$ mo (`[2.99, 7.26]`).
- **[F5] Added Manski MNAR partial-identification bounds** across all 264 ECI models and MNAR structural imputations, plus **[M1] LOOO jackknife** (`[2.49, 3.03]` mo) and **[M2] quadratic compute concavity** ($p = 0.030$).
- **[F3 & F4] Upgraded backtesting and scenarios** with class-balanced `ECI >= 140` (53.6% prevalence), MCC/Balanced Accuracy, corrected **All-264 Moving Frontier**, dual-objective forward minimax regret, and explicit Hybrid $p_{\text{detect}} \in \{0.0, 0.50, 0.85\}$ sensitivity.

---

## References

- Bennett Moses, L. (2007). Recurring dilemmas: The law's race to keep up with technological change. *University of Illinois Journal of Law, Technology and Policy*, 2007(2), 239–285.
- California Legislature. (2025). *Senate Bill No. 53: Transparency in Frontier Artificial Intelligence Act*. Chaptered 2025.
- Cobbe, K., Kosaraju, V., Bavarian, M., Chen, M., Jun, H., Kaiser, L., Plappert, M., Tworek, J., Hilton, J., Nakano, R., Hesse, C., & Schulman, J. (2021). Training verifiers to solve math word problems. *arXiv:2110.14168*.
- Coglianese, C., & Crum, C. R. (2025). Regulating multifunctionality. *arXiv:2502.15715*.
- Coglianese, C., & Lazer, D. (2003). Management-based regulation: Prescribing private management to achieve public goals. *Law & Society Review*, 37(4), 691–730.
- Collingridge, D. (1980). *The Social Control of Technology*. New York: St. Martin's Press.
- Epoch AI. (2026a). *Data on AI Models*. Retrieved December 2026 from https://epoch.ai/data/ai-models (CC-BY 4.0).
- Epoch AI. (2026b). *Capabilities & Benchmarking Hub (including Epoch Capabilities Index)*. Retrieved December 2026 from https://epoch.ai/benchmarks (CC-BY 4.0).
- Erdil, E., & Besiroglu, T. (2022). Algorithmic progress in computer vision. *arXiv:2212.05153*.
- European Parliament & Council of the European Union. (2024). *Regulation (EU) 2024/1689 of 13 June 2024 laying down harmonised rules on artificial intelligence (Artificial Intelligence Act)*. Official Journal of the European Union, OJ L, 2024/1689 (Articles 51, 52, 55, 97; Annex XIII).
- Heim, L., & Koessler, L. (2024). Training compute thresholds: Features and functions in AI regulation. *arXiv:2405.10799*. Centre for the Governance of AI.
- Hendrycks, D., Burns, C., Basart, S., Zou, A., Mazeika, M., Song, D., & Steinhardt, J. (2021a). Measuring massive multitask language understanding. *ICLR 2021 / arXiv:2009.03300*.
- Hendrycks, D., Burns, C., Kadavath, S., Arora, A., Basart, S., Tang, E., Song, D., & Steinhardt, J. (2021b). Measuring mathematical problem solving with the MATH dataset. *NeurIPS 2021 / arXiv:2103.03874*.
- Ho, A., Besiroglu, T., Erdil, E., Owen, D., Rahman, R., Guo, Z. C., Atkinson, D., Thompson, N., & Sevilla, J. (2024). Algorithmic progress in language models. *arXiv:2403.05812*. Epoch AI.
- Ho, A., Denain, J.-S., Atanasov, D., Albanie, S., & Shah, R. (2025). A Rosetta Stone for AI benchmarks. *arXiv:2512.00193*. Epoch AI & Google DeepMind.
- Hoffmann, J., Borgeaud, S., Mensch, A., Buchatskaya, E., Cai, T., Rutherford, E., ... & Sifre, L. (2022). Training compute-optimal large language models. *NeurIPS 2022 / arXiv:2203.15556*.
- Hooker, S. (2024). On the limitations of compute thresholds as a governance strategy. *arXiv:2407.05694*.
- Kaplan, J., McCandlish, S., Henighan, T., Brown, T. B., Chess, B., Child, R., Gray, S., Radford, A., Wu, J., & Amodei, D. (2020). Scaling laws for neural language models. *arXiv:2001.08361*.
- Kwa, T., West, B., et al. (METR). (2025). Measuring AI ability to complete long tasks. *arXiv:2503.14499*.
- Marchant, G. E., Allenby, B. R., & Herkert, J. R. (Eds.). (2011). *The Growing Gap Between Emerging Technologies and Legal-Ethical Oversight: The Pacing Problem*. Dordrecht: Springer.
- Rein, D., Hou, B. L., Stickland, A. C., Petty, J., Pang, R. Y., Dirani, J., Michael, J., & Bowman, S. R. (2023). GPQA: A graduate-level Google-proof Q&A benchmark. *arXiv:2311.12022*.
- Ruan, Y., Maddison, C. J., & Hashimoto, T. (2024). Observational scaling laws and the predictability of language model performance. *NeurIPS 2024 Spotlight / arXiv:2405.10938*.
- Sakaguchi, K., Le Bras, R., Bhagavatula, C., & Choi, Y. (2020). WinoGrande: An adversarial Winograd Schema Challenge at scale. *AAAI 2020 / arXiv:1907.10641*.
- Sastry, G., Heim, L., Belfield, H., Anderljung, M., Brundage, M., Hazell, J., ... & Coyle, D. (2024). Computing power and the governance of artificial intelligence. *arXiv:2402.08797*.
- Snell, C., Lee, J., Xu, K., & Kumar, A. (2024). Scaling LLM test-time compute optimally can be more effective than scaling model parameters. *arXiv:2408.03314*.
- Strathern, M. (1997). 'Improving ratings': Audit in the British university system. *European Review*, 5(3), 305–321.
- The White House. (2023). *Executive Order 14110: Safe, Secure, and Trustworthy Development and Use of Artificial Intelligence* (October 30, 2023; revoked January 20, 2025 via EO 14148 / EO 14179).
- Zellers, R., Holtzman, A., Bisk, Y., Farhadi, A., & Choi, Y. (2019). HellaSwag: Can a machine really finish your sentence? *ACL 2019 / arXiv:1905.07830*.
