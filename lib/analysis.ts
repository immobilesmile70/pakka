export type TermStatus =
  | "aligned"
  | "conflicting"
  | "missing"
  | "ambiguous"
  | "needs_confirmation";

export type ValueState =
  | "stated_value"
  | "explicit_absence"
  | "flexible_undecided"
  | "ambiguous"
  | "unstated";

export type TermCategory =
  | "pricing"
  | "tax"
  | "payment"
  | "quantity"
  | "deadline"
  | "scope"
  | "delivery"
  | "deposit"
  | "notice"
  | "legal"
  | "other";

export type FinancialImpact = {
  summary: string;
  formula: string;
  amountDiff?: number;
  currency?: string;
  grounded: true;
};

export type DeterministicCheck = {
  status?: TermStatus;
  confidence?: number;
  reason?: string;
  question?: string;
  stateA?: ValueState;
  stateB?: ValueState;
  financialImpact?: FinancialImpact;
  matchedBy: string[];
};

export type MoneyValue = {
  amount: number;
  currency: "INR" | "USD" | "EUR" | "GBP";
  taxMode: TaxMode;
  gstRate?: number;
  raw: string;
};

export type TaxMode = "inclusive" | "exclusive" | "exempt" | "unspecified";

const CURRENCY_WORDS_INR =
  "(?:₹|rs\\.?|inr|rupees?|rupaye|rupaiye|रुपये|रुपए|रु\\.?|रू\\.?|રૂપિયા|টাকা|ਰੁਪਏ|ரூபாய்|రూపాయలు|ರೂಪಾಯಿ|രൂപ|ଟଙ୍କା)";

const SIMPLE_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  ek: 1,
  do: 2,
  teen: 3,
  chaar: 4,
  char: 4,
  paanch: 5,
  panch: 5,
  das: 10,
  bees: 20,
  pachaas: 50,
  pachas: 50,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पांच: 5,
  पाँच: 5,
  दस: 10,
  बीस: 20,
  पचास: 50,
};

const SCALE_WORDS: Record<string, number> = {
  hundred: 100,
  sau: 100,
  सौ: 100,
  thousand: 1000,
  thousands: 1000,
  hazaar: 1000,
  hazar: 1000,
  हज़ार: 1000,
  हजार: 1000,
  lakh: 100000,
  lakhs: 100000,
  lac: 100000,
  lacs: 100000,
  लाख: 100000,
  crore: 10000000,
  crores: 10000000,
  करोड़: 10000000,
};

function convertWordNumbers(input: string): string {
  const tokenRe =
    /(?<![\p{L}\p{N}])(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousands?|lakhs?|lacs?|crores?|ek|do|teen|chaar|char|paanch|panch|das|bees|pachaas|pachas|sau|hazaar|hazar|एक|दो|तीन|चार|पांच|पाँच|दस|बीस|पचास|सौ|हज़ार|हजार|लाख|करोड़)(?:[-\s]+(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousands?|lakhs?|lacs?|crores?|ek|do|teen|chaar|char|paanch|panch|das|bees|pachaas|pachas|sau|hazaar|hazar|एक|दो|तीन|चार|पांच|पाँच|दस|बीस|पचास|सौ|हज़ार|हजार|लाख|करोड़))*(?![\p{L}\p{N}])/giu;
  return input.replace(tokenRe, (phrase) => {
    const words = phrase.toLowerCase().split(/[-\s]+/);
    // Keep standalone scale words alone unless preceded by a numeric word
    if (words.length === 1 && SCALE_WORDS[words[0]] !== undefined) return phrase;
    let total = 0;
    let current = 0;
    for (const w of words) {
      if (SIMPLE_WORDS[w] !== undefined) {
        current += SIMPLE_WORDS[w];
      } else if (w === "hundred" || w === "sau" || w === "सौ") {
        current = (current || 1) * 100;
      } else if (SCALE_WORDS[w] !== undefined) {
        total += (current || 1) * SCALE_WORDS[w];
        current = 0;
      } else {
        return phrase;
      }
    }
    const result = total + current;
    return Number.isFinite(result) ? String(result) : phrase;
  });
}

function normalizeIndicDigits(input: string): string {
  // Convert Devanagari, Bengali, Gujarati, Gurmukhi, Oriya, Tamil, Telugu, Kannada, Malayalam digits to ASCII
  const ranges: [number, number][] = [
    [0x0966, 0x096f], // Devanagari
    [0x09e6, 0x09ef], // Bengali
    [0x0ae6, 0x0aef], // Gujarati
    [0x0a66, 0x0a6f], // Gurmukhi
    [0x0b66, 0x0b6f], // Oriya
    [0x0be6, 0x0bef], // Tamil
    [0x0c66, 0x0c6f], // Telugu
    [0x0ce6, 0x0cef], // Kannada
    [0x0d66, 0x0d6f], // Malayalam
  ];
  let out = "";
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    let mapped = ch;
    for (const [start, end] of ranges) {
      if (code >= start && code <= end) {
        mapped = String(code - start);
        break;
      }
    }
    out += mapped;
  }
  return out;
}

export function cleanText(input: string): string {
  return normalizeIndicDigits(input).replace(/\s+/g, " ").trim();
}

export function parseTaxMode(input: string): TaxMode {
  const s = cleanText(input).toLowerCase();
  if (/\bno (?:gst|tax) extra\b/i.test(s)) return "inclusive";
  if (
    /\b(no gst|gst exempt|exempt from gst|tax exempt|zero tax|0%\s*gst)\b/i.test(
      s,
    )
  )
    return "exempt";
  if (/(?:\b(?:koi\s+)?extra\s+(?:tax|gst)\s+nahi\b|no\s+extra\s+(?:tax|gst)|(?:gst|tax)\s+(?:is\s+)?not\s+extra)/i.test(s)) return "inclusive";
  if (/(?:exclusive\s+of\s+(?:tax|gst)|(?:gst|tax)\s+(?:is\s+)?not\s+included)/i.test(s)) return "exclusive";
  if (
    /(?:\+\s*(?:\d+(?:\.\d+)?%\s*)?(?:gst|tax|igst|cgst|sgst)|(?:plus|add|adding|extra|excluding|excl\.?|without)\s*(?:\d+(?:\.\d+)?%\s*)?(?:gst|tax|igst|cgst|sgst)|(?:gst|tax)\s*(?:extra|excluded|exclusive|additional|separate|alag|bahar|लागू|अलग|अतिरिक्त))/i.test(
      s,
    )
  )
    return "exclusive";
  if (
    /(?:(?:including|incl\.?|inclusive(?:\s+of)?|with)\s*(?:\d+(?:\.\d+)?%\s*)?(?:gst|tax|igst|cgst|sgst)|\ball[- ]?in(?:clusive)?\b|total\s+inclusive|(?:gst|tax)\s*(?:included|inclusive|sahit|समेत|सहित)|no extra tax)/i.test(
      s,
    )
  )
    return "inclusive";
  return "unspecified";
}

export function parseGstRate(input: string): number | undefined {
  const s = cleanText(input).toLowerCase();
  const m1 = s.match(/(\d+(?:\.\d+)?)\s*(?:%|percent|per\s*cent|फीसदी)\s*(?:gst|tax|igst|vat)/i);
  if (m1) return Number(m1[1]);
  const m2 = s.match(/(?:gst|tax|igst|vat)\s*(?:@|at|of|:)?\s*(\d+(?:\.\d+)?)\s*(?:%|percent|per\s*cent|फीसदी)/i);
  if (m2) return Number(m2[1]);
  const extra = s.match(/(?:gst|tax)\s+extra\s+(\d+(?:\.\d+)?)\s*%/i);
  if (extra) return Number(extra[1]);
  return undefined;
}

function parseNumberWithScale(rawNum: string, scale?: string): number {
  const base = Number(rawNum.replace(/,/g, ""));
  if (!Number.isFinite(base)) return NaN;
  const sc = (scale || "").toLowerCase();
  if (/^(cr|crore|crores|करोड़)$/.test(sc)) return base * 10000000;
  if (/^(l|lac|lacs|lakh|lakhs|लाख)$/.test(sc)) return base * 100000;
  if (/^(k|thousand|thousands|hazaar|hazar|हज़ार|हजार)$/.test(sc))
    return base * 1000;
  return base;
}

function detectCurrency(
  snippet: string,
): "INR" | "USD" | "EUR" | "GBP" | null {
  const s = snippet.toLowerCase();
  if (/\b(?:usd|dollars?)\b|\$/.test(s)) return "USD";
  if (/\b(?:eur|euros?)\b|€/.test(s)) return "EUR";
  if (/\b(?:gbp|pounds?)\b|£/.test(s)) return "GBP";
  if (new RegExp(CURRENCY_WORDS_INR, "i").test(s)) return "INR";
  return null;
}

export function parseMoney(input: string): MoneyValue | null {
  const s = convertWordNumbers(cleanText(input));
  if (!s) return null;
  const taxMode = parseTaxMode(s);
  const gstRate = parseGstRate(s);

  // Prefix currency: ₹5,000 / Rs. 1.2 lakh / INR 50k / $500
  const prefixRe = new RegExp(
    `(?<![a-z])(${CURRENCY_WORDS_INR}|\\$|usd|€|eur|£|gbp)\\s*([0-9][0-9,]*(?:\\.[0-9]+)?)\\s*(cr|crores?|lacs?|lakhs?|l|k|thousands?|hazaar|hazar|करोड़|लाख|हज़ार|हजार)?(?![a-z0-9%])`,
    "i",
  );
  const mPre = s.match(prefixRe);
  if (mPre) {
    const amount = parseNumberWithScale(mPre[2], mPre[3]);
    const currency = detectCurrency(mPre[1]) ?? "INR";
    if (Number.isFinite(amount) && amount >= 0) {
      return { amount, currency, taxMode, gstRate, raw: mPre[0].trim() };
    }
  }

  // Suffix currency: 5000 rupees / 1.5 lakh INR / 5000 रुपये / 5000 টাকা / 50k rs
  const suffixRe = new RegExp(
    `(?<![a-z0-9.])([0-9][0-9,]*(?:\\.[0-9]+)?)\\s*(cr|crores?|lacs?|lakhs?|k|thousands?|hazaar|hazar|करोड़|लाख|हज़ार|हजार)?\\s*(${CURRENCY_WORDS_INR}|usd|dollars?|eur|euros?|gbp|pounds?)(?![a-z])`,
    "i",
  );
  const mSuf = s.match(suffixRe);
  if (mSuf) {
    const amount = parseNumberWithScale(mSuf[1], mSuf[2]);
    const currency = detectCurrency(mSuf[3]) ?? "INR";
    if (Number.isFinite(amount) && amount >= 0) {
      return { amount, currency, taxMode, gstRate, raw: mSuf[0].trim() };
    }
  }

  // Standalone shorthand like "50k" or "1.5 lakh" (assume INR only when monetary shorthand used)
  const shorthandRe =
    /(?<![a-z0-9.])([0-9][0-9,]*(?:\.[0-9]+)?)\s*(crores?|lacs?|lakhs?|hazaar|hazar|k|करोड़|लाख|हज़ार|हजार)(?![a-z])/i;
  const mShort = s.match(shorthandRe);
  if (mShort) {
    const amount = parseNumberWithScale(mShort[1], mShort[2]);
    if (Number.isFinite(amount) && amount >= 0) {
      return {
        amount,
        currency: "INR",
        taxMode,
        gstRate,
        raw: mShort[0].trim(),
      };
    }
  }

  return null;
}

export function formatMoney(amount: number, currency = "INR"): string {
  const rounded = Math.round(amount * 100) / 100;
  const isWhole = Number.isInteger(rounded);
  if (currency === "INR") {
    return (
      "₹" +
      rounded.toLocaleString("en-IN", {
        minimumFractionDigits: isWhole ? 0 : 2,
        maximumFractionDigits: 2,
      })
    );
  }
  const sym =
    currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : currency + " ";
  return (
    sym +
    rounded.toLocaleString("en-US", {
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}

export function parsePercent(input: string): number | null {
  const s = convertWordNumbers(cleanText(input)).toLowerCase();
  const m = s.match(/(?<![a-z0-9.])(\d+(?:\.\d+)?)\s*(?:%|percent|per\s*cent|फीसदी|प्रतिशत)/i);
  if (m) return Number(m[1]);
  if (/\bhalf\b|\bआधा\b|\b50-50\b|\baadha\b/i.test(s) && /advance|upfront|deposit|split|payment|share|fee/i.test(s))
    return 50;
  return null;
}

export function parseDuration(
  input: string,
): { value: number; unit: "day" | "week" | "month" | "year"; daysApprox: number; exactDays?: number } | null {
  const s = convertWordNumbers(cleanText(input)).toLowerCase();
  const fortnight = s.match(/(?<![a-z0-9.])(?:a\s+|1\s+)?fortnight(?![a-z])/i);
  if (fortnight) return { value: 14, unit: "day", daysApprox: 14, exactDays: 14 };
  const wordNum: Record<string, number> = {
    a: 1,
    an: 1,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    fifteen: 15,
    thirty: 30,
    sixty: 60,
    ninety: 90,
    ek: 1,
    do: 2,
    teen: 3,
  };
  const m = s.match(
    /(?<![\p{L}\p{N}.])(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|thirty|sixty|ninety|ek|do|teen|an|a)\s*[-\s]?(days?|din|दिन|दिवस|ദിവസം|weeks?|hafte|hafta|सप्ताह|हफ्ते|हफ्ता|months?|mahine|mahina|maah|महीने|महीना|माह|years?|saal|varsh|साल|वर्ष)(?![\p{L}])/iu,
  );
  if (!m) return null;
  const raw = m[1].toLowerCase();
  const value = wordNum[raw] ?? Number(raw);
  if (!Number.isFinite(value) || value <= 0) return null;
  const u = m[2].toLowerCase();
  if (/^(days?|din|दिन|दिवस|ദിവസം)$/.test(u))
    return { value, unit: "day", daysApprox: value, exactDays: value };
  if (/^(weeks?|hafte|hafta|सप्ताह|हफ्ते|हफ्ता)$/.test(u))
    return { value, unit: "week", daysApprox: value * 7, exactDays: value * 7 };
  if (/^(months?|mahine|mahina|maah|महीने|महीना|माह)$/.test(u))
    return { value, unit: "month", daysApprox: value * 30 };
  return { value, unit: "year", daysApprox: value * 365 };
}

export function parseQuantity(
  input: string,
): { count: number; unit: string } | null {
  const s = convertWordNumbers(cleanText(input)).toLowerCase();
  // Normalize "2 rounds of edits/revisions/changes" -> "2 revisions"
  const revRound = s.match(
    /(?<![a-z0-9.])(\d+(?:\.\d+)?)\s*(?:rounds?\s+of\s+(?:revisions?|edits?|changes?)|(?:revision|edit|change)\s+rounds?|revisions?|edits?)(?![a-z])/i,
  );
  if (revRound) {
    const count = Number(revRound[1]);
    if (Number.isFinite(count)) return { count, unit: "revision" };
  }
  // Skip pure money or durations
  if (parseMoney(s) && !/\b(chairs?|tables?|cakes?|units?|items?|pcs?|pieces?|pages?|screens?|revisions?|edits?|rounds?|rooms?|coats?|bhk|sq\.?\s*ft|sqft|kg|grams?|litres?|liters?|boxes?|hours?|hrs?|workers?|people)\b/i.test(s))
    return null;
  const m = s.match(
    /(?<![a-z0-9.])(\d+(?:\.\d+)?)\s*(chairs?|tables?|cakes?|units?|items?|pcs?|pieces?|pages?|screens?|revisions?|edits?|rounds?|rooms?|coats?|bhk|sq\.?\s*ft\.?|sqft|kg|grams?|litres?|liters?|boxes?|hours?|hrs?|workers?|people)(?![a-z])/i,
  );
  if (!m) return null;
  const count = Number(m[1]);
  if (!Number.isFinite(count)) return null;
  const rawUnit = m[2].toLowerCase().replace(/\./g, "").replace(/\s+/g, "");
  const unitMap: Record<string, string> = {
    chair: "chair",
    chairs: "chair",
    table: "table",
    tables: "table",
    cake: "cake",
    cakes: "cake",
    unit: "unit",
    units: "unit",
    item: "unit",
    items: "unit",
    pc: "piece",
    pcs: "piece",
    piece: "piece",
    pieces: "piece",
    page: "page",
    pages: "page",
    screen: "screen",
    screens: "screen",
    revision: "revision",
    revisions: "revision",
    edit: "revision",
    edits: "revision",
    round: "round",
    rounds: "round",
    room: "room",
    rooms: "room",
    coat: "coat",
    coats: "coat",
    sqft: "sqft",
    hr: "hour",
    hrs: "hour",
    hour: "hour",
    hours: "hour",
    box: "box",
    boxes: "box",
    gram: "gram",
    grams: "gram",
    liter: "litre",
    liters: "litre",
    litre: "litre",
    litres: "litre",
    worker: "worker",
    workers: "worker",
  };
  return { count, unit: unitMap[rawUnit] ?? rawUnit };
}

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WEEKDAYS: Record<string, string> = {
  monday: "monday",
  mon: "monday",
  सोमवार: "monday",
  tuesday: "tuesday",
  tue: "tuesday",
  मंगलवार: "tuesday",
  wednesday: "wednesday",
  wed: "wednesday",
  बुधवार: "wednesday",
  thursday: "thursday",
  thu: "thursday",
  गुरुवार: "thursday",
  friday: "friday",
  fri: "friday",
  शुक्रवार: "friday",
  saturday: "saturday",
  sat: "saturday",
  शनिवार: "saturday",
  sunday: "sunday",
  sun: "sunday",
  रविवार: "sunday",
};

export function parseDate(input: string): string | null {
  const s = cleanText(input).toLowerCase();
  const iso = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso)
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;

  const dmy = s.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (dmy) {
    const yr = dmy[3].length === 2 ? "20" + dmy[3] : dmy[3];
    return `${yr}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }

  const dm = s.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)(?:\s+(\d{4}))?\b/i,
  );
  if (dm) {
    const m = String(MONTHS[dm[2].toLowerCase()]).padStart(2, "0");
    const d = dm[1].padStart(2, "0");
    return dm[3] ? `${dm[3]}-${m}-${d}` : `XXXX-${m}-${d}`;
  }

  const md = s.match(
    /\b(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/i,
  );
  if (md) {
    const m = String(MONTHS[md[1].toLowerCase()]).padStart(2, "0");
    const d = md[2].padStart(2, "0");
    return md[3] ? `${md[3]}-${m}-${d}` : `XXXX-${m}-${d}`;
  }

  for (const [word, canon] of Object.entries(WEEKDAYS)) {
    if (
      new RegExp(`(^|[\\s,.;:/-])${word}($|[\\s,.;:/-])`, "i").test(s)
    ) {
      const prefix = /\bnext\b|\bअगले\b/i.test(s) ? "next-" : "";
      return prefix + canon;
    }
  }
  return null;
}

const VAGUE_RE =
  /(?:\b(?:soon|asap|tbd|tba|tentative(?:ly)?|when\s+convenient|as\s+convenient|depends\s+on|approx(?:imately)?|around|roughly|maybe|probably|possibly|flexible|reasonable|normal\s+wear|standard\s+(?:quality|terms|rates?)|as\s+needed|as\s+applicable|as\s+required|if\s+needed|at\s+actuals?|actuals?|subject\s+to|depending\s+on|best\s+effort|month\s+end|end\s+of\s+(?:the\s+)?month|end\s+of\s+week|early\s+next|before\s+(?:diwali|festival|holi|christmas|new\s+year)|later|eventually|whenever|roughly|ish|etc\.?)\b|lagbhag|dekh\s*lenge|baad\s*mein|shayad|लगभग|जल्द|आसपास|शायद|बाद\s*में|सुमारे|సుమారు|சுமார்|প্রায়|ਲਗਭਗ|સુમારે|ସୁମାର|ഏകദേശം|unclear|unspecified|not\s+specified|to\s+be\s+decided)/i;

const UNSTATED_PLACEHOLDER_RE =
  /^(?:not\s+(?:stated|mentioned|specified|provided)|unstated|omitted|n\/a|na|-+|—+|none\s+mentioned)$/i;

const EXPLICIT_ABSENCE_RE =
  /(?:\bno\s+(?:fixed|specific|set|firm|exact|hard|strict|agreed|particular)\s+(?:date|deadline|time(?:line|frame)?|schedule|limit|cap|return\s+date|repayment\s+date|due\s+date|end\s+date|amount|rate|price|duration|period|term)\b|\bno\s+(?:deadline|time\s*limit|due\s+date|return\s+date|repayment\s+date|timeline|lock[-\s]?in|notice(?:\s+period)?|warrant(?:y|ies)|guarantee|refund|cancellation\s*(?:fee|charge|penalty|policy)?|late\s*(?:fee|penalty|charge)|penalty|deposit|security\s+deposit|advance|interest|extra\s*(?:cost|charge|fee)s?|additional\s*(?:cost|charge|fee)s?|revisions?|edits?|hidden\s+(?:cost|charge|fee)s?|obligation|commitment|condition|limit|cap|restriction|rent\s+hike|hike)\b|\bwithout\s+(?:a|any)?\s*(?:fixed|specific|set|firm|exact)?\s*(?:date|deadline|time\s*limit|timeline|lock[-\s]?in|notice|warrant(?:y|ies)|guarantee|refund|penalty|deposit|advance|interest|condition|limit|cap|charge|fee)\b|\bnot\s+(?:fixed|set|guaranteed|refundable|returnable|transferable|included|provided|applicable|required|covered|capped|limited|decided\s+to\s+have)\b|\bnon[-\s]?refundable\b|\bnon[-\s]?cancellable\b|\binterest[-\s]?free\b|\bno\s+return\b|\bno\s+expiry\b|\bno\s+expiration\b|\bopen[-\s]?ended\b|\bunfixed\b|\bunlimited\b|\bwaived\b|\bunconditional\b|\bzero\s+(?:deposit|advance|notice|lock[-\s]?in|interest|penalty|late\s+fee|cancellation\s+fee|warranty|revisions?|fee|charge)\b|^(?:no|none|nil|never)$|\b(?:koi\s+)?(?:fixed|fix|pakka|specific|taya|tay)\s*(?:date|deadline|time|timeline|tarikh|tareekh)?\s*nahi(?:n)?\b|\b(?:warranty|guarantee|refund|lock[-\s]?in|notice|penalty|deposit|advance|interest|deadline|limit|cap|condition)\s*nahi(?:n)?\b|\bbina\s+(?:kisi\s+)?(?:fixed|tay)?\s*(?:date|deadline|notice|lock[-\s]?in|warranty|guarantee|deposit|advance|interest|penalty)\b|कोई\s+(?:तय|निश्चित)\s+(?:तारीख|तिथि|समय|सीमा)\s*नहीं|(?:तारीख|समय\s*सीमा|वारंटी|गारंटी|रिफंड|लॉक-इन|नोटिस|ब्याज|जुर्माना|अग्रिम|डिपॉज़िट)\s*नहीं|तय\s*नहीं|निश्चित\s*नहीं|बिना\s+(?:तय\s+)?(?:तारीख|समय\s*सीमा|वारंटी|गारंटी|ब्याज))/i;

const FLEXIBLE_UNDECIDED_RE =
  /(?:\bwhenever\s+(?:possible|convenient|ready|able|free|you\s+can|we\s+can|it\s+works|needed)\b|\bwhen\s+(?:possible|convenient|ready|able|free|it\s+works)\b|\bas\s+(?:convenient|and\s+when)\b|\bat\s+(?:your|my|his|her|their|mutual)?\s*convenience\b|\bflexible\b|\bopen[-\s]?ended\b|\btbd\b|\btba\b|\bto\s+be\s+(?:decided|discussed|agreed|confirmed|finalized|determined)\b|\bundecided\b|\bnot\s+(?:yet\s+)?(?:decided|confirmed|finalized|determined|sure)\b|\bwill\s+(?:decide|discuss|confirm|see)\s+later\b|\bwe(?:'ll|\s+will)\s+see\b|\bno\s+rush\b|\bno\s+hurry\b|\bany\s*time\b|\bmutual\s+convenience\b|\bplay\s+it\s+by\s+ear\b|\bas\s+feasible\b|\bjab\s+(?:ho\s+sake|possible\s+ho|suvidha\s+ho|mann\s+kare|chahe|mil\s+jaye)\b|\bdekh\s*lenge\b|\bbaad\s*mein\s*(?:dekhenge|tay|fix|decide)\b|\babhi\s*(?:tay|fix|decide)\s*nahi\b|\bkabhi\s+bhi\b|जब\s*(?:हो\s*सके|सुविधा\s*हो|संभव\s*हो|मन\s*करे)|देख\s*लेंगे|बाद\s*में\s*(?:देखेंगे|तय)|अभी\s*तय\s*नहीं|लचीला|कभी\s*भी)/i;

const NO_EXTRA_COST_RE =
  /\bno\s+(?:extra|additional|hidden)\s+(?:cost|costs|charge|charges|fee|fees|tax|gst)\b|\b(?:extra|additional)\s+(?:cost|charge|fee|tax|gst)\s+(?:is\s+)?not\b|\bkoi\s+extra\s+(?:charge|fee|cost|tax|gst)\s+nahi\b/i;

export function hasVagueMarker(input: string): boolean {
  return VAGUE_RE.test(cleanText(input));
}

export function classifyValueState(input: string): ValueState {
  const s = cleanText(input);
  if (!s || UNSTATED_PLACEHOLDER_RE.test(s)) return "unstated";
  // "no extra GST/charges" affirms zero extra cost / all-inclusive rather than absent condition.
  if (NO_EXTRA_COST_RE.test(s)) return "stated_value";
  // Explicit absence (e.g. "no fixed date", "no warranty", "non-refundable", "no lock-in")
  // must stay distinct from both unstated and vague hedging.
  const hasAbsence = EXPLICIT_ABSENCE_RE.test(s);
  const hasFlexible = FLEXIBLE_UNDECIDED_RE.test(s);
  if (hasAbsence && !/\bopen[-\s]?ended\b/i.test(s)) return "explicit_absence";
  if (hasFlexible) return "flexible_undecided";
  if (hasAbsence) return "explicit_absence";
  if (hasVagueMarker(s)) return "ambiguous";
  return "stated_value";
}

function hasConcreteCommitment(input: string): boolean {
  return (
    parseMoney(input) !== null ||
    parsePercent(input) !== null ||
    parseDuration(input) !== null ||
    parseQuantity(input) !== null ||
    parseDate(input) !== null
  );
}

function hasGenericQuestion(q: string): boolean {
  const s = q.trim();
  if (!s) return true;
  return /^(?:what\s+should\s+both\s+parties\s+agree\s+on|can\s+both\s+parties\s+state\s+a\s+specific|please\s+confirm\s+the\s+exact\s+agreed\s+wording|what\s+(?:is|are)\s+the\s+additional\s+details|can\s+you\s+provide\s+more\s+details|please\s+clarify\s+this\s+term)/i.test(
    s,
  );
}

export function buildSpecificQuestion(params: {
  topic: string;
  a: string;
  b: string;
  status: TermStatus;
  stateA?: ValueState;
  stateB?: ValueState;
  financialImpact?: FinancialImpact;
}): string {
  const { topic, a, b, status, stateA, stateB, financialImpact } = params;
  const cleanA = a.trim();
  const cleanB = b.trim();
  if (status === "missing") {
    const missing = !cleanA ? "Participant A" : "Participant B";
    const stated = !cleanA ? cleanB : cleanA;
    const other = !cleanA ? "Participant B" : "Participant A";
    return `${missing} didn't mention ${topic}, while ${other} stated "${stated}". Should "${stated}" apply, or should it be excluded or changed?`;
  }
  if (status === "needs_confirmation") {
    if (parseDuration(cleanA) && parseDuration(cleanB)) {
      return `Participant A says "${cleanA}" and Participant B says "${cleanB}" for ${topic}. Are these treated as equivalent, or does the exact day count matter?`;
    }
    return `Participant A says "${cleanA}" and Participant B says "${cleanB}" for ${topic}. Please confirm the exact wording both sides mean.`;
  }
  if (status === "conflicting") {
    if (stateA === "explicit_absence" || stateB === "explicit_absence") {
      const fixedSide = stateA === "explicit_absence" ? "Participant B" : "Participant A";
      const fixedVal = stateA === "explicit_absence" ? cleanB : cleanA;
      const absSide = stateA === "explicit_absence" ? "Participant A" : "Participant B";
      const absVal = stateA === "explicit_absence" ? cleanA : cleanB;
      return `For ${topic}, ${fixedSide} expects "${fixedVal}", while ${absSide} states "${absVal}". Should there be "${fixedVal}", or "${absVal}", or another agreed rule?`;
    }
    if (financialImpact?.amountDiff !== undefined) {
      return `For ${topic}, Participant A says "${cleanA}" and Participant B says "${cleanB}" (${financialImpact.formula}). Which exact term applies?`;
    }
    return `For ${topic}, Participant A says "${cleanA}" and Participant B says "${cleanB}". Which of these applies, or what middle ground do you both agree on?`;
  }
  if (status === "ambiguous") {
    if (cleanA && cleanB) {
      return `For ${topic}, Participant A says "${cleanA}" and Participant B says "${cleanB}". What specific rule, date, or amount should replace the open-ended wording?`;
    }
    return `What specific rule, date, or amount should both sides commit to for ${topic}?`;
  }
  return `Do both sides confirm "${cleanA || cleanB}" for ${topic}?`;
}

export function isGenericQuestion(q: string): boolean {
  return hasGenericQuestion(q);
}

function polarityCheck(
  a: string,
  b: string,
  topic: string,
): DeterministicCheck | null {
  const la = a.toLowerCase();
  const lb = b.toLowerCase();

  // Refundable vs non-refundable / no refund
  const aNonRef = /\bnon[-\s]?refundable\b|\bnot\s+refundable\b|\bno\s+refund\b/i.test(la);
  const bNonRef = /\bnon[-\s]?refundable\b|\bnot\s+refundable\b|\bno\s+refund\b/i.test(lb);
  const aRef = /\brefundable\b/i.test(la) && !aNonRef;
  const bRef = /\brefundable\b/i.test(lb) && !bNonRef;
  if ((aNonRef && bRef) || (bNonRef && aRef)) {
    return {
      status: "conflicting",
      confidence: 0.97,
      reason: `Participant A says "${a}" while Participant B says "${b}" — opposite refundability terms.`,
      matchedBy: ["polarity:refundable"],
    };
  }

  // Strip "no extra cost/charge/fee" before matching "extra" as excluded!
  const sa = la.replace(NO_EXTRA_COST_RE, "included");
  const sb = lb.replace(NO_EXTRA_COST_RE, "included");

  // Pickup-only vs delivery/shipping conflict only when opposite side talks about delivery/shipping/courier
  const aPickup = /\b(pickup\s+only|self[-\s]?pickup|collect\s+(?:the\s+\w+\s+)?from\s+(?:(?:the|our|your|their|my)\s+)?(?:shop|store|office|warehouse))\b/i.test(sa);
  const bPickup = /\b(pickup\s+only|self[-\s]?pickup|collect\s+(?:the\s+\w+\s+)?from\s+(?:(?:the|our|your|their|my)\s+)?(?:shop|store|office|warehouse))\b/i.test(sb);
  const aShip = /\b(deliver(?:ed|y)\s+(?:to|included|free)|free\s+(?:delivery|shipping)|shipping\s+(?:is\s+)?free|door\s*delivery|home\s+delivery|courier)\b/i.test(sa);
  const bShip = /\b(deliver(?:ed|y)\s+(?:to|included|free)|free\s+(?:delivery|shipping)|shipping\s+(?:is\s+)?free|door\s*delivery|home\s+delivery|courier)\b/i.test(sb);
  if ((aPickup && bShip) || (bPickup && aShip)) {
    return {
      status: "conflicting",
      confidence: 0.94,
      reason: `For ${topic}, one side expects delivery/shipping ("${aShip ? a : b}") while the other expects store pickup ("${aPickup ? a : b}").`,
      matchedBy: ["polarity:pickup-vs-delivery"],
    };
  }

  // Included vs excluded / billed separately / at actuals / buyer-pays / labour-only vs turnkey
  const inclRe = /\b(included|including|inclusive|free\s+(?:delivery|shipping)|(?:delivery|shipping)\s+(?:is\s+)?free|covered|turnkey|with\s+materials?|all\s+materials?\s+included|no\s+extra\s+(?:cost|charge|fee))\b/i;
  const exclRe = /\b(excluded|exclusive|extra|separate(?:ly)?|not\s+included|not\s+covered|at\s+actuals?|billed\s+(?:separately|extra|at\s+actuals?)|charged\s+(?:separately|extra)|payable\s+(?:separately|extra)|buyer\s+pays|client\s+pays|customer\s+pays|labour[-\s]?only|labor[-\s]?only)\b/i;
  const aIncl = inclRe.test(sa) && !exclRe.test(sa);
  const bIncl = inclRe.test(sb) && !exclRe.test(sb);
  const aExcl = exclRe.test(sa) && !inclRe.test(sa);
  const bExcl = exclRe.test(sb) && !inclRe.test(sb);
  if ((aIncl && bExcl) || (bIncl && aExcl)) {
    return {
      status: "conflicting",
      confidence: 0.95,
      reason: `Opposite inclusion terms for ${topic}: Participant A says "${a}" while Participant B says "${b}".`,
      matchedBy: ["polarity:inclusion"],
    };
  }

  // Explicit free shipping/delivery vs delivery charges included -> equivalent
  const freeDelA = /\b(free\s+(?:delivery|shipping)|(?:delivery|shipping)\s+(?:is\s+)?free|(?:delivery|shipping)\s+charges?\s+(?:are\s+)?included|delivery\s+included)\b/i.test(sa);
  const freeDelB = /\b(free\s+(?:delivery|shipping)|(?:delivery|shipping)\s+(?:is\s+)?free|(?:delivery|shipping)\s+charges?\s+(?:are\s+)?included|delivery\s+included)\b/i.test(sb);
  if (freeDelA && freeDelB && !exclRe.test(sa) && !exclRe.test(sb)) {
    return {
      status: "aligned",
      confidence: 0.94,
      reason: "Both sides indicate delivery/shipping is included at no extra charge.",
      matchedBy: ["delivery:free-equivalent"],
    };
  }

  // Equivalent pickup wording
  if (aPickup && bPickup && !aShip && !bShip) {
    return {
      status: "aligned",
      confidence: 0.93,
      reason: "Both sides agree the buyer collects the order directly.",
      matchedBy: ["delivery:pickup-equivalent"],
    };
  }

  // Yes/No negation on ANY agreement topic — skip when opposite side is explicitly flexible/open-ended
  // or ambiguous so semantic value-state rules handle those nuanced compatibility cases cleanly.
  const aNo = /^(?:no|none|nil|zero|not\s+(?:included|provided|applicable|transferred|required|covered|offered|allowed|permitted)|never)\b/i.test(la.trim());
  const bNo = /^(?:no|none|nil|zero|not\s+(?:included|provided|applicable|transferred|required|covered|offered|allowed|permitted)|never)\b/i.test(lb.trim());
  if (
    aNo !== bNo &&
    !NO_EXTRA_COST_RE.test(la) &&
    !NO_EXTRA_COST_RE.test(lb) &&
    classifyValueState(aNo ? b : a) === "stated_value"
  ) {
    return {
      status: "conflicting",
      confidence: 0.92,
      reason: `Direct disagreement on ${topic}: one side states "${aNo ? a : b}" while the other states "${aNo ? b : a}".`,
      matchedBy: ["polarity:negation"],
    };
  }

  return null;
}

// A matching first number must not hide a second obligation in the same clause.
const conditions: [string, RegExp][] = [
  ["source files", /\b(?:(?:editable|source|figma|raw)\s+(?:source\s+)?files?|editable\s+assets?)\b/i],
  ["warranty", /\b(?:warrant(?:y|ies)|guarantee)\b/i],
  ["lock-in", /\block[-\s]?in\b/i],
  ["late fee", /\b(?:late (?:payment )?(?:fee|penalty)|penalty for delay)\b/i],
  ["refund", /\b(?:refund(?:able|ability)?|money back|deposit (?:is )?returned|paid back)\b/i],
  ["travel expenses", /\b(?:travel|transport)(?:\s+(?:expenses?|costs?|charges?|allowance|reimburs\w*)|\s+reimburs\w*)\b/i],
  ["delivery cost", /(?:\b(?:delivery|shipping|freight)\s+(?:charges?|fees?|is\s+free|included|free|extra|₹)|\b(?:free|paid|plus)\s+(?:delivery|shipping)|ডেলিভারি\s+ফ্রি|டெலிவரி\s+இலவசம்|मुफ्त डिलीवरी)/i],
];

export function hasMultipleAmounts(value: string) {
  const normalized = convertWordNumbers(cleanText(value));
  const first = parseMoney(normalized);
  return !!first && !!parseMoney(normalized.replace(first.raw, " "));
}

function compareConditions(a: string, b: string): DeterministicCheck | undefined {
  const discrepancy = (key: string, reason: string, status: TermStatus = "conflicting"): DeterministicCheck =>
    ({ status, confidence: 0.9, reason, matchedBy: ["condition:" + key] });

  for (const [key, pattern] of conditions) {
    if (pattern.test(a) !== pattern.test(b))
      return discrepancy(key, "Only one account specifies " + key + ". Check the original wording.", "missing");
  }
  const unit = /\bper\s+(hour|day|week|month|year|item|unit|piece|kg)\b/i;
  const unitA = a.match(unit)?.[1].toLowerCase();
  const unitB = b.match(unit)?.[1].toLowerCase();
  if (!!unitA !== !!unitB && parseMoney(a) && parseMoney(b))
    return discrepancy("rate", "Only one account specifies the billing unit.", "missing");
  if (unitA && unitB && unitA !== unitB)
    return discrepancy("rate", "Different billing units: per " + unitA + " vs per " + unitB + ".");

  const event = /\b(before|after|on)\s+(?:the\s+)?(delivery|handover|signing|approval|completion|launch)\b/i;
  const eventA = a.toLowerCase().match(event);
  const eventB = b.toLowerCase().match(event);
  if (eventA && eventB && (eventA[2] !== eventB[2] || eventA[1] !== eventB[1]))
    return discrepancy("timing", "Timing differs: " + eventA[0] + " vs " + eventB[0] + ".");

  const qtyA = parseQuantity(a), qtyB = parseQuantity(b);
  if (qtyA && qtyB && qtyA.unit === qtyB.unit && qtyA.count !== qtyB.count)
    return discrepancy("quantity", "Different quantities: " + qtyA.count + " vs " + qtyB.count + " " + qtyA.unit + "(s).");

  const durationA = parseDuration(a), durationB = parseDuration(b);
  if (durationA && durationB && durationA.unit === durationB.unit && durationA.value !== durationB.value)
    return discrepancy("duration", "Durations differ: " + durationA.value + " vs " + durationB.value + " " + durationA.unit + "(s).");

  const dateA = parseDate(a), dateB = parseDate(b);
  if (dateA && dateB && dateA !== dateB)
    return discrepancy("date", "The stated dates differ. Check the deadline.", dateA.includes("XXXX") !== dateB.includes("XXXX") ? "needs_confirmation" : "conflicting");

  if (parseMoney(a) && parseMoney(b)) {
    const percentages = (s: string) => Array.from(s.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent\b|per cent\b)/gi), m => Number(m[1]));
    const ratesA = percentages(a), ratesB = percentages(b);
    if (Math.max(ratesA.length, ratesB.length) > 1 && ratesA.join() !== ratesB.join())
      return discrepancy("schedule", "The stated percentages or their order differ. Check the payment schedule and tax.", "needs_confirmation");
    const pctA = parsePercent(a), pctB = parsePercent(b);
    if (pctA !== pctB && parseGstRate(a) === undefined && parseGstRate(b) === undefined)
      return discrepancy("percentage", "The quoted price matches, but the payment percentages differ or are unstated.", pctA === null || pctB === null ? "missing" : "conflicting");
    if (!!dateA !== !!dateB || !!durationA !== !!durationB || !!qtyA !== !!qtyB || !!eventA !== !!eventB)
      return discrepancy("qualifier", "A quantity or timing condition appears on only one side. Check both accounts.", "needs_confirmation");
  }
}

export function compareDeterministic(term: {
  topic: string;
  a: string;
  b: string;
  stateA?: ValueState;
  stateB?: ValueState;
  sourceExcerptA?: string;
  sourceExcerptB?: string;
  category?: TermCategory;
}): DeterministicCheck {
  const a = cleanText(term.a);
  const b = cleanText(term.b);
  const exA = cleanText(term.sourceExcerptA ?? "");
  const exB = cleanText(term.sourceExcerptB ?? "");
  const matchedBy: string[] = [];

  const textStateA = classifyValueState(a);
  const textStateB = classifyValueState(b);
  // Prefer explicit text detection when it recognizes absence/flexibility/unstated;
  // otherwise honor structured state supplied by the extractor.
  const stateA: ValueState =
    textStateA === "unstated"
      ? "unstated"
      : textStateA === "explicit_absence" || textStateA === "flexible_undecided"
        ? textStateA
        : term.stateA && term.stateA !== "unstated"
          ? term.stateA
          : textStateA;
  const stateB: ValueState =
    textStateB === "unstated"
      ? "unstated"
      : textStateB === "explicit_absence" || textStateB === "flexible_undecided"
        ? textStateB
        : term.stateB && term.stateB !== "unstated"
          ? term.stateB
          : textStateB;

  // 1. Genuinely unmentioned / missing information — NEVER collapsed with explicit absence!
  if (stateA === "unstated" || stateB === "unstated") {
    const missingSide =
      stateA === "unstated" && stateB === "unstated"
        ? "both sides"
        : stateA === "unstated"
          ? "Participant A"
          : "Participant B";
    return {
      status: "missing",
      confidence: 1,
      stateA,
      stateB,
      reason: `${missingSide} did not mention ${term.topic}.`,
      matchedBy: ["presence:missing"],
    };
  }

  // 2. Polarity / tax mode conflicts (always run BEFORE generic state rules)
  const taxA = parseTaxMode(a);
  const taxB = parseTaxMode(b);
  const gstRateA = parseGstRate(a);
  const gstRateB = parseGstRate(b);
  const moneyA = parseMoney(a);
  const moneyB = parseMoney(b);

  if (
    (taxA === "inclusive" && taxB === "exclusive") ||
    (taxB === "inclusive" && taxA === "exclusive")
  ) {
    matchedBy.push("tax:mode-conflict");
    const explicitRate = taxA === "exclusive" ? gstRateA : gstRateB;
    const baseMoney = moneyA && moneyB && moneyA.currency === moneyB.currency && moneyA.amount === moneyB.amount ? moneyA : null;
    let financialImpact: FinancialImpact | undefined;
    if (explicitRate !== undefined && explicitRate <= 100 && baseMoney && !hasMultipleAmounts(a) && !hasMultipleAmounts(b)) {
      const taxAmt = Math.round(baseMoney.amount * explicitRate) / 100;
      const total = baseMoney.amount + taxAmt;
      financialImpact = {
        summary: `At the stated ${explicitRate}% GST rate, exclusive adds ${formatMoney(taxAmt, baseMoney.currency)} (${formatMoney(total, baseMoney.currency)} total vs ${formatMoney(baseMoney.amount, baseMoney.currency)} all-inclusive).`,
        formula: `${formatMoney(baseMoney.amount, baseMoney.currency)} × ${explicitRate}% = ${formatMoney(taxAmt, baseMoney.currency)}`,
        amountDiff: taxAmt,
        currency: baseMoney.currency,
        grounded: true,
      };
    }
    return {
      status: "conflicting",
      confidence: 0.98,
      stateA,
      stateB,
      reason:
        explicitRate !== undefined
          ? `One side is tax-inclusive and the other adds ${explicitRate}% tax on top.`
          : "One side is tax-inclusive and the other treats tax as extra. Confirm the rate and base price.",
      financialImpact,
      matchedBy,
    };
  }

  const polarity = polarityCheck(a, b, term.topic);
  if (polarity) {
    return {
      ...polarity,
      stateA,
      stateB,
      question:
        polarity.question ??
        (polarity.status
          ? buildSpecificQuestion({
              topic: term.topic,
              a,
              b,
              status: polarity.status,
              stateA,
              stateB,
              financialImpact: polarity.financialImpact,
            })
          : undefined),
    };
  }

  // 2b. Universal value-state conflict detection across ALL agreement categories:
  // explicit absence ("no fixed date", "no warranty", "no refund", "no lock-in")
  // vs a stated value/requirement is a DIRECT CONTRADICTION — never "missing"!
  if (
    (stateA === "explicit_absence" && stateB === "stated_value") ||
    (stateB === "explicit_absence" && stateA === "stated_value")
  ) {
    // Do not flag aligned tax phrases like "no GST extra" (already state stated_value)
    const absentSide = stateA === "explicit_absence" ? "Participant A" : "Participant B";
    const absentVal = stateA === "explicit_absence" ? a : b;
    const valueSide = stateA === "explicit_absence" ? "Participant B" : "Participant A";
    const statedVal = stateA === "explicit_absence" ? b : a;
    return {
      status: "conflicting",
      confidence: 0.95,
      stateA,
      stateB,
      reason: `Direct conflict on ${term.topic}: ${valueSide} specifies "${statedVal}", while ${absentSide} explicitly states "${absentVal}".`,
      question: buildSpecificQuestion({
        topic: term.topic,
        a,
        b,
        status: "conflicting",
        stateA,
        stateB,
      }),
      matchedBy: ["state:value-vs-absence"],
    };
  }

  // Concrete fixed commitment vs explicitly flexible/undecided ("whenever possible", "flexible")
  if (
    (stateA === "flexible_undecided" && stateB === "stated_value" && hasConcreteCommitment(b)) ||
    (stateB === "flexible_undecided" && stateA === "stated_value" && hasConcreteCommitment(a))
  ) {
    const flexSide = stateA === "flexible_undecided" ? "Participant A" : "Participant B";
    const flexVal = stateA === "flexible_undecided" ? a : b;
    const fixedSide = stateA === "flexible_undecided" ? "Participant B" : "Participant A";
    const fixedVal = stateA === "flexible_undecided" ? b : a;
    return {
      status: "conflicting",
      confidence: 0.9,
      stateA,
      stateB,
      reason: `${fixedSide} expects a firm term ("${fixedVal}"), while ${flexSide} leaves ${term.topic} flexible/open-ended ("${flexVal}").`,
      question: buildSpecificQuestion({
        topic: term.topic,
        a,
        b,
        status: "conflicting",
        stateA,
        stateB,
      }),
      matchedBy: ["state:fixed-vs-flexible"],
    };
  }

  // Both explicitly state absence of a condition -> compatible!
  if (stateA === "explicit_absence" && stateB === "explicit_absence") {
    return {
      status: "aligned",
      confidence: 0.88,
      stateA,
      stateB,
      reason: `Both sides state there is no requirement or fixed condition for ${term.topic} ("${a}" / "${b}").`,
      matchedBy: ["state:both-absence"],
    };
  }

  // Explicit absence ("no fixed date") vs flexible/undecided ("whenever possible"):
  // semantically compatible on avoiding a fixed commitment, yet still open-ended.
  if (
    (stateA === "explicit_absence" && stateB === "flexible_undecided") ||
    (stateB === "explicit_absence" && stateA === "flexible_undecided")
  ) {
    return {
      status: "ambiguous",
      confidence: 0.86,
      stateA,
      stateB,
      reason: `Both sides avoid a fixed commitment on ${term.topic} (Participant A: "${a}"; Participant B: "${b}"). Confirm whether both accept open-ended terms or want a target window.`,
      question: buildSpecificQuestion({
        topic: term.topic,
        a,
        b,
        status: "ambiguous",
        stateA,
        stateB,
      }),
      matchedBy: ["state:absence-vs-flexible"],
    };
  }

  // Explicit absence vs ambiguous hedging (e.g., "no fixed date" vs "around next month")
  if (
    (stateA === "explicit_absence" && stateB === "ambiguous") ||
    (stateB === "explicit_absence" && stateA === "ambiguous")
  ) {
    return {
      status: "needs_confirmation",
      confidence: 0.84,
      stateA,
      stateB,
      reason: `One side states no fixed condition ("${stateA === "explicit_absence" ? a : b}") while the other gives an approximate expectation ("${stateA === "explicit_absence" ? b : a}").`,
      matchedBy: ["state:absence-vs-ambiguous"],
    };
  }

  const secondary = compareConditions(a, b);
  if (secondary && (!moneyA || !moneyB || (moneyA.amount === moneyB.amount && moneyA.currency === moneyB.currency)))
    return { ...secondary, stateA, stateB };

  if (moneyA && moneyB && (hasMultipleAmounts(a) || hasMultipleAmounts(b)))
    return {status: "needs_confirmation", confidence: 0.9, stateA, stateB, reason: "Confirm each amount and what it covers.", matchedBy: ["money:multiple"]};

  // 3. Monetary comparison
  if (moneyA && moneyB) {
    matchedBy.push("money:parsed");
    if (moneyA.currency !== moneyB.currency) {
      return {
        status: "conflicting",
        confidence: 0.99,
        reason: `Currency mismatch: ${moneyA.currency} vs ${moneyB.currency}.`,
        matchedBy: [...matchedBy, "money:currency-mismatch"],
      };
    }
    if (Math.abs(moneyA.amount - moneyB.amount) > 0.009) {
      const diff = Math.abs(moneyA.amount - moneyB.amount);
      return {
        status: "conflicting",
        confidence: 0.99,
        reason: `Amounts differ by ${formatMoney(diff, moneyA.currency)} (${formatMoney(moneyA.amount, moneyA.currency)} vs ${formatMoney(moneyB.amount, moneyB.currency)}).`,
        financialImpact: {
          summary: `Direct gap of ${formatMoney(diff, moneyA.currency)} between Participant A (${formatMoney(moneyA.amount, moneyA.currency)}) and Participant B (${formatMoney(moneyB.amount, moneyB.currency)}).`,
          formula: `|${formatMoney(moneyB.amount, moneyA.currency)} − ${formatMoney(moneyA.amount, moneyA.currency)}| = ${formatMoney(diff, moneyA.currency)}`,
          amountDiff: diff,
          currency: moneyA.currency,
          grounded: true,
        },
        matchedBy: [...matchedBy, "money:diff"],
      };
    }
    // Same numeric amount — check if one specifies tax extra while the other omits tax treatment
    if (
      (taxA === "exclusive" && taxB === "unspecified") ||
      (taxB === "exclusive" && taxA === "unspecified")
    ) {
      const explicitRate = taxA === "exclusive" ? gstRateA : gstRateB;
      const taxAmt =
        explicitRate !== undefined && explicitRate <= 100
          ? Math.round(moneyA.amount * explicitRate) / 100
          : undefined;
      return {
        status: "missing",
        confidence: 0.93,
        reason:
          explicitRate !== undefined
            ? `Same base amount (${formatMoney(moneyA.amount, moneyA.currency)}), but one side adds ${explicitRate}% GST while the other leaves tax unstated.`
            : `Same base amount (${formatMoney(moneyA.amount, moneyA.currency)}), but one side states tax is extra while the other does not specify tax.`,
        financialImpact:
          taxAmt !== undefined && explicitRate !== undefined
            ? {
                summary: `Stated ${explicitRate}% tax would add ${formatMoney(taxAmt, moneyA.currency)} (total ${formatMoney(moneyA.amount + taxAmt, moneyA.currency)}).`,
                formula: `${formatMoney(moneyA.amount, moneyA.currency)} × ${explicitRate}% = ${formatMoney(taxAmt, moneyA.currency)}`,
                amountDiff: taxAmt,
                currency: moneyA.currency,
                grounded: true,
              }
            : undefined,
        matchedBy: [...matchedBy, "money:tax-asymmetry"],
      };
    }
    // Check explicit GST rate disagreement even when both say exclusive
    if (gstRateA !== undefined && gstRateB !== undefined && gstRateA !== gstRateB) {
      const diffRate = Math.abs(gstRateA - gstRateB);
      const diffAmt = Math.round(moneyA.amount * diffRate) / 100;
      return {
        status: "conflicting",
        confidence: 0.97,
        reason: `GST rate differs: ${gstRateA}% vs ${gstRateB}%.`,
        financialImpact: taxA !== "exclusive" || taxB !== "exclusive" || Math.max(gstRateA,gstRateB)>100 ? undefined : {
          summary: `Tax rate gap of ${diffRate}% equals ${formatMoney(diffAmt, moneyA.currency)} on ${formatMoney(moneyA.amount, moneyA.currency)}.`,
          formula: `${formatMoney(moneyA.amount, moneyA.currency)} × |${gstRateB}% − ${gstRateA}%| = ${formatMoney(diffAmt, moneyA.currency)}`,
          amountDiff: diffAmt,
          currency: moneyA.currency,
          grounded: true,
        },
        matchedBy: [...matchedBy, "tax:rate-diff"],
      };
    }
    if (taxA !== taxB || (gstRateA === undefined) !== (gstRateB === undefined)) {
      const missing = taxA === "unspecified" || taxB === "unspecified" || taxA === taxB;
      return { status: missing ? "missing" : "conflicting", confidence: 0.94,
        reason: missing ? "One side omits the tax treatment or rate." : "Tax treatment differs.", matchedBy: ["tax:details"] };
    }
    // Check qualifiers / polarity on both canonical values AND verbatim source excerpts
    // in case extraction over-normalized away "non-refundable", "around", "approximately", etc.
    const checkA = exA ? `${a} ${exA}` : a;
    const checkB = exB ? `${b} ${exB}` : b;
    const pol = polarityCheck(checkA, checkB, term.topic);
    if (pol) {
      const displayA = exA && exA !== a ? `${a} ("${exA}")` : a;
      const displayB = exB && exB !== b ? `${b} ("${exB}")` : b;
      return {
        ...pol,
        stateA,
        stateB,
        reason:
          pol.matchedBy[0] === "polarity:inclusion"
            ? `Opposite inclusion terms for ${term.topic}: Participant A says ${displayA} while Participant B says ${displayB}.`
            : pol.reason,
        matchedBy: [...matchedBy, ...pol.matchedBy],
      };
    }

    if (hasVagueMarker(checkA) || hasVagueMarker(checkB)) {
      return {
        status: "ambiguous",
        confidence: 0.85,
        reason: "Both mention the same amount, but at least one side uses an approximate or conditional qualifier.",
        matchedBy: [...matchedBy, "qualifier:vague"],
      };
    }

    return {
      status: "aligned",
      confidence: 0.97,
      reason: `Both sides state ${formatMoney(moneyA.amount, moneyA.currency)}.`,
      matchedBy: [...matchedBy, "money:exact"],
    };
  }

  // 4. Check Percentage comparison
  const pctA = parsePercent(a);
  const pctB = parsePercent(b);
  if (pctA !== null && pctB !== null) {
    matchedBy.push("percent:parsed");
    if (Math.abs(pctA - pctB) > 0.009) {
      const diff = Math.abs(pctA - pctB);
      return {
        status: "conflicting",
        confidence: 0.97,
        reason: `Percentages differ by ${diff} percentage points (${pctA}% vs ${pctB}%).`,
        matchedBy: [...matchedBy, "percent:diff"],
      };
    }
    if (hasVagueMarker(a) || hasVagueMarker(b)) {
      return {
        status: "ambiguous",
        confidence: 0.82,
        reason: "Percentages match, but qualifying wording is vague or conditional.",
        matchedBy: [...matchedBy, "qualifier:vague"],
      };
    }
    return {
      status: "aligned",
      confidence: 0.94,
      reason: `Both sides state ${pctA}%.`,
      matchedBy: [...matchedBy, "percent:exact"],
    };
  }

  // 5. Duration / notice period comparison
  const durA = parseDuration(a);
  const durB = parseDuration(b);
  if (durA && durB) {
    matchedBy.push("duration:parsed");
    if (durA.unit === durB.unit && durA.value === durB.value) {
      if (hasVagueMarker(a) || hasVagueMarker(b)) {
        return {
          status: "ambiguous",
          confidence: 0.82,
          reason: "Same duration stated, with approximate wording.",
          matchedBy: [...matchedBy, "qualifier:vague"],
        };
      }
      return {
        status: "aligned",
        confidence: 0.96,
        reason: `Both sides specify ${durA.value} ${durA.unit}${durA.value === 1 ? "" : "s"}.`,
        matchedBy: [...matchedBy, "duration:exact"],
      };
    }
    if (
      durA.exactDays !== undefined &&
      durB.exactDays !== undefined &&
      durA.exactDays === durB.exactDays
    ) {
      return {
        status: "aligned",
        confidence: 0.95,
        reason: `Both durations equal ${durA.exactDays} days.`,
        matchedBy: [...matchedBy, "duration:exact-days"],
      };
    }
    // 1 month vs 30 days, 3 months vs 90 days: calendar variance — ask only if precision matters!
    if ((durA.exactDays === undefined || durB.exactDays === undefined) && Math.abs(durA.daysApprox - durB.daysApprox) <= 2) {
      return {
        status: "needs_confirmation",
        confidence: 0.8,
        stateA,
        stateB,
        reason: `Durations are nearly equivalent (${durA.value} ${durA.unit}${durA.value === 1 ? "" : "s"} vs ${durB.value} ${durB.unit}${durB.value === 1 ? "" : "s"}; calendar months vary from 28–31 days). Confirm only if the exact day count matters.`,
        matchedBy: [...matchedBy, "duration:approx-match"],
      };
    }
    return {
      status: "conflicting",
      confidence: 0.96,
      reason: `Duration differs: ${durA.value} ${durA.unit}${durA.value === 1 ? "" : "s"} vs ${durB.value} ${durB.unit}${durB.value === 1 ? "" : "s"}.`,
      matchedBy: [...matchedBy, "duration:diff"],
    };
  }

  // 6. Quantity comparison
  const qtyA = parseQuantity(a);
  const qtyB = parseQuantity(b);
  if (qtyA && qtyB && qtyA.unit === qtyB.unit) {
    matchedBy.push("quantity:parsed");
    if (qtyA.count !== qtyB.count) {
      return {
        status: "conflicting",
        confidence: 0.97,
        reason: `Quantity differs by ${Math.abs(qtyA.count - qtyB.count)} ${qtyA.unit}(s) (${qtyA.count} vs ${qtyB.count}).`,
        matchedBy: [...matchedBy, "quantity:diff"],
      };
    }
    if (hasVagueMarker(a) || hasVagueMarker(b)) {
      return {
        status: "ambiguous",
        confidence: 0.82,
        reason: "Quantities match, but qualifying wording is vague.",
        matchedBy: [...matchedBy, "qualifier:vague"],
      };
    }
    return {
      status: "aligned",
      confidence: 0.94,
      reason: `Both sides state ${qtyA.count} ${qtyA.unit}(s).`,
      matchedBy: [...matchedBy, "quantity:exact"],
    };
  }

  // 7. Explicit date comparison
  const dateA = parseDate(a);
  const dateB = parseDate(b);
  if (dateA && dateB) {
    matchedBy.push("date:parsed");
    if (dateA !== dateB) {
      return {
        status: "conflicting",
        confidence: 0.94,
        reason: `Dates do not match (${a} vs ${b}).`,
        matchedBy: [...matchedBy, "date:diff"],
      };
    }
    if (hasVagueMarker(a) || hasVagueMarker(b)) {
      return {
        status: "ambiguous",
        confidence: 0.8,
        reason: "Same date mentioned, with tentative wording.",
        matchedBy: [...matchedBy, "qualifier:vague"],
      };
    }
    return {
      status: "aligned",
      confidence: 0.92,
      reason: "Both sides specify the same date.",
      matchedBy: [...matchedBy, "date:exact"],
    };
  }


  // 9. Tax mode stated only on one side without money value in this row
  if (taxA !== "unspecified" && taxB === "unspecified") {
    return {
      status: "needs_confirmation",
      confidence: 0.82,
      reason: "Participant A specifies tax treatment, while Participant B does not.",
      matchedBy: ["tax:one-sided"],
    };
  }
  if (taxB !== "unspecified" && taxA === "unspecified") {
    return {
      status: "needs_confirmation",
      confidence: 0.82,
      reason: "Participant B specifies tax treatment, while Participant A does not.",
      matchedBy: ["tax:one-sided"],
    };
  }

  // 10. Vague / hedging / flexible markers (check excerpts too so extraction cannot hide hedging!)
  const exStateA = exA ? classifyValueState(exA) : stateA;
  const exStateB = exB ? classifyValueState(exB) : stateB;
  if (
    stateA === "ambiguous" ||
    stateB === "ambiguous" ||
    stateA === "flexible_undecided" ||
    stateB === "flexible_undecided" ||
    hasVagueMarker(a) ||
    hasVagueMarker(b) ||
    exStateA === "ambiguous" ||
    exStateB === "ambiguous"
  ) {
    return {
      status: "ambiguous",
      confidence: 0.86,
      stateA,
      stateB,
      reason: `Participant A says "${a}" and Participant B says "${b}" — at least one side uses open-ended, approximate, or conditional wording that needs a concrete rule.`,
      matchedBy: ["qualifier:vague"],
    };
  }

  // 11. Exact normalized text equality (when non-empty and specific)
  const normA = a.toLowerCase().replace(/[.,;:!?'"’‘“”()]/g, "").trim();
  const normB = b.toLowerCase().replace(/[.,;:!?'"’‘“”()]/g, "").trim();
  if (normA && normA === normB) {
    return {
      status: "aligned",
      confidence: 0.95,
      stateA,
      stateB,
      reason: "Both sides state the same wording.",
      matchedBy: ["text:exact"],
    };
  }

  return { stateA, stateB, matchedBy };
}

/**
 * Enrich terms with cross-row grounded financial consequences ONLY when explicit inputs exist.
 * Never invents GST rates, base prices, or unit costs.
 */
export function enrichFinancialImpacts<
  T extends {
    topic: string;
    category?: TermCategory;
    a: string;
    b: string;
    status: TermStatus;
    financialImpact?: FinancialImpact;
  },
>(terms: T[]): T[] {
  // Find unambiguous base project/total/rent amounts explicitly stated
  const totals = terms.filter(
    (t) =>
      /(total|price|cost|fee|amount|budget|quote|charge|kitna|rate)/i.test(
        t.topic,
      ) &&
      !/(deposit|advance|monthly|rent|unit|per\s|late|penalty|delivery|shipping|hourly|daily)/i.test(t.topic) &&
      !/(?:\bper\s+|\/\s*(?:hour|unit|day|piece|kg))/i.test(t.a) && !hasMultipleAmounts(t.a) &&
      t.status === "aligned" &&
      parseMoney(t.a),
  );
  const baseTotalMoney = totals.length === 1 ? parseMoney(totals[0].a) : null;

  const rents = terms.filter(
    (t) =>
      /\brent\b/i.test(t.topic) && /month|\/mo\b/i.test(t.topic + " " + t.a) &&
      !/(deposit|notice|advance)/i.test(t.topic) &&
      t.status === "aligned" &&
      parseMoney(t.a),
  );
  const rentMoney = rents.length === 1 ? parseMoney(rents[0].a) : null;

  return terms.map((term) => {
    if (term.financialImpact || term.status === "aligned") return term;

    // Cross-row: Advance % disagreement with explicit aligned total
    if (/(advance|upfront|deposit|down\s*payment)/i.test(term.topic) && baseTotalMoney) {
      const pA = parsePercent(term.a);
      const pB = parsePercent(term.b);
      if (pA !== null && pB !== null && Math.abs(pA - pB) > 0.009) {
        const amtA = Math.round(baseTotalMoney.amount * pA) / 100;
        const amtB = Math.round(baseTotalMoney.amount * pB) / 100;
        const diff = Math.abs(amtB - amtA);
        return {
          ...term,
          financialImpact: {
            summary: `On the agreed ${formatMoney(baseTotalMoney.amount, baseTotalMoney.currency)} base, ${pA}% is ${formatMoney(amtA, baseTotalMoney.currency)} vs ${pB}% (${formatMoney(amtB, baseTotalMoney.currency)}) — an upfront cash difference of ${formatMoney(diff, baseTotalMoney.currency)}.`,
            formula: `${formatMoney(baseTotalMoney.amount, baseTotalMoney.currency)} × |${pB}% − ${pA}%| = ${formatMoney(diff, baseTotalMoney.currency)}`,
            amountDiff: diff,
            currency: baseTotalMoney.currency,
            grounded: true,
          },
        };
      }
    }

    // Cross-row: Deposit in months × aligned monthly rent
    if (/(deposit|security)/i.test(term.topic) && rentMoney) {
      const dA = parseDuration(term.a);
      const dB = parseDuration(term.b);
      if (dA?.unit === "month" && dB?.unit === "month" && dA.value !== dB.value) {
        const amtA = rentMoney.amount * dA.value;
        const amtB = rentMoney.amount * dB.value;
        const diff = Math.abs(amtB - amtA);
        return {
          ...term,
          financialImpact: {
            summary: `At ${formatMoney(rentMoney.amount, rentMoney.currency)}/month, ${dA.value} months is ${formatMoney(amtA, rentMoney.currency)} vs ${dB.value} months (${formatMoney(amtB, rentMoney.currency)}) — a ${formatMoney(diff, rentMoney.currency)} deposit gap.`,
            formula: `${formatMoney(rentMoney.amount, rentMoney.currency)} × |${dB.value} − ${dA.value}| months = ${formatMoney(diff, rentMoney.currency)}`,
            amountDiff: diff,
            currency: rentMoney.currency,
            grounded: true,
          },
        };
      }
    }

    // Cross-row: Standalone GST/tax row with explicit % applied to aligned base total
    if (/(gst|tax|igst|vat)/i.test(term.topic) && baseTotalMoney) {
      const rateA = parseGstRate(term.a) ?? parsePercent(term.a);
      const rateB = parseGstRate(term.b) ?? parsePercent(term.b);
      const modeA = parseTaxMode(term.a);
      const modeB = parseTaxMode(term.b);
      const rate = modeA === "exclusive" ? rateA : rateB;
      if (
        rate !== null &&
        rate !== undefined && rate <= 100 &&
        ((modeA === "exclusive" && modeB !== "exclusive") ||
          (modeB === "exclusive" && modeA !== "exclusive"))
      ) {
        const taxAmt = Math.round(baseTotalMoney.amount * rate) / 100;
        return {
          ...term,
          financialImpact: {
            summary: `At the stated ${rate}% rate on ${formatMoney(baseTotalMoney.amount, baseTotalMoney.currency)}, tax adds ${formatMoney(taxAmt, baseTotalMoney.currency)} (total ${formatMoney(baseTotalMoney.amount + taxAmt, baseTotalMoney.currency)}).`,
            formula: `${formatMoney(baseTotalMoney.amount, baseTotalMoney.currency)} × ${rate}% = ${formatMoney(taxAmt, baseTotalMoney.currency)}`,
            amountDiff: taxAmt,
            currency: baseTotalMoney.currency,
            grounded: true,
          },
        };
      }
    }

    return term;
  });
}

function normalizeForExcerptMatch(text: string): { norm: string; map: number[] } {
  const nfc = text.normalize("NFC");
  let norm = "";
  const map: number[] = [];
  let lastWasSpace = false;
  for (let i = 0; i < nfc.length; i++) {
    let ch = nfc[i];
    if (ch === "\u2018" || ch === "\u2019") {
      ch = "'";
      lastWasSpace = false;
    } else if (ch === "\u201C" || ch === "\u201D") {
      ch = '"';
      lastWasSpace = false;
    } else if (ch === "\u2013" || ch === "\u2014") {
      ch = "-";
      lastWasSpace = false;
    } else if (/\s/.test(ch)) {
      if (lastWasSpace) continue;
      ch = " ";
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
    }
    const lower = ch.toLowerCase();
    for (const unit of lower) {
      norm += unit;
      map.push(i);
    }
  }
  return { norm, map };
}

/**
 * Verify an extracted source excerpt appears verbatim in the original text.
 * Handles Unicode NFC normalization, smart quotes, dashes, whitespace folding,
 * and trailing punctuation while strictly rejecting hallucinated quotes and
 * returning the exact original substring from sourceText.
 */
export function verifyExcerpt(sourceText: string, candidate?: string): string {
  const excerpt = (candidate || "").trim();
  if (!excerpt || !sourceText) return "";
  const nfcSource = sourceText.normalize("NFC");
  const unquoted = excerpt
    .replace(/^[“"'‘]+|[”"'’]+$/g, "")
    .replace(/[.।;,]+$/g, "")
    .trim();
  if (!unquoted) return "";

  const src = normalizeForExcerptMatch(nfcSource);
  for (const probe of [excerpt, excerpt.replace(/^[“"'‘]+|[”"'’]+$/g, "").trim(), unquoted]) {
    if (!probe) continue;
    const p = normalizeForExcerptMatch(probe).norm.trim();
    if (!p) continue;
    const idx = src.norm.indexOf(p);
    if (idx >= 0) {
      const origStart = src.map[idx];
      const origEnd = src.map[idx + p.length - 1] + 1;
      const sliced = nfcSource.slice(origStart, origEnd).trim();
      if (sliced) return sliced;
    }
  }
  return "";
}

/** Advisory check on a proposed resolution string before saving. */
export function checkResolutionDraft(
  topic: string,
  value: string,
  siblings: { topic: string; value: string }[],
): { ok: boolean; warning?: string; status: TermStatus } {
  const cleaned = value.trim();
  if (!cleaned) {
    return {
      ok: false,
      status: "missing",
      warning: "Enter agreed wording before moving on.",
    };
  }
  if (hasVagueMarker(cleaned)) {
    return {
      ok: true,
      status: "ambiguous",
      warning:
        "This wording still contains approximate or vague phrasing. Consider specifying an exact amount, date, or rule.",
    };
  }
  const mode = parseTaxMode(cleaned);
  const rate = parseGstRate(cleaned);
  if (mode === "exclusive" && rate === undefined) {
    const hasRateSibling = siblings.some(
      (s) => /(gst|tax)/i.test(s.topic) && (parseGstRate(s.value) ?? parsePercent(s.value)) !== null,
    );
    if (!hasRateSibling) {
      return {
        ok: true,
        status: "needs_confirmation",
        warning:
          "Tax is listed as extra without a percentage rate. Specify the exact rate so both sides know the total.",
      };
    }
  }
  if (/(deposit|advance)/i.test(topic) && /month/i.test(topic) && !parseDuration(cleaned) && !parseMoney(cleaned)) {
    return {
      ok: true,
      status: "needs_confirmation",
      warning: "Consider specifying both the exact amount and unit/duration.",
    };
  }
  return { ok: true, status: "aligned" };
}
