# PAKKA? Evaluation Report

Captured: **2026-12-27T12:02:59.456Z** · Dataset: [eval/cases.json](../eval/cases.json) (6 cases: 6 dev / 0 held-out)

## Overall Comparison

| Pipeline | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN | Mean ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **PAKKA? v2** (105B + deterministic + Prism + GLM audit) | 6/6 | 83.3% | 100.0% | 90.9% | 83.3% | 1 | 0 | 946.5 | 1194 |

## Split Breakdown (PAKKA? v2)

| Split | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| dev | 6/6 | 83.3% | 100.0% | 90.9% | 83.3% | 1 | 0 |

## Category Breakdown (PAKKA? v2)

| Category | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ambiguous | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| financial | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| missing | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| multilingual | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| semantic_equiv | 1/1 | 0.0% | n/a | n/a | 0.0% | 1 | 0 |
| tax | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |

## Language Breakdown (PAKKA? v2)

| Language | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| bn | 1/1 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| en | 5/5 | 80.0% | 100.0% | 88.9% | 80.0% | 1 | 0 |
