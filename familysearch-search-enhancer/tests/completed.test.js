// completed.test.js — the "Completed summary" on Temple › Completed (v1.0.41 step 1, v1.0.42 step 2):
//   (1) the page-world capture of the page's own completed-ordinances responses in
//       src/dqs-listen.js — rows slimmed (no names), the grouped view left out, the 50-row pages
//       and the download's 300-row pages de-duplicated, nothing posted until asked;
//   (2) src/completed.js — dates, countries, the pure summary on rows shaped like Kevin's
//       CompletedOrdinances.csv of 2026-12-22, the panel on a fake Completed page, the press of
//       FamilySearch's own Download List button, the charts of the mockup's option B (v1.0.42:
//       tiles, the year by ordinance, month by month with its By gender switch, the By gender
//       card, temples / countries / centuries), the table, the findings, and the arrival by the
//       Temple menu's "Completed Summary" link (#fsse-summary).
// Run: node tests/run.js completed
const path = require("path");
const SRC = path.join(__dirname, "..", "src");

let fails = 0;
const check = (name, cond, extra) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond || extra == null ? "" : "\n      → " + extra}`);
  if (!cond) fails++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms || 5));
const J = (x) => JSON.stringify(x);
const ORIGIN = "https://www.familysearch.org";

// ---- a small fake DOM -----------------------------------------------------------------------
function matcher(sel) {
  const parts = sel.split(",").map((s) => s.trim()).map((part) => {
    const m = /^([a-z0-9*]*)((?:\[[^\]]+\])*)$/i.exec(part);
    if (!m) throw new Error("fake DOM: selector not supported: " + part);
    const tag = m[1] && m[1] !== "*" ? m[1].toUpperCase() : null;
    const tests = [...m[2].matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].map((a) => ({ name: a[1], val: a[2] }));
    return (el) => (!tag || el.tagName === tag) && tests.every((t) => el.getAttribute(t.name) != null && (t.val === undefined || el.getAttribute(t.name) === t.val));
  });
  return (el) => parts.some((p) => p(el));
}
class El {
  constructor(tag, text, attrs) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.attrs = {};
    this.parentElement = null;
    this._text = text || "";
    this.style = { cssText: "" };
    this.listeners = {};
    this.rect = { width: 100, height: 20 };
    for (const k of Object.keys(attrs || {})) this.attrs[k] = String(attrs[k]);
  }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  set textContent(v) { this._text = String(v); for (const c of this.children) c.parentElement = null; this.children = []; }
  get isConnected() { for (let n = this; n; n = n.parentElement) if (n === body) return true; return false; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  appendChild(c) { if (c.parentElement) c.remove(); c.parentElement = this; this.children.push(c); return c; }
  add(...kids) { for (const k of kids) this.appendChild(k); return this; }
  remove() { const p = this.parentElement; if (!p) return; p.children.splice(p.children.indexOf(this), 1); this.parentElement = null; }
  insertAdjacentElement(where, n) {
    const p = this.parentElement;
    if (n.parentElement) n.remove();
    p.children.splice(p.children.indexOf(this) + (where === "afterend" ? 1 : 0), 0, n);
    n.parentElement = p;
    return n;
  }
  get nextElementSibling() { const p = this.parentElement; return p ? p.children[p.children.indexOf(this) + 1] || null : null; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  click() { const e = { target: this, preventDefault() {}, stopPropagation() {} }; (this.listeners.click || []).forEach((fn) => fn(e)); }
  getBoundingClientRect() { return this.rect; }
  querySelectorAll(sel) {
    const ok = matcher(sel);
    const out = [];
    const walk = (n) => { for (const c of n.children) { if (ok(c)) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
}
const h = (tag, text, attrs) => new El(tag, text, attrs);
const body = h("body");
globalThis.document = { body, documentElement: body, createElement: (t) => new El(t), querySelectorAll: (s) => body.querySelectorAll(s) };
const loc = { pathname: "/en/temple/completed/", origin: ORIGIN };
globalThis.location = loc;
const logs = [];
const values = { "temple.completed": true };
globalThis.FSSE = { log: (...a) => logs.push(a.join(" ")), settings: { loaded: true, get: (k) => values[k] }, version: () => "1.0.41" };

require(path.join(SRC, "fs-collections.js"));
const listen = require(path.join(SRC, "dqs-listen.js"));
const C = require(path.join(SRC, "completed.js"));

// ---- fixtures: rows shaped like Kevin's CompletedOrdinances.csv of 2026-12-22 -----------------
let seq = 0;
const iso = (text) => { const d = C.parseDateText(text); return d ? `${d.y}-${String(d.m + 1).padStart(2, "0")}-${String(d.d).padStart(2, "0")}` : ""; };
const raw = (name, pid, sex, type, dateText, temple, q, over) => Object.assign({
  rtoId: "rto-" + ++seq, ordinanceType: type, performedDate: iso(dateText), localizedPerformedDate: dateText, templeName: temple, templeCode: "T" + temple.length,
  persons: { principal: { familyTreePersonId: pid, gender: sex, nameForms: { primary: { fullName: name } } }, father: { nameForms: { primary: { fullName: "Father Of " + name } } } },
  qualifyingEvent: q ? { type: q[0], date: q[1], place: q[2] } : undefined,
}, over || {});
const BOISE = "Boise Idaho Temple";
const birthGourley = ["birth", "19 August 1855", "Templepatrick, Antrim, Northern Ireland, United Kingdom"];
const birthGrace = ["birth", "21 April 1890", "Glasgow, Lanark, Scotland, United Kingdom"];
const RAW = [
  raw("Matthew Sleet", "KGC3-9GF", "MALE", "endowment", "22 December 2026", BOISE, ["birth", "15 October 1878", "Bethnal Green, Middlesex, England, United Kingdom"], { performedDate: "2026-12-23T03:00:00Z" }),
  raw("Mary Louisa Young", "GCBF-JPX", "FEMALE", "baptism", "3 December 2026", BOISE, ["birth", "21 October 1912", "Newcastle Upon Tyne, Northumberland, England, United Kingdom"]),
  raw("Mary Louisa Young", "GCBF-JPX", "FEMALE", "confirmation", "3 December 2026", BOISE, ["birth", "21 October 1912", "Newcastle Upon Tyne, Northumberland, England, United Kingdom"]),
  raw("Robert Ellsworth Wiley", "GLJX-S49", "MALE", "sealingToParents", "3 December 2026", "Oquirrh Mountain Utah Temple", ["birth", "23 December 1897", "Starbeck, Yorkshire, England, United Kingdom"]),
  raw("William Gourley", "G6MG-LS6", "MALE", "baptism", "7 January 2026", BOISE, birthGourley),
  raw("William Gourley", "G6MG-LS6", "MALE", "sealingToSpouse", "20 November 2025", BOISE, ["marriage", "25 December 1882", "Templepatrick, Antrim, Northern Ireland, United Kingdom"]),
  raw("Grace Hook Kennedy", "L63X-77R", "FEMALE", "sealingToParents", "27 December 2025", "Quito Ecuador Temple", birthGrace),
  raw("Grace Hook Kennedy", "L63X-77R", "FEMALE", "endowment", "28 November 2025", "Quito Ecuador Temple", birthGrace),
  raw("Grace Hook Kennedy", "L63X-77R", "FEMALE", "initiatory", "26 November 2025", "Quito Ecuador Temple", birthGrace),
  raw("Grace Hook Kennedy", "L63X-77R", "FEMALE", "baptism", "16 April 2025", "Quetzaltenango Guatemala Temple", birthGrace),
  raw("Grace Hook Kennedy", "L63X-77R", "FEMALE", "confirmation", "16 April 2025", "Quetzaltenango Guatemala Temple", birthGrace),
  raw("James Shankland", "GVP3-G9Q", "MALE", "endowment", "21 July 2026", BOISE, ["birth", "1826", "Dumfriesshire"]),
  raw("Albert Toy", "G94H-FYF", "MALE", "baptism", "17 December 2025", BOISE, ["birth", "1871", "Birmingham, Warwickshire"]),
  raw("Carl Senning", "K88D-ZYH", "MALE", "baptism", "17 December 2025", BOISE, ["birth", "2 Jan 1901", "Sandsver, Kongsberg, Norway"]),
  raw("Samuel Harper", "G6KC-F19", "MALE", "baptism", "17 December 2025", BOISE, ["marriage", "17 July 1908", "Templepatrick, Antrim, Northern Ireland, United Kingdom"]),
  raw("Annie M. Winterhalter", "9Z3M-6H3", "FEMALE", "initiatory", "4 January 2025", "Layton Utah Temple", ["birth", "1881", "Pennsylvania"]),
  raw("Francis George Nabbs", "LRDR-C9N", "MALE", "endowment", "5 November 2024", BOISE, ["birth", "23 January 1889", "Dublin, Dublin, Ireland"]),
  raw("Kenneth Lancelot Jones", "KZ6Z-J3S", "MALE", "sealingToSpouse", "17 December 2024", "Layton Utah Temple", ["marriage", "27 December 1937", "Mount Lawley, Western Australia, Australia"]),
  raw("Roger Bellwood", "MJ25-YT4", "MALE", "endowment", "24 April 2025", BOISE, ["birth", "1703", "Marton Cum Moxby, Yorkshire, England, Great Britain"]),
  raw("James Hind", "MFQY-BQZ", "MALE", "endowment", "27 October 2026", BOISE, ["birth", "about 1765", "of Billingham, County Durham, England, Great Britain"]),
  raw("Unknown Person", "XXXX-111", "", "baptism", "1 June 2026", BOISE, ["birth", "about 1650", "Somewhere, Atlantis"]),
  raw("Otra Persona", "YYYY-222", "MALE", "confirmation", "22 de diciembre de 2026", BOISE, null, { performedDate: "2026-12-22" }),
  raw("No Date", "ZZZZ-333", "FEMALE", "endowment", "", BOISE, null, { performedDate: "" }),
  raw("Odd Type", "WWWW-444", "MALE", "ordination", "1 June 2026", BOISE, null),
];
const NOW = new Date(2026, 11, 22);

(async () => {
  // =======================================================================================
  // 1. The page-world capture (src/dqs-listen.js)
  // =======================================================================================
  const BASE = ORIGIN + "/service/tree/tree-data/completed-ordinances";
  const PAGE1 = BASE + "?size=50&page=1";
  const GROUPED = BASE + "?size=50&page=1&groupByPrincipalPersonId=true";
  const DL1 = BASE + "?size=300&page=1";
  const COUNTS = ORIGIN + "/service/tree/tree-data/reservations/list/cis.user.MMMM-XXXX/counts";
  const PDF = ORIGIN + "/service/tree/tree-pdf/completed-ordinances?rtoIds=1,2";
  check("the watched paths: the list request with any query, the counts — never the print request",
    listen.COMP_RE.test(PAGE1) && listen.COMP_RE.test(GROUPED) && listen.COMP_RE.test(DL1) && !listen.COMP_RE.test(PDF) && listen.COUNTS_RE.test(COUNTS) && !listen.COUNTS_RE.test(COUNTS.replace("/counts", "?sharedWithTemple=false")));

  const slim = listen.slimCompleted(RAW[0]);
  check("slimCompleted: ordinance, both dates, temple, the person's ID and sex, the qualifying event — and no name anywhere",
    slim.type === "endowment" && slim.dateText === "22 December 2026" && slim.date === "2026-12-23T03:00:00Z" && slim.temple === BOISE && slim.pid === "KGC3-9GF" && slim.sex === "MALE" &&
    slim.q.type === "birth" && /Bethnal Green/.test(slim.q.place) && slim.key === slim.rto && !/Sleet|Father/.test(J(slim)), J(slim));
  check("slimCompleted: without FamilySearch's own id the key is built from person, ordinance, date and spouse; junk → null",
    listen.slimCompleted({ ordinanceType: "sealingToSpouse", localizedPerformedDate: "1 May 2026", persons: { principal: { id: "aaaa-111" }, spouse: { id: "bbbb-222" } } }).key === "AAAA-111|sealingToSpouse|1 May 2026|BBBB-222" &&
    listen.slimCompleted({ persons: {} }) === null && listen.slimCompleted(null) === null);
  check("completedRowsOf: the response itself, or a list one or two levels down; anything else → null",
    listen.completedRowsOf(RAW).length === RAW.length && listen.completedRowsOf({ data: RAW.slice(0, 2) }).length === 2 && listen.completedRowsOf({ data: { rows: RAW.slice(0, 3) } }).length === 3 &&
    listen.completedRowsOf({ rows: [{ id: 1 }] }) === null && listen.completedRowsOf("x") === null);

  const win = { posted: [], listeners: {}, location: { origin: ORIGIN } };
  win.postMessage = (msg, origin) => win.posted.push({ msg, origin });
  win.addEventListener = (t, fn) => (win.listeners[t] = win.listeners[t] || []).push(fn);
  win.dispatch = (t, e) => (win.listeners[t] || []).forEach((fn) => fn(e));
  const bodies = {
    [PAGE1]: J(RAW.slice(0, 3)),
    [GROUPED]: J([Object.assign({}, RAW[4], { rtoId: "grouped-1" })]),
    [DL1]: J(RAW),
    [COUNTS]: J({ completedOrdinances: 24, completedOrdinancePersons: 18, individualsAndFamiliesNotTempleShared: 61 }),
  };
  let hold = null; // a response held back, to see a request "under way"
  win.fetch = (input) => {
    const res = { ok: true, status: 200, clone() { return this; }, text: () => Promise.resolve(bodies[input] || "{}") };
    if (hold === input) return new Promise((r) => (hold = () => r(res)));
    return Promise.resolve(res);
  };
  class XHR {
    constructor() { this.l = {}; this.status = 200; this.responseType = ""; }
    open() {}
    send() { this.responseText = bodies[this.url] || "{}"; for (const t of ["load", "loadend"]) (this.l[t] || []).forEach((fn) => fn.call(this)); }
    addEventListener(t, fn) { (this.l[t] = this.l[t] || []).push(fn); }
  }
  win.XMLHttpRequest = XHR;
  const inst = listen.install(win);
  await win.fetch(COUNTS);
  await win.fetch(PAGE1);
  await wait();
  check("the page's own first 50 and its counts are kept in page memory — and NOTHING is posted before the extension asks",
    win.posted.length === 0 && inst.completed().rows.length === 3 && J(inst.completed().counts) === J({ ordinances: 24, persons: 18 }) && inst.completed().pending === 0);
  win.dispatch("message", { source: {}, data: { source: "fsse-dqs", type: "FSSE_COMPLETED_REQUEST" } });
  check("a request from a foreign source is ignored", win.posted.length === 0);
  win.dispatch("message", { source: win, data: { source: "fsse-dqs", type: "FSSE_COMPLETED_REQUEST" } });
  const first = win.posted[0] && win.posted[0].msg;
  check("the extension's request → one FSSE_COMPLETED message: the rows, the counts, the shape line — no name in any of it",
    win.posted.length === 1 && first.source === "fsse-dqs-page" && first.type === "FSSE_COMPLETED" && first.rows.length === 3 && first.counts.ordinances === 24 &&
    /ordinanceType:string=endowment/.test(first.shape) && /gender:string=MALE/.test(first.shape) && /localizedPerformedDate:string=22 December 2026/.test(first.shape) && !/Sleet|Young|Father/.test(J(first)), first.shape);
  await win.fetch(GROUPED);
  await wait();
  check("the grouped view's rows (one per person) are left out, its request still noted", inst.completed().rows.length === 3 && inst.completed().seen.some((s) => /groupByPrincipalPersonId=true ×1/.test(s)));
  hold = DL1;
  const pendingFetch = win.fetch(DL1);
  check("a request of the page that is still under way is counted", inst.completed().pending === 1);
  hold();
  await pendingFetch;
  await wait();
  const last = win.posted[win.posted.length - 1].msg;
  check("the download's 300-row page: every row once (the three seen before are replaced, not doubled), nothing under way, each response passed on",
    inst.completed().rows.length === RAW.length && last.rows.length === RAW.length && last.pending === 0 && last.responses === 3 && new Set(last.rows.map((r) => r.key)).size === RAW.length);
  check("the requests are noted with how often and what came back", last.seen.length === 3 && last.seen.some((s) => /^GET \/service\/tree\/tree-data\/completed-ordinances\?size=300&page=1 ×1 → \[24: \{/.test(s)), last.seen.join("\n"));
  const before = win.posted.length;
  const x = new win.XMLHttpRequest();
  x.url = DL1;
  x.open("GET", DL1);
  x.send();
  check("the same through XMLHttpRequest: read, settled, passed on", inst.completed().responses === 4 && inst.completed().pending === 0 && win.posted.length > before);
  const SLIM = last.rows;

  // =======================================================================================
  // 2. Dates and places (src/completed.js)
  // =======================================================================================
  check("parseDateText: the page's own form, the American form, short months; other languages and junk → null",
    J(C.parseDateText("22 December 2026")) === J({ y: 2026, m: 11, d: 22 }) && J(C.parseDateText("December 22, 2026")) === J({ y: 2026, m: 11, d: 22 }) && J(C.parseDateText("5 Nov 2024")) === J({ y: 2024, m: 10, d: 5 }) &&
    C.parseDateText("22 de diciembre de 2026") === null && C.parseDateText("22 Decembre 2026") === null && C.parseDateText("") === null && C.parseDateText("1816") === null);
  check("parseDateRaw: a day as written, a timestamp's day part, milliseconds, a text; empty → null",
    J(C.parseDateRaw("2026-12-22")) === J({ y: 2026, m: 11, d: 22 }) && C.parseDateRaw("2026-12-23T03:00:00Z").d === 23 && C.parseDateRaw(new Date(2025, 3, 16).getTime()).m === 3 && C.parseDateRaw("16 April 2025").d === 16 && C.parseDateRaw("") === null && C.parseDateRaw(null) === null);
  check("rowDate: the shown text wins (it is what the page and FamilySearch's CSV say), a disagreement is noted; the raw field stands in; neither → none",
    C.rowDate(SLIM[0]).from === "text" && C.rowDate(SLIM[0]).date.d === 22 && C.rowDate(SLIM[0]).differ === true && C.rowDate(SLIM[1]).differ === false &&
    C.rowDate(SLIM[21]).from === "raw" && C.rowDate(SLIM[21]).date.m === 11 && C.rowDate(SLIM[22]).from === "" && C.rowDate(SLIM[22]).date === null);
  const co = C.countryOf;
  check("countryOf: FamilySearch's standard places by their country (England and Wales apart, Northern Ireland with Ireland, New South Wales is Australia)",
    co("Bethnal Green, Middlesex, England, United Kingdom") === "England" && co("Newton Nottage, Glamorgan, Wales, United Kingdom") === "Wales" && co("Glasgow, Lanark, Scotland, United Kingdom") === "Scotland" &&
    co("Templepatrick, Antrim, Northern Ireland, United Kingdom") === "Ireland" && co("County Antrim, Ireland") === "Ireland" && co("Sydney, New South Wales, Australia") === "Australia" && co("Koroit, Victoria, Australia") === "Australia" &&
    co("Christchurch, Canterbury, New Zealand") === "New Zealand" && co("St. Catharines, Lincoln, Ontario, Canada") === "Canada" && co("Olney, Richland, Illinois, United States") === "United States" && co("of Billingham, County Durham, England, Great Britain") === "England");
  check("countryOf: free text that stops at the county or the state, older names, other countries; unknown → \"?\", empty → \"\"",
    co("Birmingham, Warwickshire") === "England" && co("Bethnal Green, Middlesex") === "England" && co("Marton cum Moxley Yorkshire") === "England" && co("Dumfriesshire") === "Scotland" && co("Torthorwald Dumfries") === "Scotland" &&
    co("Pennsylvania") === "United States" && co("Collingwood, Victoria, Australian Colonies") === "Australia" && co("Sandsver, Kongsberg, Norway") === "Norway" && co("Cape Town, Western Cape, South Africa") === "South Africa" &&
    co("Lambeth, Jersey, Channel Islands") === "Channel Islands" && co("Isigny, Calvados, Basse-Normandie, France") === "France" && co("Somewhere, Atlantis") === "?" && co("") === "" && co(null) === "");
  check("centuryOf: the year in whatever the tree wrote", C.centuryOf("15 October 1878") === "1800s" && C.centuryOf("about 1765") === "1700s" && C.centuryOf("Sep 1886") === "1800s" && C.centuryOf("1912") === "1900s" && C.centuryOf("abt 1650") === "Before 1700" && C.centuryOf("") === "" && C.centuryOf("unknown") === "");
  check("typeIndex / sexOf: the six ordinances however they are spelled; the sex from its first letter",
    C.typeIndex("baptism") === 0 && C.typeIndex("sealingToParents") === 4 && C.typeIndex("SEALING_TO_SPOUSE") === 5 && C.typeIndex("ordination") === -1 && C.sexOf("MALE") === "M" && C.sexOf("Female") === "F" && C.sexOf("") === "" && C.sexOf("UNKNOWN") === "");

  // =======================================================================================
  // 3. The summary (pure)
  // =======================================================================================
  const sum = C.summarize(SLIM, NOW);
  check("summarize: every recognised ordinance counted once, by type in FamilySearch's order; an unknown type is set aside",
    sum.total === 23 && J(sum.all.byType) === J([7, 3, 2, 7, 2, 2]) && sum.raw.unknownTypes === 1 && sum.raw.types.some((x) => x.name === "ordination" && x.n === 1), J(sum.all.byType));
  check("summarize: people are counted by ID — one person, several rows", sum.people === 17 && J(sum.sexes) === J({ women: 4, men: 12, unknown: 1 }), J(sum.sexes));
  check("summarize: women, men and — apart, never as men — the couples of a sealing to spouse; no sex stated is its own count",
    sum.all.women === 9 && sum.all.men === 11 && sum.all.couples === 2 && sum.all.sexUnknown === 1 && sum.all.women + sum.all.men + sum.all.couples + sum.all.sexUnknown === sum.total);
  check("summarize: the range is read from the data; the first period is partial, the last still running",
    J(sum.range.from) === J({ y: 2024, m: 10, d: 5 }) && J(sum.range.to) === J({ y: 2026, m: 11, d: 22 }) && sum.partial.first === true && sum.partial.last === true && sum.months.length === 26 && sum.months[0].y === 2024 && sum.months[0].m === 10 && sum.months[25].m === 11);
  check("summarize: a finished last month is not called partial", C.summarize(SLIM, new Date(2027, 0, 15)).partial.last === false);
  check("summarize: where the dates came from — the shown text, the raw field, neither — and one disagreement, with its sample",
    sum.dates.text === 21 && sum.dates.raw === 1 && sum.dates.none === 1 && sum.dates.differ === 1 && /22 December 2026.*2026-12-23T03/.test(sum.dates.differSample), J(sum.dates));
  check("summarize: by temple, the far-away ones included (names shared with the temple)",
    J(sum.temples[0]) === J({ name: BOISE, n: 15 }) && sum.temples.find((t) => /Quito/.test(t.name)).n === 3 && sum.temples.find((t) => /Quetzaltenango/.test(t.name)).n === 2 && sum.temples.find((t) => /Layton/.test(t.name)).n === 2 && sum.temples.reduce((a, t) => a + t.n, 0) === 23);
  const by = (list, name) => (list.find((x) => x.name === name) || { n: 0 }).n;
  check("summarize: where they lived — one answer per person, from the birth event when there is one, else the other event's place",
    by(sum.countries, "England") === 6 && by(sum.countries, "Ireland") === 3 && by(sum.countries, "Scotland") === 2 && by(sum.countries, "Norway") === 1 && by(sum.countries, "United States") === 1 && by(sum.countries, "Australia") === 1 &&
    by(sum.countries, "Other") === 1 && by(sum.countries, "Not stated") === 2 && sum.countries.reduce((a, c) => a + c.n, 0) === 17 && J(sum.unplaced) === J([{ name: "Atlantis", n: 1 }]), J(sum.countries));
  check("summarize: when they were born — from a birth or christening date only (a marriage date says nothing)",
    by(sum.centuries, "1800s") === 8 && by(sum.centuries, "1900s") === 2 && by(sum.centuries, "1700s") === 2 && by(sum.centuries, "Before 1700") === 1 && by(sum.centuries, "Not stated") === 4, J(sum.centuries));
  check("summarize: nothing → zeros, no range, no months", C.summarize([], NOW).total === 0 && C.summarize([], NOW).range === null && C.summarize(null, NOW).months.length === 0);

  const years = C.periods(sum, "year");
  check("periods by year: newest first, three calendar years, the first labelled from its first day and the last to its last",
    years.map((g) => g.label).join(",") === "2026,2025,2024" && years[0].note === "to 22 Dec" && years[1].note === "" && years[2].note === "from 5 Nov", J(years.map((g) => [g.label, g.note])));
  check("periods by year: 2026, 2025 and 2024 by ordinance and by gender (the undated row is in none of them)",
    J(years[0].byType) === J([3, 2, 0, 3, 1, 0]) && years[0].total === 9 && years[0].women === 2 && years[0].men === 6 && years[0].couples === 0 && years[0].sexUnknown === 1 &&
    J(years[1].byType) === J([4, 1, 2, 2, 1, 1]) && years[1].total === 11 && years[1].women === 6 && years[1].men === 4 && years[1].couples === 1 &&
    J(years[2].byType) === J([0, 0, 0, 1, 0, 1]) && years[2].total === 2 && years[2].men === 1 && years[2].couples === 1 && years.reduce((a, g) => a + g.total, 0) === 22, J(years.map((g) => g.byType)));
  const quarters = C.periods(sum, "quarter");
  check("periods by quarter and by month: every period of the range, also an empty one",
    quarters.length === 9 && quarters[0].label === "Oct to Dec 2026" && quarters[8].label === "Oct to Dec 2024" && quarters[8].note === "from 5 Nov" && quarters[1].label === "Jul to Sep 2026" && quarters[1].total === 1 &&
    C.periods(sum, "month").length === 26 && C.periods(sum, "month")[0].label === "Dec 2026" && C.periods(sum, "month")[0].total === 5 && C.periods(sum, "month")[1].total === 0, J(quarters.map((g) => [g.label, g.total])));
  check("heatOf: five steps by share of the largest cell; nothing → no shade", C.heatOf(0, 10) === 0 && C.heatOf(1, 10) === 1 && C.heatOf(4, 10) === 2 && C.heatOf(10, 10) === 5 && C.heatOf(3, 0) === 0);

  // =======================================================================================
  // 4. The panel on a fake Completed page
  // =======================================================================================
  let presses = 0;
  function buildPage(opts) {
    const o = opts || {};
    body.textContent = "";
    const side = h("nav").add(h("a", "Completed"), h("span", "(661)"));
    const main = h("main");
    if (!o.noHeading) main.add(h("h1", "Completed (661)"));
    if (!o.noSentence) main.add(h("p", "Ordinances on this list will show for 2 years or 3,000 ordinances, whichever comes first."));
    const dl = h("button", "Download List", o.noMarker ? {} : { "data-testid": "download-completed-list" });
    if (o.disabled) dl.setAttribute("disabled", "");
    dl.addEventListener("click", () => presses++);
    const card = h("div").add(h("div").add(h("button", "Print"), o.noButton ? h("span") : dl, h("button", "Options")), h("div", "rows…"));
    card.rect = { width: 900, height: 600 };
    main.add(card);
    body.add(side, main);
    return { main, card, dl };
  }
  const S = C._state;
  S.clock = () => NOW;
  const panel = () => body.querySelectorAll('[data-fsse-completed="panel"]');
  const part = (name) => body.querySelectorAll(`[data-fsse-completed="${name}"]`)[0] || null;
  const msg = (over) => Object.assign({ rows: [], counts: null, shape: "", seen: [], pending: 0, responses: 0 }, over);

  let page = buildPage();
  C.tick();
  check("on the Completed page the panel sits right after the 2-years sentence, before FamilySearch's list — one line and a Load summary button",
    panel().length === 1 && page.main.children[2] === panel()[0] && page.main.children[3] === page.card && part("load") && part("load").textContent === "Load summary" && /Download List/.test(part("hint").textContent) && /No CSV file is saved/.test(part("hint").textContent) && !part("copy"), page.main.children.map((c) => c.tagName).join(","));
  check("before anything is heard the line promises nothing", part("headline").textContent === "Completed from your reservations");
  C.tick();
  check("a second tick changes nothing (one panel, not rebuilt)", panel().length === 1 && page.main.children[2] === panel()[0]);
  C.receive(msg({ counts: { ordinances: 24, persons: 18 } }));
  C.sync();
  check("FamilySearch's own counts show at once, worded as completed from your reservations", /^24 ordinances for 18 people on FamilySearch's list · completed from your reservations$/.test(part("headline").textContent), part("headline").textContent);

  part("load").click();
  check("Load summary presses FamilySearch's own Download List button, once, and says it is loading", presses === 1 && S.press && !S.press.done && part("loading") && /^Loading… 0 of 24 ordinances$/.test(part("loading").textContent) && !part("load"));
  C.receive(msg({ rows: SLIM.slice(0, 10), counts: { ordinances: 24, persons: 18 }, pending: 1, responses: 1 }));
  C.sync();
  // v1.0.43 (Kevin: "I now have 5 copies of the download.csv file"): the CSV save that follows a
  // press of OURS is held back — FamilySearch's code clicks a link <a download="CompletedOrdinances.csv" href="blob:…">.
  const csvLink = (name, href) => h("a", "", { download: name == null ? "CompletedOrdinances.csv" : name, href: href || "blob:https://www.familysearch.org/1b2c" });
  const clickOn = (target) => { const e = { target, prevented: 0, preventDefault() { this.prevented++; } }; const held = C.holdCsv(e); return { held, prevented: e.prevented }; };
  check("during a load of ours: another download, a plain link, a click elsewhere are left alone",
    !clickOn(csvLink("Reservations.csv")).held && !clickOn(csvLink(null, "https://www.familysearch.org/x.csv")).held && !clickOn(h("button", "Print")).held && !clickOn(h("a", "Completed")).held && !S.press.csvHeld);
  const heldOnce = clickOn(csvLink());
  check("during a load of ours: FamilySearch's CompletedOrdinances.csv link is cancelled — no file", heldOnce.held === true && heldOnce.prevented === 1 && S.press.csvHeld === true);
  check("…once per press: a second such click (the user's own Download List) goes through", clickOn(csvLink()).held === false);
  S.press.csvHeld = false;
  check("a click inside the link counts as the link; a numbered file name too", clickOn(csvLink("CompletedOrdinances (2).csv").add(h("span", "x")).children[0]).held === true);
  check("rows arriving while requests are still under way: still loading", !S.press.done && /^Loading… 10 of 24/.test(part("loading").textContent));
  C.receive(msg({ rows: SLIM, counts: { ordinances: 24, persons: 18 }, pending: 0, responses: 2, shape: "{ordinanceType:string=endowment}", seen: ["GET /service/tree/tree-data/completed-ordinances?size=300&page=1 ×1 → [24: {…}]"] }));
  check("the last response is in, but the load is only called over after a quiet moment", !S.press.done);
  S.press.at -= 5000;
  S.press.lastAt -= C.QUIET_MS + 50;
  C.checkPress();
  C.sync();
  const trs = () => body.querySelectorAll("tr");
  S.press.csvHeld = false;
  check("just after the load is over the save is still ours to hold; a few seconds later it is the user's", (() => {
    const soon = clickOn(csvLink()).held;
    S.press.csvHeld = false;
    S.press.lastAt -= C.CSV_GRACE_MS + 100;
    const later = clickOn(csvLink()).held;
    S.press.csvHeld = true;
    return soon === true && later === false;
  })());
  const parts = (name) => body.querySelectorAll(`[data-fsse-completed="${name}"]`);
  const texts = (list) => list.map((n) => n.textContent);
  check("the load is over: the panel opens with the charts — no table, a View as table button, Refresh, Hide",
    S.press.done && S.press.ms >= 0 && part("charts") && trs().length === 0 && !part("copy") && part("view").textContent === "View as table" && part("load").textContent === "Refresh" && part("toggle").textContent === "Hide");
  check("four tiles: the whole list, the people (women, men, not stated), the running year, the full year before it",
    J(texts(parts("tile"))) === J(["Whole list23ordinances completed", "People helped174 women and 12 men, 1 not stated", "2026 so far9ordinances completed", "2025, the full year11ordinances completed"]), J(texts(parts("tile"))));
  check("the running year by ordinance, in FamilySearch's order, the year before beside each",
    /^2026 by ordinance/.test(part("bytype").textContent) && J(texts(parts("type"))) === J(["Baptism32025: 4", "Confirmation22025: 1", "Initiatory02025: 2", "Endowment32025: 2", "Sealing to Parents12025: 1", "Sealing to Spouse02025: 1"]), J(texts(parts("type"))));
  const titles = (col) => col.querySelectorAll('[data-fsse-completed="seg"]').map((n) => n.getAttribute("title"));
  check("month by month: a column for every month of the list, the years under them, By ordinance on",
    parts("month").length === 26 && part("years").textContent === "'2420252026" && part("mode-type").getAttribute("aria-pressed") === "true" && part("legend").textContent === "BaptismConfirmationInitiatoryEndowmentSealing to ParentsSealing to Spouse" &&
    /^5$/.test(parts("month")[25].children[0].textContent) && parts("month")[24].children[0].textContent === "" && J(titles(parts("month")[25])) === J(["Dec 2026 · Baptism: 1 of 5", "Dec 2026 · Confirmation: 2 of 5", "Dec 2026 · Endowment: 1 of 5", "Dec 2026 · Sealing to Parents: 1 of 5"]), J(titles(parts("month")[25])));
  check("the bars stand on one scale with round grid lines; the tallest month fills at most the plot", parts("grid").length >= 2 && parts("month").every((c) => parseInt(/height:(\d+)px/.exec(c.children[1].style.cssText)[1], 10) <= 220) && C.niceStep(5) === 2 && C.niceStep(1) === 1 && C.niceStep(120) === 50 && C.niceStep(31) === 20);
  check("the note under the bars says which months are partial, from the data", part("months-note").textContent === "The first and last months are partial: the list begins on 5 November 2024 and the latest ordinance is from 22 December 2026.", part("months-note").textContent);
  part("mode-sex").click();
  check("By gender on the month bars: men, women, couples — and no sex stated only when there is one",
    part("mode-sex").getAttribute("aria-pressed") === "true" && part("legend").textContent === "MenWomenCouples (sealing to spouse)Not stated" && J(titles(parts("month")[25])) === J(["Dec 2026 · Men: 3 of 5", "Dec 2026 · Women: 2 of 5"]) &&
    J(titles(parts("month")[1])) === J(["Dec 2024 · Couples: 1 of 1"]) && J(titles(parts("month")[19])) === J(["Jun 2026 · Not stated: 1 of 1"]), J(titles(parts("month")[19])));
  const segColors = (col) => col.querySelectorAll('[data-fsse-completed="seg"]').map((n) => /background:(#[0-9a-f]{6})/.exec(n.style.cssText)[1]);
  check("blue and pink mean gender only: pink women, blue men, violet couples — and no ordinance wears blue or pink",
    J(segColors(parts("month")[25])) === J([C.GENDER.men, C.GENDER.women]) && C.GENDER.women === "#ee7fac" && C.GENDER.men === "#257de0" && C.GENDER.couples === "#6a4ce2" && C.COLORS.length === 6 && C.COLORS[5] === C.GENDER.couples &&
    !C.COLORS.includes(C.GENDER.men) && !C.COLORS.includes(C.GENDER.women) && new Set(C.COLORS).size === 6);
  // v1.0.44 (Kevin: Confirmation / Endowment and Baptism / Sealing to Parents looked alike): the set steps in lightness too.
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  check("the ordinance colors: Confirmation is far lighter than Endowment, Baptism far lighter than Sealing to Parents",
    C.COLORS.join(",") === "#f47230,#4fd1c5,#f5cc3d,#1f7a3a,#7a1f2b,#6a4ce2" && lum(C.COLORS[1]) > 3 * lum(C.COLORS[3]) && lum(C.COLORS[0]) > 3 * lum(C.COLORS[4]));
  part("mode-type").click();
  check("the By gender card: the three totals, then a row per ordinance — Sealing to Spouse on top as couples, Baptism at the bottom",
    J(texts(parts("sextotal"))) === J(["9for women", "11for men", "2for couples"]) && J(texts(parts("sexrow"))) === J(["Sealing to Spouse2 couples", "1Sealing to Parents1", "2Endowment5", "2Initiatory0", "2Confirmation1", "2Baptism4"]) &&
    parts("sexrow")[5].getAttribute("title") === "Baptism: 2 for women, 4 for men" && /one woman and one man each/.test(parts("sexrow")[0].getAttribute("title")) && /counted apart from women and men\. 1 with no sex stated is in neither\./.test(part("gender").textContent), J(texts(parts("sexrow"))));
  const barsOf = (row) => row.querySelectorAll("span").filter((n) => /height:14px/.test(n.style.cssText)).map((n) => /width:(\d+)%;background:(#[0-9a-f]{6})/.exec(n.style.cssText).slice(1).join(" "));
  check("its bars: women pink to the left, men blue to the right, on one scale; the couples bar is violet on both sides",
    J(barsOf(parts("sexrow")[2])) === J(["28 #ee7fac", "70 #257de0"]) && J(barsOf(parts("sexrow")[0])) === J(["28 #6a4ce2", "28 #6a4ce2"]) && J(barsOf(parts("sexrow")[3])) === J(["28 #ee7fac", "0 #257de0"]), J(barsOf(parts("sexrow")[2])));
  const items = (name) => texts(part(name).querySelectorAll('[data-fsse-completed="item"]'));
  check("by temple, where they lived (six countries, the rest as one line), when they were born",
    /^By templeOrdinances, 5 temples/.test(part("temples").textContent) && J(items("temples")) === J(["Boise Idaho Temple15", "Layton Utah Temple2", "Quetzaltenango Guatemala Temple2", "Quito Ecuador Temple3", "Oquirrh Mountain Utah Temple1"].sort((x, y) => parseInt(/\d+$/.exec(y)[0], 10) - parseInt(/\d+$/.exec(x)[0], 10) || (x < y ? -1 : 1))) &&
    J(items("countries")) === J(["England6", "Ireland3", "Scotland2", "Australia1", "Norway1", "United States1", "Other or not stated3"]) && J(items("centuries")) === J(["Before 17001", "1700s2", "1800s8", "1900s2", "Not stated4"]), J(items("temples")) + J(items("countries")) + J(items("centuries")));
  check("the charts' closing line: the undated one, and that older ordinances have left the list", part("notes").textContent === "1 with a date that could not be read is in the totals, not in the years or months. Older ordinances have left FamilySearch's list.", part("notes").textContent);
  part("view").click();
  check("View as table: the table by year — a header, three years, the All row — and the way back",
    part("view").textContent === "View as charts" && !part("charts") && part("copy") && trs().length === 5 && body.querySelectorAll("th").filter((n) => n.getAttribute("scope") === "col").map((n) => n.textContent).join("|") === "Period|Baptism|Confirmation|Initiatory|Endowment|Sealing to Parents|Sealing to Spouse|Total|Women|Men|Couples", String(trs().length));
  const cells = (tr) => tr.children.map((c) => c.textContent);
  check("the All row: every ordinance, the total, women, men, couples", J(cells(trs()[4])) === J(["All", "7", "3", "2", "7", "2", "2", "23", "9", "11", "2"]), J(cells(trs()[4])));
  check("the headline now gives the loaded figures and the range read from the data", /^23 ordinances for 17 people, 5 November 2024 to 22 December 2026 · completed from your reservations$/.test(part("headline").textContent), part("headline").textContent);
  check("the notes say what is left out of Women and Men, and why", /1 with no sex stated is in neither Women nor Men/.test(part("notes").textContent) && /counted under Couples/.test(part("notes").textContent) && /1 with a date that could not be read/.test(part("notes").textContent));
  check("fewer rows than FamilySearch's count → said so", /Only 23 of FamilySearch's 24/.test(part("partial").textContent));
  part("period-quarter").click();
  check("By quarter: nine quarters and the All row; the switch shows which is on", trs().length === 11 && part("period-quarter").getAttribute("aria-pressed") === "true" && part("period-year").getAttribute("aria-pressed") === "false" && /^Oct to Dec 2026/.test(cells(trs()[1])[0]));
  part("period-month").click();
  check("By month: every month of the range", trs().length === 28 && /^Dec 2026/.test(cells(trs()[1])[0]) && /^Nov 2024 \(from 5 Nov\)$/.test(cells(trs()[26])[0]), cells(trs()[26])[0]);
  part("toggle").click();
  check("Hide folds the panel to its one line; Show brings the table back", trs().length === 0 && part("toggle").textContent === "Show" && part("load").textContent === "Refresh");
  part("toggle").click();
  check("…and back", trs().length === 28);

  const text = C.findingsText();
  check("the findings: the counts, the load time, the dates, what FamilySearch sent for type and sex, the table as text",
    /^Search Enhancer v1\.0\.41 — Completed summary, findings$/m.test(text) && /^FamilySearch's CSV file: held back \(not saved\)$/m.test(text) && /FamilySearch's counts: 24 ordinances, 18 people/.test(text) && /rows kept: 24; counted: 23 ordinances, 17 people/.test(text) && /load: took \d+\.\d s .*; 2 response\(s\)/.test(text) &&
    /read from the shown text 21, from performedDate 1, not read 1; text and performedDate disagree on 1/.test(text) && /ordination ×1 — 1 NOT recognised/.test(text) && /sex as sent: MALE ×\d+, FEMALE ×\d+, \(empty\) ×1/.test(text) &&
    /^2025\t4\t1\t2\t2\t1\t1\t11\t6\t4\t1$/m.test(text) && /^All\t7\t3\t2\t7\t2\t2\t23\t9\t11\t2$/m.test(text) && /^women \/ men by ordinance: B 2\/4, C 2\/1, I 2\/0, E 2\/5, SP 1\/1; SS 2 couples; no sex stated 1$/m.test(text) && /people by country: England 6, Ireland 3, Scotland 2, Australia 1, Norway 1, United States 1, Other 1, Not stated 2$/m.test(text) && /places not recognised \(their last part\): Atlantis ×1/.test(text) && /completed-ordinances\?size=300&page=1/.test(text), text);
  check("the findings carry no name and no person ID", !/Sleet|Gourley|Kennedy|Father|KGC3|L63X|G6MG/.test(text));

  // the switch, other pages
  values["temple.completed"] = false;
  C.tick();
  check("switched off → the panel is gone", panel().length === 0);
  values["temple.completed"] = true;
  C.tick();
  check("switched on again → back, with the figures still in the tab's memory", panel().length === 1 && trs().length === 28);
  loc.pathname = "/en/temple/reservations/";
  C.tick();
  check("on another Temple page → nothing of ours", panel().length === 0);
  loc.pathname = "/en/temple/completed";
  globalThis.FSSE.settings.loaded = false;
  C.tick();
  check("while the settings are still loading → nothing yet", panel().length === 0);
  globalThis.FSSE.settings.loaded = true;

  // anchors and the button
  page = buildPage({ noSentence: true });
  C.removeAll();
  C.tick();
  check("no 2-years sentence (another language) → right after the heading", panel().length === 1 && page.main.children[1] === panel()[0], page.main.children.map((c) => c.tagName).join(","));
  page = buildPage({ noSentence: true, noHeading: true });
  C.removeAll();
  C.tick();
  check("neither → before the card that holds FamilySearch's Download List button", panel().length === 1 && page.main.children[0] === panel()[0] && page.main.children[1] === page.card);
  page = buildPage({ noSentence: true, noHeading: true, noButton: true });
  C.removeAll();
  C.tick();
  check("nothing to hold on to → no panel, and it says so once in the log", panel().length === 0 && logs.some((l) => /were not found — no panel/.test(l)));
  page = buildPage({ noMarker: true });
  C.removeAll();
  C.tick();
  presses = 0;
  part("load").click();
  check("the Download List button without its marker is found by what it says", presses === 1);
  S.press = null;
  page = buildPage({ disabled: true });
  C.removeAll();
  C.tick();
  presses = 0;
  part("load").click();
  check("a Download List button that is not ready is not pressed — the panel says so", presses === 0 && S.press === null && /not ready yet/.test(part("message").textContent));
  page = buildPage({ noButton: true });
  C.removeAll();
  S.message = "";
  C.tick();
  part("load").click();
  check("no Download List button on the page → said so, nothing pressed", /was not found/.test(part("message").textContent) && S.press === null);

  // a load that never comes
  page = buildPage();
  C.removeAll();
  S.message = "";
  S.rows = [];
  S.responses = 0;
  S.open = false;
  C.tick();
  part("load").click();
  S.press.at -= C.LOAD_TIMEOUT_MS + 1000;
  C.checkPress();
  C.sync();
  check("after a load that timed out, the user's own press of Download List saves its file", clickOn(csvLink()).held === false);
  S.press = null;
  check("with no load of ours at all, nothing is held", clickOn(csvLink()).held === false);
  S.press = { done: true, timedOut: true };
  check("FamilySearch sends nothing → the wait ends with what to do instead", S.press.done && S.press.timedOut && /Press its Download List button yourself/.test(part("message").textContent) && part("load"));
  if (S.timer) clearTimeout(S.timer);
  S.timer = null;

  // =======================================================================================
  // 5. Arriving by the Temple menu's "Completed Summary" link (#fsse-summary)
  // =======================================================================================
  const fresh = (opts) => {
    page = buildPage(opts);
    C.removeAll();
    Object.assign(S, { rows: [], responses: 0, press: null, open: false, message: "", auto: null, hashTaken: false, view: "table" });
    presses = 0;
    return page;
  };
  fresh();
  loc.hash = C.HASH;
  C.tick();
  check("the link's mark in the address → the summary loads at once: FamilySearch's Download List button is pressed, once", C.HASH === "#fsse-summary" && presses === 1 && S.press && !S.press.done && S.auto === null && S.view === "charts" && !!part("loading"));
  C.tick();
  C.tick();
  check("the mark counts once, also while it stays in the address", presses === 1);
  loc.hash = "";
  C.tick();
  if (S.timer) clearTimeout(S.timer);
  S.timer = null;

  fresh();
  let replaced = null;
  globalThis.history = { state: { k: 1 }, replaceState(st, title, url) { replaced = { st, url }; loc.hash = ""; } };
  loc.search = "?view=list";
  loc.hash = C.HASH;
  C.tick();
  check("the mark is taken off the address (path and query kept), so a reload does not load again", presses === 1 && replaced && replaced.url === "/en/temple/completed?view=list" && replaced.st.k === 1 && loc.hash === "" && S.hashTaken === true);
  C.tick();
  check("…and a later click on the link counts again", S.hashTaken === false);
  loc.search = "";
  if (S.timer) clearTimeout(S.timer);
  S.timer = null;

  fresh({ disabled: true });
  loc.hash = C.HASH;
  C.tick();
  check("FamilySearch's button not ready yet → nothing pressed, the arrival waits", presses === 0 && S.auto && S.press === null && part("load"));
  page.dl.attrs = { "data-testid": "download-completed-list" };
  C.tick();
  check("…and presses it as soon as it is ready", presses === 1 && S.auto === null && S.press && !S.press.done);
  if (S.timer) clearTimeout(S.timer);
  S.timer = null;

  fresh({ disabled: true });
  loc.hash = C.HASH;
  C.tick();
  S.auto.at -= C.AUTO_WAIT_MS + 1000;
  C.tick();
  page.dl.attrs = { "data-testid": "download-completed-list" };
  C.tick();
  check("a button that never becomes ready → the wait ends; Load summary is left to the user", presses === 0 && S.auto === null && S.press === null && part("load").textContent === "Load summary");
  if (S.timer) clearTimeout(S.timer);
  S.timer = null;

  fresh();
  Object.assign(S, { rows: SLIM, responses: 2, press: { at: 1, done: true, timedOut: false, ms: 900, responses0: 0 }, counts: { ordinances: 23, persons: 17 } });
  loc.hash = C.HASH;
  C.tick();
  check("the whole list already in this tab's memory → shown as charts, nothing pressed (no second CSV file)", presses === 0 && S.auto === null && S.open === true && !!part("charts") && trs().length === 0);
  values["temple.completed"] = false;
  fresh();
  loc.hash = C.HASH;
  C.tick();
  check("switched off → the link's mark does nothing", presses === 0 && S.auto === null && panel().length === 0);
  values["temple.completed"] = true;
  loc.hash = "";
  if (S.timer) clearTimeout(S.timer);

  console.log(fails ? `\n${fails} FAILED` : "\nall passed");
  process.exit(fails ? 1 : 0);
})();
