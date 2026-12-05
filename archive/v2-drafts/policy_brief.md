# Policy Brief: Designing Durable Thresholds for Frontier AI Regulation

**Version 2.0 (Revised Following Adversarial Peer Review)**  
**Based on:** *The Half-Life of AI Regulation: An Empirical Evaluation of Compute-Based Regulatory Thresholds* (Working Paper v2.0, December 2026)  
**Audience:** EU AI Office (Article 51(3) Delegated-Act Review), UK AI Security Institute, US State & Federal Technology Regulators, OECD AI Policy Observatory

---

## Executive Summary

Static training-compute thresholds—such as the EU AI Act's **$10^{25}$ FLOP** systemic-risk presumption (Article 51(2)) and California SB 53's **$10^{26}$ FLOP** frontier threshold—no longer reliably separate high-capability AI systems from lower-capability systems. Using harmonised Epoch AI records spanning 2019–2026 (264 models on the Epoch Capabilities Index and 453 model-benchmark pairs across eight benchmarks), we find that after mid-2024, a static $10^{25}$ FLOP ceiling captures only **35.9% of disclosed GPAI models exceeding $\text{ECI} \ge 140$** (Matthews Correlation Coefficient $\text{MCC} = 0.157$, barely above chance) and only **39.2% of models within 10 ECI points of the contemporary All-264 frontier** ($\text{MCC} = 0.264$). Partial-identification bounds prove that even if 100% of undisclosed closed-weight models exceeded $10^{25}$ FLOPs, at least **25%–30% of high-capability models remain permanently under-included** (and ~60% under realistic closed-model assumptions).

Yet replacing static FLOP thresholds with a **blind automatic exponential decay formula** is equally flawed: if algorithmic progress slows, rigid indexing triggers **41% false-positive over-inclusion**, and if regulators target the moving frontier, rigid downward indexing performs **worse than doing nothing**. Policymakers should transition to a **Two-Tier Hybrid Adaptive Framework** combining periodically reviewed, broadened ex-ante compute screening (incorporating post-training RL and distillation) with risk-specific capability evaluations, fast rebuttal pathways, and adequately funded *ex officio* monitoring.

---

## Four Core Empirical Findings

1. **Pre-Training Compute Obsolescence Accelerated—Driven by Architecture, Post-Training RL, and Distillation:**
   - In the 2019–2024 pre-reasoning era, compute required for fixed MMLU performance halved every **7.5 months** (matching Ho et al., 2024), and a calibrated static threshold sustained **84% recall** over 18 months.
   - Across 2023–2026 general-purpose models ($N = 98$ clean GPAI), baseline pre-training compute halving accelerated to **2.6 months** (95% CI: `[1.9, 4.1]`), lengthening to **4.2 months** (`[3.0, 7.3]`, $R^2 = 0.933$) after controlling for Mixture-of-Experts sparsity ($+5.9$ ECI, $p = 0.021$), explicit reasoning/test-time proxies ($+5.3$ ECI, $p < 10^{-4}$), and openness—and **3.5–4.6 months** after correcting for $2.2\text{–}2.8\times$ compute measurement error.

2. **Pre-Training Compute Lost Cross-Sectional Rank Validity Even on Common Capability Support:**
   - Controlling explicitly for 2025–2026 benchmark range restriction (top-25 ECI band), within-year Spearman rank correlation between pre-training FLOPs and capability still fell monotonically from **0.943 (2023)** to **0.380 (2026)**, alongside statistically significant diminishing returns to dense pre-training scale ($p = 0.030$). Dense $10^{26.5}$-FLOP models (`GPT-4.5`, `Grok 3`) were outperformed by $100\times$-smaller reasoning/MoE models.

3. **Closed-Weight Public Compute Transparency Collapsed to 1.7% in 2026:**
   - Public compute disclosure among closed-weight ECI models fell from **29.4% (2023)** to **1.7% (1/60 in 2026)**. External standard-setters can no longer calibrate thresholds using public data; statutory confidential reporting (EU AI Act Art. 52) is essential.

4. **Hybrid Adaptive Governance Minimizes Regret—Provided Ex-Officio Monitoring Is Resourced:**
   - On class-balanced fixed targets ($\text{ECI} \ge 140$), Hybrid capability rebuttal slashes false positives to **4.0%–5.3%** (vs. 31.9% for efficiency-indexed compute), while achieving high recall requires realistic *ex officio* monitoring ($p_{\text{detect}} \ge 0.50$). On the contemporary **All-264 Moving Frontier**, even Hybrid with zero *ex officio* catch achieves **92.3% recall** and the **lowest asymmetric loss of any regime (`0.274`)**.
   - Across five 2027–2031 futures—evaluated under **both** fixed hazard floors and moving frontier objectives—Hybrid Adaptive governance cuts worst-case minimax regret by **78%–99%** relative to static $10^{25}$ FLOPs and **88%–97%** relative to fixed-rate indexing.

---

## Four Actionable Policy Recommendations

1. **Use Compute Thresholds Exclusively as Tier-1 Screening Triggers (Not Risk Determinations):** Trigger confidential reporting and standardized safety testing at Tier-1 compute thresholds, preserving rapid evidence-based rebuttal (Art. 52) so high-compute benign systems (e.g., scientific models) avoid unnecessary Tier-2 burdens.
2. **Institutionalize Predictable 12–18 Month Scheduled Reviews with Advance Notice:** Operationalize EU AI Act Article 51(3) delegated acts on a fixed 12–18 month review cycle with a **6-month advance notice window** and **small-developer/academic safe harbors** (e.g., revenue floors as in CA SB 53). Avoid automatic exponential calendar decay formulas, which severely over-include if algorithmic progress slows or if policy targets the moving frontier.
3. **Broaden Statutory Compute Definitions to Post-Training RL, Synthetic Data, and Distillation:** Close Goodhart's Law evasion by defining *cumulative development compute* to include post-training RL/fine-tuning, synthetic training data generation, and a **distillation inheritance rule** bringing smaller models substantially distilled from Tier-2 teachers into Tier-1 screening.
4. **Fund Independent Public-Sector Evaluation Capacity for Hazardous Capabilities and Deployment Scale:** Generic benchmarks (MMLU, GPQA, ECI) do not measure societal risk. Anchor Tier-2 obligations and Annex XIII *ex officio* designations to **domain-specific hazardous-capability evaluations** (cyber offense, CBRN uplift, autonomous R&D) and **deployment reach** (user scale and API inference volume), ensuring credible *ex officio* detection capacity ($p_{\text{detect}} \ge 0.50$).
