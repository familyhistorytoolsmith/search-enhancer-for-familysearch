// dqs-listen.js — page-world listener for FamilySearch's Quality Score payload (v0.2.90) and,
// since v1.0.2, for the user's FamilySearch Labs preference.
//
// The person page shows the Data Quality Score only as a word (Low / Medium / High). The
// NUMBER behind it — personScores.overallDisplayScore, 0–1 — travels in the JSON the page
// itself fetches to draw the badge:
//   GET /service/tree/tree-data/quality/person/<PID>/scores?treeId=PRIVATE
// (Kevin verified 2026-09-21, with every other extension unloaded, that the page makes this
// request on its own at load.) This script runs in the PAGE's world (manifest: world "MAIN",
// document_start — an isolated content script cannot see the page's responses), wraps fetch
// and XMLHttpRequest, and when the page's own request for that URL completes, reads a CLONE
// of the response and hands the scores to the isolated content script (src/dqs.js) via
// window.postMessage. It makes NO request of its own — the sharing posture: the extension
// causes no requests beyond the searches the user clicks — and never touches the page's
// request or response (the clone is read on the side; every hook is try/catch-guarded so a
// failure here can never break FamilySearch's own call).
//
// The bulky parts of the payload (conclusionScores, sourceClusters — per-fact and per-source
// breakdowns the tooltip does not use) are dropped before posting. The last payloads are kept
// per PID so the isolated script, which loads later (document_idle), can ask for what it
// missed: it posts {source:"fsse-dqs", type:"FSSE_DQS_REQUEST", pid} and gets the cached
// payload(s) back as ordinary FSSE_DQS messages.
//
// v1.0.2 — the same wrapper also watches the page's OWN reads and writes of the user
// preference "fslabs.labs" (the list of FamilySearch Labs experiments the user has turned on —
// see src/labs.js), made by FamilySearch's pages at load through
//   GET /service/cmn/user-preferences/users/<cisId>/preferences?name=fslabs.labs&name=…
//   GET|PUT /service/cmn/user-preferences/users/<cisId>/preferences/fslabs.labs
// The array of experiment ids (from the response, or — for a PUT whose response carries no
// body — from the request body) is posted as {type:"FSSE_LABS", labs:[…]}; the last one is kept
// for the FSSE_LABS_REQUEST ping. Still no request of ours.
//
// v1.0.8 — and the page's OWN reads of the temple reservation list (Temple › My Reservations),
// for src/extend.js (the "extend reservation" aid; nothing is posted while its switch is off):
//   GET /service/tree/tree-data/reservations/list/<user>?sharedWithTemple=false   (the ids)
//   GET /service/tree/tree-data/reservations/person/<pid,pid,…>?…                 (.rows, 30 ids a call)
// (paths and field names read off FamilySearch's public temple bundle, 2026-11-26 — the shape is
// unverified until a live page is seen, so the reading below is tolerant and a compact SHAPE
// description of the first row rides along for the console.) The rows are slimmed and kept in
// page memory only; NOTHING is posted until the isolated script asks (FSSE_RESERVATIONS_REQUEST —
// it asks only while the user's switch is on). Still no request of ours.
//
// v1.0.41 — and the page's OWN reads of the Temple › Completed list, for src/completed.js (the
// "Completed summary"; nothing is posted while its switch is off):
//   GET /service/tree/tree-data/completed-ordinances?size=50&page=N[&groupByPrincipalPersonId=true]
//   GET /service/tree/tree-data/reservations/list/<user>/counts   (completedOrdinances, …Persons)
// The page asks for 50 at a time; FamilySearch's own "Download List" button asks for the whole
// list (size=300, every page at once — read off its public temple bundle, 2026-12-22). Each row is
// slimmed to what the summary counts — ordinance, date, temple, the person's ID and sex, the
// qualifying event — and NO NAME is kept. Rows of the grouped view (one row per person) are left
// out. Page memory only; still no request of ours.
//
// v1.1.1 — and the page's OWN request for the relationship between the signed-in user and the
// person on the page, for src/relation.js (the text beside "View Relationship"; nothing is posted
// while its switch is off):
//   GET /service/tree/tree-data/user-relationship/v2/person/<PID>?showPortraits=true&enforceTemplePolicyEx=true
// FamilySearch's page sends it only when its relationship viewer opens (read off its public
// scripts, 2026-12-25): 200 carries `relationshipDescription`, 204 means no relationship was
// found, anything else is an error. Kept per PID in page memory: the description, the target's
// relationship code and (v1.1.9–14, Kevin's ask) the SURNAMES of the common ancestor couple, worked
// out by lineOf() below from the surnames of the common ancestor, the partner shown with him and
// the common ancestor's child on each line — nothing else: no given names, no person IDs, no portraits, no generations.
// Still no request of ours.
//
// No FSSE namespace here (page world). Exported for tests via module.exports when run in
// node: install(win) wires a fake window.
(() => {
  const SCORES_RE = /\/service\/tree\/tree-data\/quality\/person\/([A-Z0-9]{4}-[A-Z0-9]{2,4})\/scores(?:[/?#]|$)/i;
  const PREFS_RE = /\/service\/cmn\/user-preferences\/users\/[^/?#]+\/preferences(?:\/([^/?#]+))?(?:\?([^#]*))?/i;
  const LABS_PREF = "fslabs.labs";
  const FROM_PAGE = "fsse-dqs-page"; // messages we post
  const FROM_EXT = "fsse-dqs"; // messages the isolated script posts
  const MAX_CACHE = 30;
  // "reservations/person/…" — never "reservations/popup/person/…" (the Request dialog's own read).
  const RES_ROWS_RE = /\/service\/tree\/tree-data\/reservations\/person\/[^/?#]+(?:[?#]|$)/i;
  // "reservations/list/<user>" with an optional query — never ".../list/<user>/counts".
  const RES_LIST_RE = /\/service\/tree\/tree-data\/reservations\/list\/[^/?#]+(?:\?([^#]*))?(?:#|$)/i;
  // v1.0.9 — Kevin's first live run heard the list (58 ids) but not one row, so the row request is
  // not what the bundle suggested. Every reservations request of the page is now noted (its
  // method, its address with ids masked, the shape of what came back) for the findings, and the
  // rows are looked for wherever the response keeps them. The Request dialog's own reads stay out.
  const RES_ANY_RE = /\/service\/tree\/tree-data\/reservations\//i;
  const RES_POPUP_RE = /\/reservations\/popup\//i;
  const MAX_TRACE = 15;
  // The six ordinances as a row may name them → the name the aid uses. (The Ordinances tab's own
  // response says "sealingsTo…" — seen in Kevin's findings of 2026-11-26, cut off after
  // "sealingsToP"; both spellings are read.)
  const ORD_ALIAS = {
    baptism: "baptism", confirmation: "confirmation", initiatory: "initiatory", endowment: "endowment",
    sealingToParents: "sealingToParents", sealingsToParents: "sealingToParents",
    sealingToSpouse: "sealingToSpouse", sealingsToSpouse: "sealingToSpouse", sealingToSpouses: "sealingToSpouse", sealingsToSpouses: "sealingToSpouse",
  };
  const ORD_KEYS = Object.keys(ORD_ALIAS);
  // v1.0.11 — why FamilySearch would not let an ordinance be requested: its reasons as short
  // texts, and the flags (true, or named like a problem) found in the people it involves. Kevin's
  // first real run unreserved a Sealing to Parents that FamilySearch then refused to hand back
  // ("Please resolve the possible duplicates…" — the mother's); whether the page's data says so
  // BEFORE the unreserve is what these fields are kept to find out.
  const short = (v, n) => String(v).replace(/\s+/g, " ").trim().slice(0, n);
  function reasonsOf(v) {
    if (!Array.isArray(v)) return [];
    return v.slice(0, 6).map((x) => {
      if (x == null) return "null";
      if (typeof x !== "object") return short(x, 80);
      const parts = Object.keys(x).filter((k) => prim(x[k]) && x[k] != null && x[k] !== "").map((k) => k + "=" + short(x[k], 60));
      return short(parts.join(","), 160);
    });
  }
  const PROBLEM_KEY_RE = /dup|permission|problem|qualif|valid|merge|restrict|living/i;
  function relFlags(v) {
    const out = [];
    const walk = (x, path, depth) => {
      if (!x || typeof x !== "object" || depth > 4 || out.length >= 10) return;
      const keys = Array.isArray(x) ? x.map((_, i) => i).slice(0, 4) : Object.keys(x);
      for (const k of keys) {
        const y = x[k];
        const p = path ? path + "." + k : String(k);
        if (/visible/i.test(String(k))) continue; // "parent1VisibleToAll" says nothing about a request
        if (y && typeof y === "object") walk(y, p, depth + 1);
        else if ((y === true || (PROBLEM_KEY_RE.test(String(k)) && y != null && y !== "" && y !== false)) && typeof y !== "string") out.push(p + "=" + y);
        else if (PROBLEM_KEY_RE.test(String(k)) && typeof y === "string" && y) out.push(p + "=" + short(y, 30));
        if (out.length >= 10) return;
      }
    };
    walk(v, "", 0);
    return out.join(", ");
  }
  const MAX_RES = 400; // FamilySearch caps a reservation list at 300
  const DATE_KEY_RE = /date|expir/i;
  const prim = (v) => v == null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";

  // One ordinance of a row → what the aid needs: its state flags and every date-like primitive
  // (the exact date field names are not verified, so they are carried by pattern).
  function slimOrd(type, o) {
    if (!o || typeof o !== "object") return null;
    const out = {
      type,
      status: typeof o.status === "string" ? o.status : "",
      canUnreserve: o.canUnreserve === true,
      canReserve: o.canReserve === true,
      printed: o.printed === true,
      assignedToTemple: o.assignedToTemple === true,
    };
    for (const k of Object.keys(o)) if (DATE_KEY_RE.test(k) && prim(o[k]) && o[k] != null) out[k] = o[k];
    // v1.0.13 — an ordinance whose first reservation went to the temple and which the user then
    // reserved (Kevin's console paste of 2026-11-26: primaryReservationAssignedToTemple true, the
    // ordinance's own dates those of 2023, and alternateReservationDetails {reservedDate
    // "26 November 2026", expiryDate "26 March 2027"} — 120 days). The user's reservation is the
    // alternate one: its dates are the ones that count.
    if (o.primaryReservationAssignedToTemple === true) out.templeHeld = true;
    const alt = o.alternateReservationDetails;
    if (alt && typeof alt === "object") {
      out.alternate = true;
      for (const k of Object.keys(alt)) if (DATE_KEY_RE.test(k) && prim(alt[k]) && alt[k] != null && alt[k] !== "") out[k] = alt[k];
    }
    if (typeof o.statusText === "string") out.statusText = short(o.statusText, 40);
    const reasons = reasonsOf(o.whyNotQualifyingReasons);
    if (reasons.length) out.reasons = reasons;
    // (never the name of whoever holds a reservation: "Endowment printed. Reserved by <a patron>.")
    if (typeof o.hoverText === "string" && o.hoverText) out.hover = short(o.hoverText.replace(/\b(Reserved|Shared|Requested|Printed) by [^.]*/gi, "$1 by <someone>"), 200);
    const rel = relFlags(o.relationships);
    if (rel) out.rel = rel;
    // v1.0.12 — Kevin's console paste of 2026-11-26 showed the fields: every ordinance carries
    // relationships.parent1HasPossibleDuplicates / parent2… / spouse… . Who has possible
    // duplicates, by FamilySearch's own data: a list ([] = it says nobody), absent = it does not say.
    const rs = o.relationships;
    if (rs && typeof rs === "object") {
      const keys = { parent1: rs.parent1HasPossibleDuplicates, parent2: rs.parent2HasPossibleDuplicates, spouse: rs.spouseHasPossibleDuplicates };
      if (Object.keys(keys).some((k) => typeof keys[k] === "boolean")) out.dups = Object.keys(keys).filter((k) => keys[k] === true);
    }
    return out;
  }
  // A reservation row → { id, name, lifespan, <row dates>, ords: [...] }. The six ordinances are
  // looked for on the row itself and under `ordinances`; a value may be one object or a list
  // (a person can have several sealings).
  function slimRow(r) {
    if (!r || typeof r !== "object") return null;
    const p = r.person && typeof r.person === "object" ? r.person : {};
    const str = (...c) => c.find((x) => typeof x === "string" && x) || "";
    const id = str(r.id, r.personId, r.pid, p.id, p.personId);
    if (!id) return null;
    const out = { id: id.toUpperCase(), name: str(r.name, r.fullName, p.name, p.fullName), lifespan: str(r.lifespan, p.lifespan), ords: [] };
    // v1.0.53 — the Reservations Summary counts women and men (the row's "gender": MALE / FEMALE).
    const sex = str(r.gender, r.sex, p.gender, p.sex);
    if (sex) out.sex = short(sex, 12);
    for (const k of Object.keys(r)) if (DATE_KEY_RE.test(k) && prim(r[k]) && r[k] != null) out[k] = r[k];
    // The row's own dates are empty for an alternate reservation (see slimOrd); its details hold them.
    const ralt = r.alternateReservationDetails;
    if (ralt && typeof ralt === "object") for (const k of Object.keys(ralt)) if (DATE_KEY_RE.test(k) && prim(ralt[k]) && ralt[k] != null && ralt[k] !== "") out[k] = ralt[k];
    // What FamilySearch says about the person as a whole (v1.0.11): null = it does not say.
    out.dup = typeof r.hasPossibleDuplicates === "boolean" ? r.hasPossibleDuplicates : null;
    out.permission = typeof r.requiresPermission === "boolean" ? r.requiresPermission : null;
    if (typeof r.rollupStatus === "string") out.rollup = short(r.rollupStatus, 40);
    const holders = [r, r.ordinances && typeof r.ordinances === "object" ? r.ordinances : null];
    for (const h of holders) {
      if (!h) continue;
      if (Array.isArray(h)) {
        for (const o of h) {
          const s = o && typeof o.type === "string" ? slimOrd(o.type, o) : null;
          if (s) out.ords.push(s);
        }
        continue;
      }
      for (const key of ORD_KEYS) {
        const v = h[key];
        for (const o of Array.isArray(v) ? v : [v]) {
          const s = slimOrd(ORD_ALIAS[key], o);
          if (s) out.ords.push(s);
        }
      }
    }
    return out;
  }
  // v1.0.57 — one person, two rows in ONE response (Kevin's findings of 2026-12-22: 30 ids asked
  // for, 31 rows returned). Seen at 1.0.57: one row held the relative's own sealing to parents
  // (every other ordinance completed), the other a sealing to spouse
  // he had shared with the temple (assigned to the temple, no expiry, every other ordinance "not
  // applicable"). Until then the later row replaced the earlier one, so a reservation and its
  // person went missing. The two are merged: of each ordinance the more telling version is kept
  // (in progress over completed / requestable over "not applicable"; then the one with an expiry
  // date, an alternate reservation, the one that can be unreserved), never both, so nothing is
  // counted twice; the row's own fields come from the row that tells more.
  const NOT_NEEDED_ST_RE = /^not(applicable|available|needed|required)$/i;
  function ordRank(o) {
    const st = String((o && o.status) || "").replace(/[^a-z]/gi, "");
    const base = /inprogress/i.test(st) ? 2 : !st || NOT_NEEDED_ST_RE.test(st) ? 0 : 1;
    const expiry = Object.keys(o || {}).some((k) => /expir/i.test(k) && o[k]);
    return base * 10 + (expiry ? 4 : 0) + (o.alternate ? 2 : 0) + (o.canUnreserve ? 1 : 0);
  }
  function mergeRows(a, b) {
    const total = (l) => l.reduce((t, o) => t + ordRank(o), 0);
    const [lo, hi] = total(a.ords) > total(b.ords) ? [b, a] : [a, b]; // a tie: the later row leads
    const out = Object.assign({}, lo, hi);
    for (const k of Object.keys(lo)) if (out[k] === "" || out[k] == null) out[k] = lo[k];
    out.ords = [];
    const types = [];
    for (const o of a.ords.concat(b.ords)) if (!types.includes(o.type)) types.push(o.type);
    for (const t of types) {
      const x = a.ords.filter((o) => o.type === t);
      const y = b.ords.filter((o) => o.type === t);
      if (x.length === y.length) x.forEach((o, i) => out.ords.push(ordRank(y[i]) >= ordRank(o) ? y[i] : o));
      else out.ords.push(...(total(y) > total(x) || (total(y) === total(x) && y.length >= x.length) ? y : x));
    }
    return out;
  }
  // A row for the findings: what is still open, with its flags and dates — no name, no ID.
  function sketchRow(s) {
    const dates = (o) => Object.keys(o).filter((k) => DATE_KEY_RE.test(k) && o[k]).map((k) => k + "=" + short(String(o[k]), 24)).join(", ");
    const open = s.ords.filter((o) => !/^completed$/i.test(o.status) && !NOT_NEEDED_ST_RE.test(String(o.status || "").replace(/[^a-z]/gi, "")));
    const ords = open.map((o) => `${o.type} ${o.status || "(empty)"}${o.canUnreserve ? ", can be unreserved" : ""}${o.assignedToTemple ? ", assigned to the temple" : ""}${o.templeHeld ? ", first reservation the temple's" : ""}${o.alternate ? ", alternate reservation" : ""} [${dates(o) || "no dates"}]`);
    return `${ords.join("; ") || "nothing open"} — row [${dates(s) || "no dates"}]`;
  }
  // The reservation rows of a response: a list whose entries carry ordinances — under `rows`, as
  // the response itself, under any other key, one level further down, or as the values of a map.
  function rowsOf(json) {
    const isRow = (o) => !!o && typeof o === "object" && !Array.isArray(o) && (ORD_KEYS.some((k) => k in o) || (!!o.ordinances && typeof o.ordinances === "object"));
    const rowList = (a) => (Array.isArray(a) && a.some(isRow) ? a : null);
    if (!json || typeof json !== "object") return null;
    if (rowList(json)) return json;
    if (rowList(json.rows)) return json.rows;
    for (const k of Object.keys(json)) {
      const v = json[k];
      if (rowList(v)) return v;
      if (!v || typeof v !== "object" || Array.isArray(v)) continue;
      for (const kk of Object.keys(v)) if (rowList(v[kk])) return v[kk];
      if (rowList(Object.values(v))) return Object.values(v);
    }
    return rowList(Object.values(json));
  }
  // A request address for the findings: the path and query with person ids and the user id masked.
  function maskUrl(url) {
    let s = String(url || "");
    const i = s.indexOf("/service/");
    if (i > 0) s = s.slice(i);
    // The user id first (it holds an id-shaped part); person ids are upper-case — "tree-data" is not one.
    return s
      .replace(/cis\.user\.[\w-]+/gi, "<user>")
      .replace(/\b[A-Z0-9]{4}-[A-Z0-9]{2,4}\b(?:(?:,|%2C)[A-Z0-9]{4}-[A-Z0-9]{2,4}\b)*/g, (m) => `<${m.split(/,|%2C/i).length} id>`)
      .slice(0, 220);
  }
  // Every primaryPersonId in a list response, wherever it sits (the nesting is not verified).
  function listIds(json) {
    const ids = [];
    const seen = new Set();
    const walk = (v, depth) => {
      if (!v || typeof v !== "object" || depth > 8) return;
      if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
      for (const k of Object.keys(v)) {
        const x = v[k];
        if (k === "primaryPersonId" && typeof x === "string") {
          const id = x.toUpperCase();
          if (!seen.has(id)) (seen.add(id), ids.push(id));
        } else walk(x, depth + 1);
      }
    };
    walk(json, 0);
    return ids;
  }
  const sharedList = (query) => /(?:^|&)sharedWithTemple=true(?:&|$)/i.test(query || "");
  // A compact description of one raw row for the console: every key with its type, a sample only
  // for date / status / flag fields (never a name).
  function shapeOf(row, max, levels, safe) {
    const SAFE = safe || /date|expir|status|^can|printed|assigned|^type$|reason|dup|permission|problem|qualif|hover/i;
    const deep = levels || 2;
    const desc = (v, k, depth) => {
      if (v === null) return "null";
      if (Array.isArray(v)) return "[" + v.length + (v.length && depth < deep ? ": " + desc(v[0], k, depth + 1) : "") + "]";
      if (typeof v === "object") {
        if (depth >= deep) return "{…}";
        return "{" + Object.keys(v).slice(0, 30).map((kk) => kk + ":" + desc(v[kk], kk, depth + 1)).join(", ") + "}";
      }
      return SAFE.test(k) ? typeof v + "=" + String(v).slice(0, 40) : typeof v;
    };
    try {
      return desc(row, "", 0).slice(0, max || 3000);
    } catch (_) {
      return "";
    }
  }

  // ---- the relationship to the signed-in user (v1.1.1) ----
  const REL_RE = /\/service\/tree\/tree-data\/user-relationship\/v2\/person\/([^/?#]+)(?:[?#]|$)/i;
  // The only values a shape description may show: the description and the relationship codes.
  // ("relationshipToPreviousDescription" can name a person, so it shows as a type only.)
  const REL_SAFE = /^relationshipDescription$|^relationshipToPrevious$|kinship/i;
  // What a finished relationship request says, as FamilySearch's own viewer reads it: 200 with a
  // body = found, 204 = no relationship, anything else = an error.
  // ---- v1.1.9 — the surname of the common ancestor (Kevin, 2026-12-29) ----
  // The answer lists the path as FamilySearch's viewer draws it (read off its public script,
  // chunk 50835, 2026-12-29): `generations` = one row with `apex` (the common ancestor) and rows
  // with `ascendingSide` (the signed-in user's side) and / or `descendingSide` (the person's
  // side), top row first. A side = { person, coParent, sourceCoParent, destCoParent, indexInPath,
  // coParentIsPathPerson, coParentIsTargetPerson }; a person has `gender` ("MALE" / "FEMALE"),
  // `relationshipToPrevious` (ME, FATHER, MOTHER, SON, DAUGHTER, …) and
  // `nameConclusion.details { fullText, nameForms: [{ givenPart, familyPart, … }] }`.
  // The apex `coParent` is the apex person's PREFERRED spouse, not necessarily a parent of either
  // line (seen live); `sourceCoParent` / `destCoParent` are drawn by the viewer but were never
  // seen in an answer and are not read.
  //
  // lineOf() gives what to show after the description, or none (Kevin, 2026-12-29: "display in
  // parenthesis the surname of the common ancestor", then both of a couple, the husband's
  // first, joined by " - "):
  //   none  — the common ancestor is the user (self, spouse, descendants), a parent, a sibling
  //           from the same parents, a male direct ancestor (his surname is in his own name);
  //   a female direct ancestor — the surname her child on the user's line bears (the
  //           father's) and her own; none when that child bears her own surname;
  //   everyone else — the common ancestors' surnames, "Husband - Wife", or one surname where
  //           one ancestor is shared. See "WHAT THE ANSWER CAN BE TRUSTED FOR" in lineOf().
  // Anything not understood gives none (the line then reads as before). `why` says which rule
  // applied in counts and codes — never a name — for the console.
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const NAME_SUFFIX_RE = /^(?:jr|sr|junior|senior|ii|iii|iv|vi{1,3}|ix|esq)\.?$/i;
  const tidyName = (s) => short(String(s).replace(/[()[\]{}<>"]/g, " "), 40);
  function surnameOf(p) {
    const d = isObj(p) && isObj(p.nameConclusion) && isObj(p.nameConclusion.details) ? p.nameConclusion.details : null;
    if (!d) return "";
    const forms = Array.isArray(d.nameForms) ? d.nameForms.filter(isObj) : [];
    for (const f of forms) if (typeof f.familyPart === "string" && f.familyPart.trim()) return tidyName(f.familyPart);
    // A form that names its parts but no family part = no surname on record.
    if (forms.some((f) => "familyPart" in f || "givenPart" in f)) return "";
    // The parts are not named as expected: the last word of the full name, a suffix left off.
    const words = typeof d.fullText === "string" ? tidyName(d.fullText).split(" ").filter(Boolean) : [];
    while (words.length > 1 && NAME_SUFFIX_RE.test(words[words.length - 1])) words.pop();
    return words.length > 1 ? words[words.length - 1] : "";
  }
  function sexOf(p) {
    if (!isObj(p)) return "";
    const g = typeof p.gender === "string" ? p.gender.toUpperCase() : "";
    if (g === "MALE" || g === "FEMALE") return g[0];
    const k = typeof p.relationshipToPrevious === "string" ? p.relationshipToPrevious.toUpperCase() : "";
    return /^(FATHER|SON|HUSBAND)$/.test(k) ? "M" : /^(MOTHER|DAUGHTER|WIFE)$/.test(k) ? "F" : "";
  }
  // A person the answer really names (the viewer's own "Parent" placeholder has neither).
  const realPerson = (p) => isObj(p) && ((typeof p.id === "string" && p.id !== "" && p.id !== "PRIVATE") || isObj(p.nameConclusion));
  function lineOf(json) {
    const none = (why) => ({ line: "", why });
    try {
      const gens = isObj(json) && Array.isArray(json.generations) ? json.generations.filter(isObj) : [];
      const side = (k) => gens.filter((g) => isObj(g[k])).map((g) => g[k]);
      const apexes = side("apex");
      const up = side("ascendingSide").reverse(); // from the signed-in user upwards
      const down = side("descendingSide"); // from the common ancestor's child down to the person
      if (apexes.length !== 1 || !isObj(apexes[0].person)) return none(`no common ancestor in the answer (${gens.length} generation(s), ${apexes.length} apex)`);
      const apex = apexes[0];
      const A = apex.person;
      const aSex = sexOf(A);
      const own = surnameOf(A);
      const co = realPerson(apex.coParent) ? apex.coParent : null;
      const coIsTarget = apex.coParentIsTargetPerson === true;
      // v1.1.14 — WHAT THE ANSWER CAN BE TRUSTED FOR (Kevin's charts of 2026-12-29). The apex
      // `person` is the common ancestor on the path. The apex `coParent` is only that person's
      // PREFERRED spouse: for a full aunt the chart named the grandmother's second husband, who is
      // the parent of neither line; and `commonAncestor` was false on the co-parent in every case
      // seen, a couple with both children included, so that mark says nothing (the v1.1.13 rule
      // is gone; the marks stay in the note). So the partner is worked out from the CHILDREN:
      //   a woman at the apex — the surname her child on each line bears is the father's. Both
      //     lines alike → "Father - Her own"; the two differ → different fathers, she alone is
      //     shared; the children bear her own surname → her own alone;
      //   a man at the apex — his children bear his surname whoever the mother is, so the answer
      //     cannot say which wife: the co-parent is shown with him, as FamilySearch's chart does.
      const mark = (p) => (isObj(p) && typeof p.commonAncestor === "boolean" ? p.commonAncestor : null);
      const say = (v) => (v === true ? "yes" : v === false ? "no" : "not stated");
      const marks = co ? ` [marked common: apex ${say(mark(A))}, co-parent ${say(mark(co))}]` : "";
      const sketch = `up ${up.length} · apex ${aSex || "?"}${co ? " + co-parent" : ""}${coIsTarget ? " (co-parent is the person)" : ""} · down ${down.length}`;
      const give = (name, rule) => (name ? { line: name, why: `${sketch} → ${rule}${marks}` } : none(`${sketch} → ${rule}, but no surname on record${marks}`));
      if (!up.length) return none(`${sketch} → the common ancestor is you`);
      // One surname, however it is spelt or cased ("Thackwell" / "Thackwel" / "THACK").
      const fold = (s) => String(s).normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
      const oneEdit = (a, b) => {
        if (Math.abs(a.length - b.length) > 1) return false;
        let i = 0;
        let j = 0;
        let edits = 0;
        while (i < a.length && j < b.length) {
          if (a[i] === b[j]) { i++; j++; continue; }
          if (++edits > 1) return false;
          if (a.length > b.length) i++;
          else if (b.length > a.length) j++;
          else { i++; j++; }
        }
        return edits + (a.length - i) + (b.length - j) <= 1;
      };
      const sameName = (a, b) => {
        if (!a || !b) return false;
        const x = fold(a);
        const y = fold(b);
        if (x === y) return true;
        if (Math.min(x.length, y.length) < 5) return false;
        return x.startsWith(y) || y.startsWith(x) || oneEdit(x, y);
      };
      const pair = (h, w) => (sameName(h, w) ? h : [h, w].filter(Boolean).join(" - "));
      // The apex person's child on the user's line (the user's spouse, when the path runs through
      // the spouse and the apex is the spouse's parent) and on the person's line.
      const first = up[up.length - 1];
      const mine = surnameOf(first.coParentIsPathPerson === true && up.length === 1 && realPerson(first.coParent) ? first.coParent : first.person);
      const theirs = down.length ? surnameOf(down[0].person) : "";

      if (!down.length) {
        // The person stands in the common ancestor's own row: a direct ancestor, or the spouse of one.
        if (up.length === 1) return none(`${sketch} → a parent`);
        if (!coIsTarget && aSex === "M") return none(`${sketch} → a male direct ancestor`);
        if (aSex !== "F") return coIsTarget ? give(own, "the spouse of a direct ancestor: that ancestor's surname") : none(`${sketch} → a direct ancestor, sex not stated`);
        // A woman: the father of her child on the user's line, by the surname that child bears.
        if (!mine || sameName(mine, own)) {
          return coIsTarget ? give(own, "the spouse of a female direct ancestor, whose child on your line bears her own surname") : none(`${sketch} → a female direct ancestor whose child on your line bears her own surname (or none)`);
        }
        return give(pair(mine, own), "a female direct ancestor: the surname her child on your line bears, and her own");
      }
      if (aSex === "F") {
        if (mine && theirs && !sameName(mine, theirs)) return give(own, "one common ancestor: her children on the two lines bear different surnames");
        if (up.length === 1 && down.length === 1) return none(`${sketch} → a sibling from the same parents`);
        if (!mine || !theirs) return give(own, "a woman at the top; a child's surname is missing, so hers alone");
        if (sameName(mine, own)) return give(own, "a woman at the top whose children bear her own surname");
        return give(pair(mine, own), "a common ancestor couple: the surname her children on both lines bear, and her own");
      }
      if (up.length === 1 && down.length === 1) return none(`${sketch} → a sibling from the same parents${marks}`);
      if (!co) return give(own, "a man at the top with no partner in the answer");
      return give(pair(own, surnameOf(co)) || surnameOf(co), "a man at the top: his surname and the partner FamilySearch's chart shows with him");
    } catch (_) {
      return none("the answer could not be read");
    }
  }

  function relationOf(status, text) {
    const st = Number(status) || 0;
    const out = (state, desc, kin, shape, line) => ({ state, text: desc || "", kin: kin || "", status: st, shape: shape || "", line: (line && line.line) || "", why: (line && line.why) || "" });
    if (st === 204) return out("none");
    if (st !== 200) return out("error");
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (_) {
      return out("error", "", "", `not JSON (${String(text || "").length} chars)`);
    }
    if (!json || typeof json !== "object" || Array.isArray(json)) return out("error", "", "", typeof json);
    const desc = typeof json.relationshipDescription === "string" ? short(json.relationshipDescription, 120) : "";
    const tp = json.targetPerson && typeof json.targetPerson === "object" ? json.targetPerson : {};
    const kin = typeof tp.relationshipToPrevious === "string" ? short(tp.relationshipToPrevious, 40) : "";
    return out("found", desc, kin, shapeOf(json, 900, 3, REL_SAFE), lineOf(json));
  }

  // ---- the Completed list (v1.0.41) ----
  const COMP_RE =/\/service\/tree\/tree-data\/completed-ordinances(?:\?([^#]*))?(?:#|$)/i;
  const COUNTS_RE = /\/service\/tree\/tree-data\/reservations\/list\/[^/?#]+\/counts(?:[?#]|$)/i;
  const MAX_COMP = 4000; // FamilySearch keeps at most 3,000 ordinances on the list
  const COMP_SAFE = /date|^type$|ordinanceType|gender|^sex$|templeCode|templeName|qualif|rtoId/i;
  const groupedQuery = (query) => /(?:^|&)groupByPrincipalPersonId=true(?:&|$)/i.test(query || "");
  // The completed rows of a response: the response itself, or a list one or two levels down,
  // whose entries name an ordinance.
  function completedRowsOf(json) {
    const isRow = (o) => !!o && typeof o === "object" && !Array.isArray(o) && typeof o.ordinanceType === "string";
    const rowList = (a) => (Array.isArray(a) && a.some(isRow) ? a : null);
    if (!json || typeof json !== "object") return null;
    if (rowList(json)) return json;
    for (const k of Object.keys(json)) {
      const v = json[k];
      if (rowList(v)) return v;
      if (!v || typeof v !== "object" || Array.isArray(v)) continue;
      for (const kk of Object.keys(v)) if (rowList(v[kk])) return v[kk];
    }
    return null;
  }
  // One completed ordinance → { key, rto, type, date, dateText, temple, code, pid, sex, q }.
  // Never a name. `key` tells one ordinance from another (the page's 50-row pages and the
  // download's 300-row pages overlap).
  function slimCompleted(r) {
    if (!r || typeof r !== "object" || typeof r.ordinanceType !== "string") return null;
    const str = (...c) => {
      const v = c.find((x) => (typeof x === "string" && x) || typeof x === "number");
      return v == null ? "" : String(v);
    };
    const persons = r.persons && typeof r.persons === "object" ? r.persons : {};
    const p = persons.principal && typeof persons.principal === "object" ? persons.principal : {};
    const sp = persons.spouse && typeof persons.spouse === "object" ? persons.spouse : {};
    const q = r.qualifyingEvent && typeof r.qualifyingEvent === "object" ? r.qualifyingEvent : null;
    const out = {
      rto: str(r.rtoId, r.id),
      type: r.ordinanceType,
      date: prim(r.performedDate) && r.performedDate != null ? r.performedDate : "",
      dateText: str(r.localizedPerformedDate),
      temple: short(str(r.templeName), 80),
      code: str(r.templeCode),
      pid: str(p.familyTreePersonId, p.id, p.personId).toUpperCase(),
      sex: str(p.gender, p.sex),
      q: q ? { type: str(q.type), date: short(str(q.date), 40), place: short(str(q.place), 160) } : null,
    };
    out.key = out.rto || [out.pid, out.type, out.date || out.dateText, str(sp.familyTreePersonId, sp.id).toUpperCase()].join("|");
    return out;
  }

  // Keep only what the tooltip needs (drops ~90% of the bytes).
  function slim(json) {
    if (!json || typeof json !== "object") return null;
    const ps = json.personScores;
    const out = { isValid: json.isValid, visibility: json.visibility, personScores: null };
    if (ps && typeof ps === "object") {
      out.personScores = {};
      for (const k of Object.keys(ps)) {
        if (k === "conclusionScores" || k === "sourceClusters") continue;
        out.personScores[k] = ps[k];
      }
    }
    return out;
  }

  const dec = (s) => {
    try {
      return decodeURIComponent(s);
    } catch (_) {
      return s;
    }
  };
  // A user-preferences URL that concerns the Labs preference: the single-preference path, or a
  // batch GET whose query asks for it by name.
  function isLabsUrl(url) {
    const m = PREFS_RE.exec(String(url || ""));
    if (!m) return false;
    if (m[1]) return dec(m[1]) === LABS_PREF;
    return (m[2] || "").split("&").some((kv) => {
      const i = kv.indexOf("=");
      return i > 0 && dec(kv.slice(0, i)) === "name" && dec(kv.slice(i + 1)) === LABS_PREF;
    });
  }
  // The experiment-id array in a preference response (batch: { "fslabs.labs": { value: [...] },
  // … }; single: { value: [...] }; FS's own code treats a non-array value as "none"), else in
  // the request body of a PUT. null = the body says nothing about the preference.
  function labsOf(text, reqBody) {
    const pick = (json) => {
      if (!json || typeof json !== "object") return null;
      if (Array.isArray(json)) return json;
      if (Object.prototype.hasOwnProperty.call(json, LABS_PREF)) {
        const v = json[LABS_PREF];
        return v && typeof v === "object" && Array.isArray(v.value) ? v.value : [];
      }
      if ("value" in json) return Array.isArray(json.value) ? json.value : [];
      return null;
    };
    let ids = null;
    try {
      ids = pick(JSON.parse(text));
    } catch (_) {
      ids = null;
    }
    if (!ids && reqBody) {
      try {
        ids = pick(JSON.parse(reqBody));
      } catch (_) {
        ids = null;
      }
    }
    return ids ? ids.filter((x) => typeof x === "string") : null;
  }

  function install(win) {
    if (!win || win.__fsseDqsListening) return null;
    win.__fsseDqsListening = true;
    const cache = new Map(); // pid → slim payload (insertion order = age)
    let labsCache = null; // the last experiment-id array seen
    const origin = () => (win.location && win.location.origin) || "*";

    function post(pid, payload) {
      try {
        win.postMessage({ source: FROM_PAGE, type: "FSSE_DQS", pid, payload }, origin());
      } catch (_) {
        /* never break the page */
      }
    }
    function publish(pid, payload) {
      if (cache.has(pid)) cache.delete(pid);
      cache.set(pid, payload);
      while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
      post(pid, payload);
    }
    function postLabs(ids) {
      try {
        win.postMessage({ source: FROM_PAGE, type: "FSSE_LABS", labs: ids }, origin());
      } catch (_) {
        /* never break the page */
      }
    }
    // v1.0.8 — the reservation rows: page memory only, posted once the isolated script asked.
    const resCache = new Map(); // pid → slim row
    let resMine = null; // the ids of the user's own list (sharedWithTemple=false), null = not seen
    let resShape = "";
    const resTwins = []; // v1.0.57 — a person with two rows in one response, described (no name, no ID)
    let resCounts = null; // v1.0.53 — { used, limit } from the page's counts request (limit null = not found)
    let resSubscribed = false;
    const resTrace = new Map(); // "GET <masked address>" → { n, shape }
    function traceRequest(method, url) {
      const key = String(method || "GET").toUpperCase() + " " + maskUrl(url);
      let t = resTrace.get(key);
      if (!t) {
        if (resTrace.size >= MAX_TRACE) return null;
        t = { n: 0, shape: "" };
        resTrace.set(key, t);
      }
      t.n++;
      return t;
    }
    function traceShape(method, url, shape) {
      const t = resTrace.get(String(method || "GET").toUpperCase() + " " + maskUrl(url));
      if (t && !t.shape) t.shape = shape;
    }
    const resState = () => ({
      rows: Array.from(resCache.values()),
      mine: resMine,
      counts: resCounts,
      shape: resShape,
      twins: resTwins.slice(),
      seen: Array.from(resTrace, ([k, v]) => `${k} ×${v.n}${v.shape ? " → " + v.shape : " → (response not read)"}`),
    });
    function postRes() {
      if (!resSubscribed) return;
      try {
        win.postMessage(Object.assign({ source: FROM_PAGE, type: "FSSE_RESERVATIONS" }, resState()), origin());
      } catch (_) {
        /* never break the page */
      }
    }
    // v1.0.41 — the Completed list: page memory only, posted once the isolated script asked.
    const compCache = new Map(); // key → slim row
    let compCounts = null; // { ordinances, persons } from the page's counts request
    // v1.0.47 — what lets completed.js tell whether figures it kept for this tab are still the
    // list's: a tag of the signed-in user (never the id itself) and of the list's newest entry,
    // as the grouped view and the plain list each show it on their first page.
    let compUser = "";
    const compHeads = { grouped: "", list: "" };
    const tag = (s) => {
      let h = 2166136261;
      for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
      return h.toString(16);
    };
    let compShape = "";
    let compSubscribed = false;
    let compPending = 0; // completed-ordinances requests of the page still under way
    let compResponses = 0;
    const compTrace = new Map(); // "GET <masked address>" → { n, shape }
    const compState = () => ({
      rows: Array.from(compCache.values()),
      counts: compCounts,
      user: compUser,
      heads: { grouped: compHeads.grouped, list: compHeads.list },
      shape: compShape,
      pending: compPending,
      responses: compResponses,
      seen: Array.from(compTrace, ([k, v]) => `${k} ×${v.n}${v.shape ? " → " + v.shape : " → (response not read)"}`),
    });
    function postComp() {
      if (!compSubscribed) return;
      try {
        win.postMessage(Object.assign({ source: FROM_PAGE, type: "FSSE_COMPLETED" }, compState()), origin());
      } catch (_) {
        /* never break the page */
      }
    }
    // v1.1.1 — the relationship per person: page memory only, posted once the isolated script asked.
    const relCache = new Map(); // pid → { state: asked | found | none | error, text, kin, status, shape, line, why }
    let relSubscribed = false;
    const relPid = (url) => {
      const m = REL_RE.exec(String(url || ""));
      if (!m) return null;
      try {
        return decodeURIComponent(m[1]).toUpperCase();
      } catch (_) {
        return m[1].toUpperCase();
      }
    };
    function postRel(pid) {
      const v = relCache.get(pid);
      if (!relSubscribed || !v) return;
      try {
        win.postMessage({ source: FROM_PAGE, type: "FSSE_RELATION", pid, state: v.state, text: v.text, kin: v.kin, status: v.status, shape: v.shape, line: v.line || "", why: v.why || "" }, origin());
      } catch (_) {
        /* never break the page */
      }
    }
    const relAnswered = (v) => !!v && (v.state === "found" || v.state === "none");
    function setRel(pid, v) {
      relCache.delete(pid);
      relCache.set(pid, v);
      while (relCache.size > MAX_CACHE) relCache.delete(relCache.keys().next().value);
      postRel(pid);
    }
    // The page asks: "asked", unless an answer is already known (it stays until a new one lands,
    // and is passed on again — relation.js then knows which person the page asked about).
    function relAsked(url) {
      const pid = relPid(url);
      if (!pid) return;
      if (relAnswered(relCache.get(pid))) return void postRel(pid);
      setRel(pid, { state: "asked", text: "", kin: "", status: 0, shape: "" });
    }
    // The request ended with this status and body. An error never replaces a known answer.
    function relDone(url, status, text) {
      try {
        const pid = relPid(url);
        if (!pid) return;
        const v = relationOf(status, text);
        if (v.state === "error" && relAnswered(relCache.get(pid))) return;
        setRel(pid, v);
      } catch (_) {
        /* ignore */
      }
    }
    // The request is over, whatever happened: one still "asked" got no answer (network, abort).
    function relEnded(url) {
      try {
        const pid = relPid(url);
        const v = pid && relCache.get(pid);
        if (v && v.state === "asked") setRel(pid, { state: "error", text: "", kin: "", status: 0, shape: "" });
      } catch (_) {
        /* ignore */
      }
    }
    const compKey = (method, url) => String(method || "GET").toUpperCase() + " " + maskUrl(url);
    function handleCompleted(u, text, method) {
      let json = null;
      try {
        json = JSON.parse(text);
      } catch (_) {
        json = null;
      }
      compResponses++;
      const t = compTrace.get(compKey(method, u));
      if (t && !t.shape) t.shape = json === null ? `not JSON (${String(text || "").length} chars)` : shapeOf(json, 500, 2, COMP_SAFE);
      const m = COMP_RE.exec(u);
      if (json === null || !m) return;
      const rows = completedRowsOf(json);
      if (!rows) return;
      const grouped = groupedQuery(m[1]);
      const first = rows[0];
      if (first && !/(?:^|&)page=(?!1(?:&|$))/i.test(m[1] || "")) {
        const id = first.rtoId || first.id || "";
        if (id) compHeads[grouped ? "grouped" : "list"] = tag(id);
      }
      if (first && first.userCisId && !compUser) compUser = tag(first.userCisId);
      if (grouped) return; // one row per person: not what the summary counts
      for (const r of rows) {
        const s = slimCompleted(r);
        if (!s || !s.key) continue;
        if (!compShape) compShape = shapeOf(r, 2500, 4, COMP_SAFE);
        compCache.delete(s.key);
        compCache.set(s.key, s);
      }
      while (compCache.size > MAX_COMP) compCache.delete(compCache.keys().next().value);
    }
    // A completed-ordinances request of the page has ended (answered, refused or failed).
    function settle(url) {
      try {
        if (!COMP_RE.test(url)) return;
        compPending = Math.max(0, compPending - 1);
        postComp();
      } catch (_) {
        /* ignore */
      }
    }
    // A completed response body for a URL we watch → parse and publish (scores: slimmed per
    // PID; the Labs preference: the id array, read from the request body when the response
    // carries none).
    function handleText(url, text, reqBody, method) {
      try {
        const u = String(url || "");
        if (COMP_RE.test(u)) return handleCompleted(u, text, method);
        if (RES_ANY_RE.test(u)) return handleReservations(u, text, method);
        const m = SCORES_RE.exec(u);
        if (m) {
          const payload = slim(JSON.parse(text));
          if (payload) publish(m[1].toUpperCase(), payload);
          return;
        }
        if (isLabsUrl(u)) {
          const ids = labsOf(text, reqBody);
          if (ids) {
            labsCache = ids;
            postLabs(ids);
          }
        }
      } catch (_) {
        /* not JSON / not ours — ignore */
      }
    }
    // A reservations response of the page's own: the user's list of ids, or rows — wherever the
    // response keeps them. Every one leaves its shape in the trace.
    function handleReservations(u, text, method) {
      let json = null;
      try {
        json = JSON.parse(text);
      } catch (_) {
        json = null;
      }
      traceShape(method, u, json === null ? `not JSON (${String(text || "").length} chars)` : shapeOf(json, 600, 3));
      if (json === null || RES_POPUP_RE.test(u)) return;
      if (COUNTS_RE.test(u)) {
        const who = /\/reservations\/list\/([^/?#]+)\/counts/i.exec(u);
        if (who) compUser = tag(decodeURIComponent(who[1]));
        const n = (v) => (typeof v === "number" && isFinite(v) ? v : null);
        if (n(json.completedOrdinances) != null) {
          compCounts = { ordinances: json.completedOrdinances, persons: n(json.completedOrdinancePersons) };
          postComp();
        }
        // v1.0.53 — how many reservations are in use and FamilySearch's limit, for the
        // Reservations Summary. The limit's key is read by its ending (its exact name is not
        // verified): the one that belongs to the count first, else any "...Limit".
        const used = n(json.individualsAndFamiliesNotTempleShared);
        if (used != null) {
          const keys = Object.keys(json).filter((k) => /limit$/i.test(k) && n(json[k]) != null);
          const key = keys.find((k) => /nottempleshared/i.test(k)) || (keys.length === 1 ? keys[0] : "");
          resCounts = { used, limit: key ? json[key] : null };
          postRes();
        }
        return;
      }
      const lm = RES_LIST_RE.exec(u);
      if (lm) {
        if (sharedList(lm[1])) return;
        resMine = listIds(json);
        postRes();
        return;
      }
      const rows = rowsOf(json);
      if (!rows) return;
      let kept = 0;
      const batch = new Map(); // this response's rows by person
      for (const r of rows) {
        const s = slimRow(r);
        if (!s) continue;
        // The sealings and what FamilySearch says about the person first (v1.0.11: the plain
        // alphabetical shape was cut off before it reached them).
        if (!resShape) {
          const first = {};
          const FIRST_RE = /^sealing|dup|permission|rollup|pending|reason/i;
          for (const k of Object.keys(r)) if (FIRST_RE.test(k)) first[k] = r[k];
          for (const k of Object.keys(r)) if (!FIRST_RE.test(k)) first[k] = r[k];
          resShape = shapeOf(first, 3500, 3);
        }
        const twin = batch.get(s.id);
        if (twin && resTwins.length < 6) resTwins.push(`earlier row: ${sketchRow(twin)} | later row: ${sketchRow(s)}`);
        batch.set(s.id, twin ? mergeRows(twin, s) : s);
      }
      for (const [id, s] of batch) {
        resCache.delete(id);
        resCache.set(id, s);
        kept++;
      }
      if (!kept) return;
      while (resCache.size > MAX_RES) resCache.delete(resCache.keys().next().value);
      postRes();
    }
    const urlOf = (input) => {
      try {
        if (typeof input === "string") return input;
        if (input && typeof input.url === "string") return input.url; // a Request
        return String(input || "");
      } catch (_) {
        return "";
      }
    };
    const watched = (url) => SCORES_RE.test(url) || isLabsUrl(url) || RES_ANY_RE.test(url) || COMP_RE.test(url) || REL_RE.test(url);
    // A reservations request leaves its address in the trace as it is made, read or not.
    const noteRequest = (method, url) => {
      try {
        if (REL_RE.test(url)) relAsked(url);
        if (RES_ANY_RE.test(url)) traceRequest(method, url);
        if (COMP_RE.test(url)) {
          compPending++;
          const key = compKey(method, url);
          let t = compTrace.get(key);
          if (!t && compTrace.size < MAX_TRACE) compTrace.set(key, (t = { n: 0, shape: "" }));
          if (t) t.n++;
        }
      } catch (_) {
        /* ignore */
      }
    };

    // ---- fetch ----
    const origFetch = win.fetch;
    if (typeof origFetch === "function") {
      win.fetch = function (input, init) {
        const p = origFetch.apply(this, arguments);
        try {
          const url = urlOf(input);
          if (watched(url) && p && typeof p.then === "function") {
            const reqBody = init && typeof init.body === "string" ? init.body : null;
            const method = (init && init.method) || (input && typeof input === "object" && input.method) || "GET";
            noteRequest(method, url);
            p.then(
              (res) => {
                try {
                  if (REL_RE.test(url)) {
                    // every status counts here: 204 = no relationship, an error = no answer
                    const st = res ? res.status : 0;
                    if (res && st === 200 && typeof res.clone === "function") {
                      res
                        .clone()
                        .text()
                        .then(
                          (t) => relDone(url, st, t),
                          () => relDone(url, 0, "")
                        );
                    } else relDone(url, st, "");
                    return;
                  }
                  if (res && res.ok && typeof res.clone === "function") {
                    res
                      .clone()
                      .text()
                      .then(
                        (t) => {
                          handleText(url, t, reqBody, method);
                          settle(url);
                        },
                        () => settle(url)
                      );
                  } else settle(url);
                } catch (_) {
                  settle(url);
                }
              },
              () => {
                relEnded(url);
                settle(url);
              }
            );
          }
        } catch (_) {
          /* ignore */
        }
        return p;
      };
    }

    // ---- XMLHttpRequest ----
    const XHR = win.XMLHttpRequest;
    if (XHR && XHR.prototype) {
      const origOpen = XHR.prototype.open;
      const origSend = XHR.prototype.send;
      if (typeof origOpen === "function" && typeof origSend === "function") {
        XHR.prototype.open = function (method, url) {
          try {
            this.__fsseDqsUrl = urlOf(url);
            this.__fsseDqsMethod = typeof method === "string" ? method : "GET";
          } catch (_) {
            /* ignore */
          }
          return origOpen.apply(this, arguments);
        };
        XHR.prototype.send = function (body) {
          try {
            const url = this.__fsseDqsUrl || "";
            if (watched(url)) {
              const reqBody = typeof body === "string" ? body : null;
              const method = this.__fsseDqsMethod || "GET";
              noteRequest(method, url);
              this.addEventListener("load", () => {
                try {
                  if (REL_RE.test(url)) {
                    // every status counts here: 204 = no relationship, an error = no answer
                    let t = "";
                    if (this.status === 200) {
                      if (this.responseType === "json") t = this.response ? JSON.stringify(this.response) : "";
                      else if (!this.responseType || this.responseType === "text") t = this.responseText || "";
                    }
                    relDone(url, this.status, t);
                    return;
                  }
                  if (this.status < 200 || this.status >= 300) return;
                  if (this.responseType === "json" && this.response) handleText(url, JSON.stringify(this.response), reqBody, method);
                  else if (!this.responseType || this.responseType === "text") handleText(url, this.responseText, reqBody, method);
                  else if (RES_ANY_RE.test(url)) traceShape(method, url, `XMLHttpRequest responseType "${this.responseType}" — not read`);
                } catch (_) {
                  /* ignore */
                }
              });
              if (COMP_RE.test(url)) this.addEventListener("loadend", () => settle(url));
              if (REL_RE.test(url)) this.addEventListener("loadend", () => relEnded(url));
            }
          } catch (_) {
            /* ignore */
          }
          return origSend.apply(this, arguments);
        };
      }
    }

    // ---- late pings from the isolated world ----
    win.addEventListener("message", (e) => {
      try {
        if (e.source !== win || !e.data || e.data.source !== FROM_EXT) return;
        if (e.data.type === "FSSE_LABS_REQUEST") {
          if (labsCache) postLabs(labsCache);
          return;
        }
        if (e.data.type === "FSSE_RESERVATIONS_REQUEST") {
          resSubscribed = true; // from here on every new response is passed on as it arrives
          if (resCache.size || resMine) postRes();
          return;
        }
        if (e.data.type === "FSSE_COMPLETED_REQUEST") {
          compSubscribed = true; // from here on every new response is passed on as it arrives
          if (compCache.size || compCounts) postComp();
          return;
        }
        if (e.data.type === "FSSE_RELATION_REQUEST") {
          relSubscribed = true; // from here on every relationship request and answer is passed on
          for (const k of relCache.keys()) postRel(k);
          return;
        }
        if (e.data.type !== "FSSE_DQS_REQUEST") return;
        const pid = e.data.pid ? String(e.data.pid).toUpperCase() : null;
        if (pid) {
          if (cache.has(pid)) post(pid, cache.get(pid));
        } else {
          for (const [k, v] of cache) post(k, v);
        }
      } catch (_) {
        /* ignore */
      }
    });

    return { cache, handleText, labs: () => labsCache, reservations: resState, completed: compState, relations: () => relCache };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { REL_RE, relationOf, lineOf, surnameOf, SCORES_RE, PREFS_RE, LABS_PREF, RES_ROWS_RE, RES_LIST_RE, RES_ANY_RE, isLabsUrl, labsOf, slim, slimRow, mergeRows, sketchRow, rowsOf, maskUrl, listIds, shapeOf, COMP_RE, COUNTS_RE, completedRowsOf, slimCompleted, install };
  } else if (typeof window !== "undefined") {
    install(window);
  }
})();
