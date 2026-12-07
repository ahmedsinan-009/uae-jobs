// Match scoring against the profile in profile.json (0 to 100). Same rules as the UAE Job Desk page.
export const CITIES = ["Sharjah", "Ajman", "Dubai", "Umm Al Quwain", "Abu Dhabi"];
const DIST = { "Sharjah|Ajman": 15, "Sharjah|Dubai": 30, "Ajman|Dubai": 40, "Ajman|Umm Al Quwain": 30, "Sharjah|Umm Al Quwain": 45, "Dubai|Umm Al Quwain": 70, "Dubai|Abu Dhabi": 140, "Sharjah|Abu Dhabi": 170, "Ajman|Abu Dhabi": 190, "Umm Al Quwain|Abu Dhabi": 210 };
const dist = (a, b) => (a === b ? 0 : DIST[a + "|" + b] ?? DIST[b + "|" + a] ?? null);

const CAT = [
  ["UAE VAT", /\bvat\b/i], ["Tally", /\btally/i], ["Excel", /\bexcel\b/i],
  ["Bank reconciliation", /bank\s+rec|reconcil/i], ["Accounts payable", /accounts?\s+payable|\bap\b/i],
  ["Accounts receivable", /accounts?\s+receivable|\bar\b/i], ["Construction or contracting", /construction|contracting|fit-?out|villa|building/i],
  ["Project accounting", /project\s+(accounting|cost)|job\s+cost|cost\s+control|\bwip\b/i], ["Subcontractor accounts", /sub-?contractor/i],
  ["Corporate tax", /corporate\s+tax/i], ["Cash flow", /cash\s*flow/i], ["Month-end closing", /month[- ]end|closing/i],
  ["Financial statements", /financial\s+statements?|balance sheet|profit\s*(&|and)\s*loss|p&l/i], ["Petty cash", /petty\s+cash/i],
  ["Billing and invoicing", /invoic|billing/i], ["SAP", /\bsap\b/i], ["QuickBooks", /quickbooks/i], ["Peachtree", /peachtree/i],
  ["Debtors and collections", /debtors?|collections?/i], ["Purchase and supplier coordination", /purchas|supplier|vendor|procure/i],
  ["Journal and ledger entries", /journal|ledger/i], ["Audit support", /\baudit/i],
  ["Zoho Books", /zoho/i], ["Oracle", /oracle/i], ["Odoo", /odoo/i], ["Wafeq", /wafeq/i], ["IFRS", /\bifrs\b/i],
  ["ACCA, CPA, CMA or CA", /\bacca\b|\bcpa\b|\bcma\b|chartered accountant/i], ["Payroll and WPS", /payroll|\bwps\b/i],
  ["Arabic", /arabic/i], ["Budgeting and forecasting", /budget|forecast/i], ["Treasury", /treasury/i],
];

export function parseExp(t) {
  if (/fresher|fresh graduate/i.test(t)) return 0;
  const m = /(\d{1,2})\s*(?:\+|-|–|to)?\s*(?:\d{1,2})?\s*\+?\s*years?/i.exec(t);
  return m ? Number(m[1]) : null;
}
const isSenior = (t) => /senior|manager|\bhead\b|chief|controller|director|\blead\b|supervisor|\bsr\b/i.test(t);

export function scoreJob(j, P) {
  const title = j.title || "", txt = title + " " + (j.desc || ""), yrs = Number(P.years) || 0, sen = isSenior(title);
  let tp, tn;
  if (/\baccountant\b|accounts?\s+assistant/i.test(title)) { tp = 25; tn = "Job title matches your main titles"; }
  else if (/cost accountant|accounts?\s+(payable|receivable|officer|executive|clerk)|finance\s+(assistant|executive)|bookkeeper|accounting\s+(assistant|executive)/i.test(title)) { tp = 19; tn = "Job title is a related accounting role"; }
  else if (/account|financ/i.test(title)) { tp = 11; tn = "Job title is loosely related to accounting"; }
  else { tp = 3; tn = "Job title is outside accounting"; }
  if (sen) { tp = Math.min(tp, 14); tn += ", but it is a senior-level title"; }
  const men = [], mat = [], mis = [];
  for (const [label, rx] of CAT) if (rx.test(txt)) { men.push(label); (rx.test(P.skills) ? mat : mis).push(label); }
  const sp = men.length ? Math.round((35 * mat.length) / men.length) : 17;
  const sn = men.length ? `${mat.length} of ${men.length} skills or tools in the job are on your profile` : "The job lists no specific skills";
  const min = parseExp(txt);
  let ep, en;
  if (min == null) { ep = 14; en = "Experience is not stated"; }
  else if (min <= yrs) { ep = 20; en = `Asks for ${min}+ years. You have about ${yrs} years`; }
  else if (min <= yrs + 1) { ep = 16; en = `Asks for ${min}+ years. You are close at about ${yrs} years`; }
  else if (min <= yrs + 2) { ep = 10; en = `Asks for ${min}+ years. A stretch at about ${yrs} years`; }
  else if (min <= yrs + 4) { ep = 5; en = `Asks for ${min}+ years. A big gap at about ${yrs} years`; }
  else { ep = 1; en = `Asks for ${min}+ years. You have about ${yrs} years`; }
  let lp, ln;
  const c = j.city, d = c ? dist(P.home, c) : null;
  if (!c) { lp = 5; ln = "City is not stated"; }
  else if (P.cities.includes(c)) { lp = 10; ln = `${c} is one of your selected cities`; }
  else if (d != null && d <= 50) { lp = 7; ln = `${c} is about ${d} km from ${P.home}`; }
  else { lp = 3; ln = `${c} is outside your selected cities`; }
  let vp = 10, vn = "No visa restriction found. Your visa is transferable";
  if (/uae nationals?\b|emiratis?\s+only|nationals?\s+only/i.test(txt)) { vp = 0; vn = "Open to UAE nationals only"; }
  else if (/husband|spouse|family\s+visa/i.test(txt)) { vp = 1; vn = "Asks for a spouse or family visa"; }
  let total = tp + sp + ep + lp + vp, pen = false;
  if (sen && min != null && min > yrs + 2) { total -= 10; pen = true; }
  total = Math.max(0, Math.min(100, total));
  const cat = total >= 80 ? "Excellent Match" : total >= 65 ? "Good Match" : total >= 45 ? "Possible Match" : "Low Match";
  const reasons = [tn, sn, en, ln, vn];
  if (pen) reasons.push("Senior role above your experience level, so it is ranked lower");
  return { score: total, category: cat, matched: mat, missing: mis, reasons, minYears: min };
}
