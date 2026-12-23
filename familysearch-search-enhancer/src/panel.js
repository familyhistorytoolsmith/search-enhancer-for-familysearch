// panel.js — the look the two Temple summaries share (v1.0.53): the Completed Summary
// (completed.js, Temple › Completed) and the Reservations Summary (reservations.js, Temple ›
// My Reservations). Moved here from completed.js unchanged, so that both panels are one design:
// FamilySearch's own button shape and teal, Title Case headings, square white cards (Kevin,
// v1.0.48: "Have the button shape and color match that of the existing FamilySearch buttons",
// "match the border corner rounding"), blue and pink for gender only, violet for couples.
//
// Nothing here knows a page, a setting or a state: every builder takes what it draws, the name of
// the marker attribute its panel uses (`attr` — "data-fsse-completed" …) and, where it is
// pressed, a callback. Loaded before completed.js and reservations.js (manifest order); in node
// those two require it themselves.
(() => {
  const FSSE = (globalThis.FSSE = globalThis.FSSE || {});
  const INK = "#191919";
  const MUTED = "#666666";
  const LINE = "#e7e7e7";
  const FS_TEAL = "#066f90";
  const RADIUS = "0";
  const NEUTRAL = "#5b6b7c";
  const GENDER = { women: "#ee7fac", men: "#257de0", couples: "#6a4ce2", unstated: "#9a9a9a" };
  const CARD = "box-sizing:border-box;background:#ffffff;border:1px solid " + LINE + ";border-radius:" + RADIUS + ";";
  const SMALL = "font-size:12px;color:" + MUTED + ";";
  const NUM = "font-variant-numeric:tabular-nums;";
  const BTN_BASE = "box-sizing:border-box;font-size:16px;font-weight:400;line-height:1;min-height:40px;padding:0 16px;border-radius:4px;border:1px solid " + FS_TEAL + ";cursor:pointer;text-transform:uppercase;white-space:nowrap;";
  const LINK = "font:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;text-align:left;color:" + FS_TEAL + ";";
  const PANEL_FONT = 'system-ui,-apple-system,"Segoe UI",sans-serif';

  const fmt = (n) => Number(n || 0).toLocaleString("en-US");
  function el(tag, css, text, attrs) {
    const n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text != null) n.textContent = text;
    for (const k of Object.keys(attrs || {})) n.setAttribute(k, attrs[k]);
    return n;
  }
  function add(parent, ...kids) {
    for (const k of kids) if (k) parent.appendChild(k);
    return parent;
  }
  // FamilySearch's buttons: filled (PRINT) or outlined (DOWNLOAD LIST), in the given type face.
  const btnLook = (filled, font) => BTN_BASE + "font-family:" + (font || "inherit") + ";" + (filled ? "background:" + FS_TEAL + ";color:#ffffff;box-shadow:0 1px 3px rgba(0,0,0,0.35);" : "background:#ffffff;color:" + FS_TEAL + ";");
  // The type face of one of FamilySearch's own buttons ("" when it cannot be read).
  function fontOf(node) {
    try {
      if (node && typeof getComputedStyle === "function") return String(getComputedStyle(node).fontFamily || "").replace(/[;{}<>]/g, "").trim();
    } catch (_) {
      /* ignore */
    }
    return "";
  }
  const heading = (text) => el("div", "font-size:15px;font-weight:700;", text, { role: "heading", "aria-level": "3" });
  const dot = (color) => el("span", "flex:none;width:10px;height:10px;border-radius:3px;background:" + color + ";");
  const pctOf = (n, max, full) => (n > 0 && max > 0 ? Math.max(1, Math.round((n / max) * full)) : 0) + "%";
  const couplesText = (n) => fmt(n) + (n === 1 ? " couple" : " couples");

  // A two- or three-way switch; the one that is on is dark. pick(id) on a press.
  function segOf(attr, options, current, prefix, pick) {
    const seg = el("div", "display:flex;border:1px solid " + FS_TEAL + ";border-radius:4px;overflow:hidden;");
    for (const [id, label] of options) {
      const on = current === id;
      const btn = el("button", "font:inherit;font-size:13px;min-height:32px;padding:0 12px;border:0;cursor:pointer;background:" + (on ? FS_TEAL : "#ffffff") + ";color:" + (on ? "#ffffff" : FS_TEAL) + ";", label, { type: "button", "aria-pressed": String(on), [attr]: prefix + id });
      btn.addEventListener("click", () => pick(id));
      seg.appendChild(btn);
    }
    return seg;
  }

  // A ranked list as thin bars, the largest full width.
  // opt.fold (from foldOf): the smaller entries are one closing line, "6 other temples ▸", that
  // opens the whole list in place (Kevin, 2026-12-22: "Could this be a drop down list of temples
  // or something similar?"); "Show fewer" folds it again — opt.open says which, opt.onFlip(on) is
  // called on a press. opt.tail: entries that always close the list; opt.note: a small line under it.
  function listCard(attr, title, sub, items, name, opt) {
    const o = opt || {};
    const fold = o.fold && o.fold.rest.length ? o.fold : null;
    const open = !!(fold && o.open);
    const flip = (on) => () => o.onFlip && o.onFlip(on);
    const card = el("div", CARD + "flex:1 1 260px;min-width:0;padding:18px 20px;display:flex;flex-direction:column;gap:12px;", null, { [attr]: name });
    add(card, add(el("div"), heading(title), el("div", SMALL + "margin-top:2px;", sub)));
    const shown = items.concat(open ? fold.rest : []);
    const folded = fold && !open ? [{ name: fold.label, n: fold.rest.reduce((t, x) => t + x.n, 0), more: true }] : [];
    const all = shown.concat(folded, o.tail || []);
    const max = Math.max(1, ...all.map((x) => x.n));
    for (const it of all) {
      let label = el("span", "min-width:0;", it.name);
      if (it.more) {
        label = el("button", LINK + "min-width:0;", it.name + " ▸", { type: "button", "aria-expanded": "false", title: "Show all of them", [attr]: name + "-more" });
        label.addEventListener("click", flip(true));
      }
      const line = add(el("div", "display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:13px;"), label, el("strong", "font-weight:700;" + NUM, fmt(it.n)));
      card.appendChild(add(el("div", "display:flex;flex-direction:column;gap:5px;", null, { [attr]: "item" }), line, el("div", "height:8px;width:" + pctOf(it.n, max, 100) + ";background:" + NEUTRAL + ";border-radius:0 4px 4px 0;")));
    }
    if (open) {
      const less = el("button", LINK + "font-size:13px;align-self:flex-start;", "Show fewer ▴", { type: "button", "aria-expanded": "true", [attr]: name + "-less" });
      less.addEventListener("click", flip(false));
      card.appendChild(less);
    }
    if (o.note) card.appendChild(el("div", SMALL, o.note, { [attr]: name + "-note" }));
    return card;
  }
  // The first few of a ranked list; the rest is kept apart for the closing line (one extra entry
  // is simply shown).
  function foldOf(list, keep, label) {
    if (list.length <= keep + 1) return { top: list, rest: [], label: "" };
    return { top: list.slice(0, keep), rest: list.slice(keep), label: label(list.length - keep) };
  }

  // Women to the left, men to the right, one row per entry, on one scale. rows (top first):
  // { name, women, men, tip } or, for couples, { name, couples, tip } — one violet bar on both sides.
  function sexRows(attr, rows, labelWidth) {
    const w = labelWidth || 160;
    const box = el("div", "flex:999 1 480px;min-width:0;display:flex;flex-direction:column;gap:9px;");
    add(box, add(el("div", "display:flex;font-size:12px;font-weight:600;color:" + MUTED + ";"), el("span", "flex:1 1 0;text-align:right;", "Women"), el("span", "flex:none;width:" + w + "px;"), el("span", "flex:1 1 0;", "Men")));
    const max = Math.max(1, ...rows.map((r) => (r.couples != null ? r.couples : Math.max(r.women, r.men))), ...rows.map((r) => r.scale || 0));
    for (const r of rows) {
      const couple = r.couples != null;
      const wn = couple ? r.couples : r.women;
      const mn = couple ? r.couples : r.men;
      const row = el("div", "display:flex;align-items:center;font-size:13px;", null, { [attr]: "sexrow", title: r.tip || "" });
      const l = el("div", "flex:1 1 0;min-width:0;display:flex;justify-content:flex-end;align-items:center;gap:8px;");
      add(l, couple ? null : el("strong", "font-weight:700;" + NUM, fmt(wn)), el("span", "flex:none;height:14px;width:" + pctOf(wn, max, 70) + ";background:" + (couple ? GENDER.couples : GENDER.women) + ";border-radius:4px 0 0 4px;"));
      const rgt = el("div", "flex:1 1 0;min-width:0;display:flex;align-items:center;gap:8px;");
      add(rgt, el("span", "flex:none;height:14px;width:" + pctOf(mn, max, 70) + ";background:" + (couple ? GENDER.couples : GENDER.men) + ";border-radius:0 4px 4px 0;"), el("strong", "font-weight:700;white-space:nowrap;" + NUM, couple ? couplesText(r.couples) : fmt(mn)));
      box.appendChild(add(row, l, el("div", "flex:none;width:" + w + "px;text-align:center;", r.name), rgt));
    }
    return box;
  }

  // "1800s" from a year; the year in whatever the tree wrote ("15 October 1878", "about 1765").
  function yearOf(text) {
    const m = /(1[0-9]\d\d|20[0-2]\d)/.exec(String(text || ""));
    return m ? +m[1] : 0;
  }
  const centuryOfYear = (y) => (!y ? "" : y < 1700 ? "Before 1700" : Math.floor(y / 100) * 100 + "s");

  FSSE.panel = {
    INK, MUTED, LINE, FS_TEAL, RADIUS, NEUTRAL, GENDER, CARD, SMALL, NUM, LINK, PANEL_FONT,
    fmt, el, add, btnLook, fontOf, heading, dot, pctOf, couplesText, segOf, listCard, foldOf, sexRows, yearOf, centuryOfYear,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = FSSE.panel;
})();
