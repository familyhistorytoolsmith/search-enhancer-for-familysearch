// relation.js — the relationship to the signed-in user, shown on a person page's header: on a
// line of its own under the name and life span (v1.1.5, Kevin's choice after seeing it beside
// the button), or beside FamilySearch's own "View Relationship" button when that line is not
// found (v1.1.1 step 1, v1.1.2 the quiet press; its settings switch "person.relationship" is
// ON by default since v1.1.8, Kevin's decision once the feature was proven live).
//
// FamilySearch works out the relationship only when its relationship viewer opens: the page then
// sends GET /service/tree/tree-data/user-relationship/v2/person/<PID> (read off its public
// scripts, 2026-12-25). src/dqs-listen.js hears that request of the page's own and passes on
// what it says — the description, or that no relationship was found. This file puts that text
// right after the button:
//   [ View Relationship ]  third great-grandfather        (FamilySearch's wording, as received)
//   [ View Relationship ]  Relationship Unknown           (FamilySearch found no relationship)
// A click on the text presses FamilySearch's button, so the chart opens as usual.
//
// v1.1.9 (Kevin, 2026-12-29: "display in parenthesis the surname of the common ancestor … not
// needed for: self, parents, siblings from the same parents and male direct line ancestors"):
// the description is followed by that surname in brackets. v1.1.10 (the same day: "display
// '(Husband - Wife)' instead of just the male ancestor … to avoid confusion"): a couple is named
// by both surnames, the husband's first — "My 3rd cousin twice removed (Thackwell - Pym)"; a
// female direct ancestor by the surname her child on the user's line bears and her own.
// dqs-listen.js works it out from the same answer (lineOf) and passes on those surnames alone.
//
// STEP 1 (v1.1.1) pressed nothing by itself: the text appeared once the user had opened View
// Relationship for that person. Kevin's first look (2026-12-25) confirmed the reading — the page
// asks only on the click — and showed FamilySearch's wording ("My 3rd great-grandfather").
//
// STEP 2 (v1.1.2) — THE QUIET PRESS: when a person page opens and nothing is known for that
// person, FamilySearch's own button is pressed once, its viewer is kept out of sight (opacity 0,
// no pointer events — on the viewer, on what holds it, and on an empty backdrop added beside it),
// and it is closed again as soon as the page's request is under way (its own close control,
// Escape as the reserve). FamilySearch's code does not cancel the request when the viewer closes,
// so the answer still arrives and the text appears. One press per person per document; never
// while a dialog is open, the tab is hidden or the user is typing; never a second try. Anything
// not as expected — no viewer, no request, a viewer that will not close — ends the attempt, puts
// back whatever was hidden (so a viewer that stayed open is simply seen) and switches the quiet
// press off for the rest of this document; the text then works as in step 1. The viewer's markup
// is known only from FamilySearch's public script (its id and marker "relationship-viewer"), so
// what is met is described in the console with Console diagnostics on.
//
// No request of ours, nothing stored: what is known lives in this tab's memory only, so it never
// outlives the tab and never passes to another person on a shared computer.
(() => {
  const FSSE = (globalThis.FSSE = globalThis.FSSE || {});
  // v1.1.3 — while the quiet press is on trial, this feature's lines reach the console WITHOUT
  // the Console diagnostics switch (Kevin's second look showed no press and no line to say why).
  // Only someone who switched the feature on gets them. Set to false once the press is proven.
  const TRIAL_LOG = false; // v1.1.8: the press is proven (Kevin, a dozen person pages) — the lines need Console diagnostics again
  const trial = () => TRIAL_LOG && !state.silent;
  const log = (...a) => {
    if (trial() && FSSE.DEBUG !== true) {
      try {
        console.log("[FSSE]", ...a);
      } catch (_) {
        /* ignore */
      }
      return undefined;
    }
    return typeof FSSE.log === "function" ? FSSE.log(...a) : undefined;
  };

  const FROM_PAGE = "fsse-dqs-page"; // messages dqs-listen.js posts
  const FROM_EXT = "fsse-dqs"; // messages we post
  const ATTR = "data-fsse-relation";
  const BUTTON_ID = "relationship-viewer-button"; // FamilySearch's marker, both page layouts
  const DIALOG_ID = "relationship-viewer"; // its viewer dialog (marker and element id)
  const BUTTON_TEXT = "View Relationship";
  const UNKNOWN_TEXT = "Relationship Unknown"; // FamilySearch's own wording
  const TIP = "Added by Search Enhancer for FamilySearch.\nClick for the chart.";
  const MAX_TEXT = 90;
  const MAX_LINE = 84; // the common ancestors' surnames ("Husband - Wife")
  const PID_RE = /\/tree\/person\/(?:[a-z-]+\/)?([A-Z0-9]{4}-[A-Z0-9]{2,4})(?:[/?#]|$)/i;
  // The quiet press (step 2). false = step 1's behaviour: the text follows the user's own click.
  const QUIET_PRESS = true;
  const ASK_GRACE_MS = 400; // after asking the page-world script what it already knows
  const SETTLE_MS = 250; // the real button must have been there this long
  const PRESS_WAIT_MS = 8000; // for the viewer to appear (its code is loaded on the first press)
  const VIEWER_WAIT_MS = 3000; // for the page's request, once the viewer is there
  const CLOSE_RETRY_MS = 500; // between two ways of closing the viewer
  const CLOSE_GIVE_UP_MS = 2000; // then the viewer is shown again and left to the user
  const POLL_MS = 100;
  const FOCUS_GUARD_MS = 1500; // after the viewer has closed
  const HIDE_CSS = "opacity:0 !important;pointer-events:none !important";

  const state = {
    known: new Map(), // pid → { state, text, kin, status, shape, line, why }
    asked: false, // the page-world script has been asked to pass relationships on
    askedAt: 0,
    on: false,
    logged: "", // the last chip line logged
    dialog: "", // the last dialog description logged
    dialogOpen: false,
    tried: new Set(), // the people a quiet press was made for in this document
    live: null, // { pid, at } — since when the real button has been there
    auto: null, // the quiet press under way
    autoOff: false, // a quiet press went wrong: none for the rest of this document
    last: { pid: null, btn: null }, // what the last sync() found
    wake: null, // a timer for the next look, while waiting to press
    heldWhy: "", // the last reason a press was held back, logged once
    stopGuard: null, // ends the focus guard of the last quiet press
    fastBusy: false, // fastLook is at work
    fastTried: false, // fastLook has had its one look since the last tick
    again: new Map(), // pid → presses that reached another person's request (see autoStep)
    clock: null, // tests: () => ms
    noTimers: false, // tests
    silent: false, // tests: no trial lines on the console
  };
  const nowMs = () => (typeof state.clock === "function" ? state.clock() : Date.now());

  // ---- small DOM helpers ----------------------------------------------------------------
  const attr = (el, name) => (el && typeof el.getAttribute === "function" ? el.getAttribute(name) : null);
  const tagOf = (el) => String((el && el.tagName) || "").toUpperCase();
  const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  function everyElement() {
    try {
      if (typeof FSSE.deepElements === "function") return Array.from(FSSE.deepElements(document));
      return Array.from(document.querySelectorAll("*"));
    } catch (_) {
      return [];
    }
  }
  function shown(el) {
    try {
      if (!el || el.isConnected === false) return false;
      if (typeof el.getBoundingClientRect === "function") {
        const r = el.getBoundingClientRect();
        if (!r || r.width < 2 || r.height < 2) return false;
      }
      if (typeof el.checkVisibility === "function" && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      return true;
    } catch (_) {
      return false;
    }
  }
  // FamilySearch's loading skeleton carries the same marker on a DISABLED button.
  function disabled(el) {
    if (!el) return true;
    if (el.disabled === true || attr(el, "disabled") != null || attr(el, "aria-disabled") === "true") return true;
    try {
      const inner = typeof el.querySelector === "function" ? el.querySelector("button, [role=button]") : null;
      if (inner && (inner.disabled === true || attr(inner, "aria-disabled") === "true")) return true;
    } catch (_) {
      /* ignore */
    }
    return false;
  }

  // ---- the page, the button --------------------------------------------------------------
  function currentPid() {
    try {
      const path = (typeof location !== "undefined" && location.pathname) || "";
      if (!/\/tree\/person\//i.test(path)) return null;
      const id = typeof FSSE.getFsid === "function" ? FSSE.getFsid() : null;
      if (id) return String(id).toUpperCase();
      const m = PID_RE.exec(path);
      return m ? m[1].toUpperCase() : null;
    } catch (_) {
      return null;
    }
  }
  function enabled() {
    const s = FSSE.settings;
    return !!s && s.loaded !== false && typeof s.get === "function" && s.get("person.relationship") === true;
  }
  // The real View Relationship button: FamilySearch's marker (shown, not the disabled skeleton),
  // else a button that reads or is titled "View Relationship".
  function findButton(all) {
    const els = all || everyElement();
    const live = (el) => shown(el) && !disabled(el);
    const marked = els.filter((el) => attr(el, "data-testid") === BUTTON_ID && attr(el, ATTR) == null);
    const byMarker = marked.find(live);
    if (byMarker) return byMarker;
    if (marked.length) return null; // only the skeleton, or a hidden copy: wait for the real one
    const named = els.filter((el) => {
      const t = tagOf(el);
      if (t !== "BUTTON" && t !== "A" && attr(el, "role") !== "button") return false;
      return clean(el.textContent) === BUTTON_TEXT || attr(el, "title") === BUTTON_TEXT || attr(el, "aria-label") === BUTTON_TEXT;
    });
    return named.find(live) || null;
  }
  const inside = (x, root) => {
    for (let e = x, i = 0; e && i < 60; e = e.parentNode, i++) if (e === root) return true;
    return false;
  };
  const buttonsIn = (el) => {
    try {
      return typeof el.querySelectorAll === "function" ? Array.from(el.querySelectorAll("button, a, [role=button]")) : [];
    } catch (_) {
      return [];
    }
  };
  // Inside a dialog (FamilySearch renders its viewer from the button's own component, so the
  // viewer's buttons may sit right beside it in the page).
  const inDialog = (x) => {
    for (let e = x, i = 0; e && i < 60; e = e.parentNode, i++) {
      if (attr(e, "role") === "dialog" || attr(e, "aria-modal") === "true" || attr(e, "data-testid") === DIALOG_ID || attr(e, "id") === DIALOG_ID || tagOf(e) === "DIALOG") return true;
    }
    return false;
  };
  // The button's place in its row: the element (the button itself, or the cell that wraps it)
  // whose parent holds another button too. The text goes right after it, so it sits BESIDE the
  // button as an item of the row — inside the button's own cell it dropped under the button and
  // lifted it out of line (Kevin's first look, 2026-12-25). No such row within three levels →
  // the button itself.
  function cellOf(btn) {
    let cell = btn;
    for (let i = 0; i < 3; i++) {
      const up = cell.parentNode;
      if (!up || !tagOf(up) || tagOf(up) === "BODY" || tagOf(up) === "HTML") break;
      if (buttonsIn(up).some((b) => b !== cell && attr(b, ATTR) == null && !inside(b, cell) && !inDialog(b))) return cell;
      cell = up;
    }
    return btn;
  }
  function press(btn) {
    try {
      const b = btn || findButton();
      if (!b) return false;
      const inner = tagOf(b) === "BUTTON" || tagOf(b) === "A" || typeof b.querySelector !== "function" ? null : b.querySelector("button, [role=button]");
      (inner || b).click();
      return true;
    } catch (_) {
      return false;
    }
  }

  // ---- the text ---------------------------------------------------------------------------
  // What the chip says for what is known: FamilySearch's description as received, its own
  // "Relationship Unknown" when it found none, "…" while the page is asking, nothing otherwise.
  // v1.1.9 (Kevin's ask): the common ancestor's surname follows in brackets when the page-world
  // script worked one out — "My 3rd cousin twice removed (Thackwell - Pym)"; see lineOf() in
  // dqs-listen.js for when there is none.
  function textFor(v) {
    if (!v) return null;
    if (v.state === "found") {
      const t = clean(v.text);
      if (!t) return null;
      const line = clean(v.line).slice(0, MAX_LINE);
      return (t.length > MAX_TEXT ? t.slice(0, MAX_TEXT - 1) + "…" : t) + (line ? ` (${line})` : "");
    }
    if (v.state === "none") return UNKNOWN_TEXT;
    if (v.state === "asked") return "…";
    return null;
  }
  const CHIP_STYLE = [
    "display:inline-block",
    "margin:0 8px 0 0",
    "flex:0 0 auto",
    "padding:0",
    "font:inherit",
    "font-size:14px",
    "line-height:1.4",
    "color:#4a4f54",
    "white-space:nowrap",
    "vertical-align:middle",
    "align-self:center",
    "cursor:pointer",
    "background:none",
    "border:0",
  ].join(";");
  function makeChip() {
    const c = document.createElement("span");
    c.setAttribute(ATTR, "chip");
    c.setAttribute("role", "button");
    c.setAttribute("tabindex", "0");
    c.setAttribute("style", CHIP_STYLE);
    c.setAttribute("title", typeof FSSE.wrapTip === "function" ? FSSE.wrapTip(TIP) : TIP);
    const go = (e) => {
      try {
        if (e && e.preventDefault) e.preventDefault();
        if (e && e.stopPropagation) e.stopPropagation();
      } catch (_) {
        /* ignore */
      }
      press();
    };
    c.addEventListener("click", go);
    c.addEventListener("keydown", (e) => {
      if (e && (e.key === "Enter" || e.key === " ")) go(e);
    });
    return c;
  }
  const chipsIn = (all) => all.filter((el) => attr(el, ATTR) === "chip");
  function removeAll(all) {
    let n = 0;
    for (const c of chipsIn(all || everyElement())) {
      try {
        c.remove();
        n++;
      } catch (_) {
        /* ignore */
      }
    }
    return n;
  }
  // ---- under the life span (v1.1.5) ------------------------------------------------------------
  // Kevin, 2026-12-25, after seeing the text beside the button: "display just below the
  // lifespan details rather than next to the View Relationship link". The header's line under
  // the name reads "<life span> • <PID>", and the PID is known from the address, so that line is
  // found by its text: the deepest element whose text ends with the PID, nearest the button,
  // then upwards while the element is still that one line — not the name above it, not the
  // button row. Not found (another header) → beside the button, as in v1.1.2–4.
  const descendants = (el) => {
    try {
      return typeof el.querySelectorAll === "function" ? Array.from(el.querySelectorAll("*")) : [];
    } catch (_) {
      return [];
    }
  };
  const rectOf = (el) => {
    try {
      return typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
    } catch (_) {
      return null;
    }
  };
  const num = (v) => typeof v === "number" && isFinite(v);
  // The person's name as the page's title has it ("Name (1805–1879) • Person • Family Tree").
  function pageNames() {
    const out = [];
    try {
      const m = /^(.*?)\s*(?:\(|•)/.exec((doc() && doc().title) || "");
      if (m && clean(m[1]) && !/^familysearch/i.test(clean(m[1]))) out.push(clean(m[1]));
    } catch (_) {
      /* ignore */
    }
    const p = FSSE.currentPerson;
    if (p && p.fullName && clean(p.fullName)) out.push(clean(p.fullName));
    return out;
  }
  // The ID in the header by FamilySearch's own marker: a button data-testid="pid" whose text is
  // the ID (seen live 2026-12-25). The first in the page: the header comes before the cards.
  const headerPid = (all, pid) => all.find((el) => attr(el, "data-testid") === "pid" && clean(el.textContent).toUpperCase() === pid && shown(el)) || null;
  // Upwards from the ID while the element is still that one line. The ID need not END the
  // text: its cell holds hidden text after it (v1.1.5 stopped at the ID button for that reason
  // and put the relationship under the ID alone).
  function lineAround(leaf, pid, btn) {
    const names = pageNames();
    const h0 = rectOf(leaf);
    let line = leaf;
    for (let i = 0; i < 6; i++) {
      const up = line.parentNode;
      if (!up || !tagOf(up) || tagOf(up) === "BODY" || tagOf(up) === "HTML" || (btn && inside(btn, up))) break;
      const inner = descendants(up);
      let t = clean(up.textContent);
      for (const c of inner) if (attr(c, ATTR) != null && clean(c.textContent)) t = clean(t.replace(clean(c.textContent), " ")); // never our own text
      if (t.length > 120 || !t.toUpperCase().includes(pid)) break;
      if (/^H[1-6]$/.test(tagOf(up)) || inner.some((d) => /^H[1-6]$/.test(tagOf(d)))) break; // the name is in there
      if (names.some((n) => t.includes(n))) break;
      const hu = rectOf(up);
      if (h0 && hu && num(h0.height) && num(hu.height) && h0.height > 0 && hu.height > 2.6 * h0.height) break; // more than this one line
      line = up;
    }
    return line.parentNode ? line : null;
  }
  function lifespanLine(all, pid, btn) {
    if (!pid) return null;
    // v1.1.7 — before FamilySearch's View Relationship button is there (the header draws its
    // name and life span first), the line is found from the ID's marker alone, so that the
    // empty line can be put in at the very moment the header appears.
    if (!btn) {
      const leaf = headerPid(all, pid);
      return leaf ? lineAround(leaf, pid, null) : null;
    }
    const ends = (el) => {
      const t = clean(el.textContent);
      return t.length <= 80 && t.toUpperCase().endsWith(pid);
    };
    // Leaves first (their text is short, so this is cheap on a big page). Only when no leaf ends
    // with the PID — it is bare text beside other elements — the small elements near the button.
    const isLeaf = (el) => (typeof el.childElementCount === "number" ? el.childElementCount === 0 : !(el.children && el.children.length));
    const ok = (el) => attr(el, ATTR) == null && !/^(TITLE|SCRIPT|STYLE)$/.test(tagOf(el)) && ends(el) && shown(el) && !inside(btn, el) && !inside(el, btn);
    let leaves = all.filter((el) => isLeaf(el) && ok(el));
    // FamilySearch's own marker for the ID in the header (seen live 2026-12-25: a button
    // data-testid="pid", aria-label "<PID>, Select to copy.")
    if (!leaves.length) leaves = all.filter((el) => attr(el, "data-testid") === "pid" && clean(el.textContent).toUpperCase().includes(pid) && shown(el) && !inside(el, btn));
    if (!leaves.length) {
      let scope = btn;
      for (let i = 0; i < 6 && scope.parentNode && tagOf(scope.parentNode) && tagOf(scope.parentNode) !== "BODY"; i++) scope = scope.parentNode;
      const small = descendants(scope).filter((el) => !isLeaf(el) && (el.children ? el.children.length : 0) <= 8 && ok(el));
      leaves = small.filter((el) => !small.some((o) => o !== el && inside(o, el)));
    }
    if (!leaves.length) return null;
    // the one nearest the button in the page's structure, and not below it
    const br = rectOf(btn);
    const steps = (el) => {
      let n = 0;
      for (let up = btn.parentNode; up && n < 40; up = up.parentNode, n++) if (inside(el, up)) return n;
      return 99;
    };
    const near = leaves
      .filter((el) => {
        const r = rectOf(el);
        return !(br && r && num(br.top) && num(r.top) && num(r.bottom)) || (r.top <= br.top + 10 && br.top - r.bottom <= 300);
      })
      .map((el) => ({ el, n: steps(el) }))
      .sort((a, b) => a.n - b.n)[0];
    if (!near || near.n > 8) return null;
    return lineAround(near.el, pid, btn);
  }
  // The look of FamilySearch's own life span text, read from the page, so the line under it
  // matches. `empty`: the line is there but shows nothing yet — kept so that the header does not
  // jump when the answer arrives.
  function lineStyle(line, pid, empty) {
    let font = "font-family:inherit;font-size:16px;font-weight:400;line-height:1.4;color:#4a4f54";
    try {
      const leaf = [line].concat(descendants(line)).find((el) => !descendants(el).length && clean(el.textContent) && !clean(el.textContent).toUpperCase().endsWith(pid) && /[A-Za-z0-9]/.test(el.textContent)) || line;
      const cs = typeof getComputedStyle === "function" ? getComputedStyle(leaf) : null;
      if (cs && cs.fontSize) font = `font-family:${cs.fontFamily};font-size:${cs.fontSize};font-weight:${cs.fontWeight};line-height:${cs.lineHeight};color:${cs.color}`;
    } catch (_) {
      /* the defaults above */
    }
    return ["display:block", "width:fit-content", "margin:2px 0 0", "padding:0", font, "background:none", "border:0", empty ? "visibility:hidden;pointer-events:none" : "cursor:pointer"].join(";");
  }

  // One chip — under the life span line, else right after the button's place in its row; any
  // other copy goes. Returns the text shown, or null.
  function sync() {
    const all = everyElement();
    const pid = currentPid();
    const btn = pid ? findButton(all) : null;
    state.last = { pid, btn };
    // a mark from the moment of the quiet press, before the page's request is even heard
    const text = pid ? textFor(state.known.get(pid)) || (state.auto && state.auto.pid === pid ? "…" : null) : null;
    const under = pid ? lifespanLine(all, pid, btn) : null;
    const anchor = under || (btn ? cellOf(btn) : null);
    const want = text || (under ? "\u00a0" : null);
    const css = under ? lineStyle(under, pid, !text) : CHIP_STYLE;
    let keep = null;
    for (const c of chipsIn(all)) {
      if (want && anchor && !keep && anchor.nextSibling === c) keep = c;
      else {
        try {
          c.remove();
        } catch (_) {
          /* ignore */
        }
      }
    }
    if (!want || !anchor || !anchor.parentNode) return null;
    if (!keep) {
      keep = makeChip();
      try {
        anchor.parentNode.insertBefore(keep, anchor.nextSibling);
      } catch (_) {
        return null;
      }
    }
    if (keep.textContent !== want) keep.textContent = want;
    if (attr(keep, "style") !== css) keep.setAttribute("style", css);
    if (attr(keep, "data-fsse-place") !== (under ? "line" : "row")) keep.setAttribute("data-fsse-place", under ? "line" : "row");
    if (attr(keep, "data-fsse-pid") !== pid) keep.setAttribute("data-fsse-pid", pid);
    if (!text) return null;
    const line = `${pid} "${text}" ${under ? "under the life span" : "beside the View Relationship button"}`;
    if (line !== state.logged) {
      state.logged = line;
      log(`relation: shown — ${line}${under ? ` (the line: ${sketch(under)}, in ${sketch(under.parentNode)})` : ""}`);
    }
    return text;
  }

  // ---- findings (Console diagnostics on) ----------------------------------------------------
  // One element as a short word: tag, id, FamilySearch's marker, role and what says "dialog".
  function sketch(el) {
    if (!el) return "(none)";
    let s = tagOf(el).toLowerCase() || "?";
    const id = attr(el, "id");
    if (id) s += "#" + clean(id).slice(0, 40);
    const tid = attr(el, "data-testid");
    if (tid) s += `[testid=${clean(tid).slice(0, 50)}]`;
    for (const a of ["role", "aria-modal", "aria-hidden", "aria-label", "inert", "open", "tabindex"]) {
      const v = attr(el, a);
      if (v != null) s += `[${a}${v === "" ? "" : "=" + clean(v).slice(0, 40)}]`;
    }
    return s;
  }
  const styleWord = (el) => {
    const s = clean(attr(el, "style"));
    return s ? ` style="${s.slice(0, 120)}"` : "";
  };
  function findDialog(all) {
    const els = all || everyElement();
    return els.find((el) => attr(el, "data-testid") === DIALOG_ID && shown(el)) || els.find((el) => attr(el, "id") === DIALOG_ID && shown(el)) || null;
  }
  // How the viewer's dialog sits in the page: its ancestors up to <body>, the element under
  // <body> that holds it, <body>'s own state, the controls that could close it, the focus.
  // No text of the dialog is read (it names people).
  function describeDialog(dlg) {
    const chain = [];
    let top = dlg;
    for (let el = dlg, i = 0; el && i < 25; el = el.parentNode, i++) {
      if (tagOf(el) === "BODY" || tagOf(el) === "HTML" || !tagOf(el)) break;
      chain.push(sketch(el) + styleWord(el));
      top = el;
    }
    const body = typeof document !== "undefined" ? document.body : null;
    const kids = body && body.children ? Array.from(body.children) : [];
    const closers = [];
    try {
      const scope = top && typeof top.querySelectorAll === "function" ? Array.from(top.querySelectorAll("button, [role=button], a")) : [];
      for (const b of scope) {
        const word = clean(attr(b, "aria-label") || attr(b, "title") || b.textContent).slice(0, 30);
        const tid = attr(b, "data-testid") || "";
        if (/close|cancel|dismiss|done/i.test(word) || /close|cancel|dismiss/i.test(tid)) closers.push(`${sketch(b)} "${word}"`);
        if (closers.length >= 6) break;
      }
    } catch (_) {
      /* ignore */
    }
    return [
      `dialog → body: ${chain.join(" ← ") || "(not found)"}`,
      `under body: ${kids.length} element(s), the dialog's is no. ${kids.indexOf(top) + 1}: ${sketch(top)}${styleWord(top)}`,
      `others under body: ${kids.filter((k) => k !== top && tagOf(k) !== "SCRIPT" && tagOf(k) !== "STYLE").slice(0, 8).map((k) => sketch(k) + styleWord(k)).join(" | ") || "(none)"}`,
      `body: ${sketch(body)}${styleWord(body)}`,
      `could close it: ${closers.join(" | ") || "(no close control recognised)"}`,
      `focus: ${sketch(typeof document !== "undefined" ? document.activeElement : null)}`,
    ].join("\n  ");
  }
  function findings() {
    if (FSSE.DEBUG !== true && !trial()) return;
    const dlg = findDialog();
    if (dlg) {
      const d = describeDialog(dlg);
      if (d !== state.dialog) {
        state.dialog = d;
        log("relation: FamilySearch's relationship viewer is open —\n  " + d);
      }
      state.dialogOpen = true;
    } else if (state.dialogOpen) {
      state.dialogOpen = false;
      state.dialog = "";
      log(`relation: the viewer has closed — focus now: ${sketch(typeof document !== "undefined" ? document.activeElement : null)}`);
    }
  }

  // ---- the quiet press (step 2) --------------------------------------------------------------
  const doc = () => (typeof document !== "undefined" ? document : null);
  const connected = (el) => {
    const d = doc();
    return !!el && !!d && !!d.body && inside(el, d.body);
  };
  // FamilySearch's viewer by its own marker, present in the page (shown, or hidden by us).
  function viewerNow() {
    const d = doc();
    if (!d) return null;
    try {
      if (typeof d.querySelector === "function") return d.querySelector(`[data-testid="${DIALOG_ID}"], #${DIALOG_ID}`) || null;
    } catch (_) {
      /* fall through to the scan */
    }
    return everyElement().find((el) => attr(el, "data-testid") === DIALOG_ID || attr(el, "id") === DIALOG_ID) || null;
  }
  // Every dialog-like element in the page, open or not, FamilySearch's or another's.
  function dialogsNow() {
    const d = doc();
    if (!d) return [];
    const is = (el) => /^(alert)?dialog$/.test(attr(el, "role") || "") || attr(el, "aria-modal") === "true" || (tagOf(el) === "DIALOG" && attr(el, "open") != null);
    try {
      if (typeof d.querySelectorAll === "function") return Array.from(d.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]'));
    } catch (_) {
      /* fall through to the scan */
    }
    return everyElement().filter(is);
  }
  const inView = (el) => {
    try {
      const w = (typeof window !== "undefined" && window.innerWidth) || 0;
      const h = (typeof window !== "undefined" && window.innerHeight) || 0;
      if (!w || !h) return true;
      const r = el.getBoundingClientRect();
      return r.right > 0 && r.bottom > 0 && r.left < w && r.top < h;
    } catch (_) {
      return true;
    }
  };
  const ariaHidden = (el) => {
    for (let e = el, i = 0; e && i < 40; e = e.parentNode, i++) if (attr(e, "aria-hidden") === "true" || attr(e, "inert") != null) return true;
    return false;
  };
  // A MODAL dialog the user can see: no press while one is up. A panel that merely carries the
  // dialog role, a drawer parked off screen or one marked hidden does not count — any of those,
  // always present on the page, would hold every press back.
  function modalNow() {
    return dialogsNow().find((el) => (attr(el, "aria-modal") === "true" || tagOf(el) === "DIALOG") && shown(el) && inView(el) && !ariaHidden(el)) || null;
  }
  function typing() {
    const d = doc();
    const f = d && d.activeElement;
    if (!f) return false;
    const t = tagOf(f);
    const ce = attr(f, "contenteditable");
    return t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || ce === "" || ce === "true" || f.isContentEditable === true;
  }
  // Out of sight, still in the page: opacity 0 keeps the viewer's own focus handling and its
  // measuring intact (display:none or visibility:hidden would not). What is changed is noted
  // and put back by unhide().
  function hideEl(a, el) {
    if (!el || !tagOf(el) || tagOf(el) === "BODY" || tagOf(el) === "HTML") return;
    let rec = a.hidden.find((h) => h.el === el);
    try {
      if (el.style && typeof el.style.setProperty === "function") {
        if (!rec) {
          rec = { el, prior: ["opacity", "pointer-events"].map((k) => [k, el.style.getPropertyValue(k), el.style.getPropertyPriority(k)]) };
          a.hidden.push(rec);
        }
        if (el.style.getPropertyValue("opacity") !== "0" || el.style.getPropertyPriority("opacity") !== "important") el.style.setProperty("opacity", "0", "important");
        if (el.style.getPropertyValue("pointer-events") !== "none" || el.style.getPropertyPriority("pointer-events") !== "important") el.style.setProperty("pointer-events", "none", "important");
      } else {
        if (!rec) {
          rec = { el, attr: attr(el, "style") };
          a.hidden.push(rec);
        }
        const cur = attr(el, "style") || "";
        if (!cur.includes(HIDE_CSS)) el.setAttribute("style", (cur.trim() ? cur.trim().replace(/;$/, "") + ";" : "") + HIDE_CSS);
      }
    } catch (_) {
      /* ignore */
    }
  }
  function unhide(a) {
    for (const r of a.hidden) {
      try {
        if (r.prior) {
          for (const [k, v, p] of r.prior) {
            if (v) r.el.style.setProperty(k, v, p || "");
            else r.el.style.removeProperty(k);
          }
        } else if (r.attr == null) r.el.removeAttribute("style");
        else r.el.setAttribute("style", r.attr);
      } catch (_) {
        /* ignore */
      }
    }
    a.hidden = [];
  }
  // A style rule for the viewer by its marker, in place before the press: it applies from the
  // viewer's first paint, whatever the timing of the observer below.
  function addStyle(a) {
    try {
      const d = doc();
      const s = d.createElement("style");
      s.setAttribute(ATTR, "hide");
      s.textContent = `[data-testid="${DIALOG_ID}"], #${DIALOG_ID} { ${HIDE_CSS} }`;
      (d.head || d.documentElement || d.body).appendChild(s);
      a.style = s;
    } catch (_) {
      /* ignore */
    }
  }
  // What holds the viewer: the highest element above it that does not hold the button too — its
  // own layer under <body>, or its wrapper inside the page.
  function holderOf(v, btn) {
    let top = v;
    for (let el = v.parentNode, i = 0; el && i < 40; el = el.parentNode, i++) {
      const t = tagOf(el);
      if (!t || t === "BODY" || t === "HTML" || inside(btn, el)) break;
      top = el;
    }
    return top;
  }
  // An empty element added under <body> since the press: a backdrop of the viewer's.
  function hideBackdrops(a) {
    const d = doc();
    const kids = d && d.body && d.body.children ? Array.from(d.body.children) : [];
    for (const k of kids) {
      if (a.bodyKids.has(k) || tagOf(k) !== "DIV" || attr(k, ATTR) != null || attr(k, "data-fsse-id") != null || /^fsse/i.test(attr(k, "id") || "")) continue;
      if (clean(k.textContent) === "") hideEl(a, k);
    }
  }
  // The viewer's own close control: a button called "Close", else one marked as a close button.
  function closeControl(scope) {
    const word = (b) => clean(attr(b, "aria-label") || attr(b, "title") || b.textContent);
    const all = buttonsIn(scope).filter((b) => attr(b, ATTR) == null);
    return all.find((b) => /^close\b/i.test(word(b)) && word(b).length <= 20) || all.find((b) => /(^|[-_])close([-_]|$)/i.test(attr(b, "data-testid") || "")) || null;
  }
  function sendEscape(target) {
    try {
      const init = { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true };
      const ev = typeof KeyboardEvent === "function" ? new KeyboardEvent("keydown", init) : Object.assign({ type: "keydown" }, init);
      if (target && typeof target.dispatchEvent === "function") {
        target.dispatchEvent(ev);
        return true;
      }
    } catch (_) {
      /* ignore */
    }
    return false;
  }
  // Close the viewer: its close control first, Escape next, in turn.
  function tryClose(a) {
    a.lastTry = nowMs();
    const scope = a.holder && connected(a.holder) ? a.holder : a.viewer;
    const c = a.tries % 2 === 0 ? closeControl(scope) : null;
    a.tries++;
    if (c) {
      log(`relation: quiet press — closing the viewer by ${sketch(c)}`);
      try {
        c.click();
        return;
      } catch (_) {
        /* fall through to Escape */
      }
    }
    const d = doc();
    const f = d && d.activeElement && inside(d.activeElement, scope) ? d.activeElement : null;
    log("relation: quiet press — closing the viewer with Escape");
    sendEscape(f || a.viewer);
  }
  // FamilySearch hands the keyboard focus back to its button when the viewer closes — a moment
  // AFTER the viewer has gone, which left the button with a focus ring the user never asked for
  // (Kevin's look at v1.1.3). From the press until a little after the end, focus that lands on
  // the button is let go again. The guard ends at once when the user clicks or presses a key:
  // their own focus is theirs.
  function isRelButton(t) {
    for (let e = t, i = 0; e && i < 5; e = e.parentNode, i++) if (attr(e, "data-testid") === BUTTON_ID) return true;
    return false;
  }
  function guardFocus(a) {
    const d = doc();
    if (!d || typeof d.addEventListener !== "function") return;
    if (state.stopGuard) state.stopGuard(); // one guard at a time
    const onFocus = (e) => {
      try {
        const t = e && e.target;
        if (t && (isRelButton(t) || (a.btn && inside(t, a.btn))) && typeof t.blur === "function") {
          t.blur();
          log("relation: quiet press — FamilySearch handed the focus back to its button; let go again");
        }
      } catch (_) {
        /* ignore */
      }
    };
    const stop = () => {
      try {
        d.removeEventListener("focusin", onFocus, true);
        d.removeEventListener("pointerdown", stop, true);
        d.removeEventListener("keydown", onKey, true);
      } catch (_) {
        /* ignore */
      }
      a.stopGuard = null;
      if (state.stopGuard === stop) state.stopGuard = null;
    };
    const onKey = (e) => {
      if (e && e.isTrusted === false) return; // our own Escape
      stop();
    };
    d.addEventListener("focusin", onFocus, true);
    d.addEventListener("pointerdown", stop, true);
    d.addEventListener("keydown", onKey, true);
    a.stopGuard = stop;
    state.stopGuard = stop;
  }
  function finish(a, problem) {
    if (state.auto === a) state.auto = null;
    if (a.stopGuard) {
      if (!state.noTimers && typeof setTimeout === "function") setTimeout(() => a.stopGuard && a.stopGuard(), FOCUS_GUARD_MS);
      else if (problem) a.stopGuard();
    }
    try {
      if (a.obs) a.obs.disconnect();
    } catch (_) {
      /* ignore */
    }
    try {
      if (a.timer) clearTimeout(a.timer);
    } catch (_) {
      /* ignore */
    }
    unhide(a);
    try {
      if (a.style) a.style.remove();
    } catch (_) {
      /* ignore */
    }
    // FamilySearch hands the focus back to its button when the viewer closes: let it go again.
    try {
      const d = doc();
      const f = d && d.activeElement;
      if (f && f !== a.focusBefore && inside(f, a.btn) && typeof f.blur === "function") f.blur();
    } catch (_) {
      /* ignore */
    }
    if (a.retry && !problem) {
      state.again.set(a.pid, (state.again.get(a.pid) || 0) + 1);
      state.tried.delete(a.pid);
      state.live = null;
      log(`relation: quiet press for ${a.pid} — FamilySearch's button still asked about ${a.other}; one more press when the page has caught up`);
    } else if (problem) {
      state.autoOff = true;
      log(`relation: quiet press for ${a.pid} — ${problem}. No further quiet press in this tab until the page is loaded again; the text follows your own click on View Relationship.`);
    } else log(`relation: quiet press for ${a.pid} — the viewer was opened out of sight and closed again, ${nowMs() - a.at} ms in all`);
    try {
      sync();
    } catch (_) {
      /* ignore */
    }
  }
  // One step of the quiet press under way: keep the viewer out of sight, close it once the
  // page's request is under way, give up when something is not as expected.
  function autoStep() {
    const a = state.auto;
    if (!a) return;
    const now = nowMs();
    let v = a.viewer && connected(a.viewer) ? a.viewer : null;
    if (!v) {
      // by FamilySearch's marker; failing that, a dialog that was not in the page before the press
      v = viewerNow() || (a.saw ? null : dialogsNow().find((el) => !a.dialogsBefore.has(el)) || null);
      a.viewer = v;
    }
    if (v) {
      if (!a.saw) {
        a.saw = true;
        a.sawAt = now;
        if (FSSE.DEBUG === true || trial()) log(`relation: quiet press — the viewer appeared after ${now - a.at} ms —\n  ` + describeDialog(v));
      }
      a.holder = connected(a.btn) ? holderOf(v, a.btn) : v;
      hideEl(a, a.holder);
      hideEl(a, v);
    }
    hideBackdrops(a);
    for (const r of a.hidden.slice()) if (connected(r.el)) hideEl(a, r.el); // a re-render may have reset the style
    const heard = state.known.get(a.pid);
    if (heard && !a.heardAt) a.heardAt = now;
    if (a.phase === "pressed") {
      if (v && (heard || a.other)) {
        // a.other: the page asked about ANOTHER person — the button still belonged to the page
        // left a moment ago. Close, and let this person have one more press later.
        if (!heard) a.retry = true;
        a.phase = "closing";
        a.closeAt = now;
        tryClose(a);
      } else if (!v && heard && a.saw) finish(a, null); // it has closed by itself
      else if (!v && heard && now - a.heardAt > 600) {
        sendEscape((doc() && doc().activeElement) || (doc() && doc().body));
        finish(a, "the page's request was heard but the viewer was not recognised (it may be open: close it yourself)");
      } else if (v && now - a.sawAt > VIEWER_WAIT_MS) {
        a.phase = "closing";
        a.closeAt = now;
        a.problem = "the viewer opened but the page sent no relationship request";
        tryClose(a);
      } else if (!v && now - a.at > PRESS_WAIT_MS) finish(a, "neither the viewer nor a request appeared after the press");
      return;
    }
    if (!v) return void finish(a, a.problem || null);
    if (now - a.closeAt > CLOSE_GIVE_UP_MS) return void finish(a, "the viewer did not close — it is shown again, close it yourself");
    if (now - a.lastTry >= CLOSE_RETRY_MS) tryClose(a);
  }
  function poll() {
    const a = state.auto;
    if (!a) return;
    autoStep();
    if (state.auto === a && !state.noTimers && typeof setTimeout === "function") a.timer = setTimeout(poll, POLL_MS);
  }
  // Press FamilySearch's button for this person, once, when nothing is known and nothing is in
  // the way. Returns true when the press was made.
  // Why no press is made, said once per reason.
  function held(pid, why) {
    if (state.heldWhy === pid + why) return;
    state.heldWhy = pid + why;
    log(`relation: quiet press for ${pid} held back — ${why}`);
  }
  function maybePress(pid, btn) {
    if (!btn) state.live = null;
    if (QUIET_PRESS && pid && !btn && !state.auto && !state.autoOff && !state.known.has(pid) && !state.tried.has(pid)) {
      const marked = everyElement().filter((el) => attr(el, "data-testid") === BUTTON_ID);
      held(pid, `FamilySearch's View Relationship button is not there yet (marked elements: ${marked.length}, shown: ${marked.filter(shown).length}, enabled: ${marked.filter((el) => !disabled(el)).length})`);
    }
    if (!QUIET_PRESS || state.autoOff || state.auto || !pid || !btn) return false;
    const now = nowMs();
    if (!state.live || state.live.pid !== pid) state.live = { pid, at: now };
    if (state.known.has(pid) || state.tried.has(pid)) return false;
    const wait = Math.max(SETTLE_MS - (now - state.live.at), ASK_GRACE_MS - (now - state.askedAt));
    if (wait > 0) {
      // nothing else may wake us once the page has gone quiet
      if (!state.noTimers && !state.wake && typeof setTimeout === "function") {
        state.wake = setTimeout(() => {
          state.wake = null;
          tick();
        }, wait + 20);
      }
      return false;
    }
    const d = doc();
    if (!d) return false;
    const modal = modalNow();
    const open = viewerNow();
    const why = d.visibilityState === "hidden" ? "the tab is hidden" : typing() ? `the focus is in a text box (${sketch(d.activeElement)})` : open && shown(open) ? "the viewer is already open" : modal ? `another dialog is open: ${sketch(modal)}` : "";
    if (why) {
      held(pid, why);
      return false;
    }
    if ((state.again.get(pid) || 0) > 1) return false;
    state.tried.add(pid);
    const a = { pid, btn, at: now, phase: "pressed", hidden: [], bodyKids: new Set(), viewer: null, holder: null, saw: false, tries: 0, lastTry: 0, closeAt: 0, heardAt: 0, problem: "", focusBefore: d.activeElement || null, obs: null, timer: null, style: null };
    state.auto = a;
    addStyle(a);
    a.bodyKids = new Set(d.body && d.body.children ? Array.from(d.body.children) : []);
    a.dialogsBefore = new Set(dialogsNow());
    guardFocus(a);
    try {
      if (typeof MutationObserver === "function" && d.body) {
        a.obs = new MutationObserver(() => autoStep());
        a.obs.observe(d.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
      }
    } catch (_) {
      /* the poll below still runs */
    }
    log(`relation: quiet press for ${pid} — pressing FamilySearch's View Relationship button (${sketch(btn)}, in ${sketch(cellOf(btn))}), its viewer kept out of sight`);
    if (!press(btn)) {
      finish(a, "the button could not be pressed");
      return false;
    }
    poll();
    try {
      sync(); // the mark beside the button, at once
    } catch (_) {
      /* ignore */
    }
    return true;
  }

  // ---- wiring -----------------------------------------------------------------------------
  function request() {
    try {
      window.postMessage({ source: FROM_EXT, type: "FSSE_RELATION_REQUEST" }, location.origin);
    } catch (_) {
      /* ignore */
    }
  }
  // What the page-world script heard for one person.
  function receive(d) {
    const pid = String((d && d.pid) || "").toUpperCase();
    if (!pid || !d.state) return false;
    const v = { state: String(d.state), text: clean(d.text), kin: clean(d.kin), status: Number(d.status) || 0, shape: String(d.shape || ""), line: clean(d.line).replace(/[()]/g, "").slice(0, MAX_LINE), why: clean(d.why).slice(0, 200) };
    state.known.set(pid, v);
    const what =
      v.state === "found"
        ? `found "${v.text}"${v.kin ? ` (target: ${v.kin})` : ""}; common ancestors: ${v.line ? `"${v.line}"` : "none shown"}${v.why ? ` — ${v.why}` : ""}`
        : v.state === "none" ? "no relationship found (HTTP 204)" : v.state === "asked" ? "the page is asking" : `no answer (HTTP ${v.status || "?"})`;
    log(`relation: ${pid} — ${what}${v.shape ? `; the answer's shape: ${v.shape}` : ""}`);
    if (state.auto) {
      if (pid !== state.auto.pid) state.auto.other = pid;
      autoStep(); // the request is under way: the hidden viewer can close
    }
    return true;
  }
  // v1.1.7 — the empty line is put in at the very moment FamilySearch draws the header, from a
  // MutationObserver (it runs before the screen repaints). The regular tick comes about a third
  // of a second later; a line added then moved the name and life span up a little, since the
  // name's block is centred beside the portrait (Kevin: "a small jump"). Two cheap lookups per
  // batch of changes, and at most one full look between two ticks.
  function fastLook() {
    try {
      if (state.fastBusy || state.fastTried || !enabled()) return;
      const d = doc();
      const pid = currentPid();
      if (!d || !pid || typeof d.querySelector !== "function") return;
      const c = d.querySelector(`[${ATTR}="chip"]`);
      if (c && attr(c, "data-fsse-pid") === pid && attr(c, "data-fsse-place") === "line") return; // in place
      if (!d.querySelector('[data-testid="pid"]')) return; // the header has not drawn its line yet
      state.fastBusy = true;
      state.fastTried = true;
      sync();
    } catch (_) {
      /* the regular tick will do it */
    } finally {
      state.fastBusy = false;
    }
  }
  function tick() {
    state.fastTried = false;
    if (FSSE.settings && FSSE.settings.loaded === false) return;
    if (!enabled()) {
      if (state.auto) finish(state.auto, null);
      if (state.on) {
        const n = removeAll();
        if (n) log("relation: switched off in the settings — the text beside View Relationship is removed");
        state.logged = "";
      }
      state.on = false;
      return;
    }
    state.on = true;
    if (!state.asked) {
      state.asked = true;
      state.askedAt = nowMs();
      request();
    }
    sync();
    if (state.auto) autoStep();
    else maybePress(state.last.pid, state.last.btn);
    findings();
  }
  function wire(win) {
    if (!win || typeof win.addEventListener !== "function") return;
    win.addEventListener("message", (e) => {
      // Same window AND same origin: the message comes from our page-world script, nowhere else.
      try {
        if (e.source !== win || e.origin !== win.location.origin) return;
        if (!e.data || e.data.source !== FROM_PAGE || e.data.type !== "FSSE_RELATION") return;
        if (receive(e.data)) tick();
      } catch (_) {
        /* ignore */
      }
    });
    try {
      if (typeof MutationObserver === "function" && typeof document !== "undefined" && document.body) new MutationObserver(fastLook).observe(document.body, { childList: true, subtree: true });
    } catch (_) {
      /* the regular tick still places the line */
    }
    // a tab that comes to the front may now make the press it held back
    try {
      if (typeof document !== "undefined" && typeof document.addEventListener === "function") document.addEventListener("visibilitychange", () => tick());
    } catch (_) {
      /* ignore */
    }
  }
  if (typeof window !== "undefined") wire(window);

  FSSE.relation = {
    tick, wire, receive, sync, enabled, findButton, cellOf, lifespanLine, fastLook, press, textFor, removeAll, currentPid, describeDialog, findDialog, sketch,
    maybePress, autoStep, viewerNow, modalNow, holderOf, closeControl,
    UNKNOWN_TEXT, BUTTON_ID, DIALOG_ID, ATTR, QUIET_PRESS, TRIAL_LOG, FOCUS_GUARD_MS, SETTLE_MS, ASK_GRACE_MS, PRESS_WAIT_MS, VIEWER_WAIT_MS, CLOSE_GIVE_UP_MS, _state: state,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = FSSE.relation;
})();
