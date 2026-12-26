import type { Comparison } from "./compare";
import type { Language } from "./languages";

export type DemoScenarioId = "freelancer" | "contractor" | "rental";

export type DemoScenario = {
  id: DemoScenarioId;
  title: string;
  tag: string;
  summary: string;
  a: { text: string; language: Language };
  b: { text: string; language: Language };
  snapshotCapturedAt?: string;
  snapshot?: Comparison;
};

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    "id": "freelancer",
    "title": "Freelancer — Pricing, GST & Scope",
    "tag": "Services",
    "summary": "GST trap, revision count mismatch, missing IP handoff, vague deadline.",
    "a": {
      "language": "en",
      "text": "Website redesign for 5 pages. Total fee is ₹50,000 plus 18% GST. Includes 2 revision rounds. 50% advance to start, balance on launch. Delivery by month end."
    },
    "b": {
      "language": "en",
      "text": "Redesigning our 5-page website for ₹50,000 all-inclusive of GST. We need 4 revision rounds and editable Figma source files handed over. 30% advance, rest after launch. Launch within 2 weeks."
    },
    "snapshotCapturedAt": "2026-12-26T13:27:37.744Z",
    "snapshot": {
      "terms": [
        {
          "topic": "Price & GST",
          "category": "tax",
          "a": "INR 50000 + 18% GST",
          "b": "INR 50000 inclusive of GST",
          "sourceExcerptA": "₹50,000 plus 18% GST",
          "sourceExcerptB": "₹50,000 all-inclusive of GST",
          "status": "conflicting",
          "confidence": 0.98,
          "explanation": "One side is tax-inclusive and the other adds 18% tax on top.",
          "question": "Is the total fee INR 50,000 + 18% GST (INR 59,000) or INR 50,000 inclusive of GST?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "tax:mode-conflict"
          ],
          "financialImpact": {
            "summary": "At the stated 18% GST rate, exclusive adds ₹9,000 (₹59,000 total vs ₹50,000 all-inclusive).",
            "formula": "₹50,000 × 18% = ₹9,000",
            "amountDiff": 9000,
            "currency": "INR",
            "grounded": true
          }
        },
        {
          "topic": "Revisions",
          "category": "scope",
          "a": "2 revision rounds",
          "b": "4 revision rounds",
          "sourceExcerptA": "2 revision rounds",
          "sourceExcerptB": "4 revision rounds",
          "status": "conflicting",
          "confidence": 0.97,
          "explanation": "Quantity differs by 2 revision(s) (2 vs 4).",
          "question": "How many revision rounds are included in the fee: 2, 4, or another number?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "quantity:parsed",
            "quantity:diff"
          ]
        },
        {
          "topic": "Advance Payment",
          "category": "payment",
          "a": "50% advance",
          "b": "30% advance",
          "sourceExcerptA": "50% advance to start",
          "sourceExcerptB": "30% advance",
          "status": "conflicting",
          "confidence": 0.97,
          "explanation": "Percentages differ by 20 percentage points (50% vs 30%).",
          "question": "What is the agreed advance payment percentage: 50%, 30%, or another value?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "percent:parsed",
            "percent:diff"
          ]
        },
        {
          "topic": "Balance Payment",
          "category": "payment",
          "a": "balance on launch",
          "b": "rest after launch",
          "sourceExcerptA": "balance on launch",
          "sourceExcerptB": "rest after launch",
          "status": "aligned",
          "confidence": 0.8791298866271973,
          "explanation": "Participant A states balance is due on launch while Participant B states the rest is due after launch.",
          "question": "Is the balance/rest payment due on launch or after launch?",
          "decisionSource": "prism",
          "matchedBy": []
        },
        {
          "topic": "Source Files / IP",
          "category": "scope",
          "a": "",
          "b": "editable Figma source files handed over",
          "sourceExcerptA": "",
          "sourceExcerptB": "editable Figma source files handed over",
          "status": "missing",
          "confidence": 1,
          "explanation": "Participant A did not state a commitment for Source Files / IP.",
          "question": "Are editable Figma source files included in the fee, or will they be provided separately?",
          "decisionSource": "deterministic",
          "matchedBy": [
            "presence:missing"
          ]
        },
        {
          "topic": "Delivery Deadline",
          "category": "delivery",
          "a": "by month end",
          "b": "within 2 weeks",
          "sourceExcerptA": "Delivery by month end",
          "sourceExcerptB": "Launch within 2 weeks",
          "status": "conflicting",
          "confidence": 0.86,
          "explanation": "Participant A requires delivery by month end while Participant B requires launch within 2 weeks.",
          "question": "What is the agreed delivery deadline: by month end or within 2 weeks?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "qualifier:vague"
          ]
        }
      ],
      "flags": [
        {
          "topic": "Project Scope",
          "kind": "omission",
          "severity": "medium",
          "affectedSide": "both",
          "detail": "Both sources specify the project covers a 5-page website redesign, but no terms row records the page count/scope."
        }
      ],
      "meta": {
        "auditStatus": "ok",
        "prismStatus": "ok",
        "latencyMs": 3010,
        "pipeline": "pakka-v2"
      }
    }
  },
  {
    "id": "contractor",
    "title": "Contractor — Labour & Materials",
    "tag": "Home work",
    "summary": "Turnkey vs labour-only, advance gap, missing paint brand, festival timing.",
    "a": {
      "language": "en",
      "text": "2BHK interior painting labour-only is ₹1,20,000; paint and putty materials billed at actuals. 50% advance before starting. Will finish before Diwali."
    },
    "b": {
      "language": "en",
      "text": "Complete 2BHK painting turnkey package for ₹1,20,000 including Asian Paints Royale and all materials. 30% advance. Post-work cleanup included. Must finish within 3 weeks."
    },
    "snapshotCapturedAt": "2026-12-26T13:27:37.744Z",
    "snapshot": {
      "terms": [
        {
          "topic": "Price & GST",
          "category": "tax",
          "a": "INR 120000",
          "b": "INR 120000",
          "sourceExcerptA": "₹1,20,000",
          "sourceExcerptB": "₹1,20,000 including Asian Paints Royale and all materials",
          "status": "aligned",
          "confidence": 0.97,
          "explanation": "Both sides quote the same base fee of INR 120,000, but A bills materials separately at actuals while B includes all materials in the fee.",
          "question": "Is the final price INR 120,000 inclusive of all materials and paint, or will materials be billed separately at actuals?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "money:parsed",
            "money:exact"
          ]
        },
        {
          "topic": "Scope of work",
          "category": "scope",
          "a": "Labour-only interior painting",
          "b": "Turnkey painting package including post-work cleanup",
          "sourceExcerptA": "2BHK interior painting labour-only",
          "sourceExcerptB": "Complete 2BHK painting turnkey package",
          "status": "conflicting",
          "confidence": 0.95,
          "explanation": "Opposite inclusion terms for Scope of work: one side includes it while the other treats it as excluded or extra.",
          "question": "Does the scope include only labour, or does it cover materials, paint, and post-work cleanup?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "polarity:inclusion"
          ]
        },
        {
          "topic": "Advance payment",
          "category": "payment",
          "a": "50% advance before starting",
          "b": "30% advance",
          "sourceExcerptA": "50% advance before starting",
          "sourceExcerptB": "30% advance",
          "status": "conflicting",
          "confidence": 0.97,
          "explanation": "Percentages differ by 20 percentage points (50% vs 30%).",
          "question": "What is the agreed advance percentage: 50%, 30%, or another value?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "percent:parsed",
            "percent:diff"
          ],
          "financialImpact": {
            "summary": "On the agreed ₹1,20,000 base, 50% is ₹60,000 vs 30% (₹36,000) — an upfront cash difference of ₹24,000.",
            "formula": "₹1,20,000 × |30% − 50%| = ₹24,000",
            "amountDiff": 24000,
            "currency": "INR",
            "grounded": true
          }
        },
        {
          "topic": "Delivery / Deadline",
          "category": "delivery",
          "a": "Will finish before Diwali",
          "b": "Must finish within 3 weeks",
          "sourceExcerptA": "Will finish before Diwali",
          "sourceExcerptB": "Must finish within 3 weeks",
          "status": "ambiguous",
          "confidence": 0.86,
          "explanation": "At least one side uses vague, conditional, or subjective wording that needs a concrete commitment.",
          "question": "What is the exact deadline: before Diwali, within 3 weeks, or a specific date?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "qualifier:vague"
          ]
        },
        {
          "topic": "Materials",
          "category": "scope",
          "a": "Paint and putty materials billed at actuals",
          "b": "Including Asian Paints Royale and all materials",
          "sourceExcerptA": "paint and putty materials billed at actuals",
          "sourceExcerptB": "including Asian Paints Royale and all materials",
          "status": "conflicting",
          "confidence": 0.86,
          "explanation": "Participant A bills materials separately at actuals, while Participant B includes all materials in the final fee.",
          "question": "Are materials included in the final fee, or will paint and putty be billed separately at actuals?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "qualifier:vague"
          ]
        },
        {
          "topic": "Post-work cleanup",
          "category": "scope",
          "a": "",
          "b": "Post-work cleanup included",
          "sourceExcerptA": "",
          "sourceExcerptB": "Post-work cleanup included",
          "status": "missing",
          "confidence": 1,
          "explanation": "Participant A did not state a commitment for Post-work cleanup.",
          "question": "Is post-work cleanup included in the scope, or is it excluded?",
          "decisionSource": "deterministic",
          "matchedBy": [
            "presence:missing"
          ]
        }
      ],
      "flags": [],
      "meta": {
        "auditStatus": "ok",
        "prismStatus": "ok",
        "latencyMs": 2269,
        "pipeline": "pakka-v2"
      }
    }
  },
  {
    "id": "rental",
    "title": "Rental — Deposit & Notice Period",
    "tag": "Housing",
    "summary": "Deposit multiplier, notice mismatch, missing lock-in & painting deduction.",
    "a": {
      "language": "en",
      "text": "1BHK flat rent is ₹20,000 per month. Security deposit is 3 months (₹60,000), refundable minus painting charges and normal wear and tear. 60 days notice required before vacating. 6 months lock-in period."
    },
    "b": {
      "language": "en",
      "text": "Renting the 1BHK for ₹20,000 monthly. Deposit is 2 months (₹40,000), fully refundable. Notice period is 30 days. No sudden rent hike for 11 months."
    },
    "snapshotCapturedAt": "2026-12-26T13:27:37.744Z",
    "snapshot": {
      "terms": [
        {
          "topic": "Price & GST",
          "category": "tax",
          "a": "INR 20000 per month",
          "b": "INR 20000 per month",
          "sourceExcerptA": "₹20,000 per month",
          "sourceExcerptB": "₹20,000 monthly",
          "status": "aligned",
          "confidence": 0.97,
          "explanation": "Both sides agree on a monthly rent of INR 20,000.",
          "question": "Is the rent amount fixed at INR 20,000 per month for the entire lease term?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "money:parsed",
            "money:exact"
          ]
        },
        {
          "topic": "Security deposit",
          "category": "deposit",
          "a": "3 months (INR 60000), refundable minus painting charges and normal wear and tear",
          "b": "2 months (INR 40000), fully refundable",
          "sourceExcerptA": "",
          "sourceExcerptB": "",
          "status": "conflicting",
          "confidence": 0.99,
          "explanation": "Amounts differ by ₹20,000 (₹60,000 vs ₹40,000).",
          "question": "Will the security deposit be 3 months (INR 60,000) with deductions, or 2 months (INR 40,000) fully refundable?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "money:parsed",
            "money:diff"
          ],
          "financialImpact": {
            "summary": "Direct gap of ₹20,000 between Participant A (₹60,000) and Participant B (₹40,000).",
            "formula": "|₹40,000 − ₹60,000| = ₹20,000",
            "amountDiff": 20000,
            "currency": "INR",
            "grounded": true
          }
        },
        {
          "topic": "Notice period",
          "category": "notice",
          "a": "60 days",
          "b": "30 days",
          "sourceExcerptA": "60 days notice required before vacating",
          "sourceExcerptB": "Notice period is 30 days",
          "status": "conflicting",
          "confidence": 0.96,
          "explanation": "Duration differs: 60 days vs 30 days.",
          "question": "How many days' notice is required before vacating: 60 days or 30 days?",
          "decisionSource": "hybrid",
          "matchedBy": [
            "duration:parsed",
            "duration:diff"
          ]
        },
        {
          "topic": "Lock-in period",
          "category": "notice",
          "a": "6 months",
          "b": "",
          "sourceExcerptA": "6 months lock-in period",
          "sourceExcerptB": "",
          "status": "missing",
          "confidence": 1,
          "explanation": "Participant B did not state a commitment for Lock-in period.",
          "question": "Is there a 6-month lock-in period, or is the lease open-ended after the initial term?",
          "decisionSource": "deterministic",
          "matchedBy": [
            "presence:missing"
          ]
        },
        {
          "topic": "Rent hike",
          "category": "tax",
          "a": "",
          "b": "No sudden rent hike for 11 months",
          "sourceExcerptA": "",
          "sourceExcerptB": "No sudden rent hike for 11 months",
          "status": "missing",
          "confidence": 1,
          "explanation": "Participant A did not state a commitment for Rent hike.",
          "question": "Does the agreement include a clause preventing sudden rent hikes for 11 months, or is the rent subject to periodic increases?",
          "decisionSource": "deterministic",
          "matchedBy": [
            "presence:missing"
          ]
        }
      ],
      "flags": [],
      "meta": {
        "auditStatus": "ok",
        "prismStatus": "ok",
        "latencyMs": 2353,
        "pipeline": "pakka-v2"
      }
    }
  }
];
