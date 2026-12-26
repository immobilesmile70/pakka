# PAKKA? Evaluation Report

Captured: **2026-12-26T13:30:35.115Z** · Dataset: [eval/cases.json](../eval/cases.json) (60 cases: 40 dev / 20 held-out)

## Overall Comparison

| Pipeline | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN | Mean ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **PAKKA? v2** (105B + deterministic + Prism + GLM audit) | 60/60 | 97.7% | 95.5% | 96.5% | 90.0% | 1 | 2 | 1013 | 1468 |
| Sarvam 105B alone (baseline) | 59/60 | 86.3% | 100.0% | 92.6% | 71.2% | 7 | 0 | 1402 | 10639 |

## Split Breakdown (PAKKA? v2)

| Split | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| dev | 40/40 | 100.0% | 93.3% | 96.5% | 92.5% | 0 | 2 |
| heldout | 20/20 | 93.3% | 100.0% | 96.5% | 85.0% | 1 | 0 |

## Category Breakdown (PAKKA? v2)

| Category | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ambiguous | 7/7 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| code_mixed | 4/4 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| deadline | 8/8 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| missing | 7/7 | 100.0% | 85.7% | 92.3% | 57.1% | 0 | 1 |
| monetary | 10/10 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| multilingual | 11/11 | 100.0% | 87.5% | 93.3% | 81.8% | 0 | 1 |
| semantic_equiv | 7/7 | 50.0% | 100.0% | 66.7% | 85.7% | 1 | 0 |
| tax | 6/6 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |

## Language Breakdown (PAKKA? v2)

| Language | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| bn | 2/2 | 100.0% | 50.0% | 66.7% | 50.0% | 0 | 1 |
| en | 45/45 | 96.9% | 96.9% | 96.9% | 91.1% | 1 | 1 |
| gu | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| hi | 4/4 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| kn | 1/1 | n/a | n/a | n/a | 100.0% | 0 | 0 |
| ml | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| mr | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| or | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| pa | 1/1 | n/a | n/a | n/a | 100.0% | 0 | 0 |
| ta | 2/2 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| te | 1/1 | 100.0% | 100.0% | 100.0% | 0.0% | 0 | 0 |
