// reservations.js — "Reservations Summary" on Temple › My Reservations (v1.0.53; the plan Kevin
// approved on 2026-12-22, after the Completed Summary: "consider how we might create a similar
// dashboard screen for the My Reservations Temple menu selection"). His picks from the mockup:
// BOTH views of the main card (Ready Now and All Reserved), all four smaller figures (Family
// Name Cards, Reserved In, When They Were Born, Reservation Limit), and the Completed Summary's
// manners — on by default with its own settings switch, one line with the totals above the list,
// the charts only after Show.
//
// WHERE THE FIGURES COME FROM. My Reservations loads its whole list by itself when it opens (the
// ids, then the rows thirty at a time). dqs-listen.js keeps those rows in page memory and hands
// them over when asked (FSSE_RESERVATIONS — the capture the Extend aid already uses). So: no
// request of the extension's own, no button pressed, nothing to wait for, and nothing kept — the
// summary is worked out again on every visit and is gone with the tab. It holds counts only: no
// name, no person ID.
//
// "RESERVED" = what this user can unreserve and the temple does not hold (extend.js's rule).
// "READY NOW" = a reserved ordinance with nothing before it still open: in the order Baptism,
// Confirmation, Initiatory, Endowment every earlier one is Completed or not needed; a sealing is
// ready once all four are. Everything else reserved is "waiting". A status FamilySearch sends
// that is not known here counts as still open, and the findings name it.
//
// "Within N days" is the Extend aid's window (settings: "Offer an extension when a reservation
// expires within", 14 days), whether or not that aid is switched on.
//
// The look is panel.js, shared with completed.js. Node-testable: module.exports = FSSE.reservations.
(() => {
  const FSSE = (globalThis.FSSE = globalThis.FSSE || {});
  const need = (name, file) => FSSE[name] || (typeof require === "function" ? require(file) : null);
  const P = need("panel", "./panel.js");
  const X = need("extend", "./extend.js"); // parseDate (a timestamp is a UTC moment → the local day), daysBetween
  const { INK, MUTED, LINE, RADIUS, NEUTRAL, GENDER, CARD, SMALL, NUM, fmt, el, add, heading, dot, couplesText } = P;
  const FROM_PAGE = "fsse-dqs-page";
  const FROM_EXT = "fsse-dqs";
  const ATTR = "data-fsse-reservations";
  const PAGE_RE = /\/temple\/reservations\/?$/i;
  const DEFAULT_WINDOW_DAYS = 14;
  const SHORT_SPAN_DAYS = 200; // Reserved → Expires under this = a 120-day reservation (extend.js)
  const MAX_MONTHS = 36; // the expiry chart's columns; anything later is one closing count
  const ATTENTION = "#b3261e";
  const PLOT_H = 150;

  const TYPES = [
    { key: "baptism", short: "B", name: "Baptism" },
    { key: "confirmation", short: "C", name: "Confirmation" },
    { key: "initiatory", short: "I", name: "Initiatory" },
    { key: "endowment", short: "E", name: "Endowment" },
    { key: "sealingtoparents", short: "SP", name: "Sealing to Parents" },
    { key: "sealingtospouse", short: "SS", name: "Sealing to Spouse" },
  ];
  const SS = 5; // a sealing to spouse is for a couple: counted apart, never as women or men
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const log = (...a) => FSSE.log && FSSE.log("reservations:", ...a);
  const typeIndex = (t) => {
    const k = String(t || "").toLowerCase().replace(/[^a-z]/g, "");
    return TYPES.findIndex((x) => x.key === k);
  };
  const sexOf = (v) => (/^\s*f/i.test(v || "") ? "F" : /^\s*m/i.test(v || "") ? "M" : "");
  const plural = (n, one, many) => fmt(n) + " " + (n === 1 ? one : many);

  // ---- one row → its ordinances ------------------------------------------------------------
  const EXP_KEYS = ["comparableExpiryDate", "expiryDate", "comparableDateExpiry", "dateExpiry"];
  const RES_KEYS = ["comparableReservedDate", "reservedDate"];
  const firstDate = (obj, keys) => {
    for (const k of keys) {
      const d = obj ? X.parseDate(obj[k]) : null;
      if (d) return d;
    }
    return null;
  };
  const DONE_RE = /^completed$/i;
  const NOT_NEEDED_RE = /^not(applicable|available|needed|required)$/i;
  // "SharedInProgressNotPrinted" (Kevin's findings of 2026-12-22, two of them): in progress and
  // shared with the temple — one assigned to the temple (not counted), one not (counted).
  const IN_PROGRESS_RE = /inprogress/i;
  const SHARED_RE = /^shared/i;
  const KNOWN_RE = /^(completed|(shared)?inprogress(not)?printed|ready|reservedsharedready|not(applicable|available|needed|required)|calculating)$/i;
  const closed = (status) => DONE_RE.test(status) || NOT_NEEDED_RE.test(status);
  // The row's ordinances as { ti, status, mine, away, printed, held, expires, reserved, ready }.
  // "mine" = FamilySearch lets the user unreserve it and it is not assigned to the temple (the
  // Extend aid's rule). Kevin's findings of 2026-12-22 proved it: the rule gives exactly the
  // reservations and people FamilySearch's own list holds — once the two rows FamilySearch can
  // send for one relative are merged (dqs-listen.js mergeRows; one row held the user's own
  // sealing, the other a sealing shared with the temple: status SharedInProgressNotPrinted,
  // assignedToTemple true, no expiry — it belongs to the Shared with Temple list, not this one). v1.0.55–56 had widened the rule on wrong guesses; v1.0.58 took that back.
  // `away` = in progress but not the user's to do here (shared with the temple, or not to be
  // unreserved): never counted, described in the findings.
  function readyOf(row) {
    const ords = [];
    for (const o of (row && row.ords) || []) {
      const ti = o ? typeIndex(o.type) : -1;
      if (ti < 0) continue;
      const status = String(o.status || "").replace(/[^a-z]/gi, "");
      const free = o.canUnreserve === true;
      const going = IN_PROGRESS_RE.test(status);
      const temple = o.assignedToTemple === true;
      ords.push({
        ti,
        status,
        mine: free && !temple,
        free,
        temple,
        dates: Object.keys(o).filter((k) => /date|expir/i.test(k) && o[k]).map((k) => `${k}=${o[k]}`).join(", "),
        away: going && !(free && !temple),
        printed: o.printed === true,
        held: o.templeHeld === true || o.alternate === true,
        expires: firstDate(o, EXP_KEYS),
        reserved: firstDate(o, RES_KEYS),
      });
    }
    // An ordinance of the chain B, C, I, E that is neither completed nor "not needed" is open.
    const open = [0, 1, 2, 3].map((k) => ords.some((o) => o.ti === k && !closed(o.status)));
    for (const o of ords) {
      const before = o.ti <= 3 ? o.ti : 4; // a sealing waits for all four
      o.ready = o.mine && !open.slice(0, before).some(Boolean);
    }
    return ords;
  }
  // "1833–1907" → { year: 1833 }; no birth year but a death year → an estimate (60 years
  // earlier, as the Completed Summary does); neither → null.
  function bornOf(lifespan) {
    const s = String(lifespan || "");
    const b = /^\s*(\d{4})/.exec(s);
    if (b) return { year: +b[1], estimated: false };
    const d = /[–—-]\s*(\d{4})\s*$/.exec(s);
    return d ? { year: +d[1] - 60, estimated: true } : null;
  }

  // ---- the summary (pure) -------------------------------------------------------------------
  // rows: dqs-listen.js's slim rows; mine: the ids of the user's own list (null = not known, every
  // row counts); counts: { used, limit } or null. → every figure the panel shows; no name, no ID.
  function summarize(rows, counts, now, windowDays, mine) {
    const today = now instanceof Date ? now : new Date(now || Date.now());
    const win = windowDays > 0 ? windowDays : DEFAULT_WINDOW_DAYS;
    const own = Array.isArray(mine) ? new Set(mine) : mine instanceof Set ? mine : null;
    const by = TYPES.map(() => ({ reserved: 0, ready: 0, women: 0, men: 0, readyWomen: 0, readyMen: 0, printed: 0, expiring: 0 }));
    const people = { total: 0, women: 0, men: 0, unknown: 0, soon: 0, past: 0, noExpiry: 0 };
    const statuses = new Map();
    const unknown = new Map();
    const away = []; // in progress but not counted: what each looks like (no name, no ID)
    let shared = 0;
    const years = new Map();
    const centuries = new Map();
    const perMonth = new Map(); // y*12+m → { n, soon }
    let sexUnknown = 0;
    let held = 0;
    let estimated = 0;
    let last = null;
    for (const row of rows || []) {
      if (!row || !row.id || (own && !own.has(row.id))) continue;
      const ords = readyOf(row);
      for (const o of ords) {
        statuses.set(o.status || "(empty)", (statuses.get(o.status || "(empty)") || 0) + 1);
        if (!KNOWN_RE.test(o.status)) unknown.set(o.status || "(empty)", (unknown.get(o.status || "(empty)") || 0) + 1);
        if (o.away && away.length < 12) {
          const why = [o.temple ? "assigned to the temple" : "", o.free ? "" : "cannot be unreserved"].filter(Boolean).join(", ");
          away.push(`${TYPES[o.ti].short} ${o.status}: ${why}; its date fields: ${o.dates || "none"}; the row's ordinances: ${ords.map((x) => `${TYPES[x.ti].short} ${x.status || "(empty)"}`).join(", ")}`);
        }
      }
      const res = ords.filter((o) => o.mine);
      if (!res.length) continue;
      const sex = sexOf(row.sex);
      people.total++;
      if (sex === "F") people.women++;
      else if (sex === "M") people.men++;
      else people.unknown++;
      let first = null;
      for (const o of res) if (o.expires && (!first || o.expires < first)) first = o.expires;
      if (!first) first = firstDate(row, ["comparableDateExpiry", "dateExpiry"]);
      for (const o of res) {
        const b = by[o.ti];
        b.reserved++;
        if (o.ready) b.ready++;
        if (o.ti !== SS) {
          if (sex === "F") (b.women++, o.ready && b.readyWomen++);
          else if (sex === "M") (b.men++, o.ready && b.readyMen++);
          else sexUnknown++;
        }
        if (o.printed) b.printed++;
        if (SHARED_RE.test(o.status)) shared++;
        const exp = o.expires || first;
        if (exp && X.daysBetween(today, exp) <= win) b.expiring++;
        if (o.held || (o.reserved && o.expires && X.daysBetween(o.reserved, o.expires) < SHORT_SPAN_DAYS)) held++;
        const y = o.reserved ? String(o.reserved.getFullYear()) : "Not stated";
        years.set(y, (years.get(y) || 0) + 1);
      }
      if (!first) people.noExpiry++;
      else {
        const days = X.daysBetween(today, first);
        if (days <= win) people.soon++;
        if (days < 0) people.past++;
        else {
          const k = first.getFullYear() * 12 + first.getMonth();
          const m = perMonth.get(k) || { n: 0, soon: 0 };
          m.n++;
          if (days <= win) m.soon++;
          perMonth.set(k, m);
          if (last == null || k > last) last = k;
        }
      }
      const born = bornOf(row.lifespan);
      const cen = born ? P.centuryOfYear(born.year) : "";
      if (born && born.estimated && cen) estimated++;
      centuries.set(cen || "Not stated", (centuries.get(cen || "Not stated") || 0) + 1);
    }
    const sum = (key, upto) => by.slice(0, upto).reduce((t, b) => t + b[key], 0);
    const reserved = sum("reserved", 6);
    const ready = sum("ready", 6);
    // One column per month from this one to the last expiry; beyond MAX_MONTHS → `later`.
    const months = [];
    let later = 0;
    if (last != null) {
      const k0 = today.getFullYear() * 12 + today.getMonth();
      for (let k = k0; k <= last; k++) {
        const m = perMonth.get(k) || { n: 0, soon: 0 };
        if (k - k0 < MAX_MONTHS) months.push({ y: Math.floor(k / 12), m: k % 12, n: m.n, soon: m.soon });
        else later += m.n;
      }
    }
    const list = (map, order) => Array.from(map, ([name, n]) => ({ name, n })).sort(order);
    const last2 = (x) => (x.name === "Not stated" ? 1 : 0);
    const when = (x) => parseInt(x.name, 10) || 0;
    return {
      reserved, ready, waiting: reserved - ready,
      by,
      all: { women: sum("women", SS), men: sum("men", SS), couples: by[SS].reserved },
      now: { women: sum("readyWomen", SS), men: sum("readyMen", SS), couples: by[SS].ready },
      sexUnknown,
      people,
      window: win,
      months, later,
      printed: sum("printed", 6),
      held,
      years: list(years, (a, b) => last2(a) - last2(b) || when(b) - when(a)), // newest first
      centuries: list(centuries, (a, b) => last2(a) - last2(b) || when(a) - when(b)), // in time order
      estimated,
      limit: counts && counts.used != null && counts.limit > 0 ? { used: counts.used, limit: counts.limit } : null,
      statuses: list(statuses, (a, b) => b.n - a.n || (a.name < b.name ? -1 : 1)),
      unknown: list(unknown, (a, b) => b.n - a.n),
      away,
      shared,
    };
  }

  // ---- state --------------------------------------------------------------------------------
  const state = {
    rows: [], mine: null, counts: null, shape: "", seen: [], stamp: 0,
    pinged: false, wasOn: false, open: false,
    view: "charts", // "charts" | "table"
    mode: "ready", // the main card: "ready" (Ready Now) | "all" (All Reserved)
    clock: null, // tests: () => Date
    font: "", sum: null, sumKey: "", sig: "", anchor: null,
  };
  const settingsOf = () => FSSE.settings || null;
  function enabled() {
    const s = settingsOf();
    if (!s) return true; // no settings store (the tests): on, like every other module
    return s.loaded !== false && s.get("temple.reservations") === true;
  }
  const diag = () => {
    const s = settingsOf();
    return FSSE.DEBUG === true || !!(s && typeof s.get === "function" && s.get("debug") === true);
  };
  function windowDays() {
    const s = settingsOf();
    const n = s && typeof s.get === "function" ? parseInt(s.get("temple.extendDays"), 10) : NaN;
    return n > 0 ? n : DEFAULT_WINDOW_DAYS;
  }
  const isReservationsPage = () => typeof location !== "undefined" && PAGE_RE.test(location.pathname || "");
  function receive(d) {
    if (Array.isArray(d.rows)) state.rows = d.rows;
    if (Array.isArray(d.mine)) state.mine = d.mine;
    if (d.counts && typeof d.counts === "object") state.counts = d.counts;
    state.shape = d.shape || state.shape;
    if (Array.isArray(d.seen)) state.seen = d.seen;
    if (Array.isArray(d.twins)) state.twins = d.twins;
    state.stamp++;
  }
  function ping() {
    if (state.pinged || typeof window === "undefined" || !window.postMessage) return;
    state.pinged = true;
    try {
      window.postMessage({ source: FROM_EXT, type: "FSSE_RESERVATIONS_REQUEST" }, location.origin);
    } catch (_) {
      /* ignore */
    }
  }
  function summary() {
    const t = state.clock ? state.clock() : new Date();
    const key = [state.stamp, t.getFullYear(), t.getMonth(), t.getDate(), windowDays()].join("|");
    if (!state.sum || state.sumKey !== key) {
      state.sum = summarize(state.rows, state.counts, t, windowDays(), state.mine);
      state.sumKey = key;
    }
    return state.sum;
  }

  // ---- DOM helpers --------------------------------------------------------------------------
  const all = (sel, root) => {
    try {
      return Array.from((root || document).querySelectorAll(sel));
    } catch (_) {
      return [];
    }
  };
  const textOf = (n) => String((n && n.textContent) || "").replace(/\s+/g, " ").trim();
  const ours = (n) => {
    for (let x = n; x; x = x.parentElement) if (x.hasAttribute && (x.hasAttribute(ATTR) || x.hasAttribute("data-fsse-extend"))) return true;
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
  // One of FamilySearch's own buttons above the list (by its marker, else by what it says).
  const FS_BUTTONS = ["unreserve-button", "print-menu-top-button", "share-button-top"];
  function findToolbarButton() {
    for (const id of FS_BUTTONS) {
      const hit = all(`[data-testid="${id}"]`).filter((n) => !ours(n));
      if (hit.length) return hit.find(shown) || hit[0];
    }
    return all("button").find((n) => !ours(n) && /^(unreserve|print)$/i.test(textOf(n)) && shown(n)) || null;
  }
  // Where the panel goes: under the heading "My Reservations (61)" and above the list, across the
  // page's full width. The heading shares a row with FamilySearch's "Filter By Name and ID" box
  // (v1.0.53 as first built put the panel right after the heading, INSIDE that row: it was only
  // as wide as its own content and pushed the filter box down beside it — Kevin's screenshots of
  // 2026-12-22). So the panel goes after the whole block that holds the heading: the child of the
  // nearest element that holds both the heading and FamilySearch's own buttons. While those
  // buttons are not there yet, right after the heading — a "weak" place that is looked for again
  // on the next tick. By text and marker, never by a CSS class.
  // v1.0.59: the heading may read "My Reservations" with NO count (Kevin's screenshot of
  // 2026-12-23, a list opened in helper mode: the count is only in the side panel). The rule of
  // 1.0.53–58 wanted the count, missed that heading and fell back to "before the wide block that
  // holds the buttons" — which put the panel INSIDE the list's card, over its column headings
  // and FamilySearch's Print / Share / Unreserve buttons. Now the heading counts with or without
  // the number, FamilySearch's "Filter By Name and ID" box (it shares the heading's row) is a
  // second landmark, and with neither there is NO panel: no placement rather than a guessed one.
  const HEADING_RE = /^my reservations(\s*\([\d,.\s]+\))?$/i;
  const FILTER_RE = /filter by name/i;
  const inMenu = (n) => {
    for (let x = n; x; x = x.parentElement) if (/^(nav|aside)$/i.test(x.tagName || "")) return true;
    return false;
  };
  function findAnchor() {
    const a = state.anchor;
    if (a && !a.weak && a.node && a.node.isConnected !== false && a.node.parentElement) return a;
    let found = null;
    const heads = all("h1, h2, h3").filter((n) => HEADING_RE.test(textOf(n)) && !ours(n) && shown(n));
    const head = heads.find((n) => !inMenu(n)) || null; // never the side menu's own entry
    const box = head ? null : all("input").find((n) => !ours(n) && FILTER_RE.test((n.getAttribute && (n.getAttribute("placeholder") || n.getAttribute("aria-label"))) || "") && shown(n)) || null;
    const mark = head || box;
    const btn = findToolbarButton();
    if (mark && btn) {
      const above = new Set();
      for (let x = btn; x; x = x.parentElement) above.add(x);
      let block = mark;
      while (block.parentElement && !above.has(block.parentElement)) block = block.parentElement;
      if (block.parentElement && !above.has(block)) {
        let via = "the filter box's row";
        if (head) via = block === head ? "the heading" : "the heading's row";
        found = { node: block, where: "afterend", via };
      }
    }
    if (!found && head) found = { node: head, where: "afterend", via: "the heading, for now", weak: true };
    state.anchor = found;
    return found;
  }
  function fsFont() {
    if (state.font) return state.font;
    const fam = P.fontOf(findToolbarButton());
    if (fam) state.font = fam;
    return fam || "inherit";
  }
  const btnLook = (filled) => P.btnLook(filled, fsFont());
  const segOf = (options, current, prefix, pick) => P.segOf(ATTR, options, current, prefix, (id) => {
    pick(id);
    sync();
  });

  // ---- the panel ------------------------------------------------------------------------------
  function headline(sum) {
    const p = sum.people;
    return `${plural(sum.reserved, "ordinance", "ordinances")} reserved for ${plural(p.total, "person", "people")} · ${fmt(sum.ready)} can be done now · ` +
      (p.soon ? `${plural(p.soon, "person expires", "people expire")} within ${sum.window} days` : `none expire within ${sum.window} days`);
  }
  function tile(label, value, sub, extra, color) {
    const t = el("div", CARD + "flex:1 1 200px;min-width:0;padding:14px 18px;display:flex;flex-direction:column;", null, { [ATTR]: "tile" });
    const big = el("div", "font-size:34px;font-weight:700;line-height:1.15;" + NUM + (color ? "color:" + color + ";" : ""), value);
    if (extra) big.appendChild(el("span", "font-size:15px;font-weight:400;color:" + MUTED + ";", " " + extra));
    return add(t, el("div", "font-size:13px;color:" + MUTED + ";", label), big, sub ? el("div", "font-size:13px;color:" + MUTED + ";", sub) : null);
  }
  function tilesOf(sum) {
    const p = sum.people;
    const box = el("div", "display:flex;flex-wrap:wrap;gap:12px;", null, { [ATTR]: "tiles" });
    const who = `${sum.reserved === 1 ? "ordinance" : "ordinances"} for ${plural(p.total, "person", "people")}`;
    add(box, tile("Reserved", fmt(sum.reserved), who));
    add(box, tile("Ready Now", fmt(sum.ready), sum.waiting ? `${fmt(sum.waiting)} ${sum.waiting === 1 ? "waits" : "wait"} for an earlier ordinance` : "nothing waits for an earlier ordinance"));
    add(box, tile(`Expiring Within ${sum.window} Days`, fmt(p.soon), (p.soon === 1 ? "person" : "people") + (p.past ? `, ${fmt(p.past)} already past ${p.past === 1 ? "the" : "their"} date` : ""), "", p.soon ? ATTENTION : ""));
    if (sum.limit) {
      const t = tile("Reservation Limit", fmt(sum.limit.used), "", "of " + fmt(sum.limit.limit));
      const track = el("div", "margin-top:8px;height:8px;background:#e9ecef;border-radius:4px;overflow:hidden;", null, { title: `${fmt(sum.limit.used)} of FamilySearch's ${fmt(sum.limit.limit)} reservations are in use` });
      track.appendChild(el("div", "height:8px;width:" + Math.min(100, Math.round((sum.limit.used / sum.limit.limit) * 100)) + "%;background:" + NEUTRAL + ";"));
      box.appendChild(add(t, track));
    }
    return box;
  }
  // "Ready for the Temple": women to the left, men to the right, a row per ordinance — Sealing to
  // Spouse on top as couples, Baptism at the bottom (the order of the Completed Summary's card).
  function readyCard(sum) {
    const now = state.mode !== "all";
    const d = now ? sum.now : sum.all;
    const card = el("div", CARD + "padding:18px 20px;display:flex;flex-wrap:wrap;gap:20px 36px;align-items:center;", null, { [ATTR]: "ready" });
    const left = el("div", "flex:1 1 300px;min-width:0;display:flex;flex-direction:column;gap:10px;");
    add(left, add(el("div", "display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;"), heading("Ready for the Temple"), segOf([["ready", "Ready Now"], ["all", "All Reserved"]], now ? "ready" : "all", "mode-", (id) => (state.mode = id))));
    add(left, el("div", SMALL, now ? "Ordinances that can be done on the next visit" : "Every ordinance on your reservation list"));
    const nums = el("div", "display:flex;flex-wrap:wrap;gap:6px 26px;");
    for (const [n, label, color] of [[d.women, "for women", GENDER.women], [d.men, "for men", GENDER.men], [d.couples, "for couples", GENDER.couples]]) {
      nums.appendChild(add(el("div", "", null, { [ATTR]: "sextotal" }), el("div", "font-size:28px;font-weight:700;line-height:1.1;" + NUM, fmt(n)), add(el("div", "display:flex;align-items:center;gap:6px;" + SMALL), dot(color), el("span", "", label))));
    }
    add(left, nums, el("div", SMALL, "Ready now: the earliest ordinance a person still needs. A sealing is ready once the person's other ordinances are complete." + (sum.sexUnknown ? " " + fmt(sum.sexUnknown) + " with no sex stated " + (sum.sexUnknown === 1 ? "is" : "are") + " in neither Women nor Men." : "")));
    // One scale for both views, so the bars shrink — not stretch — when Ready Now is chosen.
    const scale = Math.max(1, sum.all.couples, ...sum.by.slice(0, SS).map((b) => Math.max(b.women, b.men)));
    const rows = [];
    for (let i = TYPES.length - 1; i >= 0; i--) {
      const b = sum.by[i];
      if (i === SS) {
        const n = now ? b.ready : b.reserved;
        rows.push({ name: TYPES[i].name, couples: n, scale, tip: TYPES[i].name + ": " + couplesText(n) + (now ? " ready now" : " reserved") });
      } else {
        const w = now ? b.readyWomen : b.women;
        const m = now ? b.readyMen : b.men;
        rows.push({ name: TYPES[i].name, women: w, men: m, scale, tip: TYPES[i].name + ": " + fmt(w) + " for women, " + fmt(m) + " for men" + (now ? ", ready now" : ", reserved") });
      }
    }
    return add(card, left, P.sexRows(ATTR, rows));
  }
  // "When Reservations Expire": a column per month, people by the month their earliest
  // reservation expires; those already past their date first. Inside the window: red.
  function expiryCard(sum) {
    const p = sum.people;
    const card = el("div", CARD + "padding:18px 20px;display:flex;flex-direction:column;gap:12px;", null, { [ATTR]: "expiry" });
    const legend = el("div", "display:flex;flex-wrap:wrap;gap:6px 16px;" + SMALL, null, { [ATTR]: "legend" });
    add(legend, add(el("span", "display:flex;align-items:center;gap:6px;"), dot(ATTENTION), el("span", "", `Past due or within ${sum.window} days`)), add(el("span", "display:flex;align-items:center;gap:6px;"), dot(NEUTRAL), el("span", "", "Later")));
    add(card, add(el("div", "display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:6px 24px;"), heading("When Reservations Expire"), legend));
    const cols = (p.past ? [{ past: true, n: p.past, soon: p.past }] : []).concat(sum.months);
    const max = Math.max(1, ...cols.map((c) => c.n));
    const px = (n) => (n > 0 ? Math.max(3, Math.round((n / max) * PLOT_H)) : 0);
    const inner = el("div", "min-width:" + Math.max(320, cols.length * 30) + "px;display:flex;flex-direction:column;gap:4px;");
    const plot = el("div", "display:flex;align-items:flex-end;gap:6px;height:" + (PLOT_H + 20) + "px;border-bottom:1px solid #c2c2c2;");
    const letters = el("div", "display:flex;gap:6px;");
    const yearsRow = el("div", "display:flex;gap:6px;font-size:12px;font-weight:600;", null, { [ATTR]: "years" });
    let run = null;
    for (const c of cols) {
      const label = c.past ? "Already past their date" : MON[c.m] + " " + c.y;
      const col = el("div", "flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;", null, { [ATTR]: "month", title: `${label}: ${plural(c.n, "person", "people")}` + (c.soon && !c.past ? `, ${fmt(c.soon)} within ${sum.window} days` : "") });
      const bar = el("div", "width:100%;max-width:26px;display:flex;flex-direction:column;border-radius:4px 4px 0 0;overflow:hidden;");
      // (top to bottom: later, then what lies inside the window)
      if (c.n - c.soon > 0) bar.appendChild(el("span", "height:" + px(c.n - c.soon) + "px;background:" + NEUTRAL + ";", null, { [ATTR]: "seg" }));
      if (c.soon > 0) bar.appendChild(el("span", "height:" + px(c.soon) + "px;background:" + ATTENTION + ";" + (c.n - c.soon > 0 ? "border-top:2px solid #ffffff;" : ""), null, { [ATTR]: "seg-soon" }));
      plot.appendChild(add(col, el("span", "font-size:11px;color:" + MUTED + ";" + NUM, c.n ? fmt(c.n) : ""), bar));
      letters.appendChild(el("span", "flex:1 1 0;min-width:0;text-align:center;font-size:11px;color:" + MUTED + ";", c.past ? "Past" : MON[c.m].charAt(0)));
      const y = c.past ? "" : String(c.y);
      if (run && run.y === y) run.n++;
      else {
        run = { y, n: 1 };
        run.node = el("span", "min-width:0;text-align:center;overflow:hidden;white-space:nowrap;" + (y && yearsRow.children.length ? "border-left:1px solid #c2c2c2;" : ""), y);
        yearsRow.appendChild(run.node);
      }
      run.node.style.flex = run.n + " 1 0";
    }
    add(card, add(el("div", "overflow-x:auto;"), add(inner, plot, letters, yearsRow)));
    const notes = ["People, by the month their earliest reservation expires."];
    if (sum.later) notes.push(plural(sum.later, "expires", "expire") + " after the last month shown.");
    if (p.noExpiry) notes.push(plural(p.noExpiry, "has", "have") + " no expiry date in FamilySearch's data.");
    if (sum.held) notes.push(plural(sum.held, "is a 120-day reservation", "are 120-day reservations") + " of ordinances the temple holds.");
    return add(card, el("div", SMALL, notes.join(" "), { [ATTR]: "expiry-note" }));
  }
  function chartsOf(sum) {
    const box = el("div", "display:flex;flex-direction:column;gap:14px;", null, { [ATTR]: "charts" });
    add(box, tilesOf(sum), readyCard(sum), sum.months.length || sum.people.past ? expiryCard(sum) : null);
    const trio = el("div", "display:flex;flex-wrap:wrap;gap:12px;align-items:stretch;");
    const cards = [{ name: "Not printed", n: sum.reserved - sum.printed }, { name: "Printed", n: sum.printed }].filter((x) => x.n > 0);
    add(trio, P.listCard(ATTR, "Family Name Cards", "Ordinances, by whether a card is printed", cards, "cards"));
    add(trio, P.listCard(ATTR, "Reserved In", "Ordinances, by the year they were reserved", sum.years, "years-reserved"));
    const est = sum.estimated;
    add(trio, P.listCard(ATTR, "When They Were Born", "People, by century", sum.centuries, "centuries", { note: est ? fmt(est) + (est === 1 ? " is" : " are") + " estimated from the year of death." : "" }));
    return add(box, trio);
  }
  function tableOf(sum) {
    const wrap = el("div", "overflow-x:auto;");
    const t = el("table", `width:100%;min-width:760px;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums;color:${INK};`);
    const th = (text, css) => el("th", `padding:6px 10px 10px;font-size:12px;font-weight:600;color:${MUTED};vertical-align:bottom;text-align:right;${css || ""}`, text, { scope: "col" });
    const head = el("tr");
    add(head, th("Ordinance", "text-align:left;"));
    for (const h of ["Reserved", "Ready Now", "Waiting", "Women", "Men", "Couples", "Printed", `Expiring in ${sum.window} Days`]) head.appendChild(th(h));
    add(t, add(el("thead"), head));
    const td = (n, css) => el("td", `padding:9px 10px;text-align:right;border-top:1px solid ${LINE};${css || ""}`, n == null ? "" : n ? fmt(n) : "–");
    const tbody = el("tbody");
    TYPES.forEach((ty, i) => {
      const b = sum.by[i];
      const couple = i === SS;
      const tr = el("tr");
      add(tr, el("th", `padding:9px 10px;text-align:left;font-weight:400;white-space:nowrap;border-top:1px solid ${LINE};`, ty.name, { scope: "row" }), td(b.reserved, "font-weight:700;"), td(b.ready), td(b.reserved - b.ready), td(couple ? null : b.women), td(couple ? null : b.men), td(couple ? b.reserved : null), td(b.printed), td(b.expiring));
      tbody.appendChild(tr);
    });
    const edge = "border-top:1px solid #c2c2c2;font-weight:700;";
    const expiring = sum.by.reduce((x, b) => x + b.expiring, 0);
    const foot = add(el("tr"), el("th", `padding:9px 10px;text-align:left;${edge}`, "All", { scope: "row" }), td(sum.reserved, edge), td(sum.ready, edge), td(sum.waiting, edge), td(sum.all.women, edge), td(sum.all.men, edge), td(sum.all.couples, edge), td(sum.printed, edge), td(expiring, edge));
    add(t, tbody, add(el("tfoot"), foot));
    wrap.appendChild(t);
    return wrap;
  }

  function build(sum) {
    const charts = state.open && state.view !== "table";
    const p = el("section", "box-sizing:border-box;align-self:stretch;margin:12px 0 16px;padding:16px 20px;background:" + (charts ? "#f7f7f7" : "#ffffff") + ";border:1px solid " + LINE + ";border-radius:" + RADIUS + ";font-family:" + P.PANEL_FONT + ";color:" + INK + ";display:flex;flex-direction:column;gap:14px;scroll-margin-top:96px;", null, { [ATTR]: "panel" });
    const left = el("div", "flex:1 1 320px;min-width:0;");
    add(left, el("div", "font-size:17px;font-weight:700;", "Reservations Summary", { [ATTR]: "title" }), el("div", "font-size:13px;color:" + MUTED + ";margin-top:2px;", headline(sum), { [ATTR]: "headline" }));
    const buttons = el("div", "display:flex;flex-wrap:wrap;gap:8px;align-items:center;");
    if (state.open) {
      const view = el("button", btnLook(false), charts ? "View as table" : "View as charts", { type: "button", [ATTR]: "view" });
      view.addEventListener("click", () => {
        state.view = charts ? "table" : "charts";
        sync();
      });
      buttons.appendChild(view);
    }
    const tog = el("button", btnLook(!state.open), state.open ? "Hide" : "Show", { type: "button", [ATTR]: "toggle" }); // hidden: Show is the one filled button
    tog.addEventListener("click", () => {
      state.open = !state.open;
      sync();
    });
    buttons.appendChild(tog);
    add(p, add(el("div", "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;"), left, buttons));
    if (!state.open) return p;
    if (charts) p.appendChild(chartsOf(sum));
    else {
      // "Copy the findings" is a bug-report aid: only while Console diagnostics is on.
      let copy = null;
      if (diag()) {
        copy = el("button", btnLook(false), "Copy the findings", { type: "button", [ATTR]: "copy" });
        copy.addEventListener("click", copyFindings);
      }
      add(p, copy ? add(el("div", "display:flex;"), copy) : null, tableOf(sum));
      p.appendChild(el("div", SMALL, "Ready now: the earliest ordinance a person still needs. Waiting: reserved, but an earlier ordinance comes first.", { [ATTR]: "notes" }));
    }
    return p;
  }
  function removeAll() {
    for (const n of all(`[${ATTR}="panel"]`)) n.remove();
    state.sig = "";
    state.anchor = null;
  }
  // Put the panel on the page, or bring it up to date (rebuilt only when something it shows changed).
  function sync() {
    const sum = summary();
    if (!sum.people.total) {
      if (state.sig) removeAll(); // nothing reserved (or the rows are not in yet): no panel
      return;
    }
    const anchor = findAnchor();
    if (!anchor) {
      if (state.sig !== "none") {
        state.sig = "none";
        log("the My Reservations heading (or FamilySearch's filter box) was not found — no panel");
      }
      return;
    }
    fsFont();
    const sig = [state.font || "", diag(), state.sumKey, state.open, state.view, state.mode].join("|");
    const existing = all(`[${ATTR}="panel"]`);
    const placed = existing.length === 1 && (anchor.where === "afterend" ? anchor.node.nextElementSibling === existing[0] : existing[0].nextElementSibling === anchor.node);
    if (placed && sig === state.sig) return;
    for (const n of existing) n.remove();
    anchor.node.insertAdjacentElement(anchor.where, build(sum));
    if (state.sig === "" || state.sig === "none") log(`panel placed (${anchor.via}): ${headline(sum)}`);
    state.sig = sig;
  }

  // ---- the findings (to paste; no names, no person IDs) ---------------------------------------
  function findingsText() {
    const sum = summary();
    const p = sum.people;
    const c = state.counts;
    const L = [];
    L.push(`Search Enhancer v${FSSE.version ? FSSE.version() : "?"} — Reservations summary, findings`);
    L.push(`rows heard: ${state.rows.length}; on your own list: ${state.mine ? state.mine.length : "not heard"}; FamilySearch's counts: ${c ? `${c.used} in use, limit ${c.limit == null ? "not found" : c.limit}` : "not heard"}`);
    L.push(`counted: ${sum.reserved} ordinances reserved for ${p.total} people (${p.women} women, ${p.men} men, ${p.unknown} not stated); ready now ${sum.ready}, waiting ${sum.waiting}`);
    L.push(`expiring within ${sum.window} days: ${p.soon} people, ${p.past} past their date; no expiry date: ${p.noExpiry}; 120-day reservations: ${sum.held}`);
    L.push("");
    L.push(["Ordinance", "Reserved", "Ready", "Women", "Men", "Ready women", "Ready men", "Printed", "Expiring"].join("\t"));
    TYPES.forEach((t, i) => {
      const b = sum.by[i];
      L.push([t.short, b.reserved, b.ready, b.women, b.men, b.readyWomen, b.readyMen, b.printed, b.expiring].join("\t"));
    });
    L.push("");
    L.push("statuses as sent (every ordinance of the rows): " + (sum.statuses.map((x) => `${x.name} ×${x.n}`).join(", ") || "none"));
    L.push("statuses NOT known here (counted as still open): " + (sum.unknown.map((x) => `${x.name} ×${x.n}`).join(", ") || "none"));
    const named = (l) => l.map((x) => `${x.name} ×${x.n}`).join(", ") || "none";
    L.push("counted as reserved with a status that begins Shared: " + sum.shared);
    L.push("in progress but NOT counted (shared with the temple, or not to be unreserved): " + (sum.away.length || "none"));
    for (const t of sum.away) L.push("  " + t);
    const twins = state.twins || [];
    L.push(`people with two rows in one response (merged into one): ${twins.length || "none"}`);
    for (const t of twins) L.push("  " + t);
    L.push("by month of expiry: " + (sum.months.map((m) => `${MON[m.m]} ${m.y} ${m.n}`).join(", ") || "none") + (sum.later ? `; later ${sum.later}` : ""));
    L.push("reserved in: " + sum.years.map((x) => `${x.name} ${x.n}`).join(", "));
    L.push("people by birth century: " + sum.centuries.map((x) => `${x.name} ${x.n}`).join(", ") + `; estimated from the year of death: ${sum.estimated}`);
    L.push("");
    L.push("requests of the page that were heard:");
    for (const s of state.seen) L.push("  " + s);
    L.push("first row as received (keys and types): " + (state.shape || "none"));
    return L.join("\n");
  }
  function copyFindings(e) {
    const text = findingsText();
    log("findings:\n" + text);
    const btn = e && e.target;
    const done = (ok) => {
      if (btn) btn.textContent = ok ? "Copied ✓" : "Could not copy — see the console (F12)";
    };
    try {
      navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
    } catch (_) {
      done(false);
    }
  }

  function tick() {
    const s = settingsOf();
    if (s && s.loaded === false) return;
    if (!enabled() || !isReservationsPage()) {
      if (state.wasOn) {
        state.wasOn = false;
        removeAll();
      }
      return;
    }
    state.wasOn = true;
    ping();
    sync();
  }

  if (typeof window !== "undefined" && window.addEventListener && typeof module === "undefined") {
    window.addEventListener("message", (e) => {
      // Same window AND same origin: the rows come from our page-world script, nowhere else.
      if (e.source !== window || e.origin !== location.origin) return;
      if (!e.data || e.data.source !== FROM_PAGE || e.data.type !== "FSSE_RESERVATIONS") return;
      receive(e.data);
      try {
        if (enabled() && isReservationsPage()) sync();
      } catch (err) {
        console.warn("[FSSE] reservations sync failed", err);
      }
    });
  }

  FSSE.reservations = {
    ATTR, TYPES, ATTENTION, MAX_MONTHS, readyOf, bornOf, summarize, receive, summary, headline, build, sync, tick, removeAll, findAnchor, findingsText, enabled, windowDays, isReservationsPage, _state: state,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = FSSE.reservations;
})();
