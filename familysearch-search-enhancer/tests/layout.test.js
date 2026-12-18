// layout.test.js — the Search Records panel finder across FamilySearch's page layouts (v0.2.92):
// the classic wide card, the narrow-viewport third-party cluster, and the LABS person page
// (2026-09-21, Betsy Bellwood KHW2-6TP) where "Search Records" is a header button whose
// dropdown — FamilySearch Records · Full Text · Trees | Ancestry · MyHeritage · Findmypast ·
// Geneanet · Storied · Filae · Google — exists only while open, beside a HIDDEN copy of the
// narrow-layout panel. Run: node tests/run.js layout
const path = require("path");
const SRC = path.join(__dirname, "..", "src");

let fails = 0;
const check = (name, cond, extra) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond || extra == null ? "" : "\n      → " + extra}`);
  if (!cond) fails++;
};

// ---- fake DOM: children/parent, concatenated text, querySelectorAll("*" | "a[href]"), contains,
// visibility, inline style, attributes, href, deep clone (v0.2.101 — the hidden-anchor clone) --
function el(tag, kids, opts) {
  const n = {
    tagName: tag.toUpperCase(), children: [], parentElement: null, _text: "", _hidden: !!(opts && opts.hidden), _attrs: {},
    style: {}, href: opts && typeof opts.href === "string" ? opts.href : "", isConnected: true,
    click() { this._clicks = (this._clicks || 0) + 1; },
    get childElementCount() { return this.children.length; },
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); },
    set textContent(v) { this._text = String(v); this.children = []; },
    querySelectorAll(sel) {
      const out = [];
      (function walk(x) { for (const c of x.children) { out.push(c); walk(c); } })(this);
      if (sel === "*") return out;
      if (sel === "a[href]") return out.filter((x) => x.tagName === "A" && x.href);
      // v1.0.6: a tag list ("style, script, title, desc") and a bare attribute test ("[data-fsse-sim]").
      if (/^[a-z]+(\s*,\s*[a-z]+)*$/.test(sel)) { const tags = sel.split(/\s*,\s*/); return out.filter((x) => tags.includes(x.tagName.toLowerCase())); }
      const attr = /^\[([\w-]+)\]$/.exec(sel);
      if (attr) return out.filter((x) => attr[1] in x._attrs);
      return [];
    },
    get nextElementSibling() { const p = this.parentElement; if (!p) return null; return p.children[p.children.indexOf(this) + 1] || null; },
    after(node) { const p = this.parentElement; node.remove(); node.parentElement = p; p.children.splice(p.children.indexOf(this) + 1, 0, node); },
    remove() { const p = this.parentElement; if (!p) return; p.children.splice(p.children.indexOf(this), 1); this.parentElement = null; },
    // v1.0.35: an element is appended as the last child; a text node (document.createTextNode) joins the text.
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    replaceWith(node) { const p = this.parentElement; if (!p) return; node.parentElement = p; p.children.splice(p.children.indexOf(this), 1, node); this.parentElement = null; },
    appendChild(node) { if (node && node._isText) { this._text += node.text; return node; } if (node.parentElement) node.remove(); node.parentElement = this; this.children.push(node); return node; },
    contains(other) { for (let x = other; x; x = x.parentElement) if (x === this) return true; return false; },
    isShown() { for (let x = this; x; x = x.parentElement) if (x._hidden) return false; return true; },
    getBoundingClientRect() { return this.isShown() ? { width: 200, height: 24 } : { width: 0, height: 0 }; },
    checkVisibility() { return this.isShown(); },
    getClientRects() { return this.isShown() ? [{}] : []; },
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    removeAttribute(k) { delete this._attrs[k]; if (k === "href") this.href = ""; },
    cloneNode(deep) {
      const c = el(tag, [], { hidden: this._hidden, href: this.href });
      c._text = this._text;
      c._attrs = { ...this._attrs };
      c.style = { ...this.style };
      if (deep) for (const k of this.children) { const kc = k.cloneNode(true); kc.parentElement = c; c.children.push(kc); }
      return c;
    },
  };
  for (const k of kids || []) {
    if (typeof k === "string") n._text += k;
    else { k.parentElement = n; n.children.push(k); }
  }
  return n;
}
// A native entry row; `href` only when given as a string (".map(li)" passes the index).
const li = (label, href) => el("li", [el("a", [el("img", []), el("span", [label])], { href: typeof href === "string" ? href : "" })]);
// The native FamilySearch search link as the classic card's "FamilySearch" row / the Labs
// dropdown's "FamilySearch Records" entry carry it (v0.2.101: both are replaced by our menu).
const NATIVE_URL = "https://www.familysearch.org/search/record/results?q.givenName=Betsy&q.surname=Bellwood&q.birthLikeDate.from=1850&treeref=KHW2-6TP";

globalThis.document = el("body", []);
globalThis.location = { pathname: "/en/tree/person/details/KHW2-6TP", origin: "https://www.familysearch.org" };
require(path.join(SRC, "inject.js"));
FSSE.DEBUG = false;

// The hidden narrow-layout third-party panel (in the DOM on every layout).
const narrowPanel = () => el("div", [el("ul", ["Ancestry", "MyHeritage", "FindMyPast", "American Ancestors", "Filae", "Geneanet", "Storied", "All Third-Parties"].map(li))], { hidden: true });
// The Labs dropdown (a portal at the end of the body while open).
const dropdown = () => el("div", [
  el("ul", [li("FamilySearch Records", NATIVE_URL), li("FamilySearch Full Text"), li("FamilySearch Trees")]),
  el("hr", []),
  el("ul", ["Ancestry", "MyHeritage", "Findmypast", "Geneanet", "Storied", "Filae", "Google"].map(li)),
]);
const labsHeader = () => el("div", [el("span", ["Quality Score:"]), el("button", ["High"]), el("button", [el("svg", []), el("span", ["Search Records"])]), el("button", ["Tools"]), el("button", ["Opt-Out of Experiment"])]);
const bigPageText = () => el("p", ["Vitals Name Betsy Bellwood Birth 6 September 1850 York Death 31 March 1915 Newcastle Family Members Spouses and Children Parents and Siblings Other Information Residence ".repeat(6)]);

// ---- Labs page, dropdown CLOSED: only the hidden panel exists → nothing to inject into ------
globalThis.document = el("body", [labsHeader(), bigPageText(), narrowPanel()]);
check("labs, dropdown closed: no section (the hidden panel is ignored)", FSSE.findSection() === null);
check("layout detected as labs", FSSE._layout === "labs");

// ---- Labs page, dropdown OPEN: the whole dropdown (FS group + third parties) is the section --
const dd = dropdown();
globalThis.document = el("body", [labsHeader(), bigPageText(), narrowPanel(), dd]);
const section = FSSE.findSection();
check("labs, dropdown open: the dropdown is picked, expanded from its third-party list to the whole menu", section === dd, section && section.textContent.slice(0, 60));
const trees = FSSE.findEntryByLabel(section, "FamilySearch Trees");
check("findEntryByLabel: 'FamilySearch Trees' → its <li> (the FS group counts as an entry list)", trees && trees.tagName === "LI" && trees.textContent === "FamilySearch Trees", trees && trees.tagName + " " + trees.textContent);
const anc = FSSE.findEntryByLabel(section, "Ancestry");
check("findEntryByLabel: 'Ancestry' → its <li> in the third-party list", anc && anc.tagName === "LI" && anc.textContent === "Ancestry");
check("findEntryByLabel: 'Findmypast' present (labs spelling), 'FindMyPast' only in the hidden panel", !!FSSE.findEntryByLabel(section, "Findmypast") && !FSSE.findEntryByLabel(section, "FindMyPast"));
check("no bare 'FamilySearch' entry in the labs dropdown (fs-records falls to 'FamilySearch Trees')", !FSSE.findEntryByLabel(section, "FamilySearch"));

// ---- Legacy wide layout: the classic "Search Records" card beats the hidden panel ---------
const card = el("div", [el("h3", ["Search Records"]), el("ul", [li("FamilySearch", NATIVE_URL), ...["Ancestry", "MyHeritage", "Findmypast", "Geneanet", "Storied", "Google"].map((l) => li(l))]), el("a", ["Search Trees"])]);
globalThis.document = el("body", [el("div", [el("span", ["Quality Score:"]), el("span", ["Medium"])]), bigPageText(), card, narrowPanel()]);
const legacy = FSSE.findSection();
check("legacy: the classic card is picked via its heading", legacy === card);
check("layout detected as legacy", FSSE._layout === "legacy");
check("legacy: 'FamilySearch' anchor → its <li>", FSSE.findEntryByLabel(legacy, "FamilySearch").tagName === "LI");

// ---- Narrow legacy layout: only the third-party cluster, SHOWN → picked --------------------
const narrowShown = el("div", [el("ul", ["Ancestry", "MyHeritage", "FindMyPast", "American Ancestors", "Filae", "Geneanet", "Storied", "All Third-Parties"].map(li))]);
globalThis.document = el("body", [bigPageText(), narrowShown, el("div", [card], { hidden: true })]);
const narrow = FSSE.findSection();
check("narrow layout: the shown third-party cluster wins over the hidden classic card", narrow === narrowShown.children[0] || narrow === narrowShown, narrow && narrow.tagName);

// ---- The FS-only names count for the entry-list rule but never make a page a panel --------
const fsOnly = el("div", [el("ul", ["FamilySearch Records", "FamilySearch Full Text", "FamilySearch Trees"].map(li))]);
globalThis.document = el("body", [bigPageText(), fsOnly]);
check("an FS-only list alone (3 known names) is not a panel", FSSE.findSection() === null);

// ---- v0.2.93: a clone finds its label by the anchor's label PATH, so an OPEN menu row
// ("FreeBMD ▾") still relabels entries anchored on its closed text ("FreeBMD ▸") -----------
const mkRow = (text) => {
  const span = el("span", [text]);
  const row = el("li", [el("a", [el("img", []), span])]);
  return { row, span };
};
const anchorOpen = mkRow("FreeBMD ▾");
anchorOpen.row._fsseLabelLeaf = anchorOpen.span;
const cloneOfOpen = mkRow("FreeBMD ▾");
check("labelLeafIn: by the anchor's label path (menu open, anchored on the closed caret)", FSSE._labelLeafIn(cloneOfOpen.row, anchorOpen.row, "FreeBMD ▸") === cloneOfOpen.span);
const noPath = mkRow("FreeBMD ▾");
check("labelLeafIn: by text with the other caret when no path is known", FSSE._labelLeafIn(noPath.row, {}, "FreeBMD ▸") === noPath.span);
const native = mkRow("Findmypast");
check("labelLeafIn: a native anchor by exact text", FSSE._labelLeafIn(native.row, native.row, "Findmypast") === native.span);
check("labelLeafIn: unknown label → null (the caller appends the text)", FSSE._labelLeafIn(native.row, {}, "Nope") === null);
const rowIsLabel = el("li", ["Google"]);
rowIsLabel._fsseLabelLeaf = rowIsLabel;
check("labelLeafIn: a row that is its own label → the clone itself", FSSE._labelLeafIn(native.row, rowIsLabel, "Google") === native.row);

// ---- v0.2.101: the native entry the FamilySearch menu REPLACES — located on either layout
// with the URL its link carries (→ the menu's "Indexed Historical Records" entry), hidden
// while our row is present, and cloned WITHOUT the hiding -----------------------------------
const REPL = FSSE.SITES ? FSSE.SITES.find((s) => s.id === "fs-records").replaces : ["FamilySearch", "FamilySearch Records"];
const nLabs = FSSE.findNativeEntry(section, REPL);
check("findNativeEntry labs: the 'FamilySearch Records' <li> + the URL of its link", nLabs && nLabs.label === "FamilySearch Records" && nLabs.row.tagName === "LI" && nLabs.url === NATIVE_URL, JSON.stringify(nLabs && [nLabs.label, nLabs.url]));
const nLegacy = FSSE.findNativeEntry(legacy, REPL);
check("findNativeEntry legacy: the bare 'FamilySearch' row + its link", nLegacy && nLegacy.label === "FamilySearch" && nLegacy.row.tagName === "LI" && nLegacy.url === NATIVE_URL, JSON.stringify(nLegacy && [nLegacy.label, nLegacy.url]));
check("findNativeEntry narrow: null (the third-party cluster has no FamilySearch row)", FSSE.findNativeEntry(narrow, REPL) === null);
const noLink = el("div", [el("ul", [li("FamilySearch"), li("Ancestry"), li("MyHeritage")])]);
const nNoLink = FSSE.findNativeEntry(noLink, REPL);
check("findNativeEntry: a row with no link → url null (options() then uses a URL of its own)", nNoLink && nNoLink.label === "FamilySearch" && nNoLink.url === null, JSON.stringify(nNoLink && [nNoLink.label, nNoLink.url]));
const rowIsLink = el("div", [el("ul", [el("a", [el("span", ["FamilySearch"])], { href: NATIVE_URL }), el("a", [el("span", ["Ancestry"])]), el("a", [el("span", ["MyHeritage"])])])]);
check("findNativeEntry: the row itself an <a href> → its URL", FSSE.findNativeEntry(rowIsLink, REPL).url === NATIVE_URL);
check("findEntryByLabel quiet: an absent label → null, silently", FSSE.findEntryByLabel(narrow, "FamilySearch", true) === null);
check("setNativeHidden: hides with inline display:none + marker, reports the change", FSSE.setNativeHidden(nLegacy.row, true) === true && nLegacy.row.style.display === "none" && nLegacy.row.getAttribute("data-fsse-hidden") === "1");
check("setNativeHidden: idempotent", FSSE.setNativeHidden(nLegacy.row, true) === false);
nLegacy.row.style.display = ""; // a React re-render reset the style
check("setNativeHidden: re-applies display:none after a style reset", FSSE.setNativeHidden(nLegacy.row, true) === true && nLegacy.row.style.display === "none");
check("findEntryByLabel still finds the hidden row (text-based) — it stays the anchor", FSSE.findEntryByLabel(legacy, "FamilySearch") === nLegacy.row);
const { clone } = FSSE._cloneRow(nLegacy.row, null, "FamilySearch", "FamilySearch ▸");
check("cloneRow: the clone of the hidden native row is shown, unmarked and relabelled", clone.style.display === "" && clone.getAttribute("data-fsse-hidden") === null && clone.textContent === "FamilySearch ▸", JSON.stringify([clone.style.display, clone.getAttribute("data-fsse-hidden"), clone.textContent]));
check("cloneRow: the native link is stripped from the clone, the original keeps it", !clone.children[0].href && nLegacy.row.children[0].href === NATIVE_URL, clone.children[0].href);
check("setNativeHidden: restores (marker gone, display cleared)", FSSE.setNativeHidden(nLegacy.row, false) === true && nLegacy.row.style.display === "" && nLegacy.row.getAttribute("data-fsse-hidden") === null);
check("setNativeHidden: nothing to restore / null row → false", FSSE.setNativeHidden(nLegacy.row, false) === false && FSSE.setNativeHidden(null, true) === false);
// v0.2.133: the marker names the site that hid the row, so a menu switched off in the settings
// can restore its native entry by marker alone ([data-fsse-hidden="fs-records"]), panel or no panel.
check("setNativeHidden with a site id stamps it on the marker", FSSE.setNativeHidden(nLegacy.row, true, "fs-records") === true && nLegacy.row.getAttribute("data-fsse-hidden") === "fs-records" && nLegacy.row.style.display === "none");
check("…cloneRow still strips the stamped marker from a clone", FSSE._cloneRow(nLegacy.row, null, "FamilySearch", "FamilySearch ▸").clone.getAttribute("data-fsse-hidden") === null);
check("…and restoring clears it", FSSE.setNativeHidden(nLegacy.row, false) === true && nLegacy.row.getAttribute("data-fsse-hidden") === null && nLegacy.row.style.display === "");
check("FSSE.SETTINGS_PAGE is gone (v0.2.135 removed the in-page settings line; the toolbar popup and the options page are the doors)", FSSE.SETTINGS_PAGE === undefined);
// v0.2.102: the Ancestry menu replaces the native "Ancestry" row the same way — present on
// every layout, including the narrow third-party cluster.
const aLabs = FSSE.findNativeEntry(section, ["Ancestry"]);
check("findNativeEntry labs: the 'Ancestry' <li> in the third-party list (no link in this fixture → url null)", aLabs && aLabs.label === "Ancestry" && aLabs.row.tagName === "LI" && aLabs.row.textContent === "Ancestry" && aLabs.url === null, JSON.stringify(aLabs && [aLabs.label, aLabs.url]));
const aNarrow = FSSE.findNativeEntry(narrow, ["Ancestry"]);
check("findNativeEntry narrow: the cluster's 'Ancestry' row (the Ancestry menu hides it there too)", aNarrow && aNarrow.row.tagName === "LI" && aNarrow.row.textContent === "Ancestry");
check("findNativeEntry: hiding the Ancestry row leaves 'FamilySearch' / the other rows alone", FSSE.setNativeHidden(aLabs.row, true) && FSSE.findNativeEntry(section, REPL).row.style.display !== "none" && FSSE.findEntryByLabel(section, "MyHeritage").style.display !== "none");
// v0.2.104: the MyHeritage and Findmypast menus replace their native rows too — Findmypast
// is spelled "FindMyPast" on the narrow cluster, so that menu lists both casings.
const mhLabs = FSSE.findNativeEntry(section, ["MyHeritage"]);
check("findNativeEntry labs: the 'MyHeritage' row", mhLabs && mhLabs.row.tagName === "LI" && mhLabs.row.textContent === "MyHeritage");
const fmpLabs = FSSE.findNativeEntry(section, ["Findmypast", "FindMyPast"]);
check("findNativeEntry labs: 'Findmypast' (the labs/classic spelling) matches first", fmpLabs && fmpLabs.label === "Findmypast" && fmpLabs.row.textContent === "Findmypast");
const fmpNarrow = FSSE.findNativeEntry(narrow, ["Findmypast", "FindMyPast"]);
check("findNativeEntry narrow: falls to the cluster's 'FindMyPast' casing", fmpNarrow && fmpNarrow.label === "FindMyPast" && fmpNarrow.row.textContent === "FindMyPast");
check("findNativeEntry narrow: 'MyHeritage' present there too", !!FSSE.findNativeEntry(narrow, ["MyHeritage"]));
// v0.2.105: a native entry with no READABLE link — FamilySearch builds partner links at click
// time (Kevin's MyHeritage URL carries a csrf_token + fspid) — gets the user's click handed to
// its label leaf instead; "#" / "javascript:" / same-page hrefs do not count as links.
check("findNativeEntry: returns the label leaf (the click target)", nLabs.leaf && nLabs.leaf.tagName === "SPAN" && nLabs.leaf.textContent === "FamilySearch Records", nLabs.leaf && nLabs.leaf.tagName);
const hashRow = el("div", [el("ul", [li("Ancestry", "#"), li("MyHeritage", "javascript:void(0)"), li("Findmypast")])]);
check("findNativeEntry: href '#' / 'javascript:' are not links → url null", FSSE.findNativeEntry(hashRow, ["Ancestry"]).url === null && FSSE.findNativeEntry(hashRow, ["MyHeritage"]).url === null);
globalThis.location.href = "https://www.familysearch.org/en/tree/person/details/KHW2-6TP";
const selfRow = el("div", [el("ul", [li("Ancestry", "https://www.familysearch.org/en/tree/person/details/KHW2-6TP#"), li("MyHeritage"), li("Findmypast")])]);
check("findNativeEntry: a same-page '#' href (absolute, as the browser resolves it) is not a link either", FSSE.findNativeEntry(selfRow, ["Ancestry"]).url === null);
check("findNativeEntry: a real link on this site still counts", FSSE.findNativeEntry(legacy, REPL).url === NATIVE_URL);
delete globalThis.location.href;
const target = FSSE.findNativeEntry(hashRow, ["Ancestry"]);
check("clickNative: clicks the label leaf once (bubbles to the row's control), returns true", FSSE.clickNative(target) === true && target.leaf._clicks === 1 && !target.row._clicks);
target.leaf.isConnected = false;
check("clickNative: a detached entry / no entry is refused (the caller opens its reserve URL)", FSSE.clickNative(target) === false && FSSE.clickNative(null) === false);

// v1.0.4 — a FamilySearch CENTER's card (Kevin's Boise FSC screenshot, 2026-11-04): FamilySearch ·
// Ancestry · Ancestry Institution · MyHeritage · MyHeritage Library Edition · Findmypast · Geneanet ·
// Storied · Filae · Google. Each of the two extra rows is a native entry of its own: found by its
// exact label (never as "Ancestry" / "MyHeritage"), hidden on its own, absent everywhere else.
const fscCard = (wrap) => {
  const rows = ["Ancestry", "Ancestry Institution", "MyHeritage", "MyHeritage Library Edition"].map((l) => li(l, l === "Ancestry Institution" ? "https://www.ancestryinstitution.com/search?name=Charles+Richard_Hardie" : ""));
  const partners = wrap ? [el("li", [el("ul", rows.slice(0, 2))]), el("li", [el("ul", rows.slice(2))])] : rows;
  return el("div", [el("h3", ["Search Records"]), el("ul", [li("FamilySearch", NATIVE_URL), ...partners, ...["Findmypast", "Geneanet", "Storied", "Filae", "Google"].map((l) => li(l))]), el("a", ["Search Trees"])]);
};
const fsc = fscCard(false);
globalThis.document = el("body", [bigPageText(), fsc, narrowPanel()]);
check("center: the card is picked via its heading", FSSE.findSection() === fsc);
const nAnc = FSSE.findNativeEntry(fsc, ["Ancestry"]);
const nInst = FSSE.findNativeEntry(fsc, ["Ancestry Institution"]);
const nMh = FSSE.findNativeEntry(fsc, ["MyHeritage"]);
const nLe = FSSE.findNativeEntry(fsc, ["MyHeritage Library Edition"]);
check("center: 'Ancestry' and 'Ancestry Institution' are two different rows, each found by its exact label; the institution row's link is read",
  nAnc && nInst && nAnc.row !== nInst.row && nAnc.row.textContent === "Ancestry" && nInst.row.textContent === "Ancestry Institution" && nInst.row.tagName === "LI" && nInst.label === "Ancestry Institution" && nInst.url === "https://www.ancestryinstitution.com/search?name=Charles+Richard_Hardie" && nAnc.url === null);
check("center: 'MyHeritage' and 'MyHeritage Library Edition' likewise (no link on the row → the click is handed over)",
  nMh && nLe && nMh.row !== nLe.row && nMh.row.textContent === "MyHeritage" && nLe.row.textContent === "MyHeritage Library Edition" && nLe.url === null && nLe.leaf.textContent === "MyHeritage Library Edition");
check("center: hiding the institution row leaves 'Ancestry' and the Library Edition row shown — and the reverse",
  FSSE.setNativeHidden(nInst.row, true, "ancestry-institution") && nInst.row.style.display === "none" && nAnc.row.style.display !== "none" && nLe.row.style.display !== "none" &&
  FSSE.setNativeHidden(nAnc.row, true, "ancestry-records") && FSSE.findNativeEntry(fsc, ["Ancestry Institution"]).row === nInst.row && FSSE.findNativeEntry(fsc, ["Ancestry"]).row === nAnc.row && nMh.row.style.display !== "none");
check("center: the hidden institution row is still found (it stays the anchor of its menu) and carries its site's marker", FSSE.findEntryByLabel(fsc, "Ancestry Institution") === nInst.row && nInst.row.getAttribute("data-fsse-hidden") === "ancestry-institution");
check("not a center: no such rows on the classic card, the Labs dropdown or the narrow cluster (quietly null → the menus never apply)",
  FSSE.findNativeEntry(legacy, ["Ancestry Institution"]) === null && FSSE.findNativeEntry(legacy, ["MyHeritage Library Edition"]) === null && FSSE.findNativeEntry(section, ["Ancestry Institution"]) === null && FSSE.findNativeEntry(narrow, ["MyHeritage Library Edition"]) === null);
// Should FamilySearch ever wrap a partner's two rows in one element, each row is still its own entry
// (the two names are KNOWN entries of their own, so the wrapper counts as a two-entry list).
const fscWrapped = fscCard(true);
const wAnc = FSSE.findNativeEntry(fscWrapped, ["Ancestry"]);
const wInst = FSSE.findNativeEntry(fscWrapped, ["Ancestry Institution"]);
const wLe = FSSE.findNativeEntry(fscWrapped, ["MyHeritage Library Edition"]);
check("center, partner rows wrapped pairwise: each row is found on its own — hiding 'Ancestry' never takes the institution row with it",
  wAnc && wInst && wLe && wAnc.row.textContent === "Ancestry" && wInst.row.textContent === "Ancestry Institution" && wLe.row.textContent === "MyHeritage Library Edition" && wAnc.row !== wInst.row,
  JSON.stringify([wAnc && wAnc.row.textContent, wInst && wInst.row.textContent, wLe && wLe.row.textContent]));

// ---- v1.0.6: the rows as FamilySearch really draws them (its list-item component, read off the
// bundle 2026-11-14): <li> › outer › inner[data-testid] › [logo cell › svg › <style>.ancestrySvg{…}</style>,
// text cell › heading › row › cell "Ancestry Institution"]. The logo's inline CSS is part of the
// row's textContent — Kevin's FamilySearch Center screenshots: "Ancestry Institution" + ".ancestrySvg"
// counted as two entries, the row's inner container passed for the list, and the menu's panel
// opened BESIDE its label inside FamilySearch's row.
const CSS_OF = { FamilySearch: "", Ancestry: "ancestry", "Ancestry Institution": "ancestry", MyHeritage: "myHeritage", "MyHeritage Library Edition": "myHeritage", Findmypast: "findmypast", Geneanet: "geneanet", Storied: "storied", Filae: "filae", Google: "st0" };
const fsRow = (label) => {
  const svg = el("svg", [...(CSS_OF[label] ? [el("style", [`.${CSS_OF[label]}Svg{fill-rule:evenodd;fill:#9CBE30;}`])] : []), el("path", [])]);
  const inner = el("div", [el("div", [svg]), el("div", [el("div", [el("span", [el("span", [label])])])])]);
  inner.setAttribute("data-testid", "search-" + label.toLowerCase());
  return el("li", [el("div", [inner])]);
};
const realCard = (labels) => el("div", [el("h3", ["Search Records"]), el("ul", labels.map(fsRow)), el("a", ["Search Trees"])]);
const HOME_ROWS = ["FamilySearch", "Ancestry", "MyHeritage", "Findmypast", "Geneanet", "Storied", "Filae", "Google"];
const fscReal = realCard(["FamilySearch", "Ancestry", "Ancestry Institution", "MyHeritage", "MyHeritage Library Edition", "Findmypast", "Geneanet", "Storied", "Filae", "Google"]);
globalThis.document = el("body", [bigPageText(), fscReal]);
const rInst = FSSE.findEntryByLabel(fscReal, "Ancestry Institution");
const rLe = FSSE.findEntryByLabel(fscReal, "MyHeritage Library Edition");
check("real markup: the logo's inline CSS is in the row's textContent but not in the text a reader sees",
  /\.ancestrySvg\{/.test(rInst.textContent) && FSSE._shownText(rInst).trim() === "Ancestry Institution" && FSSE._shownText(fscReal.children[1]).indexOf("Svg{") < 0);
check("real markup, center: 'Ancestry Institution' → its <li> (never the text cell inside FamilySearch's own row)", rInst.tagName === "LI" && rInst.parentElement === fscReal.children[1], rInst.tagName);
check("real markup, center: 'MyHeritage Library Edition' → its <li>; 'Ancestry' and 'MyHeritage' theirs",
  rLe.tagName === "LI" && FSSE.findEntryByLabel(fscReal, "Ancestry").tagName === "LI" && FSSE.findEntryByLabel(fscReal, "MyHeritage").tagName === "LI" && FSSE.findEntryByLabel(fscReal, "Ancestry") !== rInst);
check("real markup, center: the native entry's click target is the label cell inside that <li>", (() => { const n = FSSE.findNativeEntry(fscReal, ["Ancestry Institution"]); return n.row === rInst && n.leaf.tagName === "SPAN" && n.leaf.textContent === "Ancestry Institution" && n.url === null; })());

// ---- v1.0.6: "Simulate a FamilySearch Center" — the two rows at home ----------------------------
const home = realCard(HOME_ROWS);
globalThis.document = el("body", [bigPageText(), home]);
const homeUl = home.children[1];
check("simulation off: nothing is added, the center rows are absent", FSSE.simulateCenterRows(home, false) === 0 && FSSE.findNativeEntry(home, ["Ancestry Institution"]) === null);
// The partner's row hidden behind our menu, and our menu row + panel after it (what a tick leaves).
const homeAnc = FSSE.findEntryByLabel(home, "Ancestry");
FSSE.setNativeHidden(homeAnc, true, "ancestry-records");
const ourRow = el("li", [el("span", ["Ancestry ▸"])]); ourRow.setAttribute("data-fsse-id", "ancestry-records");
const ourPanel = el("div", []); ourPanel.setAttribute("data-fsse-id", "ancestry-records-menu");
homeAnc.after(ourRow); ourRow.after(ourPanel);
check("simulation on: two stand-in rows are added", FSSE.simulateCenterRows(home, true) === 2);
const sInst = FSSE.findNativeEntry(home, ["Ancestry Institution"]);
const sLe = FSSE.findNativeEntry(home, ["MyHeritage Library Edition"]);
check("the stand-ins are list-level rows in FamilySearch's own markup (logo CSS and all), marked as stand-ins",
  sInst && sLe && sInst.row.tagName === "LI" && sLe.row.tagName === "LI" && /\.ancestrySvg\{/.test(sInst.row.textContent) && /\.myHeritageSvg\{/.test(sLe.row.textContent) &&
  sInst.row.getAttribute("data-fsse-sim") === "Ancestry Institution" && sLe.row.getAttribute("data-fsse-sim") === "MyHeritage Library Edition" && sInst.url === null);
check("…in a center's order: after the partner's row and our own menu row + panel there",
  homeUl.children.indexOf(sInst.row) === homeUl.children.indexOf(ourPanel) + 1 && homeUl.children.indexOf(sLe.row) === homeUl.children.indexOf(FSSE.findEntryByLabel(home, "MyHeritage")) + 1,
  homeUl.children.map((c) => c.getAttribute("data-fsse-sim") || c.getAttribute("data-fsse-id") || FSSE._shownText(c).trim()).join(" | "));
check("…shown although the row it was copied from is hidden, with a test id of its own",
  sInst.row.style.display !== "none" && sInst.row.getAttribute("data-fsse-hidden") === null && homeAnc.style.display === "none" &&
  sInst.row.querySelectorAll("*").some((x) => x.getAttribute("data-testid") === "search-ancestry institution") && homeAnc.querySelectorAll("*").some((x) => x.getAttribute("data-testid") === "search-ancestry"));
check("…and found again every tick: a second pass adds nothing, 'Ancestry' still resolves to the native row", FSSE.simulateCenterRows(home, true) === 0 && FSSE.findEntryByLabel(home, "Ancestry") === homeAnc && homeUl.children.length === HOME_ROWS.length + 4);
check("a stand-in answers no click: the hand-over is refused, so the menu's entry opens its reserve URL", FSSE.clickNative(sInst) === false && !sInst.leaf._clicks);
check("a real center keeps FamilySearch's own rows: the simulation adds nothing there", (() => { globalThis.document = el("body", [fscReal]); const n = FSSE.simulateCenterRows(fscReal, true); globalThis.document = el("body", [bigPageText(), home]); return n === 0; })());
check("simulation off again: both stand-ins are removed, the card is as FamilySearch drew it (plus our own row)",
  FSSE.simulateCenterRows(home, false) === 2 && FSSE.findNativeEntry(home, ["Ancestry Institution"]) === null && FSSE.findNativeEntry(home, ["MyHeritage Library Edition"]) === null && homeUl.children.length === HOME_ROWS.length + 2);

// ---- v1.0.5: does this page show its signed-in user a Temple menu? (the settings page's live
// question — FamilySearch draws the Temple menu for church members only) -----------------------
const navItem = (label) => el("li", [el("button", [el("span", [label]), el("svg", [])])]);
const masthead = (labels, opts) => el("header", [el("a", [el("img", [])]), el("nav", [el("ul", labels.map(navItem))]), el("button", [el("span", ["Help"])])], opts);
const NAV = ["Family Tree", "Search", "Memories", "Get Involved", "Activities"];
const templeDropdown = (opts) => el("div", [el("ul", ["My Reservations", "Family Groups", "Shared with Temple", "Completed", "Ordinances Ready", "Family Name Assist", "Schedule Temple Appointment"].map(li))], opts);
// The footer lists two of the Temple links for everyone — never enough for a dropdown copy.
const footer = () => el("footer", [el("ul", ["My Reservations", "Ordinances Ready", "Reservation Policies", "Temple Appointments"].map(li))]);
const state = (...kids) => {
  globalThis.document = el("body", kids);
  return FSSE.templeMenuState();
};
const mem = state(masthead([...NAV, "Temple"]), bigPageText());
check("temple check: a member's masthead (Temple among the items) → true", mem.temple === true && /masthead/.test(mem.why), JSON.stringify(mem));
check("temple check: a hidden copy of the Temple dropdown is enough, even with the masthead collapsed", state(masthead(NAV, { hidden: true }), templeDropdown({ hidden: true })).temple === true);
check("temple check: the masthead collapsed (a narrow window) but a hidden 'Temple' item among its items → true", state(masthead([...NAV, "Temple"], { hidden: true }), bigPageText()).temple === true);
const non = state(masthead(NAV), bigPageText(), footer());
check("temple check: a signed-in masthead shown WITHOUT a Temple item → false (the footer's two Temple links do not count)", non.temple === false && /without a Temple/.test(non.why), JSON.stringify(non));
check("temple check: a place or a surname reading 'Temple' elsewhere on a non-member's page changes nothing",
  state(masthead(NAV), el("div", [el("div", [el("div", [el("div", [el("div", [el("div", [el("div", [el("div", [el("div", [el("span", ["Temple"])])])])])])])])])]), bigPageText()).temple === false);
check("temple check: signed out ('Sign In' shown) → unknown, whatever the masthead lists",
  state(masthead(NAV), el("button", [el("span", ["Sign In"])])).temple === null && state(masthead(["Overview", "Family Tree", "Search", "Memories"]), el("a", ["Create Account"])).temple === null);
check("temple check: a hidden 'Sign In' (a closed dialog) does not make a signed-in page unknown", state(masthead(NAV), el("button", [el("span", ["Sign In"])], { hidden: true })).temple === false);
check("temple check: the masthead collapsed and nothing of a Temple menu → unknown (never a false 'no')", state(masthead(NAV, { hidden: true }), bigPageText()).temple === null);
check("temple check: fewer than three masthead items shown (a person page's own 'Memories' tab, a 'Search' button) → unknown",
  state(el("div", [el("a", ["Memories"]), el("button", ["Search"])]), bigPageText()).temple === null);
check("temple check: an empty page / another language → unknown", state().temple === null && state(masthead(["Arbre", "Rechercher", "Souvenirs", "Participer", "Activités"])).temple === null);
check("temple check: the three-items test is local — items scattered more than eight levels apart are no masthead",
  state(...["Family Tree", "Search", "Memories"].map((l) => el("div", [el("div", [el("div", [el("div", [el("div", [el("div", [el("div", [el("div", [el("div", [el("span", [l])])])])])])])])])]))).temple === null);
// The message the settings page sends, and the answer a tab gives.
globalThis.document = el("body", [masthead(NAV), bigPageText()]);
const ans = FSSE.answerTempleQuery({ type: "FSSE_TEMPLE_QUERY" });
check("answerTempleQuery: { temple } for the settings page's question — the bare verdict, nothing else about the page", ans && Object.keys(ans).join() === "temple" && ans.temple === false, JSON.stringify(ans));
check("answerTempleQuery: any other message is not ours (undefined → no reply sent)", FSSE.answerTempleQuery({ type: "FSSE_OTHER" }) === undefined && FSSE.answerTempleQuery(null) === undefined && FSSE.TEMPLE_QUERY === "FSSE_TEMPLE_QUERY");
globalThis.document = el("body", [masthead([...NAV, "Temple"])]);
check("answerTempleQuery: read afresh on every question (the same tab, now a member's page → true)", FSSE.answerTempleQuery({ type: "FSSE_TEMPLE_QUERY" }).temple === true);
// The dropdown finder shares the copy detection and keeps its gesture guard.
FSSE._userGestureSeen = true;
const openDd = templeDropdown();
globalThis.document = el("body", [masthead([...NAV, "Temple"]), templeDropdown({ hidden: true }), openDd]);
check("findTempleSection: unchanged — the SHOWN copy of the dropdown's list is picked among two", FSSE.findTempleSection() === openDd.children[0]);
// v1.0.37 (Kevin's screenshots of Temple › My Reservations): that page's own left-hand panel
// lists five of the menu's entries — it is never the menu, shown or not.
const sidePanel = () => el("aside", [el("ul", ["My Reservations", "Group Reservations", "Shared with Temple", "Completed", "Ordinances Ready", "Family Opportunities", "Schedule Temple Appointment", "Reservation Policy"].map(li))]);
globalThis.document = el("body", [masthead([...NAV, "Temple"]), templeDropdown({ hidden: true }), sidePanel()]);
check("findTempleSection: My Reservations with the dropdown closed → nothing (the shown side panel is not the menu)", FSSE.findTempleSection() === null);
const openOnPage = templeDropdown();
const panelOnPage = sidePanel();
globalThis.document = el("body", [masthead([...NAV, "Temple"]), panelOnPage, openOnPage]);
check("findTempleSection: My Reservations with the dropdown open → the dropdown, although the side panel comes first in the page", FSSE.findTempleSection() === openOnPage.children[0]);
globalThis.document = el("body", [masthead(NAV, { hidden: true }), sidePanel()]);
check("findTempleSection: a side panel alone → nothing; the temple check still counts it as a sign of a Temple menu", FSSE.findTempleSection() === null && FSSE.templeMenuState().temple === true);
// The footer names "Reservation Policies" — not the panel's "Reservation Policy": a dropdown that
// shared an ancestor with it would still be the menu.
const withFooter = el("div", [templeDropdown().children[0], footer()]);
globalThis.document = el("body", [masthead([...NAV, "Temple"]), withFooter]);
check("findTempleSection: the footer's 'Reservation Policies' does not make a panel of the menu", FSSE.findTempleSection() !== null);
FSSE._userGestureSeen = false;

// ---- v1.0.35: the "added by the extension" mark — the extension's icon after the label of a
// `mark: true` row (the four Temple links), a closing tooltip line, the settings switch ------
{
  const doc = el("body", []);
  doc.createElement = (t) => el(t, []);
  doc.createTextNode = (t) => ({ _isText: true, text: String(t) });
  globalThis.document = doc;
  const ICON = "chrome-extension://test/icons/icon32.png";
  const marks = (row) => row.querySelectorAll("[data-fsse-mark]");
  const marked = { id: "temple-opportunities", mark: true, tooltip: "Find ordinances." };
  const plain = { id: "plain", tooltip: "A plain row." };
  const ready = mkRow("Ordinances Ready");
  const first = FSSE._cloneRow(ready.row, marked, "Ordinances Ready", "Temple Opportunities");

  check("mark: no icon URL to hand (an orphaned tab, node) → no icon and no error", FSSE.syncMark(first.clone, marked) === false && marks(first.clone).length === 0);
  FSSE._assetUrls.set("icons/icon32.png", ICON);
  // v1.0.36 (Kevin's screenshot: the icon on a line of its own under the label): text and icon
  // share ONE child of the label — a wrapper laid out as a row that never wraps.
  const wraps = (row) => row.querySelectorAll("[data-fsse-mark-wrap]");
  check("mark: syncMark adds ONE icon", FSSE.syncMark(first.clone, marked) === true && marks(first.clone).length === 1);
  const wrap = wraps(first.clone)[0];
  check("mark: the label holds ONE child — a wrapper with the label text and, after it, the icon", first.labelLeaf.children.length === 1 && first.labelLeaf.children[0] === wrap && first.labelLeaf._text === "" && wrap._text === "Temple Opportunities" && wrap.children.length === 1 && wrap.children[0] === marks(first.clone)[0]);
  check("mark: the wrapper is a row that cannot wrap (so the icon stays on the label's line)", /inline-flex/.test(wrap.style.cssText) && /flex-wrap:nowrap/.test(wrap.style.cssText) && /white-space:nowrap/.test(wrap.style.cssText) && /align-items:center/.test(wrap.style.cssText));
  const icon = marks(first.clone)[0];
  check("mark: the icon is the extension's own, 14 px, with an empty alt", icon.tagName === "IMG" && icon.src === ICON && icon.alt === "" && icon.width === 14 && icon.height === 14 && /14px/.test(icon.style.cssText));
  check("mark: the row's text is unchanged, so the label is still found by text", first.clone.textContent === "Temple Opportunities" && FSSE.findSmallestWithText(first.clone.querySelectorAll("*"), "Temple Opportunities") === wrap && wrap.parentElement === first.labelLeaf);
  check("mark: a second call adds nothing", FSSE.syncMark(first.clone, marked) === false && marks(first.clone).length === 1);
  check("mark: an unmarked site gets no icon and a plain tooltip", FSSE.syncMark(FSSE._cloneRow(ready.row, plain, "Ordinances Ready", "Plain").clone, plain) === false && FSSE.rowTip(plain, plain.tooltip) === FSSE.wrapTip(plain.tooltip) && FSSE.markWanted(plain) === false && FSSE.markWanted(null) === false);

  // The next Temple row is cloned FROM the marked one (the anchor chain).
  const second = FSSE._cloneRow(first.clone, { id: "family-ordinance-opportunities", mark: true }, "Temple Opportunities", "Family Ordinance Opportunities");
  check("mark: a clone of a marked row carries no copied icon or wrapper, the original keeps its own", marks(second.clone).length === 0 && wraps(second.clone).length === 0 && second.labelLeaf._text === "Family Ordinance Opportunities" && second.clone.textContent === "Family Ordinance Opportunities" && marks(first.clone).length === 1 && wraps(first.clone).length === 1);
  FSSE.syncMark(second.clone, marked);
  check("mark: …and gets exactly one of its own", marks(second.clone).length === 1 && wraps(second.clone).length === 1 && second.clone.textContent === "Family Ordinance Opportunities");
  // A marked anchor whose label path is not known: the label is found by text — the label
  // element itself, never the wrapper inside it.
  const byText = FSSE._cloneRow(first.clone.cloneNode(true), null, "Temple Opportunities", "By Text");
  check("mark: a lookup by text on a marked anchor relabels the label element", byText.labelLeaf && byText.labelLeaf.tagName === "SPAN" && byText.labelLeaf._text === "By Text" && byText.clone.textContent === "By Text" && wraps(byText.clone).length === 0);
  // A marked anchor whose label cannot be found (the text is appended): the copied icon still goes.
  const lost = first.clone.cloneNode(true);
  const fallback = FSSE._cloneRow(lost, null, "No Such Label", "Other");
  check("mark: the copied icon is stripped on the fallback path too", fallback.labelLeaf === null && marks(fallback.clone).length === 0 && wraps(fallback.clone).length === 0);
  // A site with a custom icon cloned from a marked row: the row's LOGO is swapped, not our mark.
  const swapped = FSSE._cloneRow(first.clone, { id: "x", icon: "icons/icon32.png" }, "Temple Opportunities", "With Icon");
  check("mark: a custom-icon clone of a marked row swaps the logo and holds no mark", marks(swapped.clone).length === 0 && swapped.clone.children[0].children[0].tagName === "IMG" && swapped.clone.children[0].children[0].src === ICON);

  // The tooltip's closing line.
  check("mark: rowTip ends with a line of its own", FSSE.rowTip(marked, marked.tooltip) === "Find ordinances.\n\n" + FSSE.wrapTip(FSSE.MARK_TIP) && /^Added by Search Enhancer/.test(FSSE.MARK_TIP) && FSSE.rowTip(marked, "") === FSSE.wrapTip(FSSE.MARK_TIP));

  // The settings switch (temple.mark): off → the icon and the line go; on again → back.
  FSSE.settings = { get: (k) => (k === "temple.mark" ? false : undefined) };
  check("mark: switched off in the settings → not wanted, the icon is removed, the tooltip is plain", FSSE.markWanted(marked) === false && FSSE.syncMark(first.clone, marked) === true && marks(first.clone).length === 0 && FSSE.syncMark(first.clone, marked) === false && FSSE.rowTip(marked, marked.tooltip) === "Find ordinances.");
  check("mark: …and the label is plain text again, as FamilySearch's own rows", wraps(first.clone).length === 0 && first.labelLeaf.children.length === 0 && first.labelLeaf._text === "Temple Opportunities");
  FSSE.settings = { get: () => true };
  check("mark: switched on again → the icon is back", FSSE.syncMark(first.clone, marked) === true && marks(first.clone).length === 1 && first.clone.textContent === "Temple Opportunities");
  delete FSSE.settings;
  check("mark: no settings store at all = on", FSSE.markWanted(marked) === true);
  check("mark: a row without a known label element takes the icon at its end", (() => { const bare = el("li", ["Bare"]); return FSSE.syncMark(bare, marked) === true && marks(bare).length === 1 && bare.textContent === "Bare"; })());
  check("mark: a label that holds elements of its own keeps them — the icon is appended beside them, no wrapper", (() => {
    const lab = el("span", [el("b", ["Rich"]), el("i", [" label"])]);
    const rich = el("li", [lab]);
    rich._fsseLabelLeaf = lab;
    return FSSE.syncMark(rich, marked) === true && wraps(rich).length === 0 && lab.children.length === 3 && lab.children[2] === marks(rich)[0] && rich.textContent === "Rich label";
  })());
  check("mark: no row → false, no error", FSSE.syncMark(null, marked) === false);
  FSSE._assetUrls.delete("icons/icon32.png");
}

console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASS");
process.exit(fails ? 1 : 0);
