# Table 3. Out-of-Sample Balanced Backtest (ECI ≥ 140, 53.6% Prevalence) & All-264 Moving Frontier

## Panel A: Fixed Capability Target (ECI ≥ 140, N_test = 56, Pos = 30)

| Regime | Ex-Ante? | Recall | FPR | Bal. Acc | MCC | Loss (α=3) | Admin Burden |
|---|:---:|---:|---:|---:|---:|---:|---:|
| Static Compute (10^25 FLOP EU AI Act) | Yes | 35.9% | 21.6% | 57.1% | 0.157 | 1.131 | 0.63 |
| Static Compute (Calibrated 10^25.45) | Yes | 15.0% | 12.6% | 51.2% | 0.034 | 1.425 | 0.57 |
| Periodic Review (12-mo cycle, 6-mo lag) | Yes | 43.2% | 12.7% | 65.3% | 0.335 | 0.972 | 0.92 |
| Periodic Review (24-mo cycle, 6-mo lag) | Yes | 44.1% | 12.7% | 65.7% | 0.343 | 0.958 | 0.83 |
| Efficiency-Indexed (Pre-t0 lambda=1.06 dex/yr) | Yes | 96.5% | 31.9% | 82.3% | 0.684 | 0.204 | 1.33 |
| Efficiency-Indexed (Ho et al. 0.45 dex/yr) | Yes | 60.1% | 15.5% | 72.3% | 0.456 | 0.713 | 1.06 |
| Pure Capability Trigger (Ex-post Eval) | No | 90.5% | 8.5% | 91.0% | 0.821 | 0.192 | 3.50 |
| Hybrid (Compute Screen + Rebuttal Only, p_det=0.0) | Yes | 54.1% | 4.0% | 75.0% | 0.542 | 0.757 | 1.15 |
| Hybrid (+ Moderate Ex-Officio Catch, p_det=0.50) | Yes | 67.8% | 4.7% | 81.6% | 0.649 | 0.538 | 1.36 |
| Hybrid (+ High-Capacity Ex-Officio Catch, p_det=0.85) | Yes | 78.0% | 5.3% | 86.3% | 0.731 | 0.379 | 1.56 |

## Panel B: Moving Relative Frontier (Within 10 ECI of All-264 Trailing Frontier, N_test = 56, Pos = 33)

| Regime | Ex-Ante? | Recall | FPR | Bal. Acc | MCC | Loss (α=3) | Admin Burden |
|---|:---:|---:|---:|---:|---:|---:|---:|
| Static Compute (10^25 FLOP EU AI Act) | Yes | 39.2% | 14.9% | 62.1% | 0.264 | 1.137 | 0.63 |
| Static Compute (Calibrated 10^23.65) | Yes | 99.0% | 91.6% | 53.7% | 0.186 | 0.394 | 0.99 |
| Periodic Review (12-mo cycle, 6-mo lag) | Yes | 99.0% | 91.7% | 53.6% | 0.183 | 0.395 | 1.39 |
| Periodic Review (24-mo cycle, 6-mo lag) | Yes | 99.0% | 91.7% | 53.6% | 0.183 | 0.395 | 1.24 |
| Efficiency-Indexed (Pre-t0 lambda=1.06 dex/yr) | Yes | 100.0% | 95.7% | 52.1% | 0.157 | 0.393 | 1.59 |
| Efficiency-Indexed (Ho et al. 0.45 dex/yr) | Yes | 100.0% | 95.4% | 52.3% | 0.163 | 0.393 | 1.49 |
| Pure Capability Trigger (Ex-post Eval) | No | 81.9% | 17.9% | 82.0% | 0.636 | 0.394 | 3.50 |
| Hybrid (Compute Screen + Rebuttal Only, p_det=0.0) | Yes | 92.3% | 33.4% | 79.4% | 0.623 | 0.274 | 1.68 |
| Hybrid (+ Moderate Ex-Officio Catch, p_det=0.50) | Yes | 92.3% | 33.5% | 79.4% | 0.624 | 0.273 | 1.98 |
| Hybrid (+ High-Capacity Ex-Officio Catch, p_det=0.85) | Yes | 92.5% | 33.4% | 79.5% | 0.626 | 0.270 | 2.28 |
