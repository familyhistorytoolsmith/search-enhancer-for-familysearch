// completed.js — "Completed summary" on Temple › Completed (the plan Kevin approved on
// 2026-12-22. v1.0.41 = step 1: the capture, the table and the findings — verified on his own list
// the same day, 661 ordinances for 371 people. v1.0.42 = step 2: the charts of the mockup's option
// B and "By gender". v1.0.42–45 also put a "Completed Summary" link in the Temple menu, which
// arrived here with #fsse-summary and loaded the summary at once; v1.0.46 REMOVED that link at his
// word. v1.0.47, his word the same day ("load and show the summary by itself when Completed
// opens. if possible, can this data be cached so that the cost of waiting for it to load is not
// paid each time the menu opens?"): every visit to the page loads and shows the summary without
// a click, and the summary's FIGURES are kept for the tab — see "kept for the tab" below.)
//
// Kevin: "Under the Temple menu there is a Completed menu selection which will list up to several
// thousand ordinances … 2026 - Baptisms completed, confirmations completed, etc. And then this
// kind of summary could be repeated for each of the years the list covers."
//
// FACTS (FamilySearch's public temple bundle, his screenshot and his CompletedOrdinances.csv, all
// 2026-12-22):
//   - the list holds "2 years or 3,000 ordinances, whichever comes first" (his file: 5 Nov 2024 to
//     22 Dec 2026 — three calendar years, the first partial);
//   - the page loads 50 rows at a time; FamilySearch's own DOWNLOAD LIST button
//     (data-testid "download-completed-list") asks for the whole list, 300 a request, all at once,
//     and saves CompletedOrdinances.csv;
//   - a row: ordinanceType, performedDate, localizedPerformedDate ("22 December 2026"),
//     templeName, persons.principal (ID, gender), qualifyingEvent {type, date, place}.
//
// HOW: no request of ours. dqs-listen.js (page world) hears the page's own completed-ordinances
// responses and hands slimmed rows — no names — to this script (FSSE_COMPLETED), once this script
// has asked (FSSE_COMPLETED_REQUEST; it asks only while the settings switch `temple.completed` is
// on and the Completed page is open). "Load summary" PRESSES FAMILYSEARCH'S OWN Download List
// button, so the page fetches the whole list itself. FamilySearch's code then saves
// CompletedOrdinances.csv; v1.0.41–42 let it (Kevin, 2026-12-22: "I now have 5 copies of the
// download.csv file"), since v1.0.43 that one save is HELD BACK when the press was ours — see
// holdCsv. A press of FamilySearch's button by the user saves the file as always.
// NOTHING IS STORED BEYOND THE TAB: the rows live in this tab's memory, and since v1.0.47 the
// summary's figures (counts only — no names, no person IDs) in this tab's sessionStorage, which
// the browser drops when the tab closes. Never chrome.storage (the no-stored-membership rule: a
// shared FamilySearch Center computer must hold nothing of a patron's once their tab is closed).
//
// Wording: this is "completed from your reservations" — names shared with the temple are
// completed by others — never a personal tally; no goals, streaks or rankings.
//
// Node-testable: module.exports = FSSE.completed (tests/completed.test.js).
(() => {
  const FSSE = (globalThis.FSSE = globalThis.FSSE || {});
  const FROM_PAGE = "fsse-dqs-page";
  const FROM_EXT = "fsse-dqs";
  const ATTR = "data-fsse-completed";
  const PAGE_RE = /\/temple\/completed(?:[/?#]|$)/i;
  const DOWNLOAD_ID = "download-completed-list";
  const LOAD_TIMEOUT_MS = 90000;
  const QUIET_MS = 900; // no request under way for this long after a press = the load is over
  const AUTO_WAIT_MS = 20000; // how long a visit waits for FamilySearch's Download List button
  const KEPT_KEY = "fsse.completed.kept"; // this tab's sessionStorage
  const KEPT_TTL_MS = 12 * 60 * 60 * 1000;
  const KEPT_V = 2; // 2 (v1.0.52): the centuries hold the estimates — figures kept by an older build are dropped
  const KEPT_WAIT_MS = 3000; // how long a visit waits for FamilySearch's own counts before loading afresh
  const CSV_RE = /^CompletedOrdinances.*\.csv$/i; // the file name FamilySearch's Download List saves under
  const CSV_GRACE_MS = 3000; // its save follows the last response at once; after this it is not ours to hold

  // The six ordinances, in FamilySearch's own order (the order of every table and, in step 2,
  // of the stacked bars from the bottom up).
  const TYPES = [
    { key: "baptism", short: "B", name: "Baptism" },
    { key: "confirmation", short: "C", name: "Confirmation" },
    { key: "initiatory", short: "I", name: "Initiatory" },
    { key: "endowment", short: "E", name: "Endowment" },
    { key: "sealingtoparents", short: "SP", name: "Sealing to Parents" },
    { key: "sealingtospouse", short: "SS", name: "Sealing to Spouse" },
  ];
  const SS = 5; // a sealing to spouse is for a couple: counted apart, never as "men" (Kevin's decision)
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const MON = MONTHS.map((m) => m.slice(0, 3));
  const QUARTERS = ["Jan to Mar", "Apr to Jun", "Jul to Sep", "Oct to Dec"];

  const log = (...a) => FSSE.log && FSSE.log("completed:", ...a);
  const fmt = (n) => Number(n || 0).toLocaleString("en-US");
  const typeIndex = (t) => {
    const k = String(t || "").toLowerCase().replace(/[^a-z]/g, "");
    return TYPES.findIndex((x) => x.key === k);
  };
  const sexOf = (v) => (/^\s*f/i.test(v || "") ? "F" : /^\s*m/i.test(v || "") ? "M" : "");

  // ---- dates ------------------------------------------------------------------------------
  // The text the page shows ("22 December 2026", also "December 22, 2026") → { y, m (0–11), d }.
  function parseDateText(text) {
    const s = String(text || "").trim();
    let m = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/.exec(s);
    let d, mon, y;
    if (m) [d, mon, y] = [m[1], m[2], m[3]];
    else if ((m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(s))) [mon, d, y] = [m[1], m[2], m[3]];
    else return null;
    const mi = MON.findIndex((x) => x.toLowerCase() === mon.slice(0, 3).toLowerCase());
    if (mi < 0 || (mon.length > 3 && MONTHS[mi].toLowerCase() !== mon.toLowerCase())) return null;
    return { y: +y, m: mi, d: +d };
  }
  // The raw field: "2026-12-22", "2026-12-22T…" (the day as written — a completed ordinance has a
  // day, not a moment), a number of milliseconds, or a text like the above.
  function parseDateRaw(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") {
      const dt = new Date(v);
      return isNaN(dt) ? null : { y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate() };
    }
    const s = String(v).trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(s);
    if (m) return { y: +m[1], m: +m[2] - 1, d: +m[3] };
    return parseDateText(s);
  }
  // A row's date: the text the page shows first (it is what the user sees and what FamilySearch's
  // CSV holds), else the raw field. → { date, from: "text" | "raw" | "", differ }
  function rowDate(r) {
    const a = parseDateText(r.dateText);
    const b = parseDateRaw(r.date);
    const same = (x, y) => x.y === y.y && x.m === y.m && x.d === y.d;
    if (a) return { date: a, from: "text", differ: !!b && !same(a, b) };
    if (b) return { date: b, from: "raw", differ: false };
    return { date: null, from: "", differ: false };
  }
  const dayNum = (d) => d.y * 10000 + d.m * 100 + d.d;
  const fmtDay = (d) => `${d.d} ${MONTHS[d.m]} ${d.y}`;
  const fmtDayShort = (d) => `${d.d} ${MON[d.m]}`;

  // ---- places -----------------------------------------------------------------------------
  // The country of an event place as written in the tree. FamilySearch's standard places end in
  // the country; free text often stops at the county ("Birmingham, Warwickshire", "Dumfriesshire").
  const COUNTRIES = [
    "Norway", "Sweden", "Denmark", "Finland", "Iceland", "Germany", "France", "Netherlands", "Belgium", "Switzerland", "Austria", "Italy", "Spain", "Portugal",
    "Poland", "Russia", "Ukraine", "Hungary", "Greece", "Malta", "South Africa", "India", "China", "Japan", "Philippines", "Mexico", "Brazil", "Argentina", "Chile",
    "Peru", "Jamaica", "Barbados", "Bermuda", "Tonga", "Samoa", "Fiji", "Channel Islands", "Isle of Man", "United Kingdom",
  ];
  const US_STATES =
    "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming";
  const US_STATE_RE = new RegExp("^(?:" + US_STATES + ")$", "i");
  const tail = (names) => new RegExp("(?:^|\\s)(?:" + names + ")$", "i");
  const SCOT_RE = tail(
    "Aberdeen(?:shire)?|Angus|Forfar(?:shire)?|Argyll(?:shire)?|Ayr(?:shire)?|Banff(?:shire)?|Berwick(?:shire)?|Bute|Caithness|Clackmannan(?:shire)?|Dumfries(?:shire)?|Dun?barton(?:shire)?|Dumbarton(?:shire)?|East Lothian|Fife|Inverness(?:-?shire)?|Kincardine(?:shire)?|Kinross(?:-?shire)?|Kirkcudbright(?:shire)?|Lanark(?:shire)?|Midlothian|Moray|Nairn(?:shire)?|Orkney|Peebles(?:shire)?|Perthshire|Renfrew(?:shire)?|Roxburgh(?:shire)?|Selkirk(?:shire)?|Shetland|Stirling(?:shire)?|Sutherland|West Lothian|Wigtown(?:shire)?|Edinburgh|Glasgow"
  );
  const WALES_RE = tail("Anglesey|Brecknockshire|Breconshire|Caernarfonshire|Carnarvonshire|Cardiganshire|Carmarthenshire|Denbighshire|Flintshire|Glamorgan(?:shire)?|Merioneth(?:shire)?|Montgomeryshire|Pembrokeshire|Radnorshire");
  const ENGLAND_RE = tail(
    "Bedfordshire|Berkshire|Buckinghamshire|Cambridgeshire|Cheshire|Cornwall|Cumberland|Derbyshire|Devon(?:shire)?|Dorset(?:shire)?|County Durham|Durham|Essex|Gloucester(?:shire)?|Hampshire|Hereford(?:shire)?|Hertfordshire|Huntingdonshire|Kent|Lancashire|Leicestershire|Lincolnshire|Middlesex|Norfolk|Northamptonshire|Northumberland|Nottinghamshire|Oxfordshire|Rutland|Shropshire|Somerset(?:shire)?|Stafford(?:shire)?|Suffolk|Surrey|Sussex|Warwick(?:shire)?|Westmorland|Wiltshire|Worcester(?:shire)?|York(?:shire)?|London|Monmouthshire"
  );
  function countryOf(place) {
    const s = String(place || "").replace(/\s+/g, " ").trim();
    if (!s) return "";
    const c = FSSE.classifyPlace ? FSSE.classifyPlace(s) : null;
    if (c && c.region) {
      const k = c.region.key;
      if (k === "enw") return /\bwales\b/i.test(s) ? "Wales" : "England";
      if (k === "us") return "United States";
      return c.region.name;
    }
    if (/\baustralian?\b/i.test(s)) return "Australia";
    if (/\bnew\s+zealand\b/i.test(s)) return "New Zealand";
    if (/\bscotland\b/i.test(s)) return "Scotland";
    if (/\bireland\b/i.test(s)) return "Ireland";
    if (/\bwales\b/i.test(s)) return "Wales";
    if (/\bengland\b/i.test(s)) return "England";
    if (/\bcanada\b/i.test(s)) return "Canada";
    if (/\bunited\s+states\b|\bU\.?S\.?A\.?$/i.test(s)) return "United States";
    const parts = s.split(",").map((x) => x.trim()).filter(Boolean);
    const last = parts[parts.length - 1] || "";
    const known = COUNTRIES.find((n) => n.toLowerCase() === last.toLowerCase());
    if (known) return known;
    if (parts.some((p) => US_STATE_RE.test(p))) return "United States";
    if (SCOT_RE.test(last)) return "Scotland";
    if (WALES_RE.test(last)) return "Wales";
    if (ENGLAND_RE.test(last)) return "England";
    return "?";
  }
  // "1800s" from the year in an event date ("15 October 1878", "about 1765", "Sep 1886").
  function yearOf(dateText) {
    const m = /(1[0-9]\d\d|20[0-2]\d)/.exec(String(dateText || ""));
    return m ? +m[1] : 0;
  }
  const centuryOfYear = (y) => (!y ? "" : y < 1700 ? "Before 1700" : Math.floor(y / 100) * 100 + "s");
  const centuryOf = (dateText) => centuryOfYear(yearOf(dateText));
  // A person with no birth or christening date (FamilySearch lists a sealing to spouse under the
  // marriage) still has a century worth a guess (Kevin, 2026-12-22: "if a marriage occurred in
  // 1810, could we infer the couple were born in the 1700s? … This could be wrong in some cases,
  // but would not be a serious error"): the usual age at the event is taken off its year. The
  // lower `rank` is the better guess; the card says how many were estimated.
  function birthGuess(q) {
    const y = q ? yearOf(q.date) : 0;
    if (!y) return null;
    const t = String(q.type || "");
    if (/marr/i.test(t)) return { year: y - 25, rank: 1 };
    if (/death|burial|buried|cremat|probate|obit/i.test(t)) return { year: y - 60, rank: 3 };
    return { year: y - 30, rank: 2 };
  }

  // ---- the summary (pure) -----------------------------------------------------------------
  const zeros = () => [0, 0, 0, 0, 0, 0];
  // womenBy / menBy: the same counts per ordinance (a sealing to spouse is in neither).
  const bucket = () => ({ byType: zeros(), total: 0, women: 0, men: 0, couples: 0, sexUnknown: 0, womenBy: zeros(), menBy: zeros(), pids: new Set() });
  function addTo(b, ti, sex, pid) {
    b.byType[ti]++;
    b.total++;
    if (ti === SS) b.couples++;
    else if (sex === "F") (b.women++, b.womenBy[ti]++);
    else if (sex === "M") (b.men++, b.menBy[ti]++);
    else b.sexUnknown++;
    if (pid) b.pids.add(pid);
  }
  // Largest first; "Other" and "Not stated" always close the list.
  const LAST = { Other: 1, "Not stated": 2 };
  const ranked = (map) => Array.from(map, ([name, n]) => ({ name, n })).sort((a, b) => (LAST[a.name] || 0) - (LAST[b.name] || 0) || b.n - a.n || (a.name < b.name ? -1 : 1));

  // rows: what dqs-listen.js hands over. → every figure the panel and the findings show.
  function summarize(rows, now) {
    const today = now instanceof Date ? now : new Date(now || Date.now());
    const all = bucket();
    const months = new Map(); // y*12+m → bucket
    const temples = new Map();
    const people = new Map(); // pid → { sex, birth: q | null, other: q | null }
    const dates = { text: 0, raw: 0, none: 0, differ: 0, differSample: "" };
    const raw = { types: new Map(), sexes: new Map(), unknownTypes: 0, noPid: 0 };
    let from = null;
    let to = null;
    for (const r of rows || []) {
      if (!r) continue;
      raw.types.set(r.type, (raw.types.get(r.type) || 0) + 1);
      const ti = typeIndex(r.type);
      if (ti < 0) {
        raw.unknownTypes++;
        continue;
      }
      const sex = sexOf(r.sex);
      raw.sexes.set(r.sex || "(empty)", (raw.sexes.get(r.sex || "(empty)") || 0) + 1);
      if (!r.pid) raw.noPid++;
      addTo(all, ti, sex, r.pid);
      temples.set(r.temple || "Not stated", (temples.get(r.temple || "Not stated") || 0) + 1);
      if (r.pid) {
        let p = people.get(r.pid);
        if (!p) people.set(r.pid, (p = { sex: "", birth: null, other: null, born: 0, guess: null }));
        if (sex) p.sex = sex;
        if (r.q && (r.q.place || r.q.date)) {
          if (/birth|christ|bapt/i.test(r.q.type || "")) {
            p.birth = p.birth && p.birth.place ? p.birth : r.q;
            p.born = p.born || yearOf(r.q.date);
          } else {
            p.other = p.other && p.other.place ? p.other : r.q;
            const g = birthGuess(r.q);
            if (g && (!p.guess || g.rank < p.guess.rank)) p.guess = g;
          }
        }
      }
      const d = rowDate(r);
      if (d.from) dates[d.from]++;
      else dates.none++;
      if (d.differ) {
        dates.differ++;
        if (!dates.differSample) dates.differSample = `"${r.dateText}" against ${JSON.stringify(r.date)}`;
      }
      if (!d.date) continue;
      if (!from || dayNum(d.date) < dayNum(from)) from = d.date;
      if (!to || dayNum(d.date) > dayNum(to)) to = d.date;
      const key = d.date.y * 12 + d.date.m;
      let b = months.get(key);
      if (!b) months.set(key, (b = bucket()));
      addTo(b, ti, sex, r.pid);
    }
    // Every month of the range, also one with nothing in it.
    const monthList = [];
    if (from && to) {
      for (let k = from.y * 12 + from.m; k <= to.y * 12 + to.m; k++) {
        const b = months.get(k) || bucket();
        monthList.push(Object.assign(b, { y: Math.floor(k / 12), m: k % 12 }));
      }
    }
    // Where and when they lived: one answer per person, from the Birth or Christening event when
    // FamilySearch lists one, else from the other event: its place as it is, its date as an
    // estimate of the birth year (birthGuess).
    const countries = new Map();
    const centuries = new Map();
    const unplaced = new Map();
    let estimated = 0;
    const sexes = { women: 0, men: 0, unknown: 0 };
    for (const p of people.values()) {
      if (p.sex === "F") sexes.women++;
      else if (p.sex === "M") sexes.men++;
      else sexes.unknown++;
      let q = (p.birth && p.birth.place ? p.birth : null) || p.other || p.birth;
      let c = q ? countryOf(q.place) : "";
      // A birth place that is not recognised: the other event's country stands in when it is.
      if (c === "?" && p.other && p.other !== q && p.other.place) {
        const c2 = countryOf(p.other.place);
        if (c2 && c2 !== "?") c = c2;
      }
      if (c === "?") {
        const last = String(q.place).split(",").pop().trim();
        unplaced.set(last, (unplaced.get(last) || 0) + 1);
        c = "Other";
      }
      countries.set(c || "Not stated", (countries.get(c || "Not stated") || 0) + 1);
      let cen = centuryOfYear(p.born);
      if (!cen && p.guess) {
        cen = centuryOfYear(p.guess.year);
        estimated++;
      }
      centuries.set(cen || "Not stated", (centuries.get(cen || "Not stated") || 0) + 1);
    }
    return {
      total: all.total,
      people: people.size,
      all,
      today: { y: today.getFullYear(), m: today.getMonth(), d: today.getDate() },
      range: from && to ? { from, to } : null,
      // The first period starts where the list starts; the last one is still running when it
      // holds today's month.
      partial: from && to ? { first: from.d > 1, last: to.y === today.getFullYear() && to.m === today.getMonth() } : { first: false, last: false },
      months: monthList,
      temples: ranked(temples),
      countries: ranked(countries),
      centuries: ranked(centuries),
      estimated, // people whose century is an estimate from a marriage or other event date
      unplaced: ranked(unplaced),
      sexes,
      dates,
      raw: { types: ranked(raw.types), sexes: ranked(raw.sexes), unknownTypes: raw.unknownTypes, noPid: raw.noPid },
    };
  }

  // The table's rows for a period ("year" | "quarter" | "month"), newest first.
  function periods(sum, period) {
    const groups = [];
    for (const mth of sum.months) {
      const label = period === "year" ? String(mth.y) : period === "quarter" ? `${QUARTERS[Math.floor(mth.m / 3)]} ${mth.y}` : `${MON[mth.m]} ${mth.y}`;
      let g = groups.length ? groups[groups.length - 1] : null;
      if (!g || g.label !== label) groups.push((g = Object.assign(bucket(), { label, note: "" })));
      mth.byType.forEach((n, i) => ((g.byType[i] += n), (g.womenBy[i] += mth.womenBy[i]), (g.menBy[i] += mth.menBy[i])));
      for (const k of ["total", "women", "men", "couples", "sexUnknown"]) g[k] += mth[k];
      for (const id of mth.pids) g.pids.add(id);
    }
    if (groups.length && sum.range) {
      // A year or a quarter is partial when the list starts inside it, on whatever day; the
      // last one is still running while today falls in it.
      const f = sum.range.from;
      const t = sum.range.to;
      const now = sum.today || { y: -1, m: -1 };
      const size = period === "year" ? 12 : period === "quarter" ? 3 : 1;
      const lateStart = f.d > 1 || f.m % size > 0;
      const running = sum.partial.last || (t.y === now.y && Math.floor(t.m / size) === Math.floor(now.m / size));
      if (lateStart) groups[0].note = `from ${fmtDayShort(f)}`;
      if (running) {
        const g = groups[groups.length - 1];
        g.note = (g.note ? g.note + ", " : "") + `to ${fmtDayShort(sum.range.to)}`;
      }
    }
    return groups.reverse();
  }

  // ---- state ------------------------------------------------------------------------------
  const state = {
    rows: [], counts: null, shape: "", seen: [], pending: 0, responses: 0,
    pinged: false, wasOn: false, open: false, period: "year", message: "",
    view: "charts", // "charts" | "table"
    mode: "type", // the month chart: "type" (by ordinance) | "sex" (by gender)
    more: {}, // a list card shown in full: { temples: true, countries: true }
    auto: null, // { at, kept } — a visit to the page: show the kept figures, or load as soon as FamilySearch's button is ready
    autoLoad: true, // false (the tests' manual walk): a visit loads nothing by itself
    visit: false, // on the Completed page since the last tick
    cleared: false,
    user: "", heads: {}, // from the page world: a tag of the signed-in user and of the list's newest entry
    kept: null, // { at, sum } — figures kept for this tab, shown while the rows themselves are not in memory
    clock: null, // tests: () => Date — "today" for the running year and month
    font: "", // the type face of FamilySearch's own buttons, once read
    press: null, // { at, rows0, responses0, lastAt, done, ms, timedOut }
    sum: null, sumKey: "", sig: "", anchor: null, timer: null,
  };
  const settingsOf = () => FSSE.settings || null;
  function enabled() {
    const s = settingsOf();
    if (!s) return true; // no settings store (the tests): on, like every other module
    return s.loaded !== false && s.get("temple.completed") === true;
  }
  // Console diagnostics on (the Advanced settings switch, or a development build).
  const diag = () => {
    const s = settingsOf();
    return FSSE.DEBUG === true || !!(s && typeof s.get === "function" && s.get("debug") === true);
  };
  const isCompletedPage = () => typeof location !== "undefined" && PAGE_RE.test(location.pathname || "");
  const nowMs = () => Date.now();

  function receive(d) {
    const before = state.rows.length;
    state.rows = Array.isArray(d.rows) ? d.rows : [];
    state.counts = d.counts && typeof d.counts === "object" ? d.counts : state.counts;
    state.shape = d.shape || state.shape;
    state.seen = Array.isArray(d.seen) ? d.seen : state.seen;
    state.pending = d.pending || 0;
    state.responses = d.responses || 0;
    state.user = d.user || state.user;
    if (d.heads && typeof d.heads === "object") state.heads = d.heads;
    // Kept figures on show that FamilySearch's own numbers now contradict: drop them and load afresh.
    if (state.kept && !(state.press && !state.press.done) && keptVerdict(state.kept.rec) === false) {
      dropKept();
      if (state.autoLoad) state.auto = { at: nowMs(), kept: null };
    }
    const p = state.press;
    if (p && !p.done && (state.rows.length !== before || state.responses !== p.responsesSeen)) {
      p.lastAt = nowMs();
      p.responsesSeen = state.responses;
    }
    checkPress();
  }
  // The load a press started is over once responses have come and the page has nothing under way.
  function checkPress() {
    const p = state.press;
    if (!p || p.done) return;
    const t = nowMs();
    const got = state.responses > p.responses0;
    if (got && state.pending === 0 && p.lastAt && t - p.lastAt >= QUIET_MS) {
      p.done = true;
      p.ms = p.lastAt - p.at;
      if (p.openAfter) state.open = true;
      state.kept = null;
      const keptNow = keep();
      log(`loaded ${state.rows.length} ordinance(s) in ${(p.ms / 1000).toFixed(1)} s (${state.responses - p.responses0} response(s))${keptNow ? "; figures kept for this tab" : ""}`);
    } else if (t - p.at > LOAD_TIMEOUT_MS) {
      p.done = true;
      p.timedOut = true;
      p.ms = t - p.at;
      state.message = got ? "" : "FamilySearch did not send its list. Press its Download List button yourself, then come back here.";
    }
  }
  function ping() {
    if (state.pinged || typeof window === "undefined" || !window.postMessage) return;
    state.pinged = true;
    try {
      window.postMessage({ source: FROM_EXT, type: "FSSE_COMPLETED_REQUEST" }, location.origin);
    } catch (_) {
      /* ignore */
    }
  }
  // What there is to show: rows in memory, or figures kept for this tab.
  const have = () => state.rows.length > 0 || !!state.kept;
  const whole = () => loadedAll() || !!state.kept;
  function summary() {
    if (state.kept && !loadedAll()) return state.kept.sum;
    const key = state.rows.length + "|" + state.responses;
    if (!state.sum || state.sumKey !== key) {
      state.sum = summarize(state.rows, state.clock ? state.clock() : new Date());
      state.sumKey = key;
    }
    return state.sum;
  }

  // ---- DOM helpers ------------------------------------------------------------------------
  const all = (sel, root) => {
    try {
      return Array.from((root || document).querySelectorAll(sel));
    } catch (_) {
      return [];
    }
  };
  const textOf = (n) => String((n && n.textContent) || "").replace(/\s+/g, " ").trim();
  const ours = (n) => {
    for (let x = n; x; x = x.parentElement) if (x.hasAttribute && x.hasAttribute(ATTR)) return true;
    return false;
  };
  function shown(n) {
    try {
      if (typeof n.checkVisibility === "function" && !n.checkVisibility()) return false;
      const r = n.getBoundingClientRect ? n.getBoundingClientRect() : null;
      return !r || (r.width >= 2 && r.height >= 2);
    } catch (_) {
      return true;
    }
  }
  const isDisabled = (n) => !!n && (n.disabled === true || (n.getAttribute && (n.getAttribute("aria-disabled") === "true" || n.getAttribute("disabled") != null)));
  function el(tag, css, text, attrs) {
    const n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text != null) n.textContent = text;
    for (const k of Object.keys(attrs || {})) n.setAttribute(k, attrs[k]);
    return n;
  }
  // FamilySearch's own Download List button: by its marker, else by what it says.
  function findDownload() {
    const byId = all(`[data-testid="${DOWNLOAD_ID}"]`).filter((n) => !ours(n));
    if (byId.length) return byId.find(shown) || byId[0];
    return all("button").find((n) => !ours(n) && /^download list$/i.test(textOf(n)) && shown(n)) || null;
  }
  // Where the panel goes: right after the sentence under the heading ("Ordinances on this list
  // will show for 2 years or 3,000 ordinances…"), else after the heading "Completed (661)", else
  // before the card that holds FamilySearch's Download List button. By text and marker, never by
  // a CSS class. → { node, where: "afterend" | "beforebegin", via }
  const SENTENCE_RE = /ordinances on this list will show|whichever comes first/i;
  const HEADING_RE = /^completed\s*\(\s*[\d,.\s]+\)$/i;
  function findAnchor() {
    const a = state.anchor;
    if (a && a.node && a.node.isConnected !== false && a.node.parentElement) return a;
    let found = null;
    const leafish = (n) => !ours(n) && shown(n);
    // (only elements that hold text themselves — reading every container's text would be slow)
    const sentence = all("p, div, span").filter((n) => (n.children ? n.children.length : 0) <= 2 && SENTENCE_RE.test(textOf(n)) && textOf(n).length < 200 && leafish(n));
    if (sentence.length) found = { node: sentence[sentence.length - 1], where: "afterend", via: "the 2-years sentence" };
    if (!found) {
      const head = all("h1, h2, h3").filter((n) => HEADING_RE.test(textOf(n)) && leafish(n));
      if (head.length) found = { node: head[0], where: "afterend", via: "the heading" };
    }
    if (!found) {
      const dl = findDownload();
      let n = dl;
      for (let i = 0; n && i < 8; i++, n = n.parentElement) {
        const p = n.parentElement;
        const w = n.getBoundingClientRect ? n.getBoundingClientRect().width : 0;
        if (p && w >= 500) {
          found = { node: n, where: "beforebegin", via: "the Download List card" };
          break;
        }
      }
    }
    state.anchor = found;
    return found;
  }

  // ---- the panel --------------------------------------------------------------------------
  const INK = "#191919";
  const MUTED = "#666666";
  const LINE = "#e7e7e7";
  // v1.0.48 (Kevin: "Have the button shape and color match that of the existing FamilySearch
  // buttons"): measured on his screenshot of the Completed page — PRINT is filled #066f90 with
  // white capitals and a soft shadow, DOWNLOAD LIST and OPTIONS are white with a 1 px #066f90
  // line and #066f90 capitals; all 40 px high, 16 px type, 4 px corners. The type face is read
  // off FamilySearch's own button when it is there (fsFont). The list's card has SQUARE
  // corners, and so have this panel and its cards ("match the border corner rounding").
  const FS_TEAL = "#066f90";
  const RADIUS = "0";
  const BTN_BASE = "box-sizing:border-box;font-size:16px;font-weight:400;line-height:1;min-height:40px;padding:0 16px;border-radius:4px;border:1px solid " + FS_TEAL + ";cursor:pointer;text-transform:uppercase;white-space:nowrap;";
  const btnLook = (filled) => BTN_BASE + "font-family:" + fsFont() + ";" + (filled ? "background:" + FS_TEAL + ";color:#ffffff;box-shadow:0 1px 3px rgba(0,0,0,0.35);" : "background:#ffffff;color:" + FS_TEAL + ";");
  // The type face of FamilySearch's own Download List button (kept once found); else the panel's.
  function fsFont() {
    if (state.font) return state.font;
    let fam = "";
    try {
      const dl = findDownload();
      if (dl && typeof getComputedStyle === "function") fam = String(getComputedStyle(dl).fontFamily || "").replace(/[;{}<>]/g, "").trim();
    } catch (_) {
      fam = "";
    }
    if (fam) state.font = fam;
    return fam || "inherit";
  }
  const HEAT = ["", "#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#1b64be"];
  const heatOf = (n, max) => (!n || !max ? 0 : Math.min(5, Math.max(1, Math.ceil((n / max) * 5))));

  // The whole list is in this tab's memory: a load has finished, or as many rows as FamilySearch counts.
  function loadedAll() {
    const c = state.counts;
    if (!state.rows.length) return false;
    return !!(state.press && state.press.done && !state.press.timedOut) || !!(c && c.ordinances != null && state.rows.length >= c.ordinances);
  }
  function headline() {
    const c = state.counts;
    const sum = have() ? summary() : null;
    if (sum && whole()) {
      const r = sum.range;
      return `${fmt(sum.total)} ordinances for ${fmt(sum.people)} people` + (r ? `, ${fmtDay(r.from)} to ${fmtDay(r.to)}` : "") + " · completed from your reservations";
    }
    if (c && c.ordinances != null) return `${fmt(c.ordinances)} ordinances` + (c.persons != null ? ` for ${fmt(c.persons)} people` : "") + " on FamilySearch's list · completed from your reservations";
    return "Completed from your reservations";
  }
  function loadingText() {
    const c = state.counts;
    return `Loading… ${fmt(state.rows.length)}` + (c && c.ordinances ? ` of ${fmt(c.ordinances)}` : "") + " ordinances";
  }
  // manual: the user pressed our button (a visit's own load is not). The panel opens after a
  // manual load when nothing was there to show before ("Load summary"); a Refresh, and a load a
  // visit started, leave it as it is — hidden unless the user chose Show (v1.0.48).
  function pressLoad(manual) {
    const dl = findDownload();
    if (!dl) {
      state.message = "FamilySearch's Download List button was not found on this page.";
      return sync();
    }
    if (isDisabled(dl)) {
      state.message = "FamilySearch's Download List button is not ready yet. Try again in a moment.";
      return sync();
    }
    state.message = "";
    state.press = { at: nowMs(), rows0: state.rows.length, responses0: state.responses, responsesSeen: state.responses, lastAt: 0, done: false, ms: 0, timedOut: false, openAfter: manual === true && !whole() };
    log("pressing FamilySearch's own Download List button");
    try {
      dl.click();
    } catch (err) {
      state.press = null;
      state.message = "FamilySearch's Download List button could not be pressed.";
    }
    sync();
    pump();
  }
  // While a load is under way the page may be still (no mutation → no tick): look again ourselves.
  function pump() {
    if (state.timer || typeof setTimeout === "undefined") return;
    const again = () => {
      state.timer = null;
      checkPress();
      try {
        if (enabled() && isCompletedPage()) {
          sync();
          autoStep();
        }
      } catch (_) {
        /* ignore */
      }
      if (!state.timer && ((state.press && !state.press.done) || state.auto)) state.timer = setTimeout(again, 300);
    };
    state.timer = setTimeout(again, 300);
  }

  // ---- no CSV file for a press of ours (v1.0.43) ---------------------------------------------
  // FamilySearch's Download List code ends with (its public temple bundle, read 2026-12-22):
  //   a = document.createElement("a"); a.href = <blob URL>; a.setAttribute("download",
  //   "CompletedOrdinances.csv"); document.body.appendChild(a); a.click()
  // The link is in the document, so its click passes this window's capture listener, and a
  // cancelled click saves nothing. Held: ONE such click per press of OURS, while that load is
  // under way (or just over). Never a press the user makes on FamilySearch's button, never
  // another link, never after a load that timed out. The data has arrived by then — the summary
  // reads the page's responses, not the file.
  function holdCsv(e) {
    const p = state.press;
    if (!p || p.csvHeld || p.timedOut) return false;
    if (p.done && nowMs() - (p.lastAt || p.at) > CSV_GRACE_MS) return false;
    let a = e && e.target;
    for (let i = 0; a && i < 3 && String(a.tagName || "").toUpperCase() !== "A"; i++) a = a.parentElement;
    if (!a || String(a.tagName || "").toUpperCase() !== "A" || !a.getAttribute) return false;
    if (!CSV_RE.test(a.getAttribute("download") || "") || !/^blob:/i.test(a.getAttribute("href") || a.href || "")) return false;
    p.csvHeld = true;
    try {
      e.preventDefault();
    } catch (_) {
      /* ignore */
    }
    log("FamilySearch's CSV file was not saved (the list was loaded for the summary; its Download List button still saves it)");
    return true;
  }

  // ---- kept for the tab (v1.0.47) -----------------------------------------------------------
  // After a whole load the summary's FIGURES go into this tab's sessionStorage: the counts per
  // month, temple, country and century — no names, no person IDs, no rows — with a tag of the
  // signed-in user, FamilySearch's own two totals and a tag of the list's newest entry. A later
  // visit in the same tab shows them at once IF the page's own numbers still say the same
  // (same user, same totals, same newest entry); anything else, or 12 hours, and they are dropped
  // and the list is loaded afresh. Gone with the tab; dropped when the feature is switched off.
  function store() {
    try {
      return typeof sessionStorage !== "undefined" && sessionStorage ? sessionStorage : null;
    } catch (_) {
      return null;
    }
  }
  function keep() {
    const st = store();
    const c = state.counts;
    if (!st || !c || c.ordinances == null || !state.user || !loadedAll() || state.rows.length !== c.ordinances) return false;
    try {
      const rec = { v: KEPT_V, at: nowMs(), user: state.user, ordinances: c.ordinances, persons: c.persons, heads: state.heads || {}, sum: summary() };
      st.setItem(KEPT_KEY, JSON.stringify(rec, (k, v) => (v instanceof Set ? undefined : v))); // the Sets hold person IDs: left out
      return true;
    } catch (_) {
      return false;
    }
  }
  function readKept() {
    const st = store();
    if (!st) return null;
    try {
      const rec = JSON.parse(st.getItem(KEPT_KEY) || "null");
      if (!rec) return null;
      const age = nowMs() - rec.at;
      if (rec.v !== KEPT_V || !rec.user || !rec.sum || !Array.isArray(rec.sum.months) || !(age >= 0 && age <= KEPT_TTL_MS)) {
        st.removeItem(KEPT_KEY);
        return null;
      }
      return rec;
    } catch (_) {
      return null;
    }
  }
  function dropKept() {
    state.kept = null;
    try {
      const st = store();
      if (st) st.removeItem(KEPT_KEY);
    } catch (_) {
      /* ignore */
    }
  }
  // true = still the list's figures · false = not (another user, other totals, another newest entry)
  // · null = the page has not said yet.
  function keptVerdict(rec) {
    const c = state.counts;
    if (!rec) return false;
    if (!c || c.ordinances == null || !state.user) return null;
    if (rec.user !== state.user || rec.ordinances !== c.ordinances || rec.persons !== c.persons) return false;
    for (const kind of ["grouped", "list"]) {
      const was = rec.heads && rec.heads[kind];
      const is = state.heads && state.heads[kind];
      if (was && is && was !== is) return false;
    }
    return true;
  }
  // A kept record back as a summary: the Sets it was stored without, and "today" as of now.
  function adopt(rec) {
    const sum = rec.sum;
    const t = state.clock ? state.clock() : new Date();
    sum.all.pids = new Set();
    for (const m of sum.months) m.pids = new Set();
    sum.today = { y: t.getFullYear(), m: t.getMonth(), d: t.getDate() };
    if (sum.range) sum.partial.last = sum.range.to.y === sum.today.y && sum.range.to.m === sum.today.m;
    state.kept = { at: rec.at, sum, rec };
    log(`using the figures kept for this tab (loaded ${Math.round((nowMs() - rec.at) / 60000)} min ago; FamilySearch's totals are unchanged)`);
  }

  // ---- a visit to the page (v1.0.47; v1.0.42–45 only the Temple menu link did this) ---------
  // Kevin, 2026-12-22: "load and show the summary by itself when Completed opens" — and, after
  // working with it (v1.0.48): "I would also like the Completed Summary to be hidden by default."
  // So a visit makes the figures READY — the one-line panel names the totals and the range — and
  // the charts open on Show (they stay open or hidden as the user left them while this page
  // lives). In order: the rows already in this tab's memory; figures kept for the tab that
  // FamilySearch's own numbers confirm (KEPT_WAIT_MS for those numbers); else FamilySearch's
  // Download List button is pressed as soon as it is there and ready (AUTO_WAIT_MS, then the
  // Load summary button is left to the user).
  function arm() {
    state.auto = { at: nowMs(), kept: undefined };
  }
  function autoStep() {
    const a = state.auto;
    if (!a) return;
    if (state.press && !state.press.done) return void (state.auto = null);
    if (loadedAll()) {
      state.auto = null;
      return sync();
    }
    if (a.kept === undefined) a.kept = readKept();
    if (a.kept) {
      const verdict = keptVerdict(a.kept);
      if (verdict === true) {
        adopt(a.kept);
        state.auto = null;
        return sync();
      }
      if (verdict === null && nowMs() - a.at < KEPT_WAIT_MS) return pump();
      dropKept();
      a.kept = null;
    }
    const dl = findDownload();
    if (dl && !isDisabled(dl)) {
      state.auto = null;
      return pressLoad(false);
    }
    if (nowMs() - a.at > AUTO_WAIT_MS) return void (state.auto = null);
    pump();
  }

  function tableOf(sum) {
    const rows = periods(sum, state.period);
    const max = Math.max(0, ...rows.map((g) => Math.max(...g.byType)));
    const wrap = el("div", "overflow-x:auto;");
    const t = el("table", `width:100%;min-width:760px;border-collapse:separate;border-spacing:0;font-size:14px;font-variant-numeric:tabular-nums;color:${INK};`);
    const th = (text, css) => el("th", `padding:6px 3px 10px;font-size:12px;font-weight:600;color:${MUTED};vertical-align:bottom;${css || ""}`, text, { scope: "col" });
    const head = el("tr");
    head.appendChild(th("Period", "text-align:left;"));
    for (const ty of TYPES) head.appendChild(th(ty.name));
    head.appendChild(th("Total"));
    for (const h of ["Women", "Men", "Couples"]) head.appendChild(th(h, `border-left:1px solid ${LINE};`));
    const thead = el("thead");
    thead.appendChild(head);
    t.appendChild(thead);
    const cell = (n, css, heat) => {
      const td = el("td", "padding:3px;" + (css || ""));
      const h = heat ? heatOf(n, max) : 0;
      td.appendChild(el("div", `padding:7px 0;border-radius:6px;text-align:center;${h ? `background:${HEAT[h]};color:${h === 5 ? "#ffffff" : INK};` : ""}`, n ? fmt(n) : "–"));
      return td;
    };
    const tbody = el("tbody");
    for (const g of rows) {
      const tr = el("tr");
      const name = el("th", "padding:3px;text-align:left;font-weight:600;white-space:nowrap;", g.label, { scope: "row" });
      if (g.note) name.appendChild(el("span", `font-weight:400;font-size:12px;color:${MUTED};`, ` (${g.note})`));
      tr.appendChild(name);
      g.byType.forEach((n) => tr.appendChild(cell(n, "", true)));
      tr.appendChild(cell(g.total, "font-weight:700;"));
      tr.appendChild(cell(g.women, `border-left:1px solid ${LINE};`));
      tr.appendChild(cell(g.men));
      tr.appendChild(cell(g.couples));
      tbody.appendChild(tr);
    }
    t.appendChild(tbody);
    const foot = el("tr");
    const edge = `border-top:1px solid #c2c2c2;font-weight:700;`;
    foot.appendChild(el("th", `padding:8px 3px 3px;text-align:left;${edge}`, "All", { scope: "row" }));
    sum.all.byType.forEach((n) => foot.appendChild(cell(n, edge)));
    foot.appendChild(cell(sum.all.total, edge));
    foot.appendChild(cell(sum.all.women, edge + `border-left:1px solid ${LINE};`));
    foot.appendChild(cell(sum.all.men, edge));
    foot.appendChild(cell(sum.all.couples, edge));
    const tfoot = el("tfoot");
    tfoot.appendChild(foot);
    t.appendChild(tfoot);
    wrap.appendChild(t);
    return wrap;
  }

  // ---- the charts (step 2: option B of the mockup Kevin chose on 2026-12-22) ------------------
  // Plain elements, no chart library. Blue and pink mean gender ONLY (his decision), so the six
  // ordinances wear other colors, in FamilySearch's order; a sealing to spouse and "couples" are
  // one thing and share the violet. Every figure is also a number on the page or in "View as table".
  // v1.0.44 (Kevin on his own chart: Confirmation and Endowment "very close in shade of green",
  // Baptism and Sealing to Parents "very close in shade of red/orange"): with blue and pink set
  // aside, six hues between red and teal sit too close at one lightness, so the set now also
  // steps in LIGHTNESS — orange, light turquoise, light yellow, dark green, dark red, violet.
  // Measured over ALL fifteen pairs (dataviz validator, OKLab ΔE×100): the closest pair is 21.0
  // apart (was 9.4, Baptism against Sealing to Parents) and 8.5 under red-green color blindness
  // (was 3.6). v1.0.42–43: #f47230 #00b894 #f2a600 #008a17 #ec4647 #6a4ce2.
  const COLORS = ["#f47230", "#4fd1c5", "#f5cc3d", "#1f7a3a", "#7a1f2b", "#6a4ce2"];
  const GENDER = { women: "#ee7fac", men: "#257de0", couples: "#6a4ce2", unstated: "#9a9a9a" };
  const NEUTRAL = "#5b6b7c";
  const CARD = "box-sizing:border-box;background:#ffffff;border:1px solid " + LINE + ";border-radius:" + RADIUS + ";";
  const SMALL = "font-size:12px;color:" + MUTED + ";";
  const NUM = "font-variant-numeric:tabular-nums;";
  const PLOT_H = 220;
  const heading = (text) => el("div", "font-size:15px;font-weight:700;", text, { role: "heading", "aria-level": "3" });
  // Headings and switch options are in Title Case, as FamilySearch cases the entries of its own
  // pages (Kevin, v1.0.48 for the panel's title, v1.0.50 for "By Year / By Quarter / By Month").
  const dot = (color) => el("span", "flex:none;width:10px;height:10px;border-radius:3px;background:" + color + ";");
  const pctOf = (n, max, full) => (n > 0 && max > 0 ? Math.max(1, Math.round((n / max) * full)) : 0) + "%";
  const couplesText = (n) => fmt(n) + (n === 1 ? " couple" : " couples");
  function add(parent, ...kids) {
    for (const k of kids) if (k) parent.appendChild(k);
    return parent;
  }
  // A two- or three-way switch; the one that is on is dark.
  function segOf(options, current, prefix, pick) {
    const seg = el("div", "display:flex;border:1px solid " + FS_TEAL + ";border-radius:4px;overflow:hidden;");
    for (const [id, label] of options) {
      const on = current === id;
      const btn = el("button", "font:inherit;font-size:13px;min-height:32px;padding:0 12px;border:0;cursor:pointer;background:" + (on ? FS_TEAL : "#ffffff") + ";color:" + (on ? "#ffffff" : FS_TEAL) + ";", label, { type: "button", "aria-pressed": String(on), [ATTR]: prefix + id });
      btn.addEventListener("click", () => {
        pick(id);
        sync();
      });
      seg.appendChild(btn);
    }
    return seg;
  }
  // The calendar years of the list, newest first, each with whether it is still running or
  // began after 1 January (the list's first year usually did).
  function yearsOf(sum) {
    const years = periods(sum, "year");
    const r = sum.range;
    const lateStart = !!r && (r.from.m > 0 || r.from.d > 1);
    return years.map((g, i) => ({ g, running: i === 0 && !!r && r.to.y === sum.today.y, lateStart: i === years.length - 1 && lateStart }));
  }
  function tilesOf(sum, ys) {
    const grid = el("div", "display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;", null, { [ATTR]: "tiles" });
    const tile = (label, value, sub) => {
      const t = el("div", CARD + "padding:14px 18px;", null, { [ATTR]: "tile" });
      return add(t, el("div", "font-size:13px;color:" + MUTED + ";", label), el("div", "font-size:34px;font-weight:700;line-height:1.15;" + NUM, value), el("div", "font-size:13px;color:" + MUTED + ";", sub));
    };
    const s = sum.sexes;
    add(grid, tile("Whole list", fmt(sum.total), "ordinances completed"));
    add(grid, tile("People helped", fmt(sum.people), fmt(s.women) + " women and " + fmt(s.men) + " men" + (s.unknown ? ", " + fmt(s.unknown) + " not stated" : "")));
    const cur = ys[0];
    const prev = ys[1];
    if (cur) {
      const more = prev && !prev.lateStart ? cur.g.total - prev.g.total : 0;
      add(grid, tile(cur.running ? cur.g.label + " so far" : cur.g.label + (cur.lateStart ? " (" + cur.g.note + ")" : ""), fmt(cur.g.total), more > 0 ? fmt(more) + " more than all of " + prev.g.label : "ordinances completed"));
    }
    if (prev) add(grid, tile(prev.lateStart ? prev.g.label + " (" + prev.g.note + ")" : prev.g.label + ", the full year", fmt(prev.g.total), "ordinances completed"));
    return grid;
  }
  // The newest year by ordinance, the year before beside each.
  function byTypeOf(ys) {
    const cur = ys[0];
    const prev = ys[1];
    const sec = el("div", "display:flex;flex-direction:column;gap:10px;", null, { [ATTR]: "bytype" });
    const grid = el("div", "display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;");
    TYPES.forEach((ty, i) => {
      const c = el("div", CARD + "padding:12px 14px;display:flex;flex-direction:column;gap:5px;", null, { [ATTR]: "type" });
      const name = add(el("div", "display:flex;align-items:center;gap:8px;font-size:13px;color:" + MUTED + ";"), dot(COLORS[i]), el("span", "", ty.name));
      add(c, name, el("div", "font-size:28px;font-weight:700;line-height:1.05;" + NUM, fmt(cur.g.byType[i])), prev ? el("div", SMALL, prev.g.label + ": " + fmt(prev.g.byType[i])) : null);
      grid.appendChild(c);
    });
    return add(sec, heading(cur.g.label + " by Ordinance"), grid);
  }
  // A round step for about three grid lines.
  function niceStep(max) {
    const rawStep = Math.max(1, max / 3);
    const pow = Math.pow(10, Math.floor(Math.log10(rawStep)));
    return [1, 2, 5, 10].map((k) => k * pow).find((x) => x >= rawStep);
  }
  // One month's bar from the bottom up: by ordinance, or men, women, couples (and no sex stated).
  function segsOf(m, mode) {
    const parts = mode === "sex"
      ? [["Men", GENDER.men, m.men], ["Women", GENDER.women, m.women], ["Couples", GENDER.couples, m.couples], ["Not stated", GENDER.unstated, m.sexUnknown]]
      : TYPES.map((ty, i) => [ty.name, COLORS[i], m.byType[i]]);
    return parts.filter((x) => x[2] > 0);
  }
  function monthsOf(sum) {
    const card = el("div", CARD + "padding:18px 20px;display:flex;flex-direction:column;gap:12px;", null, { [ATTR]: "months" });
    const head = el("div", "display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 24px;");
    add(head, add(el("div", "display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;"), heading("Month by Month"), segOf([["type", "By Ordinance"], ["sex", "By Gender"]], state.mode, "mode-", (id) => (state.mode = id))));
    const keys = state.mode === "sex"
      ? [["Men", GENDER.men], ["Women", GENDER.women], ["Couples (sealing to spouse)", GENDER.couples]].concat(sum.all.sexUnknown ? [["Not stated", GENDER.unstated]] : [])
      : TYPES.map((ty, i) => [ty.name, COLORS[i]]);
    const legend = el("div", "display:flex;flex-wrap:wrap;gap:6px 14px;" + SMALL, null, { [ATTR]: "legend" });
    for (const [name, color] of keys) add(legend, add(el("span", "display:flex;align-items:center;gap:6px;"), dot(color), el("span", "", name)));
    add(card, add(head, legend));

    const max = Math.max(1, ...sum.months.map((m) => m.total));
    const step = niceStep(max);
    const top = Math.ceil(max / step) * step;
    const scale = PLOT_H / top;
    const inner = el("div", "min-width:" + Math.max(420, sum.months.length * 26 + 40) + "px;");
    const plot = el("div", "position:relative;height:" + (PLOT_H + 20) + "px;margin-left:36px;border-bottom:1px solid #c2c2c2;");
    for (let v = step; v <= top; v += step) {
      const line = el("div", "position:absolute;left:0;right:0;bottom:" + Math.round(v * scale) + "px;border-top:1px solid " + LINE + ";", null, { [ATTR]: "grid" });
      plot.appendChild(add(line, el("span", "position:absolute;left:-36px;top:-8px;width:28px;text-align:right;font-size:11px;color:" + MUTED + ";" + NUM, fmt(v))));
    }
    const cols = el("div", "position:absolute;top:0;right:0;bottom:0;left:0;display:flex;align-items:flex-end;");
    const letters = el("div", "display:flex;margin-left:36px;padding-top:6px;");
    for (const m of sum.months) {
      const hpx = Math.round(m.total * scale);
      const col = el("div", "flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;", null, { [ATTR]: "month" });
      const bar = el("div", "width:60%;max-width:28px;height:" + hpx + "px;display:flex;flex-direction:column-reverse;gap:" + (hpx < 60 ? 0 : 2) + "px;");
      const segs = segsOf(m, state.mode);
      segs.forEach(([name, color, n], i) => bar.appendChild(el("span", "flex:" + n + " 1 0;background:" + color + ";" + (i === segs.length - 1 ? "border-radius:4px 4px 0 0;" : ""), null, { [ATTR]: "seg", title: MON[m.m] + " " + m.y + " · " + name + ": " + fmt(n) + " of " + fmt(m.total) })));
      cols.appendChild(add(col, el("span", "font-size:11px;color:" + MUTED + ";" + NUM, m.total ? fmt(m.total) : ""), bar));
      letters.appendChild(el("span", "flex:1 1 0;min-width:0;text-align:center;" + SMALL, MON[m.m].charAt(0), { title: MONTHS[m.m] + " " + m.y }));
    }
    const yrs = el("div", "display:flex;margin-left:36px;padding-top:4px;font-size:12px;font-weight:600;", null, { [ATTR]: "years" });
    const perYear = new Map();
    for (const m of sum.months) perYear.set(m.y, (perYear.get(m.y) || 0) + 1);
    let firstYear = true;
    for (const [y, n] of perYear) {
      yrs.appendChild(el("span", "flex:" + n + " 1 0;min-width:0;text-align:center;" + (firstYear ? "" : "border-left:1px solid #c2c2c2;"), n >= 3 ? String(y) : "'" + String(y).slice(2)));
      firstYear = false;
    }
    add(card, add(el("div", "overflow-x:auto;"), add(inner, add(plot, cols), letters, yrs)));
    const r = sum.range;
    const begins = "the list begins on " + fmtDay(r.from);
    const latest = "the latest ordinance is from " + fmtDay(r.to);
    const note = sum.partial.first && sum.partial.last ? "The first and last months are partial: " + begins + " and " + latest + "."
      : sum.partial.first ? "The first month is partial: " + begins + "."
      : sum.partial.last ? "The last month is still running: " + latest + "." : "";
    return add(card, note ? el("div", SMALL, note, { [ATTR]: "months-note" }) : null);
  }
  // "By gender" (Kevin's name for it): the three totals, then one row per ordinance, women to
  // the left and men to the right — Sealing to Spouse on top (a couple: one bar on both sides,
  // one label), Baptism at the bottom, the order of the stacked month bars from the top down.
  function genderOf(sum) {
    const a = sum.all;
    const card = el("div", CARD + "padding:18px 20px;display:flex;flex-wrap:wrap;gap:20px 32px;align-items:center;", null, { [ATTR]: "gender" });
    const nums = el("div", "display:flex;flex-wrap:wrap;gap:8px 28px;");
    for (const [n, color, label] of [[a.women, GENDER.women, "for women"], [a.men, GENDER.men, "for men"], [a.couples, GENDER.couples, "for couples"]]) {
      const cap = add(el("div", "font-size:13px;color:" + MUTED + ";display:flex;align-items:center;gap:6px;"), dot(color), el("span", "", label));
      nums.appendChild(add(el("div", "", null, { [ATTR]: "sextotal" }), el("div", "font-size:28px;font-weight:700;line-height:1.1;" + NUM, fmt(n)), cap));
    }
    const left = el("div", "flex:1 1 300px;min-width:0;display:flex;flex-direction:column;gap:10px;");
    add(left, add(el("div"), heading("By Gender"), el("div", SMALL + "margin-top:2px;", "Ordinances completed, whole list")), nums);
    add(left, el("div", SMALL, "A sealing to spouse is for a couple, so it is counted apart from women and men." + (a.sexUnknown ? " " + fmt(a.sexUnknown) + " with no sex stated " + (a.sexUnknown === 1 ? "is" : "are") + " in neither." : "")));
    const right = el("div", "flex:999 1 480px;min-width:0;display:flex;flex-direction:column;gap:9px;");
    add(right, add(el("div", "display:flex;font-size:12px;font-weight:600;color:" + MUTED + ";"), el("span", "flex:1 1 0;text-align:right;", "Women"), el("span", "flex:none;width:160px;"), el("span", "flex:1 1 0;", "Men")));
    const max = Math.max(1, a.couples, ...a.womenBy.slice(0, SS), ...a.menBy.slice(0, SS));
    for (let i = TYPES.length - 1; i >= 0; i--) {
      const couple = i === SS;
      const w = couple ? a.couples : a.womenBy[i];
      const m = couple ? a.couples : a.menBy[i];
      const tip = couple ? TYPES[i].name + ": " + couplesText(a.couples) + ", one woman and one man each" : TYPES[i].name + ": " + fmt(w) + " for women, " + fmt(m) + " for men";
      const row = el("div", "display:flex;align-items:center;font-size:13px;", null, { [ATTR]: "sexrow", title: tip });
      const l = el("div", "flex:1 1 0;min-width:0;display:flex;justify-content:flex-end;align-items:center;gap:8px;");
      add(l, couple ? null : el("strong", "font-weight:700;" + NUM, fmt(w)), el("span", "flex:none;height:14px;width:" + pctOf(w, max, 70) + ";background:" + (couple ? GENDER.couples : GENDER.women) + ";border-radius:4px 0 0 4px;"));
      const rgt = el("div", "flex:1 1 0;min-width:0;display:flex;align-items:center;gap:8px;");
      add(rgt, el("span", "flex:none;height:14px;width:" + pctOf(m, max, 70) + ";background:" + (couple ? GENDER.couples : GENDER.men) + ";border-radius:0 4px 4px 0;"), el("strong", "font-weight:700;white-space:nowrap;" + NUM, couple ? couplesText(a.couples) : fmt(m)));
      right.appendChild(add(row, l, el("div", "flex:none;width:160px;text-align:center;", TYPES[i].name), rgt));
    }
    return add(card, left, right);
  }
  // A ranked list as thin bars, the largest full width.
  // `fold` (from foldOf): the smaller entries are one closing line, "6 other temples ▸", that opens
  // the whole list in place (Kevin, 2026-12-22: "Is it possible to help resolve the full list of
  // temples … Could this be a drop down list of temples or something similar?"); "Show fewer"
  // folds it again. `tail`: entries that always close the list; `note`: a small line under it.
  const LINK = "font:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;text-align:left;color:" + FS_TEAL + ";";
  function listCard(title, sub, items, attr, opt) {
    const o = opt || {};
    const fold = o.fold && o.fold.rest.length ? o.fold : null;
    const open = !!(fold && state.more[attr]);
    const card = el("div", CARD + "flex:1 1 260px;min-width:0;padding:18px 20px;display:flex;flex-direction:column;gap:12px;", null, { [ATTR]: attr });
    add(card, add(el("div"), heading(title), el("div", SMALL + "margin-top:2px;", sub)));
    const flip = (on) => () => {
      state.more[attr] = on;
      sync();
    };
    const shown = items.concat(open ? fold.rest : []);
    const folded = fold && !open ? [{ name: fold.label, n: fold.rest.reduce((t, x) => t + x.n, 0), more: true }] : [];
    const all = shown.concat(folded, o.tail || []);
    const max = Math.max(1, ...all.map((x) => x.n));
    for (const it of all) {
      let name = el("span", "min-width:0;", it.name);
      if (it.more) {
        name = el("button", LINK + "min-width:0;", it.name + " ▸", { type: "button", "aria-expanded": "false", title: "Show all of them", [ATTR]: attr + "-more" });
        name.addEventListener("click", flip(true));
      }
      const line = add(el("div", "display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:13px;"), name, el("strong", "font-weight:700;" + NUM, fmt(it.n)));
      card.appendChild(add(el("div", "display:flex;flex-direction:column;gap:5px;", null, { [ATTR]: "item" }), line, el("div", "height:8px;width:" + pctOf(it.n, max, 100) + ";background:" + NEUTRAL + ";border-radius:0 4px 4px 0;")));
    }
    if (open) {
      const less = el("button", LINK + "font-size:13px;align-self:flex-start;", "Show fewer ▴", { type: "button", "aria-expanded": "true", [ATTR]: attr + "-less" });
      less.addEventListener("click", flip(false));
      card.appendChild(less);
    }
    if (o.note) card.appendChild(el("div", SMALL, o.note, { [ATTR]: attr + "-note" }));
    return card;
  }
  // The first few of a ranked list; the rest is kept apart for the closing line (one extra entry
  // is simply shown).
  function foldOf(list, keep, label) {
    if (list.length <= keep + 1) return { top: list, rest: [], label: "" };
    return { top: list.slice(0, keep), rest: list.slice(keep), label: label(list.length - keep) };
  }
  function chartsOf(sum) {
    const box = el("div", "display:flex;flex-direction:column;gap:14px;", null, { [ATTR]: "charts" });
    const ys = yearsOf(sum);
    add(box, tilesOf(sum, ys), ys.length ? byTypeOf(ys) : null, sum.months.length ? monthsOf(sum) : null, genderOf(sum));
    // Countries: the named ones fold like the temples ("6 other countries ▸"); a place that names
    // no country we know, or no place at all, is the one closing line that cannot be opened.
    const named = foldOf(sum.countries.filter((x) => !LAST[x.name]), 6, (k) => k + " other countries");
    const other = (sum.countries.find((x) => x.name === "Other") || { n: 0 }).n;
    const none = (sum.countries.find((x) => x.name === "Not stated") || { n: 0 }).n;
    const unnamed = other + none ? [{ name: !other ? "Not stated" : !none ? "Other places" : "Other or not stated", n: other + none }] : [];
    const temples = foldOf(sum.temples, 6, (k) => k + " other temples");
    const trio = el("div", "display:flex;flex-wrap:wrap;gap:12px;align-items:stretch;");
    add(trio, listCard("By Temple", "Ordinances, " + fmt(sum.temples.length) + (sum.temples.length === 1 ? " temple" : " temples"), temples.top, "temples", { fold: temples }));
    add(trio, listCard("Where They Lived", "People, by the country of the event FamilySearch lists", named.top, "countries", { fold: named, tail: unnamed }));
    // Centuries read in time order, not by size ("Before 1700" first, "Not stated" last).
    const when = (x) => (x.name === "Not stated" ? 9999 : parseInt(x.name, 10) || 0);
    const est = sum.estimated || 0;
    const estNote = est ? fmt(est) + (est === 1 ? " is" : " are") + " estimated from a marriage or other event date." : "";
    add(trio, listCard("When They Were Born", "People, by century", sum.centuries.slice().sort((x, y) => when(x) - when(y)), "centuries", { note: estNote }));
    return add(box, trio);
  }

  // The closing sentence about what FamilySearch's list no longer holds ("2 years or 3,000
  // ordinances, whichever comes first"). The summary sees only the count and the oldest date,
  // which tell three cases apart (Kevin, 2026-12-22: "I want to make sure that this phrase
  // makes sense for each possible case a user may be in"):
  //   - the list reaches back about two years (LIST_MONTHS or more — the line is not exact: his
  //     own list began two years and seven weeks back) → his wording, v1.0.50;
  //   - younger than that but at the 3,000 limit → the limit is named, since the list ends far
  //     sooner than the user expects;
  //   - a recent list under the limit → NOTHING: nothing was dropped, and "this is everything"
  //     cannot be said either (old work, a pause, then recent work looks the same).
  const LIST_CAP = 3000;
  const LIST_MONTHS = 23;
  function droppedNote(sum, counts) {
    const r = sum && sum.range;
    if (!r) return "";
    const t = sum.today || r.to;
    const months = (t.y - r.from.y) * 12 + (t.m - r.from.m) - (t.d < r.from.d ? 1 : 0);
    const total = Math.max(sum.total || 0, (counts && counts.ordinances) || 0);
    const sentence = "Ordinances completed prior to " + r.from.d + " " + MON[r.from.m] + " " + r.from.y + " have been dropped from this list.";
    if (months >= LIST_MONTHS) return sentence;
    if (total >= LIST_CAP) return "This list is at FamilySearch's limit of " + fmt(LIST_CAP) + " ordinances. " + sentence;
    return "";
  }

  function build() {
    const busy = !!(state.press && !state.press.done);
    const got = have();
    const shown = got && state.open;
    const charts = shown && state.view !== "table";
    const p = el("section", "box-sizing:border-box;margin:12px 0 16px;padding:16px 20px;background:" + (charts ? "#f7f7f7" : "#ffffff") + ";border:1px solid " + LINE + ";border-radius:" + RADIUS + ";font-family:system-ui,-apple-system,\"Segoe UI\",sans-serif;color:" + INK + ";display:flex;flex-direction:column;gap:14px;scroll-margin-top:96px;", null, { [ATTR]: "panel" });
    const top = el("div", "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;");
    const left = el("div", "flex:1 1 320px;min-width:0;");
    add(left, el("div", "font-size:17px;font-weight:700;", "Completed Summary", { [ATTR]: "title" }), el("div", "font-size:13px;color:" + MUTED + ";margin-top:2px;", headline(), { [ATTR]: "headline" }));
    const buttons = el("div", "display:flex;flex-wrap:wrap;gap:8px;align-items:center;");
    if (busy) buttons.appendChild(el("span", "font-size:13px;color:" + MUTED + ";", loadingText(), { [ATTR]: "loading" }));
    else {
      if (shown) {
        const view = el("button", btnLook(false), charts ? "View as table" : "View as charts", { type: "button", [ATTR]: "view" });
        view.addEventListener("click", () => {
          state.view = charts ? "table" : "charts";
          sync();
        });
        buttons.appendChild(view);
      }
      const load = el("button", btnLook(!got), whole() ? "Refresh" : "Load summary", { type: "button", [ATTR]: "load", title: "Presses FamilySearch's own Download List button, which loads the whole list. No CSV file is saved." });
      load.addEventListener("click", () => pressLoad(true));
      buttons.appendChild(load);
      if (got) {
        const tog = el("button", btnLook(!state.open), state.open ? "Hide" : "Show", { type: "button", [ATTR]: "toggle" }); // hidden: Show is the one filled button
        tog.addEventListener("click", () => {
          state.open = !state.open;
          sync();
        });
        buttons.appendChild(tog);
      }
    }
    add(p, add(top, left, buttons));
    if (state.message) p.appendChild(el("div", "font-size:13px;color:#a3262a;", state.message, { [ATTR]: "message" }));
    if (!got && !busy) p.appendChild(el("div", SMALL, "Load summary presses FamilySearch's own Download List button to load the whole list. No CSV file is saved; for the file, press Download List yourself.", { [ATTR]: "hint" }));
    if (!shown) return p;

    const sum = summary();
    const c = state.counts;
    if (c && c.ordinances != null && sum.total < c.ordinances) {
      p.appendChild(el("div", "font-size:13px;color:#8a5a00;", "Only " + fmt(sum.total) + " of FamilySearch's " + fmt(c.ordinances) + " ordinances are loaded — the figures below are incomplete. Press Load summary for all of them.", { [ATTR]: "partial" }));
    }
    const notes = [];
    if (charts) {
      p.appendChild(chartsOf(sum));
    } else {
      // "Copy the findings" is a bug-report aid (what the page sent, how long it took, what was
      // counted — no names, no IDs): shown only while Console diagnostics is on (v1.0.49, Kevin:
      // "show it only when Console diagnostics is on").
      let copy = null;
      if (diag()) {
        copy = el("button", btnLook(false), "Copy the findings", { type: "button", [ATTR]: "copy" });
        copy.addEventListener("click", copyFindings);
      }
      add(p, add(el("div", "display:flex;flex-wrap:wrap;align-items:center;gap:8px;"), segOf([["year", "By Year"], ["quarter", "By Quarter"], ["month", "By Month"]], state.period, "period-", (id) => (state.period = id)), copy), tableOf(sum));
      if (sum.all.sexUnknown) notes.push(fmt(sum.all.sexUnknown) + " with no sex stated " + (sum.all.sexUnknown === 1 ? "is" : "are") + " in neither Women nor Men.");
    }
    if (sum.dates.none) notes.push(fmt(sum.dates.none) + " with a date that could not be read " + (sum.dates.none === 1 ? "is" : "are") + " in the " + (charts ? "totals, not in the years or months." : "All row only."));
    const dropped = droppedNote(sum, c);
    if (dropped) notes.push(dropped);
    if (notes.length) p.appendChild(el("div", SMALL, notes.join(" "), { [ATTR]: "notes" }));
    return p;
  }

  function removeAll() {
    for (const n of all(`[${ATTR}="panel"]`)) n.remove();
    state.sig = "";
    state.anchor = null;
  }
  // Put the panel on the page, or bring it up to date (rebuilt only when something it shows changed).
  function sync() {
    const anchor = findAnchor();
    if (!anchor) {
      if (state.sig !== "none") {
        state.sig = "none";
        log("the Completed page's heading and Download List button were not found — no panel");
      }
      return;
    }
    checkPress();
    const p = state.press;
    fsFont();
    const sig = [state.font || "", diag(), state.rows.length, state.responses, state.counts ? state.counts.ordinances + "/" + state.counts.persons : "", state.open, state.view, state.mode, Object.keys(state.more).filter((k) => state.more[k]).join(","), state.period, state.message, state.kept ? state.kept.at : 0, p ? [p.done, p.timedOut, p.at].join(":") : "", state.pending].join("|");
    const existing = all(`[${ATTR}="panel"]`);
    const placed = existing.length === 1 && (anchor.where === "afterend" ? anchor.node.nextElementSibling === existing[0] : existing[0].nextElementSibling === anchor.node);
    if (placed && sig === state.sig) return;
    for (const n of existing) n.remove();
    const panel = build();
    anchor.node.insertAdjacentElement(anchor.where, panel);
    if (state.sig === "" || state.sig === "none") log(`panel placed (${anchor.via})`);
    state.sig = sig;
  }

  // ---- the findings (to paste; no names, no person IDs) -------------------------------------
  function findingsText() {
    const sum = summary();
    const p = state.press;
    const c = state.counts;
    const L = [];
    const ver = FSSE.version ? FSSE.version() : "?";
    L.push(`Search Enhancer v${ver} — Completed summary, findings`);
    L.push(`FamilySearch's counts: ${c ? `${c.ordinances} ordinances, ${c.persons} people` : "not heard"}`);
    L.push(`rows kept: ${state.rows.length}; counted: ${sum.total} ordinances, ${sum.people} people`);
    L.push(p ? `load: ${p.timedOut ? "TIMED OUT after" : "took"} ${(p.ms / 1000).toFixed(1)} s from the press to the last response; ${state.responses - p.responses0} response(s)` : "load: Load summary was not pressed (rows heard from the page's own requests)");
    if (state.kept && !loadedAll()) L.push(`shown from the figures kept for this tab, loaded ${Math.round((nowMs() - state.kept.at) / 60000)} min ago (FamilySearch's totals unchanged); the rows themselves are not in memory`);
    if (p) L.push(`FamilySearch's CSV file: ${p.csvHeld ? "held back (not saved)" : "NOT held back — it was saved, or FamilySearch saves it another way now"}`);
    L.push(`range: ${sum.range ? fmtDay(sum.range.from) + " to " + fmtDay(sum.range.to) : "none"}`);
    L.push(`dates: read from the shown text ${sum.dates.text}, from performedDate ${sum.dates.raw}, not read ${sum.dates.none}; text and performedDate disagree on ${sum.dates.differ}${sum.dates.differSample ? " (e.g. " + sum.dates.differSample + ")" : ""}`);
    L.push(`ordinance types as sent: ${sum.raw.types.map((x) => `${x.name} ×${x.n}`).join(", ") || "none"}${sum.raw.unknownTypes ? ` — ${sum.raw.unknownTypes} NOT recognised` : ""}`);
    L.push(`sex as sent: ${sum.raw.sexes.map((x) => `${x.name} ×${x.n}`).join(", ") || "none"}; rows without a person ID: ${sum.raw.noPid}`);
    L.push(`people: ${sum.sexes.women} women, ${sum.sexes.men} men, ${sum.sexes.unknown} not stated`);
    L.push("");
    L.push(["Year", ...TYPES.map((t) => t.short), "Total", "Women", "Men", "Couples"].join("\t"));
    for (const g of periods(sum, "year").reverse()) L.push([g.label + (g.note ? ` (${g.note})` : ""), ...g.byType, g.total, g.women, g.men, g.couples].join("\t"));
    L.push(["All", ...sum.all.byType, sum.all.total, sum.all.women, sum.all.men, sum.all.couples].join("\t"));
    L.push("women / men by ordinance: " + TYPES.slice(0, SS).map((t, i) => `${t.short} ${sum.all.womenBy[i]}/${sum.all.menBy[i]}`).join(", ") + `; SS ${sum.all.couples} couples; no sex stated ${sum.all.sexUnknown}`);
    L.push("");
    L.push("by month: " + sum.months.map((m) => `${MON[m.m]} ${m.y} ${m.total}`).join(", "));
    L.push("by temple: " + sum.temples.map((x) => `${x.name} ${x.n}`).join(", "));
    L.push("people by country: " + sum.countries.map((x) => `${x.name} ${x.n}`).join(", "));
    if (sum.unplaced.length) L.push("places not recognised (their last part): " + sum.unplaced.slice(0, 25).map((x) => `${x.name} ×${x.n}`).join(", "));
    L.push("people by birth century: " + sum.centuries.map((x) => `${x.name} ${x.n}`).join(", ") + `; estimated from a marriage or other event date: ${sum.estimated || 0}`);
    L.push("");
    L.push("requests of the page that were heard:");
    for (const s of state.seen) L.push("  " + s);
    L.push("first row as received (keys and types; no names): " + (state.shape || "none"));
    return L.join("\n");
  }
  function copyText(text, done) {
    const fallback = () => {
      try {
        const ta = el("textarea", "position:fixed;top:0;left:0;opacity:0;");
        ta.value = text;
        (document.body || document.documentElement).appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        done(!!ok);
      } catch (_) {
        done(false);
      }
    };
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => done(true), fallback);
        return;
      }
    } catch (_) {
      /* fall through */
    }
    fallback();
  }
  function copyFindings(e) {
    const text = findingsText();
    log("findings:\n" + text);
    const btn = e && e.target;
    copyText(text, (ok) => {
      if (btn) btn.textContent = ok ? "Copied ✓" : "Could not copy — see the console (F12)";
    });
  }

  // ---- the tick (content.js, every page tick) ---------------------------------------------
  function tick() {
    const s = settingsOf();
    if (s && s.loaded === false) return;
    const on = enabled();
    if (!on && !state.cleared) {
      state.cleared = true; // switched off: nothing of the summary stays in this tab's storage
      dropKept();
    }
    if (on) state.cleared = false;
    if (!on || !isCompletedPage()) {
      state.visit = false;
      state.auto = null;
      if (state.wasOn) {
        state.wasOn = false;
        removeAll();
      }
      return;
    }
    state.wasOn = true;
    if (!state.visit) {
      state.visit = true;
      if (state.autoLoad) arm();
    }
    ping();
    sync();
    autoStep();
  }

  if (typeof window !== "undefined" && window.addEventListener && typeof module === "undefined") {
    window.addEventListener("click", holdCsv, true);
    window.addEventListener("message", (e) => {
      // Same window AND same origin: the rows come from our page-world script, nowhere else.
      if (e.source !== window || e.origin !== location.origin) return;
      if (!e.data || e.data.source !== FROM_PAGE || e.data.type !== "FSSE_COMPLETED") return;
      receive(e.data);
      try {
        if (enabled() && isCompletedPage()) {
          sync();
          autoStep();
        }
      } catch (err) {
        console.warn("[FSSE] completed sync failed", err);
      }
      if (state.press && !state.press.done) pump();
    });
  }

  FSSE.completed = {
    ATTR, TYPES, DOWNLOAD_ID, QUIET_MS, LOAD_TIMEOUT_MS, typeIndex, sexOf, parseDateText, parseDateRaw, rowDate, countryOf, centuryOf,
    AUTO_WAIT_MS, KEPT_KEY, KEPT_TTL_MS, KEPT_WAIT_MS, keep, readKept, dropKept, keptVerdict, autoStep, CSV_GRACE_MS, holdCsv, COLORS, GENDER, KEPT_V, birthGuess, foldOf, listCard, summarize, periods, yearsOf, niceStep, heatOf, receive, checkPress, isCompletedPage, enabled, findDownload, findAnchor,
    headline, droppedNote, loadedAll, pressLoad, build, sync, removeAll, findingsText, copyFindings, tick, _state: state,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = FSSE.completed;
})();
