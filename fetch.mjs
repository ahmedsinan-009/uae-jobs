// Daily job fetch: asks Jooble for UAE accounting jobs, removes duplicates, scores them, saves docs/jobs.json,
// and emails a digest when email settings exist. It never invents jobs, dates or salaries.
import fs from "node:fs";
import crypto from "node:crypto";
import { scoreJob, CITIES } from "./score.mjs";

const cfg = JSON.parse(fs.readFileSync("config.json", "utf8"));
const profile = JSON.parse(fs.readFileSync("profile.json", "utf8"));
const OUT = "docs/jobs.json";
const KEY = process.env.JOOBLE_API_KEY || "";
const bases = process.env.JOOBLE_BASE ? [process.env.JOOBLE_BASE] : cfg.joobleBases;
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" });
const dayDiff = (a, b) => Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 864e5);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let existing = { jobs: [] };
try { existing = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch {}
const provider = { name: "Jooble", ok: false, error: "", requests: 0, fetched: 0, at: new Date().toISOString() };
const found = [];

async function call(base, body) {
  provider.requests++;
  const res = await fetch(`${base}/${KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e; }
  return res.json();
}

async function run() {
  if (!KEY) { provider.error = "JOOBLE_API_KEY is not set. Add it in the repository secrets."; return; }
  let base = null;
  // Pick the first Jooble address that accepts the key.
  for (const b of bases) {
    try { await call(b, { keywords: cfg.titles[0], location: cfg.locations[0], page: 1 }); base = b; break; }
    catch (e) { provider.error = `${b} answered ${e.message}`; if (e.status === 429) return; }
  }
  if (!base) { provider.error += ". Check the key and that it was issued for the UAE site (ae.jooble.org)."; return; }
  provider.error = ""; provider.base = base;
  outer: for (const title of cfg.titles) for (const location of cfg.locations) for (let page = 1; page <= cfg.pagesPerQuery; page++) {
    try {
      const data = await call(base, { keywords: title, location, page });
      for (const j of data.jobs || []) found.push({ ...j, _q: location });
      await sleep(250);
    } catch (e) {
      if (e.status === 429) { provider.error = "Jooble daily limit reached (429). Remaining searches skipped."; break outer; }
      provider.error = `Some searches failed (last: ${e.message}).`;
    }
  }
  provider.ok = found.length > 0 || !provider.error;
}

const cityOf = (s) => CITIES.find((c) => new RegExp(c.replace("Umm Al Quwain", "Umm\\s+Al\\s+Quwain|UAQ"), "i").test(s || "")) || "";
const normUrl = (u) => (u || "").replace(/^https?:\/\//, "").replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
const tkey = (j) => `${j.title}|${j.company}|${j.city}`.toLowerCase().replace(/[^a-z0-9|]/g, "");
const strip = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

function normalise(r) {
  const posted = r.updated ? new Date(r.updated).toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" }) : "";
  const j = {
    id: crypto.createHash("sha1").update(normUrl(r.link) || `${r.title}${r.company}${r.location}`).digest("hex").slice(0, 12),
    title: strip(r.title), company: strip(r.company), location: strip(r.location), city: cityOf(r.location) || cityOf(r._q),
    salary: strip(r.salary), type: strip(r.type), source: strip(r.source) || "Jooble", url: r.link || "",
    posted: /^\d{4}-\d{2}-\d{2}$/.test(posted) ? posted : "", desc: strip(r.snippet),
    agency: /recruit|staffing|manpower|placement|talent|consultan|hr\b|headhunt/i.test(r.company || ""),
  };
  return j;
}

await run();
const accountingRx = /account|financ|bookkeep|audit|tax|vat|payable|receivable|cost control/i;
const byKey = new Map();
for (const j of existing.jobs || []) byKey.set(normUrl(j.url) || tkey(j), j);
const seenTitle = new Set((existing.jobs || []).map(tkey));
let added = 0;
for (const r of found) {
  const j = normalise(r);
  if (!j.title || !accountingRx.test(j.title + " " + j.desc)) continue;
  const k = normUrl(j.url) || tkey(j);
  if (byKey.has(k) || seenTitle.has(tkey(j))) { const old = byKey.get(k); if (old && j.posted) old.posted = j.posted; continue; }
  j.firstSeen = today; byKey.set(k, j); seenTitle.add(tkey(j)); added++;
}
provider.fetched = found.length;
let jobs = [...byKey.values()].filter((j) => dayDiff(today, j.posted || j.firstSeen || today) <= cfg.keepDays);
jobs = jobs.map((j) => ({ ...j, isNew: j.firstSeen === today, ...scoreJob(j, profile) }));
jobs.sort((a, b) => b.score - a.score || String(b.posted).localeCompare(String(a.posted)));

const digest = jobs.filter((j) => j.isNew && j.score >= cfg.minScoreForEmail).slice(0, cfg.maxEmailJobs);
const email = { sent: false, reason: "" };

async function sendEmail() {
  const html = `<h2>UAE accounting jobs, ${today}</h2><p>${digest.length} new jobs matching your CV.</p>` +
    digest.map((j) => `<p><b><a href="${j.url}">${j.title}</a></b> (${j.score}, ${j.category})<br>${j.company || "Company not stated"} · ${j.location || "Location not stated"}${j.salary ? " · " + j.salary : ""}<br><small>${j.posted ? "Updated " + j.posted : "Date not available"} · Source: ${j.source}</small></p>`).join("");
  if (process.env.EMAIL_DRY) { fs.mkdirSync("out", { recursive: true }); fs.writeFileSync("out/digest.html", html); email.reason = "Dry run: digest written to out/digest.html, nothing sent."; return; }
  const { EMAIL_USER, EMAIL_PASS, EMAIL_TO } = process.env;
  if (!EMAIL_USER || !EMAIL_PASS || !EMAIL_TO) { email.reason = "Email settings not set. No email sent."; return; }
  if (!digest.length) { email.reason = "No new matching jobs today. No email sent."; return; }
  try {
    const nodemailer = (await import("nodemailer")).default;
    const t = nodemailer.createTransport({ host: process.env.SMTP_HOST || "smtp.gmail.com", port: 465, secure: true, auth: { user: EMAIL_USER, pass: EMAIL_PASS } });
    await t.sendMail({ from: EMAIL_USER, to: EMAIL_TO, subject: `${digest.length} new UAE accounting jobs, ${today}`, html });
    email.sent = true; email.reason = `Sent to ${EMAIL_TO}`;
  } catch (e) { email.reason = "Email failed: " + e.message; }
}
await sendEmail();

fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), today, providers: [provider], email, newToday: added, jobs }, null, 1));
console.log(`Jooble: ${provider.ok ? "ok" : "FAILED"} ${provider.error}`);
console.log(`Fetched ${found.length}, new ${added}, total kept ${jobs.length}. ${email.reason}`);
if (!provider.ok) process.exitCode = 1;
