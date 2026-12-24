// reservations.test.js — the "Reservations Summary" on Temple › My Reservations (v1.0.53):
//   (1) the page-world capture's two new fields in src/dqs-listen.js — the row's sex and the
//       reservation counts (in use, FamilySearch's limit);
//   (2) src/reservations.js — the Ready Now rule, the pure summary on rows shaped like the page's
//       own, the panel on a fake My Reservations page (hidden line, Show, the Ready Now / All
//       Reserved switch, the expiry chart, the table, the settings gate), the findings;
//   (3) src/panel.js — the shared builders it draws with.
// Every name and ID here is invented.
// Run: node tests/run.js reservations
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

// ---- a small fake DOM (as in completed.test.js) -----------------------------------------------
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
const loc = { pathname: "/en/temple/reservations/", origin: ORIGIN };
globalThis.location = loc;
const logs = [];
const values = { "temple.reservations": true, "temple.extendDays": "14" };
globalThis.FSSE = { log: (...a) => logs.push(a.join(" ")), settings: { loaded: true, get: (k) => values[k] }, version: () => "1.0.53" };

const listen = require(path.join(SRC, "dqs-listen.js"));
const P = require(path.join(SRC, "panel.js"));
const R = require(path.join(SRC, "reservations.js"));

// ---- fixtures: rows shaped like the page's own (invented people) -----------------------------
const ord = (status, over) => Object.assign({ status, statusText: status, canUnreserve: false, canReserve: false, printed: false, assignedToTemple: false }, over || {});
const mine = (status, reserved, expires, over) => ord(status, Object.assign({ canUnreserve: true, printed: /InProgressPrinted/.test(status), reservedDate: reserved, expiryDate: expires }, over || {}));
const done = () => ord("Completed");
const none = () => ord("NotNeeded");
const person = (id, name, gender, lifespan, o) => Object.assign({ id, name, gender, lifespan }, o);
const RAW = [
  // I and E reserved, B and C done → the initiatory is ready, the endowment waits for it.
  person("AAAA-001", "Anna Example", "FEMALE", "1850–1910", { baptism: done(), confirmation: done(), initiatory: mine("InProgressNotPrinted", "3 March 2025", "3 March 2027"), endowment: mine("InProgressNotPrinted", "3 March 2025", "3 March 2027"), sealingToParents: ord("Ready", { canReserve: true }), sealingToSpouse: ord("NotApplicable") }),
  // B, C and a sealing to spouse reserved, cards printed, two days past the date → only the baptism is ready.
  person("BBBB-002", "Bert Example", "MALE", "1799–1870", { baptism: mine("InProgressPrinted", "10 January 2024", "20 December 2026"), confirmation: mine("InProgressPrinted", "10 January 2024", "20 December 2026"), initiatory: ord("Ready"), endowment: ord("Ready"), sealingToParents: ord("NotAvailable"), sealingToSpouse: mine("InProgressNotPrinted", "10 January 2024", "20 December 2026") }),
  // A child: nothing but the sealing to parents is needed → ready. A 120-day reservation the temple holds.
  person("CCCC-003", "Cara Child", "FEMALE", "1901–1905", { baptism: none(), confirmation: none(), initiatory: none(), endowment: none(), sealingToParents: ord("InProgressNotPrinted", { canUnreserve: true, primaryReservationAssignedToTemple: true, reservedDate: "5 May 2023", expiryDate: "", alternateReservationDetails: { reservedDate: "1 December 2026", expiryDate: "31 March 2027", ownerName: "Somebody Else" } }), sealingToSpouse: ord("NotApplicable") }),
  // Everything done but the two sealings; ten days left; no birth year in the life span.
  person("DDDD-004", "Dan Example", "MALE", "–1907", { baptism: done(), confirmation: done(), initiatory: done(), endowment: done(), sealingToParents: mine("InProgressPrinted", "5 June 2026", "1 January 2027"), sealingToSpouse: mine("InProgressNotPrinted", "5 June 2026", "1 January 2027") }),
  // No sex, no life span, a status this build does not know.
  person("EEEE-005", "Eve Unknown", "", "Deceased", { baptism: mine("SomethingNew", "2 February 2026", "2 February 2028"), confirmation: ord("Ready"), initiatory: ord("Ready"), endowment: ord("Ready") }),
  // Shared with the temple: not this user's to do → not counted.
  person("FFFF-006", "Fay Shared", "FEMALE", "1860–1900", { baptism: done(), confirmation: done(), initiatory: done(), endowment: ord("ReservedSharedReady", { canUnreserve: true, assignedToTemple: true, reservedDate: "1 May 2026", expiryDate: "1 May 2028" }) }),
  // A row of another list (not among the user's own ids) → left out.
  person("GGGG-007", "Gus Other", "MALE", "1810–1880", { baptism: mine("InProgressNotPrinted", "1 May 2026", "1 May 2028") }),
  // The confirmation is still being worked out by FamilySearch → what follows it waits.
  person("HHHH-008", "Hal Wait", "MALE", "1820–1890", { baptism: done(), confirmation: ord("Calculating"), initiatory: mine("InProgressNotPrinted", "15 January 2025", "15 January 2027"), endowment: mine("InProgressNotPrinted", "15 January 2025", "15 January 2027") }),
];
const MINE = ["AAAA-001", "BBBB-002", "CCCC-003", "DDDD-004", "EEEE-005", "FFFF-006", "HHHH-008"];
const NOW = new Date(2026, 11, 22);

(async () => {
  // =======================================================================================
  // 1. The page-world capture (src/dqs-listen.js)
  // =======================================================================================
  const slimA = listen.slimRow(RAW[0]);
  check("slimRow keeps the row's sex (the Reservations Summary counts women and men)", slimA.sex === "FEMALE" && listen.slimRow(RAW[1]).sex === "MALE" && !("sex" in listen.slimRow(RAW[4])));
  const win = { posted: [], listeners: {}, location: { origin: ORIGIN } };
  win.postMessage = (msg, origin) => win.posted.push({ msg, origin });
  win.addEventListener = (t, fn) => (win.listeners[t] = win.listeners[t] || []).push(fn);
  win.dispatch = (t, e) => (win.listeners[t] || []).forEach((fn) => fn(e));
  const LIST = ORIGIN + "/service/tree/tree-data/reservations/list/cis.user.MMMM-XXXX?sharedWithTemple=false";
  const COUNTS = ORIGIN + "/service/tree/tree-data/reservations/list/cis.user.MMMM-XXXX/counts";
  const ROWS = ORIGIN + "/service/tree/tree-data/reservations/person/AAAA-001,BBBB-002?locale=en&owner=cis.user.MMMM-XXXX&pendingTransfer=true";
  const bodies = {
    [LIST]: J({ list: { reservation: MINE.map((id) => ({ primaryPersonId: id })) } }),
    [COUNTS]: J({ completedOrdinances: 24, completedOrdinancePersons: 18, individualsAndFamiliesNotTempleShared: 84, individualsAndFamiliesNotTempleSharedLimit: 300, individualsAndFamiliesTempleShared: 21 }),
    [ROWS]: J({ data: { rows: RAW } }),
  };
  win.fetch = (input) => Promise.resolve({ ok: true, status: 200, clone() { return this; }, text: () => Promise.resolve(bodies[input] || "{}") });
  win.XMLHttpRequest = class { open() {} send() {} addEventListener() {} };
  listen.install(win);
  for (const u of [LIST, COUNTS, ROWS]) await win.fetch(u);
  await wait();
  check("nothing is posted before the extension asks", win.posted.filter((p) => p.msg.type === "FSSE_RESERVATIONS").length === 0);
  win.dispatch("message", { source: win, data: { source: "fsse-dqs", type: "FSSE_RESERVATIONS_REQUEST" } });
  const msg = (win.posted.filter((p) => p.msg.type === "FSSE_RESERVATIONS").pop() || {}).msg || {};
  check("asked: the rows, the user's own ids and — new — the counts: reservations in use and FamilySearch's limit",
    msg.rows && msg.rows.length === RAW.length && J(msg.mine) === J(MINE) && J(msg.counts) === J({ used: 84, limit: 300 }), J(msg.counts));
  const SLIM = msg.rows;
  check("an alternate (120-day) reservation carries the user's own dates, never the holder's name", (() => {
    const sp = SLIM[2].ords.find((o) => o.type === "sealingToParents");
    return sp.templeHeld === true && sp.alternate === true && sp.expiryDate === "31 March 2027" && sp.reservedDate === "1 December 2026" && !/Somebody/.test(J(SLIM[2]));
  })());

  // =======================================================================================
  // 2. Ready Now (pure)
  // =======================================================================================
  const ready = (i) => R.readyOf(SLIM[i]).filter((o) => o.mine).map((o) => R.TYPES[o.ti].short + (o.ready ? "+" : "-")).join(" ");
  check("B and C done, I and E reserved: the initiatory is ready, the endowment waits for it", ready(0) === "I+ E-", ready(0));
  check("B, C and a sealing to spouse reserved: only the baptism is ready", ready(1) === "B+ C- SS-", ready(1));
  check("a child for whom nothing else is needed: the sealing to parents is ready", ready(2) === "SP+", ready(2));
  check("everything done but the sealings: both are ready", ready(3) === "SP+ SS+", ready(3));
  check("an earlier ordinance FamilySearch is still working out (Calculating): what follows waits", ready(7) === "I- E-", ready(7));
  check("held by the temple: not this user's (never \"mine\"), though FamilySearch says it can be unreserved", R.readyOf(SLIM[5]).every((o) => !o.mine && !o.ready));
  check("bornOf: the birth year; a death year alone → an estimate 60 years earlier; neither → null",
    J(R.bornOf("1850–1910")) === J({ year: 1850, estimated: false }) && J(R.bornOf("–1907")) === J({ year: 1847, estimated: true }) && J(R.bornOf("1850–")) === J({ year: 1850, estimated: false }) && R.bornOf("Deceased") === null && R.bornOf("") === null);

  // =======================================================================================
  // 3. The summary (pure)
  // =======================================================================================
  const sum = R.summarize(SLIM, msg.counts, NOW, 14, MINE);
  const col = (key) => sum.by.map((b) => b[key]).join(",");
  check("reserved: only what the user can do themselves, on their own list — 11 ordinances for 6 people",
    sum.reserved === 11 && sum.people.total === 6 && col("reserved") === "2,1,2,2,2,2" && J([sum.people.women, sum.people.men, sum.people.unknown]) === J([2, 3, 1]), J(sum.by));
  check("ready now 6, waiting 5, by ordinance", sum.ready === 6 && sum.waiting === 5 && col("ready") === "2,0,1,0,2,1", col("ready"));
  check("women, men and — apart — couples, for all reserved and for ready now; no sex stated is in neither",
    J(sum.all) === J({ women: 3, men: 5, couples: 2 }) && J(sum.now) === J({ women: 2, men: 2, couples: 1 }) && sum.sexUnknown === 1 && sum.all.women + sum.all.men + sum.all.couples + sum.sexUnknown === sum.reserved, J([sum.all, sum.now]));
  check("expiring: 2 people within 14 days, 1 of them already past the date; per ordinance too",
    sum.people.soon === 2 && sum.people.past === 1 && sum.people.noExpiry === 0 && sum.window === 14 && col("expiring") === "1,1,0,0,1,2", col("expiring"));
  check("a wider window (the Extend aid's setting) takes in the next one", R.summarize(SLIM, null, NOW, 30, MINE).people.soon === 3);
  const mon = (y, m) => sum.months.find((x) => x.y === y && x.m === m);
  check("by month of the earliest expiry, from this month to the last: Jan 2027 two (one inside the window), Mar 2027 two, Feb 2028 one; the past one is not in a month",
    sum.months.length === 15 && sum.months[0].y === 2026 && sum.months[0].m === 11 && sum.months[0].n === 0 && J(mon(2027, 0)) === J({ y: 2027, m: 0, n: 2, soon: 1 }) && mon(2027, 2).n === 2 && mon(2028, 1).n === 1 && sum.months.reduce((t, x) => t + x.n, 0) === 5 && sum.later === 0, J(sum.months.filter((x) => x.n)));
  check("printed cards, 120-day reservations, the year reserved (newest first), the century (in time order, one estimated)",
    sum.printed === 3 && sum.held === 1 && J(sum.years) === J([{ name: "2026", n: 4 }, { name: "2025", n: 4 }, { name: "2024", n: 3 }]) &&
    J(sum.centuries) === J([{ name: "1700s", n: 1 }, { name: "1800s", n: 3 }, { name: "1900s", n: 1 }, { name: "Not stated", n: 1 }]) && sum.estimated === 1, J([sum.printed, sum.held, sum.years, sum.centuries]));
  check("FamilySearch's limit from its own counts; without them no limit", J(sum.limit) === J({ used: 84, limit: 300 }) && R.summarize(SLIM, null, NOW, 14, MINE).limit === null && R.summarize(SLIM, { used: 84, limit: null }, NOW, 14, MINE).limit === null);
  check("a status this build does not know is named, and counted as still open", J(sum.unknown) === J([{ name: "SomethingNew", n: 1 }]) && sum.statuses.some((x) => x.name === "Completed"));
  check("the user's own ids not heard yet: every row counts", R.summarize(SLIM, null, NOW, 14, null).people.total === 7);
  check("the summary holds figures only — no name, no person ID", !/Example|Child|Anna|Bert|Cara|Hal |AAAA|BBBB|CCCC|DDDD|EEEE|HHHH/.test(J(sum)));
  check("nothing reserved → zeros, no months", R.summarize([], null, NOW, 14, null).reserved === 0 && R.summarize(null, null, NOW, 14, null).months.length === 0);
  const far = R.summarize([listen.slimRow(person("ZZZZ-009", "Far Away", "MALE", "1800–1850", { baptism: mine("InProgressNotPrinted", "1 June 2026", "1 June 2031") }))], null, NOW, 14, null);
  check("an expiry further off than the chart reaches is counted as later", far.months.length === R.MAX_MONTHS && far.later === 1);
  // v1.0.58 — what is in progress but not the user's to do here is never counted, and is described
  // in the findings (the findings of 2026-12-22; v1.0.55–56 had counted such ordinances on wrong guesses).
  const awayRows = [
    person("JJJJ-010", "Ian Locked", "MALE", "1830–1899", { baptism: done(), confirmation: done(), initiatory: done(), endowment: ord("InProgressNotPrinted", { reservedDate: "4 April 2026", expiryDate: "4 April 2028" }) }),
    person("KKKK-011", "Kay Group", "FEMALE", "1840–1902", { baptism: done(), confirmation: done(), initiatory: mine("SharedInProgressNotPrinted", "4 April 2026", "4 April 2028"), endowment: ord("SharedInProgressNotPrinted", { reservedDate: "4 April 2026", expiryDate: "4 April 2028" }) }),
    person("LLLL-012", "Lee Temple", "MALE", "1850–1911", { baptism: done(), confirmation: done(), initiatory: ord("SharedInProgressNotPrinted", { assignedToTemple: true, reservedDate: "13 December 2026", expiryDate: "12 April 2027" }), endowment: ord("ReservedSharedReady", { canUnreserve: true, assignedToTemple: true }) }),
  ].map(listen.slimRow);
  const aw = R.summarize(awayRows, null, NOW, 14, null);
  check("reserved = what the user can unreserve and the temple does not hold: in progress alone does not count",
    aw.reserved === 1 && aw.people.total === 1 && aw.by[2].reserved === 1 && aw.ready === 1, J([aw.reserved, aw.people.total]));
  check("SharedInProgressNotPrinted is a known status; what is in progress but not counted is described, with the reason and without a name",
    aw.unknown.length === 0 && aw.shared === 1 && aw.away.length === 3 && /^E InProgressNotPrinted: cannot be unreserved; /.test(aw.away[0]) &&
    /^I SharedInProgressNotPrinted: assigned to the temple, cannot be unreserved; its date fields: reservedDate=13 December 2026, expiryDate=12 April 2027; the row's ordinances: B Completed, C Completed, I SharedInProgressNotPrinted, E ReservedSharedReady$/.test(aw.away[2]) && !/Ian|Kay|Lee|JJJJ|KKKK|LLLL/.test(J(aw)), J(aw.away));
  check("a requestable ordinance (Ready, cannot be unreserved) is not a reservation", R.readyOf(SLIM[0]).filter((o) => o.mine).length === 2 && R.readyOf(SLIM[0]).length > 2);
  // v1.0.57 — one person, two rows in one response, shaped like the pair in the findings at 1.0.57:
  // the relative's own sealing to parents in one row, a sealing to spouse shared with the temple in the other.
  const na = () => ord("NotApplicable");
  const ownRow = person("MMMM-013", "Max Twin", "MALE", "1873–Deceased", { dateExpiry: "14 June 2027", dateSubmitted: "14 June 2024", baptism: done(), confirmation: done(), initiatory: done(), endowment: done(), sealingToParents: mine("InProgressPrinted", "14 June 2024", "14 June 2027"), sealingToSpouse: na() });
  const templeRow = person("MMMM-013", "Max Twin", "MALE", "1873–Deceased", { dateExpiry: "", dateSubmitted: "9 October 2017", baptism: na(), confirmation: na(), initiatory: na(), endowment: na(), sealingToParents: na(), sealingToSpouse: ord("SharedInProgressNotPrinted", { canUnreserve: true, assignedToTemple: true, primaryReservationAssignedToTemple: true, reservedDate: "9 October 2017", expiryDate: "" }) });
  for (const [label, pair] of [["the temple-shared row last (as FamilySearch sent them)", [ownRow, templeRow]], ["the temple-shared row first", [templeRow, ownRow]]]) {
    const m = listen.mergeRows(listen.slimRow(pair[0]), listen.slimRow(pair[1]));
    const t = R.summarize([m], null, NOW, 14, null);
    check("two rows for one person, " + label + ": one row with both sealings; the user's own counts, with its dates; the temple-shared one does not",
      m.ords.length === 6 && m.dateExpiry === "14 June 2027" && m.dateSubmitted === "14 June 2024" && m.ords.filter((o) => o.status === "Completed").length === 4 &&
      t.reserved === 1 && t.by[4].reserved === 1 && t.by[5].reserved === 0 && t.people.total === 1 && t.printed === 1 && t.ready === 1 && t.people.noExpiry === 0 && t.held === 0 &&
      J(t.years) === J([{ name: "2024", n: 1 }]) && t.months.some((x) => x.y === 2027 && x.m === 5 && x.n === 1) && t.away.length === 1 && /^SS SharedInProgressNotPrinted: assigned to the temple; /.test(t.away[0]), J([m.dateExpiry, t.years, t.people, t.away]));
  }
  check("before the merge the later row alone hid the reservation and its person", R.summarize([listen.slimRow(templeRow)], null, NOW, 14, null).reserved === 0);
  const partA = listen.slimRow(person("NNNN-014", "Ned Parts", "MALE", "1840–1900", { baptism: done(), confirmation: done(), initiatory: done(), endowment: mine("InProgressNotPrinted", "2 June 2026", "2 June 2028"), sealingToSpouse: na() }));
  const partB = listen.slimRow(person("NNNN-014", "Ned Parts", "MALE", "1840–1900", { baptism: na(), confirmation: na(), initiatory: na(), endowment: na(), sealingToSpouse: mine("InProgressNotPrinted", "1 December 2026", "31 March 2027") }));
  const twoParts = R.summarize([listen.mergeRows(partA, partB)], null, NOW, 14, null);
  check("two rows that each hold a reservation of the user's: both are kept, and the sealing waits for the endowment", twoParts.reserved === 2 && twoParts.people.total === 1 && twoParts.ready === 1 && twoParts.by[3].ready === 1 && twoParts.by[5].ready === 0, J(twoParts.by));
  check("the findings' sketch of a row names what is open with flags and dates — no name, no ID",
    /^sealingToSpouse SharedInProgressNotPrinted, can be unreserved, assigned to the temple, first reservation the temple's \[reservedDate=9 October 2017\] — row \[dateSubmitted=9 October 2017\]$/.test(listen.sketchRow(listen.slimRow(templeRow))) && !/Max|MMMM/.test(listen.sketchRow(listen.slimRow(ownRow))), listen.sketchRow(listen.slimRow(templeRow)));
  {
    const w2 = { posted: [], listeners: {}, location: { origin: ORIGIN } };
    w2.postMessage = (msg, origin) => w2.posted.push({ msg, origin });
    w2.addEventListener = (t, fn) => (w2.listeners[t] = w2.listeners[t] || []).push(fn);
    const U1 = ORIGIN + "/service/tree/tree-data/reservations/person/MMMM-013?locale=en&owner=cis.user.MMMM-XXXX&pendingTransfer=true";
    let body = J({ data: { rows: [ownRow, templeRow] } });
    w2.fetch = () => Promise.resolve({ ok: true, status: 200, clone() { return this; }, text: () => Promise.resolve(body) });
    w2.XMLHttpRequest = class { open() {} send() {} addEventListener() {} };
    const api = listen.install(w2);
    await w2.fetch(U1);
    await wait();
    const st1 = api.reservations();
    check("the capture merges the two rows of one response and says so in the findings' trace", st1.rows.length === 1 && st1.twins.length === 1 && /^earlier row: .* \| later row: /.test(st1.twins[0]) && !/Max|MMMM/.test(st1.twins[0]) &&
      st1.rows[0].ords.find((o) => o.type === "sealingToParents").expiryDate === "14 June 2027" && st1.rows[0].ords.find((o) => o.type === "sealingToSpouse").assignedToTemple === true, J(st1.twins));
    body = J({ data: { rows: [person("MMMM-013", "Max Twin", "MALE", "1873–Deceased", { sealingToSpouse: done() })] } });
    await w2.fetch(U1);
    await wait();
    const st2 = api.reservations();
    check("a later response replaces the person's row (no merging across responses)", st2.rows.length === 1 && st2.rows[0].ords.length === 1 && st2.rows[0].ords[0].status === "Completed" && st2.twins.length === 1);
  }

  // =======================================================================================
  // 4. The panel on a fake My Reservations page
  // =======================================================================================
  function buildPage(opts) {
    const o = opts || {};
    body.textContent = "";
    const main = h("main");
    if (!o.noHeading) main.add(h("h1", "My Reservations (6)"));
    const bar = h("div").add(h("button", "Print", { "data-testid": "print-menu-top-button" }), h("button", "Unreserve", { "data-testid": "unreserve-button" }));
    const card = h("div").add(bar, h("div", "rows…"));
    card.rect = { width: 900, height: 600 };
    main.add(card);
    body.add(h("nav").add(h("a", "My Reservations"), h("span", "(6)")), main);
    return { main, card };
  }
  const S = R._state;
  S.clock = () => NOW;
  const panel = () => body.querySelectorAll('[data-fsse-reservations="panel"]');
  const part = (name) => body.querySelectorAll(`[data-fsse-reservations="${name}"]`)[0] || null;
  const parts = (name) => body.querySelectorAll(`[data-fsse-reservations="${name}"]`);
  const texts = (list) => list.map((n) => n.textContent);
  let page = buildPage();
  R.tick();
  check("before the page's rows are heard: no panel", panel().length === 0);
  R.receive(msg);
  R.tick();
  check("the rows are in: one panel right after the heading, hidden — the title, one line of totals, Show",
    panel().length === 1 && page.main.children[1] === panel()[0] && part("title").textContent === "Reservations Summary" &&
    part("headline").textContent === "11 ordinances reserved for 6 people · 6 can be done now · 2 people expire within 14 days" && part("toggle").textContent === "Show" && !part("charts") && !part("view"), part("headline") && part("headline").textContent);
  check("Show is the one filled button, in FamilySearch's look", /background:#066f90;color:#ffffff/.test(part("toggle").style.cssText) && /min-height:40px/.test(part("toggle").style.cssText) && /text-transform:uppercase/.test(part("toggle").style.cssText));
  const first = panel()[0];
  R.tick();
  check("a tick with nothing new leaves the panel alone", panel()[0] === first);
  part("toggle").click();
  check("Show opens the charts: four tiles, View as table, Hide",
    !!part("charts") && part("view").textContent === "View as table" && part("toggle").textContent === "Hide" &&
    J(texts(parts("tile"))) === J(["Reserved11ordinances for 6 people", "Ready Now65 wait for an earlier ordinance", "Expiring Within 14 Days2people, 1 already past the date", "Reservation Limit84 of 300"]), J(texts(parts("tile"))));
  check("Ready for the Temple opens on Ready Now: the three totals, a row per ordinance — Sealing to Spouse on top as couples, Baptism at the bottom",
    /^Ready for the Temple/.test(part("ready").textContent) && part("mode-ready").getAttribute("aria-pressed") === "true" && J(texts(parts("sextotal"))) === J(["2for women", "2for men", "1for couples"]) &&
    J(texts(parts("sexrow"))) === J(["Sealing to Spouse1 couple", "1Sealing to Parents1", "0Endowment0", "1Initiatory0", "0Confirmation0", "0Baptism1"]) && /1 with no sex stated is in neither/.test(part("ready").textContent), J(texts(parts("sexrow"))));
  const barsOf = (row) => row.querySelectorAll("span").filter((n) => /height:14px/.test(n.style.cssText)).map((n) => /width:(\d+)%;background:(#[0-9a-f]{6})/.exec(n.style.cssText).slice(1).join(" "));
  const readyBars = barsOf(parts("sexrow")[1]);
  part("mode-all").click();
  check("All Reserved: every reserved ordinance, on the same scale as Ready Now (the bars grow, the scale does not move)",
    part("mode-all").getAttribute("aria-pressed") === "true" && J(texts(parts("sextotal"))) === J(["3for women", "5for men", "2for couples"]) &&
    J(texts(parts("sexrow"))) === J(["Sealing to Spouse2 couples", "1Sealing to Parents1", "1Endowment1", "1Initiatory1", "0Confirmation1", "0Baptism1"]) && J(barsOf(parts("sexrow")[1])) === J(readyBars) && J(barsOf(parts("sexrow")[0])) === J(["70 #6a4ce2", "70 #6a4ce2"]), J(texts(parts("sexrow"))) + J(barsOf(parts("sexrow")[0])));
  part("mode-ready").click();
  const months = parts("month");
  check("When Reservations Expire: a Past column first, then a column per month; what is inside the window is red",
    /^When Reservations Expire/.test(part("expiry").textContent) && months.length === 16 && months[0].getAttribute("title") === "Already past their date: 1 person" && months[0].querySelectorAll('[data-fsse-reservations="seg-soon"]').length === 1 && months[0].querySelectorAll('[data-fsse-reservations="seg"]').length === 0 &&
    months[2].getAttribute("title") === "Jan 2027: 2 people, 1 within 14 days" && months[2].querySelectorAll('[data-fsse-reservations="seg-soon"]').length === 1 && months[2].querySelectorAll('[data-fsse-reservations="seg"]').length === 1 &&
    months[4].getAttribute("title") === "Mar 2027: 2 people" && months[4].querySelectorAll('[data-fsse-reservations="seg-soon"]').length === 0, months[2].getAttribute("title"));
  check("its years row and its note (the 120-day reservation)", part("years").textContent === "202620272028" && part("expiry-note").textContent === "People, by the month their earliest reservation expires. 1 is a 120-day reservation of ordinances the temple holds." && /Past due or within 14 days/.test(part("legend").textContent), part("expiry-note").textContent);
  const items = (name) => texts(part(name).querySelectorAll('[data-fsse-reservations="item"]'));
  check("Family Name Cards, Reserved In, When They Were Born (with how many are estimated)",
    J(items("cards")) === J(["Not printed8", "Printed3"]) && J(items("years-reserved")) === J(["20264", "20254", "20243"]) && J(items("centuries")) === J(["1700s1", "1800s3", "1900s1", "Not stated1"]) &&
    part("centuries-note").textContent === "1 is estimated from the year of death.", J(items("cards")) + J(items("years-reserved")) + J(items("centuries")));
  part("view").click();
  const trs = () => texts(body.querySelectorAll("tr"));
  check("View as table: a row per ordinance — Reserved, Ready Now, Waiting, Women, Men, Couples, Printed, Expiring — and All",
    !part("charts") && part("view").textContent === "View as charts" && trs().length === 8 && trs()[0] === "OrdinanceReservedReady NowWaitingWomenMenCouplesPrintedExpiring in 14 Days" &&
    trs()[1] === "Baptism22––111" && trs()[2] === "Confirmation1–1–111" && trs()[5] === "Sealing to Parents22–1111" && trs()[6] === "Sealing to Spouse2112–2" && trs()[7] === "All116535235", J(trs()));
  check("no Copy the findings button for an ordinary user; it appears with Console diagnostics", (() => {
    const before = !part("copy");
    values.debug = true;
    R.sync();
    const after = !!part("copy") && part("copy").textContent === "Copy the findings";
    values.debug = false;
    R.sync();
    return before && after && !part("copy");
  })());
  const ft = R.findingsText();
  check("the findings: the counts, the table, the statuses (the unknown one named), the requests — no name, no person ID",
    /11 ordinances reserved for 6 people \(2 women, 3 men, 1 not stated\); ready now 6, waiting 5/.test(ft) && /FamilySearch's counts: 84 in use, limit 300/.test(ft) && /statuses NOT known here \(counted as still open\): SomethingNew ×1/.test(ft) &&
    /\nB\t2\t2\t0\t1\t0\t1\t1\t1\n/.test(ft) && /reservations\/person\/<2 id>/.test(ft) && !/Example|Child|Wait|AAAA|BBBB|HHHH|MMMM/.test(ft.replace(/first row as received[^\n]*/, "")), ft);
  part("toggle").click();
  check("Hide folds it back to the one line", !part("charts") && body.querySelectorAll("tr").length === 0 && part("toggle").textContent === "Show");

  values["temple.extendDays"] = "30";
  R.tick();
  check("the window follows the Extend aid's setting without a reload", part("headline").textContent === "11 ordinances reserved for 6 people · 6 can be done now · 3 people expire within 30 days", part("headline").textContent);
  values["temple.extendDays"] = "14";
  values["temple.reservations"] = false;
  R.tick();
  check("switched off in the settings: the panel goes", panel().length === 0);
  values["temple.reservations"] = true;
  R.tick();
  check("switched on again: it is back", panel().length === 1);
  loc.pathname = "/en/temple/completed/";
  R.tick();
  check("on another page: nothing of ours", panel().length === 0);
  loc.pathname = "/en/temple/reservations/";
  page = buildPage({ noHeading: true });
  S.anchor = null;
  R.tick();
  check("no heading and no filter box found: no panel at all — never a guessed place inside the list's card (v1.0.59)", panel().length === 0);
  // Kevin's screenshot of 2026-12-23 (a list opened in helper mode): the heading reads
  // "My Reservations" with no count, FamilySearch's Filter / Legend buttons and its Print /
  // Share / Unreserve bar sit inside the list's card. 1.0.58 put the panel inside that card.
  const helperPage = (o) => {
    body.textContent = "";
    const left = h("div");
    if (!o.noHeading) left.add(h(o.tag || "h1", "My Reservations"));
    const row = h("div").add(left, h("input", "", { placeholder: "Filter By Name and ID" }));
    const bar = h("div").add(h("button", "Print", { "data-testid": "print-menu-top-button" }), h("button", "Share", { "data-testid": "share-button-top" }), h("button", "Unreserve", { "data-testid": "unreserve-button" }));
    const inner = h("div").add(h("div", "Person Sealing Ordinances Date"), bar, h("div", "rows…"));
    inner.rect = { width: 1400, height: 900 };
    const card = h("div").add(h("div").add(h("button", "Filter"), h("button", "Legend")), inner);
    card.rect = { width: 1440, height: 1000 };
    const main = h("main").add(row, card);
    body.add(h("nav").add(h("h2", "My Reservations (6)")), main);
    return { main, row, card };
  };
  page = helperPage({});
  S.anchor = null;
  R.tick();
  check("a heading without a count (helper mode): the panel goes under the heading's row, above the list's card — nothing of ours inside the card or the side menu",
    panel().length === 1 && page.main.children[1] === panel()[0] && page.main.children[2] === page.card && page.card.querySelectorAll('[data-fsse-reservations="panel"]').length === 0 && page.row.querySelectorAll('[data-fsse-reservations="panel"]').length === 0);
  page = helperPage({ noHeading: true });
  S.anchor = null;
  R.tick();
  check("no heading at all, but FamilySearch's filter box: the panel goes under the filter box's row, above the card",
    panel().length === 1 && page.main.children[1] === panel()[0] && page.card.querySelectorAll('[data-fsse-reservations="panel"]').length === 0);
  // Kevin's page (2026-12-22): the heading shares a row with FamilySearch's filter box, and the
  // tabs and the list follow. The panel belongs under that whole row, never inside it.
  const realPage = (withList) => {
    body.textContent = "";
    const row = h("div").add(h("div").add(h("h1", "My Reservations (6)")), h("input", "", { placeholder: "Filter By Name and ID" }));
    const tabs = h("div").add(h("button", "Available"), h("button", "Shared with Groups"));
    const card = h("div").add(h("div").add(h("button", "Print", { "data-testid": "print-menu-top-button" }), h("button", "Unreserve", { "data-testid": "unreserve-button" })), h("div", "rows…"));
    card.rect = { width: 900, height: 600 };
    const main = h("main").add(row);
    if (withList) main.add(tabs, card);
    body.add(main);
    return { main, row, tabs, card };
  };
  page = realPage(true);
  S.anchor = null;
  R.tick();
  check("the heading in a row with FamilySearch's filter box: the panel goes under the whole row, above the tabs — not inside the row",
    panel().length === 1 && page.main.children[1] === panel()[0] && page.main.children[2] === page.tabs && page.row.querySelectorAll('[data-fsse-reservations="panel"]').length === 0 && /align-self:stretch/.test(panel()[0].style.cssText));
  page = realPage(false);
  S.anchor = null;
  R.tick();
  const early = panel()[0];
  check("FamilySearch's buttons are not there yet: right after the heading for now", panel().length === 1 && early.parentElement === page.row.children[0]);
  const tabs2 = h("div").add(h("button", "Available"));
  const card2 = h("div").add(h("button", "Unreserve", { "data-testid": "unreserve-button" }));
  page.main.add(tabs2, card2);
  R.tick();
  check("…and once they are, the panel moves under the heading's row", panel().length === 1 && page.main.children[1] === panel()[0] && page.row.querySelectorAll('[data-fsse-reservations="panel"]').length === 0);
  R.receive({ rows: [], mine: [] });
  R.tick();
  check("nothing reserved any more: no panel", panel().length === 0);

  // =======================================================================================
  // 5. The shared builders (src/panel.js)
  // =======================================================================================
  check("panel.js: FamilySearch's teal, square cards, the gender colors, the century of a year",
    P.FS_TEAL === "#066f90" && P.RADIUS === "0" && P.GENDER.women === "#ee7fac" && P.GENDER.men === "#257de0" && P.GENDER.couples === "#6a4ce2" && P.centuryOfYear(1785) === "1700s" && P.centuryOfYear(1650) === "Before 1700" && P.centuryOfYear(0) === "" && P.yearOf("about 1765") === 1765);
  let picked = "";
  const seg = P.segOf("data-x", [["a", "One"], ["b", "Two"]], "a", "m-", (id) => (picked = id));
  seg.children[1].click();
  check("panel.js segOf: the pressed side is dark, a press reports its id", seg.children[0].getAttribute("aria-pressed") === "true" && seg.children[1].getAttribute("data-x") === "m-b" && picked === "b");

  console.log(fails ? `\n${fails} FAILED` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
})();
