// relation.test.js — the relationship beside FamilySearch's "View Relationship" button (v1.1.1,
// step 1): the page-world listener (src/dqs-listen.js) hearing the page's own
// user-relationship request on a fake window (XHR + fetch, every status, the late ping), and the
// isolated side (src/relation.js) on a fake person-page header: the switch, the button finder
// (marker, skeleton, hidden copy, by name), the text for each state, one chip right after the
// button, the click, leaving the person, and the findings about the viewer's dialog.
// Every name and every person ID below is invented. Run: node tests/run.js relation
const path = require("path");
const SRC = path.join(__dirname, "..", "src");

let fails = 0;
const check = (name, cond, extra) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond || extra == null ? "" : "\n      → " + extra}`);
  if (!cond) fails++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const REL_URL = (pid) => `https://www.familysearch.org/service/tree/tree-data/user-relationship/v2/person/${pid}?showPortraits=true&enforceTemplePolicyEx=true`;
// An answer shaped as FamilySearch's viewer reads it (field names from its public scripts).
const ANSWER = {
  relationshipDescription: "third great-grandfather",
  targetPerson: { relationshipToPrevious: "FATHER", relationshipToPreviousDescription: "Father of Zebedee Quux", person: { name: "Barnaby Quux", portraitUrl: "https://example.org/p.jpg" } },
  generations: [{ apex: { person: { name: "Barnaby Quux", id: "Z001-TST" } }, descendingSide: { person: { name: "Zebedee Quux" } } }],
};

// =========================================================================================
// 1. The page-world listener
// =========================================================================================
const listen = require(path.join(SRC, "dqs-listen.js"));
check("REL_RE matches the page's relationship request and captures the person", listen.REL_RE.exec(REL_URL("Z001-TST"))[1] === "Z001-TST");
check("REL_RE leaves the other relationship addresses alone (by user id, by contributor, the scores, a couple relationship)",
  !listen.REL_RE.test("/service/tree/tree-data/user-relationship/v2/with-cis-id/cis.user.MMMM-1234?x") && !listen.REL_RE.test("/service/tree/tree-data/user-relationship/v2/with-contributor-id/ABC") &&
  !listen.REL_RE.test("/service/tree/tree-data/quality/person/Z001-TST/scores") && !listen.REL_RE.test("/service/tree/tree-data/relationship/couple/XYZ/delete"));

const found = listen.relationOf(200, JSON.stringify(ANSWER));
check("200 with a body → found, with the description and the target's relationship code", found.state === "found" && found.text === "third great-grandfather" && found.kin === "FATHER" && found.status === 200);
check("… and nothing else is kept: no name, no portrait, no generation", Object.keys(found).sort().join() === "kin,line,shape,state,status,text,why" && found.line === "" && !/Quux|Barnaby|example\.org/.test(JSON.stringify(found)), JSON.stringify(found));
check("… the shape shows the description and the code as values, everything else as a type", /relationshipDescription:string=third great-grandfather/.test(found.shape) && /relationshipToPrevious:string=FATHER/.test(found.shape) && /relationshipToPreviousDescription:string(?!=)/.test(found.shape), found.shape);
check("204 → no relationship; another status → an error; a 200 that is not JSON → an error", listen.relationOf(204, "").state === "none" && listen.relationOf(500, "x").state === "error" && listen.relationOf(403, "").state === "error" && listen.relationOf(200, "<html>").state === "error" && listen.relationOf(200, "").state === "error");
check("a 200 without a description is still found, with an empty text", listen.relationOf(200, "{\"generations\":[]}").state === "found" && listen.relationOf(200, "{\"generations\":[]}").text === "");

// ---- v1.1.9: the surname of the common ancestor (every name invented) ----
let pidN = 0;
const person = (given, family, gender, kin, extra) => Object.assign({ id: "Z9" + String(++pidN).padStart(2, "0") + "-TST", gender, relationshipToPrevious: kin, relationshipToPreviousDescription: kin + " of someone", living: false,
  nameConclusion: { details: { fullText: family ? given + " " + family : given, nameForms: [family ? { givenPart: given, familyPart: family } : { givenPart: given }] } } }, extra);
const upSide = (list, first) => list.map((p, i) => ({ ascendingSide: Object.assign({ person: p, indexInPath: list.length - 1 - i }, i === list.length - 1 ? first : null), initialGeneration: i === list.length - 1 || undefined }));
// answer(apex, [the user's side: the apex's child first … the user last], [the person's side: the apex's child first … the person last])
const answer = (apex, up, down, desc) => {
  const gens = [{ apex, finalGeneration: !down.length || undefined, initialGeneration: !up.length || undefined }].concat(upSide(up));
  down.forEach((p, i) => { if (gens[i + 1]) gens[i + 1].descendingSide = { person: p }; else gens.push({ descendingSide: { person: p }, finalGeneration: i === down.length - 1 || undefined }); });
  const target = down.length ? down[down.length - 1] : apex.person;
  return { relationshipDescription: desc || "My relative", targetPerson: target, generations: gens };
};
const me = () => person("Tobias", "Wren", "MALE", "ME");
const dad = () => person("Silas", "Wren", "MALE", "FATHER");
const mum = () => person("Odette", "Marlowe", "FEMALE", "MOTHER");
const L = (a) => listen.lineOf(a);
const couple = { person: person("Ephraim", "Thackwell", "MALE", "FATHER", { commonAncestor: true }), coParent: person("Hester", "Pym", "FEMALE", "WIFE", { commonAncestor: true }) };
const cousin = answer(couple, [person("Jabez", "Thackwell", "MALE", "FATHER"), mum(), me()], [person("Keziah", "Thackwell", "FEMALE", "DAUGHTER"), person("Linus", "Orrin", "MALE", "SON"), person("Mabel", "Orrin", "FEMALE", "DAUGHTER")], "My 2nd cousin");
check("a cousin through a couple → both surnames, the husband's first", L(cousin).line === "Thackwell - Pym" && /up 3 · apex M \+ co-parent · down 3 → a common ancestor couple/.test(L(cousin).why), JSON.stringify(L(cousin)));
const wifeFirst = answer({ person: couple.coParent, coParent: couple.person }, cousin.generations.slice(1).filter((g) => g.ascendingSide).map((g) => g.ascendingSide.person), [person("Keziah", "Thackwell", "FEMALE", "DAUGHTER")]);
check("… also when the answer names the wife first", L(wifeFirst).line === "Thackwell - Pym", JSON.stringify(L(wifeFirst)));
check("the rule's note names counts and codes, never a name or an ID", !/Thackwell|Pym|Wren|Marlowe|Orrin|Z9\d\d/.test(L(cousin).why + L(wifeFirst).why));
const half = answer({ person: person("Hester", "Pym", "FEMALE", "MOTHER"), sourceCoParent: person("Ephraim", "Thackwell", "MALE", "HUSBAND"), destCoParent: person("Gideon", "Larch", "MALE", "HUSBAND") }, [dad(), me()], [person("Ruth", "Larch", "FEMALE", "DAUGHTER"), person("Amos", "Larch", "MALE", "SON")]);
check("lines by different partners (a half relationship) → the one common ancestor's own surname", L(half).line === "Pym" && /one common ancestor/.test(L(half).why), JSON.stringify(L(half)));
const lone = answer({ person: person("Ephraim", "Thackwell", "MALE", "FATHER") }, [dad(), me()], [person("Ruth", "Thackwell", "FEMALE", "DAUGHTER"), person("Amos", "Vane", "MALE", "SON")]);
check("a common ancestor with no partner on record → his own surname", L(lone).line === "Thackwell");
const nephew = answer({ person: dad(), coParent: mum() }, [me()], [person("Ruth", "Wren", "FEMALE", "DAUGHTER"), person("Amos", "Vane", "MALE", "SON")], "My nephew");
check("a nephew (the common ancestors are the user's parents) → shown", L(nephew).line === "Wren - Marlowe");
const oneName = answer({ person: person("Ephraim", "Thackwell", "MALE", "FATHER"), coParent: person("Hester", "", "FEMALE", "WIFE") }, [dad(), me()], [person("Ruth", "Thackwell", "FEMALE", "DAUGHTER"), person("Amos", "Vane", "MALE", "SON")]);
check("a couple with one surname on record → that one alone, no dangling hyphen", L(oneName).line === "Thackwell" && L(answer({ person: person("Ephraim", "", "MALE", "FATHER"), coParent: person("Hester", "Pym", "FEMALE", "WIFE") }, [dad(), me()], [person("Ruth", "Vane", "FEMALE", "DAUGHTER"), person("Amos", "Vane", "MALE", "SON")])).line === "Pym");

const maleLine = answer({ person: person("Ephraim", "Wren", "MALE", "FATHER"), coParent: person("Hester", "Pym", "FEMALE", "WIFE") }, [person("Jabez", "Wren", "MALE", "FATHER"), dad(), me()], [], "My great-grandfather");
check("a male direct ancestor → none", L(maleLine).line === "" && /a male direct ancestor/.test(L(maleLine).why), JSON.stringify(L(maleLine)));
const maternalMale = answer({ person: person("Ephraim", "Thackwell", "MALE", "FATHER") }, [mum(), me()], [], "My grandfather");
check("… on the mother's side too (his surname is in his own name)", L(maternalMale).line === "");
const grandma = answer({ person: person("Hester", "Pym", "FEMALE", "MOTHER"), coParent: person("Ephraim", "Thackwell", "MALE", "HUSBAND") }, [person("Odette", "Thackwell", "FEMALE", "MOTHER"), me()], [], "My grandmother");
check("a female direct ancestor → her husband's surname on the user's line and her own", L(grandma).line === "Thackwell - Pym" && /a female direct ancestor/.test(L(grandma).why), JSON.stringify(L(grandma)));
const grandmaAlone = answer({ person: person("Hester", "Pym", "FEMALE", "MOTHER") }, [person("Odette", "Thackwell", "FEMALE", "MOTHER"), me()], []);
check("… with no partner in the answer → none: her child's surname never stands in for a husband's (v1.1.12)", L(grandmaAlone).line === "" && /no partner/.test(L(grandmaAlone).why), JSON.stringify(L(grandmaAlone)));
const placeholder = answer({ person: person("Hester", "Pym", "FEMALE", "MOTHER"), coParent: { relationshipToPrevious: "PARENT", relationshipToPreviousDescription: "Parent" } }, [person("Jabez", "Thackwell", "MALE", "FATHER"), dad(), me()], []);
check("… an unnamed \"Parent\" beside her (as the chart draws an unknown father) is no husband either", L(placeholder).line === "" && /no partner/.test(L(placeholder).why));
const asFather = answer({ person: person("Hester", "Pym", "FEMALE", "MOTHER"), coParent: Object.assign(person("Ephraim", "Thackwell", "MALE", "FATHER"), { gender: undefined }) }, [person("Odette", "Thackwell", "FEMALE", "MOTHER"), me()], []);
check("… a co-parent the answer labels FATHER counts as the husband, with or without a stated sex", L(asFather).line === "Thackwell - Pym");
const grandmaSrc = answer({ person: person("Hester", "Pym", "FEMALE", "MOTHER"), sourceCoParent: person("Gideon", "Larch", "MALE", "HUSBAND") }, [person("Odette", "Larch", "FEMALE", "MOTHER"), me()], []);
check("… the partner on the user's side counts first", L(grandmaSrc).line === "Larch - Pym");
check("a parent → none, father or mother", L(answer({ person: dad(), coParent: mum() }, [me()], [])).line === "" && L(answer({ person: mum(), coParent: dad() }, [me()], [])).line === "" && /a parent/.test(L(answer({ person: mum() }, [me()], [])).why));
// v1.1.11 — the same surname twice says nothing
const sameWife = answer({ person: person("Hester", "Wren", "FEMALE", "MOTHER"), coParent: person("Ephraim", "Wren", "MALE", "HUSBAND") }, [person("Jabez", "Wren", "MALE", "FATHER"), dad(), me()], [], "My great-grandmother");
check("a female direct ancestor whose husband bears her surname → none (her name already says it)", L(sameWife).line === "" && /the same as her own/.test(L(sameWife).why) && /from the co-parent/.test(L(sameWife).why), JSON.stringify(L(sameWife)));
const sameChild = answer({ person: person("Hester", "Wren", "FEMALE", "MOTHER") }, [person("Jabez", "WREN", "MALE", "FATHER"), dad(), me()], []);
check("… or with no partner in the answer and a child who bears her surname → none, never \"Wren - Wren\"", L(sameChild).line === "" && /no partner/.test(L(sameChild).why), JSON.stringify(L(sameChild)));
check("a female direct ancestor with a husband of another surname: the note says where his came from", /from the co-parent\) and her own/.test(L(grandma).why) && !/child/.test(L(grandmaAlone).why) && /from the partner on your side/.test(L(grandmaSrc).why));
const sameCouple = answer({ person: person("Ephraim", "Thackwell", "MALE", "FATHER"), coParent: person("Hester", "Thack-well", "FEMALE", "WIFE") }, [dad(), me()], [person("Ruth", "Thackwell", "FEMALE", "DAUGHTER"), person("Amos", "Vane", "MALE", "SON")]);
check("a cousin through a couple of one surname → that surname once", L(sameCouple).line === "Thackwell", JSON.stringify(L(sameCouple)));
// v1.1.13 — FamilySearch's own commonAncestor marks
const halfUncle = answer({ person: person("Hester", "Pym", "FEMALE", "MOTHER", { commonAncestor: true }), coParent: person("Gideon", "Larch", "MALE", "FATHER", { commonAncestor: false }) }, [mum(), me()], [person("Amos", "Larch", "MALE", "SON")], "My uncle");
check("a couple of whom the answer marks only one as a common ancestor → that one alone (a half uncle)", L(halfUncle).line === "Pym" && /the co-parent is marked as not common \[marked common: apex yes, co-parent no\]/.test(L(halfUncle).why), JSON.stringify(L(halfUncle)));
const onlyCoParent = answer({ person: person("Gideon", "Larch", "MALE", "FATHER", { commonAncestor: false }), coParent: person("Hester", "Pym", "FEMALE", "MOTHER", { commonAncestor: true }) }, [mum(), me()], [person("Amos", "Larch", "MALE", "SON")]);
check("… whichever of the two it is", L(onlyCoParent).line === "Pym" && /the co-parent alone is marked common/.test(L(onlyCoParent).why));
check("both marked, or neither → the couple, and the note carries the marks", /\[marked common: apex yes, co-parent yes\]/.test(L(cousin).why) && L(cousin).line === "Thackwell - Pym" && /\[marked common: apex not stated, co-parent not stated\]/.test(L(nephew).why) && L(nephew).line === "Wren - Marlowe");
const halfSibMarked = answer({ person: mum(), coParent: Object.assign(person("Gideon", "Larch", "MALE", "FATHER"), { commonAncestor: false }) }, [me()], [person("Ruth", "Larch", "FEMALE", "DAUGHTER")]);
check("a sibling whose other parent is marked as not common → the shared parent's surname", L(halfSibMarked).line === "Marlowe");
const sibling = answer({ person: dad(), coParent: mum() }, [me()], [person("Ruth", "Wren", "FEMALE", "DAUGHTER")], "My sister");
check("a sibling from the same parents → none (also with one parent on record)", L(sibling).line === "" && /a sibling from the same parents/.test(L(sibling).why) && L(answer({ person: dad() }, [me()], [person("Ruth", "Wren", "FEMALE", "DAUGHTER")])).line === "");
const halfSib = answer({ person: mum(), sourceCoParent: dad(), destCoParent: person("Gideon", "Larch", "MALE", "HUSBAND") }, [me()], [person("Ruth", "Larch", "FEMALE", "DAUGHTER")], "My half sister");
check("a half sibling → the shared parent's surname", L(halfSib).line === "Marlowe");
check("the user themself, a child, a grandchild → none (the common ancestor is the user)", L(answer({ person: me(), indexInPath: 0 }, [], [])).line === "" && L(answer({ person: me() }, [], [person("Amos", "Wren", "MALE", "SON"), person("Ruth", "Wren", "FEMALE", "DAUGHTER")])).line === "" && /the common ancestor is you/.test(L(answer({ person: me() }, [], [person("Amos", "Wren", "MALE", "SON")])).why));
check("a spouse (no common ancestor), no generations, not an object → none", L({ generations: [{ ascendingSide: { person: me(), coParent: person("Ada", "Finch", "FEMALE", "WIFE"), coParentIsTargetPerson: true }, initialGeneration: true, finalGeneration: true }] }).line === "" && L({}).line === "" && L(null).line === "" && L({ generations: "x" }).line === "");
const step = answer({ person: person("Ephraim", "Thackwell", "MALE", "FATHER"), coParent: person("Dorcas", "Hale", "FEMALE", "WIFE"), coParentIsTargetPerson: true }, [person("Jabez", "Thackwell", "MALE", "FATHER"), mum(), me()], [], "The wife of my great-grandfather");
check("the spouse of a direct ancestor → that ancestor's surname (the person is not the common ancestor)", L(step).line === "Thackwell" && /the spouse of a direct ancestor/.test(L(step).why), JSON.stringify(L(step)));
const inLaw = answer(couple, [person("Jabez", "Thackwell", "MALE", "FATHER"), person("Ada", "Thackwell", "FEMALE", "DAUGHTER")], [person("Keziah", "Thackwell", "FEMALE", "DAUGHTER"), person("Linus", "Orrin", "MALE", "SON")], "My wife's 1st cousin");
inLaw.generations[inLaw.generations.length - 1].ascendingSide = { person: me(), coParent: person("Ada", "Thackwell", "FEMALE", "WIFE"), coParentIsPathPerson: true, indexInPath: 0 };
check("a relative of the user's spouse → the surnames of the spouse's common ancestors", L(inLaw).line === "Thackwell - Pym");
const priv = answer({ person: { id: "PRIVATE", gender: "MALE", relationshipToPrevious: "FATHER" } }, [dad(), me()], [person("Ruth", "Vane", "FEMALE", "DAUGHTER"), person("Amos", "Vane", "MALE", "SON")]);
check("a common ancestor without a name (private) → none, and the note says so", L(priv).line === "" && /no surname on record/.test(L(priv).why));
check("surnameOf: the family part; none when only a given part is on record; the last word (a suffix left off) when the parts are not named; brackets never pass",
  listen.surnameOf(person("Ephraim", "Thackwell", "MALE", "FATHER")) === "Thackwell" && listen.surnameOf(person("Ephraim", "", "MALE", "FATHER")) === "" &&
  listen.surnameOf({ nameConclusion: { details: { fullText: "Ephraim  Thackwell Jr.", nameForms: [{ lang: "en" }] } } }) === "Thackwell" && listen.surnameOf({ nameConclusion: { details: { fullText: "Ephraim" } } }) === "" &&
  listen.surnameOf({ nameConclusion: { details: { nameForms: [{ familyPart: "Thack(well) <x>" }] } } }) === "Thack well x" && listen.surnameOf(null) === "" && listen.surnameOf({ name: "Barnaby Quux" }) === "");
const foundLine = listen.relationOf(200, JSON.stringify(cousin));
check("relationOf passes on the couple's two surnames — no given name, no other surname, no person ID", foundLine.state === "found" && foundLine.line === "Thackwell - Pym" && foundLine.text === "My 2nd cousin" && !/Ephraim|Hester|Wren|Marlowe|Orrin|Jabez|Keziah|Mabel|Z9\d\d-TST/.test(JSON.stringify(foundLine)), JSON.stringify(foundLine));

function fakeWindow(answer) {
  const win = { posted: [], listeners: {}, location: { origin: "https://www.familysearch.org" } };
  win.postMessage = (msg, origin) => win.posted.push({ msg, origin });
  win.addEventListener = (t, fn) => (win.listeners[t] = win.listeners[t] || []).push(fn);
  win.dispatch = (t, e) => (win.listeners[t] || []).forEach((fn) => fn(e));
  win.fetch = function (input) {
    const a = typeof answer === "function" ? answer(input) : answer;
    if (a === "reject") return Promise.reject(new Error("network"));
    const res = { ok: a.status >= 200 && a.status < 300, status: a.status, cloned: 0, clone() { this.cloned++; return this; }, text: () => Promise.resolve(a.body || "") };
    return Promise.resolve(res);
  };
  function XHR() { this._l = {}; }
  XHR.prototype.open = function (m, u) { this.opened = [m, u]; };
  XHR.prototype.send = function () { this.sent = true; };
  XHR.prototype.addEventListener = function (t, fn) { (this._l[t] = this._l[t] || []).push(fn); };
  XHR.prototype.fire = function (t) { (this._l[t] || []).forEach((fn) => fn.call(this)); };
  win.XMLHttpRequest = XHR;
  return win;
}
const rel = (win) => win.posted.filter((p) => p.msg.type === "FSSE_RELATION").map((p) => p.msg);
const ping = (win) => win.dispatch("message", { source: win, data: { source: "fsse-dqs", type: "FSSE_RELATION_REQUEST" } });
function xhr(win, pid, status, body, how) {
  const x = new win.XMLHttpRequest();
  x.open("GET", REL_URL(pid));
  x.send();
  if (how === "pending") return x;
  x.status = status;
  x.responseType = "";
  x.responseText = body || "";
  if (how !== "noload") x.fire("load");
  x.fire("loadend");
  return x;
}

(async () => {
  let win = fakeWindow({ status: 200, body: JSON.stringify(ANSWER) });
  let inst = listen.install(win);
  const pending = xhr(win, "Z001-TST", 0, "", "pending");
  check("before the isolated script asks, nothing about a relationship is posted (the request is noted in page memory)", rel(win).length === 0 && inst.relations().get("Z001-TST").state === "asked");
  ping(win);
  check("the ping hands over what is known: the page is asking", rel(win).length === 1 && rel(win)[0].pid === "Z001-TST" && rel(win)[0].state === "asked" && win.posted[0].origin === "https://www.familysearch.org" && win.posted[0].msg.source === "fsse-dqs-page");
  pending.status = 200;
  pending.responseType = "";
  pending.responseText = JSON.stringify(ANSWER);
  pending.fire("load");
  pending.fire("loadend");
  let m = rel(win);
  check("the answer arrives through XMLHttpRequest → found, posted as it lands", m.length === 2 && m[1].state === "found" && m[1].text === "third great-grandfather" && m[1].kin === "FATHER" && m[1].status === 200);
  check("the message holds the person's ID, the state, the description, the code, the status and the shape — nothing else", Object.keys(m[1]).sort().join() === "kin,line,pid,shape,source,state,status,text,type,why" && !/Quux|Barnaby/.test(JSON.stringify(m[1])));
  xhr(win, "Z001-TST", 500, "oops");
  xhr(win, "Z001-TST", 0, "", "pending");
  m = rel(win);
  check("a later error, or a new request, never replaces a known answer; a new request passes the known answer on again (which person the page asked about)", m.length === 4 && m.slice(2).every((x) => x.pid === "Z001-TST" && x.state === "found") && inst.relations().get("Z001-TST").state === "found");
  xhr(win, "Z002-TST", 204, "");
  m = rel(win);
  check("204 → asked, then no relationship", m.length === 6 && m[4].pid === "Z002-TST" && m[4].state === "asked" && m[5].state === "none" && m[5].status === 204 && m[5].text === "");
  xhr(win, "Z003-TST", 500, "oops");
  m = rel(win);
  check("a refused request → an error with its status", m[m.length - 1].pid === "Z003-TST" && m[m.length - 1].state === "error" && m[m.length - 1].status === 500);
  xhr(win, "Z004-TST", 0, "", "noload");
  m = rel(win);
  check("a request that ends without an answer (network, abort) → an error", m[m.length - 1].pid === "Z004-TST" && m[m.length - 1].state === "error" && m[m.length - 1].status === 0);
  xhr(win, "Z004-TST", 200, JSON.stringify(ANSWER));
  check("… and a later answer replaces the error", inst.relations().get("Z004-TST").state === "found");
  const before = win.posted.length;
  ping(win);
  check("a second ping re-posts every person known", win.posted.length - before === inst.relations().size && inst.relations().size === 4);
  const j = new win.XMLHttpRequest();
  j.open("GET", REL_URL("Z005-TST"));
  j.send();
  j.status = 200;
  j.responseType = "json";
  j.response = ANSWER;
  j.fire("load");
  check("a response read as JSON by the page is understood too", inst.relations().get("Z005-TST").state === "found" && inst.relations().get("Z005-TST").text === "third great-grandfather");

  xhr(win, "Z006-TST", 200, JSON.stringify(cousin));
  m = rel(win);
  check("the message carries the common ancestor's surname and the rule's note", m[m.length - 1].pid === "Z006-TST" && m[m.length - 1].line === "Thackwell - Pym" && /common ancestor couple/.test(m[m.length - 1].why) && inst.relations().get("Z006-TST").line === "Thackwell - Pym");

  // fetch
  win = fakeWindow((input) => (/NONE-123/.test(String(input)) ? { status: 204 } : /FAIL-123/.test(String(input)) ? { status: 500, body: "x" } : /DROP-123/.test(String(input)) ? "reject" : { status: 200, body: JSON.stringify(ANSWER) }));
  inst = listen.install(win);
  ping(win);
  const r = await win.fetch(REL_URL("Z001-TST"));
  await win.fetch(REL_URL("NONE-123"));
  await win.fetch(REL_URL("FAIL-123"));
  await win.fetch(REL_URL("DROP-123")).catch(() => {});
  await wait(10);
  const st = (pid) => (inst.relations().get(pid) || {}).state;
  check("through fetch: found (read from a clone), none, an error, a dropped request", st("Z001-TST") === "found" && r.cloned === 1 && st("NONE-123") === "none" && st("FAIL-123") === "error" && st("DROP-123") === "error", [st("Z001-TST"), st("NONE-123"), st("FAIL-123"), st("DROP-123")].join());
  await win.fetch("https://www.familysearch.org/service/tree/tree-data/user-relationship/v2/with-cis-id/cis.user.MMMM-1234?showPortraits=true");
  await wait(5);
  check("a relationship to another USER is not a person-page relationship: not kept", inst.relations().size === 4);

  // =========================================================================================
  // 2. The isolated side on a fake person-page header
  // =========================================================================================
  class El {
    constructor(tag, attrs, text) {
      this.tagName = String(tag).toUpperCase();
      this.attrs = Object.assign({}, attrs);
      this.children = [];
      this.parentNode = null;
      this._text = text || "";
      this.listeners = {};
      this.rect = { width: 120, height: 32 };
      this.isConnected = true;
      this.clicks = 0;
    }
    getAttribute(n) { return Object.prototype.hasOwnProperty.call(this.attrs, n) ? this.attrs[n] : null; }
    setAttribute(n, v) { this.attrs[n] = String(v); }
    removeAttribute(n) { delete this.attrs[n]; }
    appendChild(c) { this.append(c); return c; }
    dispatchEvent(e) { this.events = (this.events || []).concat([e]); this.fire(e.type, e); return true; }
    blur() { this.blurred = (this.blurred || 0) + 1; if (globalThis.document.activeElement === this) globalThis.document.activeElement = null; }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
    set textContent(v) { this._text = String(v); this.children = []; }
    getBoundingClientRect() { return this.rect; }
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
    fire(t, e) { (this.listeners[t] || []).forEach((fn) => fn(Object.assign({ preventDefault() {}, stopPropagation() {} }, e))); }
    click() { this.clicks++; this.fire("click", {}); }
    append(...kids) { for (const c of kids) { c.parentNode = this; c.isConnected = true; this.children.push(c); } return this; }
    insertBefore(n, ref) {
      n.parentNode = this;
      n.isConnected = true;
      const i = ref ? this.children.indexOf(ref) : -1;
      if (i < 0) this.children.push(n);
      else this.children.splice(i, 0, n);
      return n;
    }
    get nextSibling() { if (!this.parentNode) return null; const k = this.parentNode.children; return k[k.indexOf(this) + 1] || null; }
    remove() { if (!this.parentNode) return; const k = this.parentNode.children; k.splice(k.indexOf(this), 1); this.parentNode = null; this.isConnected = false; }
    all() { return this.children.reduce((a, c) => a.concat([c], c.all()), []); }
    querySelector() { return null; }
    querySelectorAll(sel) { return sel === "*" ? this.all() : this.all().filter((e) => e.tagName === "BUTTON" || e.tagName === "A" || e.getAttribute("role") === "button"); }
  }
  const body = new El("body");
  const logs = [];
  const settings = { loaded: true, vals: { "person.relationship": true }, get(k) { return this.vals[k]; } };
  const pageWin = fakeWindow({ status: 200 });
  globalThis.window = pageWin;
  globalThis.location = { pathname: "/en/tree/person/details/Z001-TST", origin: "https://www.familysearch.org" };
  pageWin.location = globalThis.location;
  const docL = {};
  globalThis.document = {
    body, activeElement: null, createElement: (t) => new El(t),
    addEventListener(t, fn) { (docL[t] = docL[t] || []).push(fn); },
    removeEventListener(t, fn) { docL[t] = (docL[t] || []).filter((f) => f !== fn); },
    emit(t, e) { (docL[t] || []).slice().forEach((fn) => fn(e)); },
  };
  globalThis.FSSE = { log: (...a) => logs.push(a.join(" ")), deepElements: () => body.all(), settings, DEBUG: false };
  const R = require(path.join(SRC, "relation.js"));
  // Part 2 looks at the text alone: the quiet press (part 3) is held off, and no timers run.
  R._state.autoOff = true;
  R._state.noTimers = true;
  R._state.silent = true; // the trial's console lines are looked at in part 3
  const chips = () => body.all().filter((e) => e.getAttribute("data-fsse-relation") === "chip");
  const pings = () => pageWin.posted.filter((p) => p.msg.type === "FSSE_RELATION_REQUEST").length;

  // the header: View Tree, View Relationship, Follow — each button directly in the row
  const row = new El("div");
  const viewTree = new El("button", { "data-testid": "view-tree-button" }, "View Tree");
  const viewRel = new El("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const follow = new El("button", {}, "Follow");
  body.append(new El("header").append(row.append(viewTree, viewRel, follow)));

  check("the text for each state: FamilySearch's wording, its own \"Relationship Unknown\", a mark while asking, nothing for an error or nothing known",
    R.textFor({ state: "found", text: " third   great-grandfather " }) === "third great-grandfather" && R.textFor({ state: "none" }) === "Relationship Unknown" && R.textFor({ state: "asked" }) === "…" && R.textFor({ state: "error" }) === null && R.textFor(null) === null && R.textFor({ state: "found", text: "" }) === null);
  check("a very long description is cut short", R.textFor({ state: "found", text: "x".repeat(200) }).length === 90);
  check("the common ancestor's surname follows in brackets; none → the description alone; never without a description",
    R.textFor({ state: "found", text: "My 2nd cousin", line: " Thackwell " }) === "My 2nd cousin (Thackwell)" && R.textFor({ state: "found", text: "My 2nd cousin", line: "Thackwell - Pym" }) === "My 2nd cousin (Thackwell - Pym)" && R.textFor({ state: "found", text: "My father", line: "" }) === "My father" &&
    R.textFor({ state: "found", text: "", line: "Thackwell" }) === null && R.textFor({ state: "none", line: "Thackwell" }) === "Relationship Unknown" && R.textFor({ state: "found", text: "x".repeat(200), line: "Thackwell" }).length === 90 + " (Thackwell)".length);

  settings.vals["person.relationship"] = false;
  R.receive({ pid: "Z001-TST", state: "found", text: "third great-grandfather", kin: "FATHER", status: 200 });
  R.tick();
  check("the switch off (the default): nothing on the page, and the page-world script is not asked", chips().length === 0 && pings() === 0 && R.enabled() === false);
  settings.loaded = false;
  settings.vals["person.relationship"] = true;
  R.tick();
  check("settings not loaded yet: nothing", chips().length === 0 && pings() === 0);
  settings.loaded = true;
  R._state.known.clear();
  R.tick();
  check("the switch on: the page-world script is asked once; nothing known yet → no text", pings() === 1 && chips().length === 0);
  check("the button is found by FamilySearch's marker", R.findButton() === viewRel);

  R.receive({ pid: "Z001-TST", state: "asked" });
  R.tick();
  check("the page is asking → a mark right after the button", chips().length === 1 && viewRel.nextSibling === chips()[0] && chips()[0].textContent === "…");
  const first = chips()[0];
  R.receive({ pid: "z001-tst", state: "found", text: "third great-grandfather", kin: "FATHER", status: 200 });
  R.tick();
  check("the answer → FamilySearch's description in the same place, the same element", chips().length === 1 && chips()[0] === first && first.textContent === "third great-grandfather" && viewRel.nextSibling === first && follow.parentNode === row && row.children.indexOf(follow) === 3);
  R.tick();
  R.tick();
  check("further ticks change nothing (one chip, asked once)", chips().length === 1 && chips()[0] === first && pings() === 1);
  check("the chip says who added it, can be reached by keyboard, and is no link or button of FamilySearch's styling", /Added by Search Enhancer for FamilySearch/.test(first.getAttribute("title")) && first.getAttribute("role") === "button" && first.getAttribute("tabindex") === "0" && first.tagName === "SPAN" && first.getAttribute("data-fsse-pid") === "Z001-TST");
  first.click();
  check("a click on the text presses FamilySearch's own button", viewRel.clicks === 1);
  first.fire("keydown", { key: "Enter" });
  first.fire("keydown", { key: "a" });
  check("Enter on the text presses it too; another key does not", viewRel.clicks === 2);

  R.receive({ pid: "Z001-TST", state: "found", text: "My 2nd cousin", kin: "DAUGHTER", status: 200, line: "Thack(well) - Pym", why: "up 3 · apex M + co-parent · down 3 → a common ancestor couple: both surnames, the husband's first" });
  R.tick();
  check("an answer with a surname → the same element reads \"… (Surname)\", brackets in a surname never pass", chips().length === 1 && chips()[0] === first && first.textContent === "My 2nd cousin (Thackwell - Pym)" && R._state.known.get("Z001-TST").line === "Thackwell - Pym");
  check("the console line names the surname and the rule (Console diagnostics)", logs.some((l) => /relation: Z001-TST — found "My 2nd cousin" \(target: DAUGHTER\); common ancestors: "Thackwell - Pym" — up 3/.test(l)), logs.slice(-2).join(" | "));
  R.receive({ pid: "Z001-TST", state: "found", text: "third great-grandfather", kin: "FATHER", status: 200 });
  R.tick();
  check("an answer without one → the description alone again", first.textContent === "third great-grandfather" && logs.some((l) => /common ancestors: none shown/.test(l)));

  // a React re-render takes our chip away → it comes back
  first.remove();
  R.tick();
  check("removed by a re-render → put back on the next tick", chips().length === 1 && viewRel.nextSibling === chips()[0] && chips()[0].textContent === "third great-grandfather");
  // a stray copy elsewhere goes
  const stray = new El("span", { "data-fsse-relation": "chip" }, "old");
  body.append(stray);
  R.tick();
  check("a stray copy elsewhere is removed", chips().length === 1 && stray.isConnected === false);

  // another person without an answer; then one with none
  globalThis.location.pathname = "/en/tree/person/details/Z002-TST";
  R.tick();
  check("another person, nothing known → the text goes", chips().length === 0);
  pageWin.dispatch("message", { source: pageWin, origin: "https://www.familysearch.org", data: { source: "fsse-dqs-page", type: "FSSE_RELATION", pid: "Z002-TST", state: "none", status: 204 } });
  check("the page-world message → \"Relationship Unknown\" at once", chips().length === 1 && chips()[0].textContent === "Relationship Unknown");
  pageWin.dispatch("message", { source: pageWin, origin: "https://evil.example", data: { source: "fsse-dqs-page", type: "FSSE_RELATION", pid: "Z002-TST", state: "found", text: "spoof" } });
  pageWin.dispatch("message", { source: {}, origin: "https://www.familysearch.org", data: { source: "fsse-dqs-page", type: "FSSE_RELATION", pid: "Z002-TST", state: "found", text: "spoof" } });
  check("a message from another origin or another window is ignored", chips()[0].textContent === "Relationship Unknown");
  R.receive({ pid: "Z002-TST", state: "error", status: 500 });
  R.tick();
  check("an error → no text", chips().length === 0);
  globalThis.location.pathname = "/en/tree/person/sources/Z001-TST";
  R.tick();
  check("back on the first person (another tab of the page) → the text is back, without a new request", chips().length === 1 && chips()[0].textContent === "third great-grandfather" && pings() === 1);

  // the skeleton, a hidden copy, the button by name
  viewRel.disabled = true;
  R.tick();
  check("FamilySearch's loading skeleton (the same marker, disabled) gets no text", chips().length === 0 && R.findButton() === null);
  viewRel.disabled = false;
  viewRel.rect = { width: 0, height: 0 };
  const row2 = new El("div");
  const shownRel = new El("button", { "data-testid": "relationship-viewer-button", title: "View Relationship" });
  body.append(row2.append(shownRel));
  R.tick();
  check("a hidden copy and a shown one (the narrow layout's icon button) → the text follows the shown one", chips().length === 1 && shownRel.nextSibling === chips()[0] && viewRel.nextSibling === follow);
  shownRel.remove();
  R.tick();
  check("only a hidden copy left → no text", chips().length === 0);
  viewRel.rect = { width: 120, height: 32 };
  delete viewRel.attrs["data-testid"];
  R.tick();
  check("without the marker the button is found by its name", R.findButton() === viewRel && chips().length === 1 && viewRel.nextSibling === chips()[0]);
  viewRel.attrs["data-testid"] = "relationship-viewer-button";
  const wrap = new El("div", { "data-testid": "wrapped" });
  check("press: a marked wrapper's inner button is the one clicked", (() => { const inner = new El("button", {}, "x"); wrap.append(inner); wrap.querySelector = () => inner; return R.press(wrap) && inner.clicks === 1 && wrap.clicks === 0; })());

  // off the person page, and the switch off
  globalThis.location.pathname = "/en/temple/reservations";
  R.tick();
  check("off the person page → nothing", chips().length === 0 && R.currentPid() === null);
  globalThis.location.pathname = "/en/tree/person/details/Z001-TST";
  R.tick();
  settings.vals["person.relationship"] = false;
  R.tick();
  check("switched off while shown → removed", chips().length === 0);
  settings.vals["person.relationship"] = true;
  R.tick();
  check("switched on again → back", chips().length === 1);

  // findings about the viewer's dialog (Console diagnostics on)
  logs.length = 0;
  const portal = new El("div", { id: "overlay-root" });
  const dialog = new El("div", { role: "dialog", "aria-modal": "true", "data-testid": "relationship-viewer", id: "relationship-viewer" });
  const close = new El("button", { "aria-label": "Close", "data-testid": "dialog-close" });
  const personLink = new El("a", {}, "Barnaby Quux");
  body.append(portal.append(new El("div", { style: "position: fixed; inset: 0" }).append(dialog.append(close, personLink, new El("h2", {}, "Relationship to Barnaby Quux")))));
  body.attrs.style = "overflow: hidden";
  globalThis.document.activeElement = close;
  R.tick();
  check("diagnostics off → the dialog is not described", !logs.some((l) => /viewer is open/.test(l)));
  globalThis.FSSE.DEBUG = true;
  R.tick();
  const open = logs.find((l) => /viewer is open/.test(l)) || "";
  check("diagnostics on: the open viewer is described — its ancestors up to body, its place under body, body's own state, the close control, the focus",
    /dialog → body: div#relationship-viewer\[testid=relationship-viewer\]\[role=dialog\]\[aria-modal=true\] ← div style="position: fixed; inset: 0" ← div#overlay-root/.test(open) && /the dialog's is no\. 3: div#overlay-root/.test(open) &&
    /body: body style="overflow: hidden"/.test(open) && /could close it: button\[testid=dialog-close\]\[aria-label=Close\] "Close"/.test(open) && /focus: button\[testid=dialog-close\]/.test(open), open);
  check("… without any of the dialog's text (it names people)", !/Quux|Barnaby/.test(logs.join("\n")));
  const n = logs.length;
  R.tick();
  check("… once, not on every tick", logs.length === n);
  portal.remove();
  globalThis.document.activeElement = viewRel;
  R.tick();
  check("when the viewer closes, where the focus went is noted", /the viewer has closed — focus now: button\[testid=relationship-viewer-button\]/.test(logs[logs.length - 1] || ""), logs[logs.length - 1]);
  logs.length = 0;
  R.receive({ pid: "Z005-TST", state: "found", text: "first cousin twice removed", kin: "DAUGHTER", status: 200, shape: "{relationshipDescription:string=first cousin twice removed}" });
  check("each answer is logged with its state, text and shape", /relation: Z005-TST — found "first cousin twice removed" \(target: DAUGHTER\); common ancestors: none shown; the answer's shape: \{relationshipDescription/.test(logs[0] || ""), logs[0]);

  // nothing stored, no request of ours
  const src = require("fs").readFileSync(path.join(SRC, "relation.js"), "utf8");
  check("relation.js stores nothing and makes no request: no storage, no fetch, no XMLHttpRequest", !/sessionStorage|localStorage|chrome\.storage|\bfetch\(|XMLHttpRequest/.test(src.replace(/\/\/.*$/gm, "")));

  // ---- the text sits BESIDE the button, as an item of the row (v1.1.2) ----------------------
  // FamilySearch's real header: each button in a cell of its own (Kevin's first look: put
  // inside the button's cell, the text dropped under the button and lifted it out of line).
  globalThis.FSSE.DEBUG = false;
  for (const k of body.children.slice()) k.remove();
  delete body.attrs.style;
  const hdr = new El("header");
  const bar = new El("div");
  const cTree = new El("div").append(new El("button", { "data-testid": "view-tree-button" }, "View Tree"));
  const relBtn = new El("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const cRel = new El("div").append(relBtn);
  const cFollow = new El("div").append(new El("button", {}, "Follow"));
  body.append(hdr.append(bar.append(cTree, cRel, cFollow)), new El("main").append(new El("button", {}, "Edit")));
  globalThis.location.pathname = "/en/tree/person/details/Z001-TST";
  R.tick();
  check("each button in its own cell → the text follows the CELL, between View Relationship and Follow, not inside the cell",
    R.cellOf(relBtn) === cRel && chips().length === 1 && cRel.nextSibling === chips()[0] && chips()[0].nextSibling === cFollow && cRel.children.length === 1 && bar.children.length === 4, bar.children.map((c) => c.tagName).join());
  R.tick();
  check("… and stays one chip there", chips().length === 1 && cRel.nextSibling === chips()[0]);
  const deep = new El("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const lone = new El("section").append(new El("div").append(new El("div").append(new El("div").append(new El("div").append(deep)))));
  check("no row of buttons within three levels → right after the button itself", R.cellOf(deep) === deep && !!lone);
  check("the chip is an item of the row: no left margin of its own, never squeezed", /margin:0 8px 0 0/.test(chips()[0].getAttribute("style")) && /flex:0 0 auto/.test(chips()[0].getAttribute("style")));

  // =========================================================================================
  // 3. The quiet press (v1.1.2)
  // =========================================================================================
  let t = 100000;
  R._state.clock = () => t;
  R._state.autoOff = false;
  R._state.askedAt = t - 5000;
  const S = R._state;
  const styles = () => body.all().filter((e) => e.getAttribute("data-fsse-relation") === "hide");
  const hiddenNow = (el) => /opacity:0 !important;pointer-events:none !important/.test(el.getAttribute("style") || "");
  // FamilySearch's side: a press opens the viewer in a layer of its own under <body>, with an
  // empty backdrop beside it; its close control, or Escape, takes both away.
  let layer = null;
  let backdrop = null;
  let viewer = null;
  let closeBtn = null;
  let fs = { marker: true, closeControl: true, closes: true, escape: true, opens: true };
  const openViewer = () => {
    if (!fs.opens) return;
    layer = new El("div", { id: "zion-layer" });
    viewer = new El("div", fs.marker ? { id: "relationship-viewer", "data-testid": "relationship-viewer", role: "dialog" } : { role: "dialog", "aria-modal": "true" });
    backdrop = new El("div", { style: "position:fixed" });
    closeBtn = new El("button", { "aria-label": "Close" });
    const gone = () => { layer.remove(); backdrop.remove(); };
    if (fs.closeControl) viewer.append(closeBtn);
    closeBtn.addEventListener("click", () => { if (fs.closes) gone(); });
    viewer.addEventListener("keydown", (e) => { if (e.key === "Escape" && fs.escape) gone(); });
    viewer.append(new El("h2", {}, "Calculating Relationship"));
    body.append(layer.append(viewer), backdrop);
    globalThis.document.activeElement = closeBtn;
  };
  relBtn.addEventListener("click", openViewer);
  const person = (pid) => { globalThis.location.pathname = "/en/tree/person/details/" + pid; };
  const settle = () => { R.tick(); t += 300; R.tick(); };

  R.tick();
  check("a person whose relationship is already known is never pressed for", relBtn.clicks === 0 && S.auto === null);
  person("Z006-TST");
  R.tick();
  check("a new person: the first look only notes that the real button is there (no press yet)", relBtn.clicks === 0 && S.auto === null);
  t += 100;
  R.tick();
  check("… still none before the button has settled", relBtn.clicks === 0);
  t += 200;
  globalThis.document.activeElement = null;
  R.tick();
  check("then FamilySearch's button is pressed, once", relBtn.clicks === 1 && S.auto && S.auto.pid === "Z006-TST" && S.tried.has("Z006-TST"));
  check("a style rule for the viewer's marker was in place before the press", styles().length === 1 && /\[data-testid="relationship-viewer"\], #relationship-viewer \{ opacity:0 !important;pointer-events:none !important \}/.test(styles()[0].textContent));
  check("the viewer, the layer that holds it and its empty backdrop are out of sight at once; the page itself is not", hiddenNow(viewer) && hiddenNow(layer) && hiddenNow(backdrop) && !hiddenNow(hdr) && !hiddenNow(bar) && /position:fixed;opacity:0/.test(backdrop.getAttribute("style")), [viewer, layer, backdrop].map((e) => e.getAttribute("style")).join(" | "));
  check("nothing is closed before the page's request is under way", closeBtn.clicks === 0 && S.auto.phase === "pressed");
  R.tick();
  check("a further tick presses nothing more", relBtn.clicks === 1);
  t += 80;
  globalThis.document.activeElement = relBtn; // FamilySearch hands the focus back on closing
  R.receive({ pid: "Z006-TST", state: "asked" });
  check("the request is under way → the viewer is closed by its own close control, at once", closeBtn.clicks === 1 && layer.parentNode === null);
  R.autoStep();
  check("the viewer is gone → the press is over: the rule removed, the focus let go, no fault noted", S.auto === null && styles().length === 0 && S.autoOff === false && relBtn.blurred === 1);
  check("while the page is asking, a mark beside the button", chips().length === 1 && chips()[0].textContent === "…" && cRel.nextSibling === chips()[0]);
  R.receive({ pid: "Z006-TST", state: "found", text: "My 3rd great-grandfather", kin: "FATHER", status: 200 });
  R.tick();
  check("the answer arrives after the viewer has closed → the text, without a click", chips()[0].textContent === "My 3rd great-grandfather" && relBtn.clicks === 1);
  t += 5000;
  R.tick();
  check("never a second press for the same person", relBtn.clicks === 1);

  // no close control → Escape
  fs = { marker: true, closeControl: false, closes: true, escape: true, opens: true };
  person("Z007-TST");
  settle();
  check("the next person is pressed for in turn", relBtn.clicks === 2 && S.auto && hiddenNow(viewer));
  R.receive({ pid: "Z007-TST", state: "asked" });
  check("no close control → Escape, sent to the viewer", (viewer.events || []).some((e) => e.type === "keydown" && e.key === "Escape") && layer.parentNode === null);
  R.autoStep();
  check("… and the press ends well", S.auto === null && S.autoOff === false);

  // the answer lands before the next look: found straight away
  fs = { marker: true, closeControl: true, closes: true, escape: true, opens: true };
  person("Z008-TST");
  settle();
  R.receive({ pid: "Z008-TST", state: "none", status: 204 });
  R.autoStep();
  check("an answer of \"no relationship\" closes the viewer the same way and shows FamilySearch's wording", S.auto === null && closeBtn.clicks === 1 && chips()[0].textContent === "Relationship Unknown");

  // a viewer without FamilySearch's marker: recognised as the dialog that appeared
  fs = { marker: false, closeControl: true, closes: true, escape: true, opens: true };
  person("Z009-TST");
  settle();
  check("a viewer without the marker is recognised as the dialog that appeared after the press, and hidden", S.auto && S.auto.viewer === viewer && hiddenNow(viewer) && hiddenNow(layer));
  R.receive({ pid: "Z009-TST", state: "asked" });
  R.autoStep();
  check("… and closed", S.auto === null && S.autoOff === false && layer.parentNode === null);

  // held back: a dialog up, typing, a hidden tab, the switch off
  person("Z010-TST");
  const other = new El("div", { role: "dialog", "aria-modal": "true" }, "Another dialog");
  body.append(other);
  settle();
  check("another modal dialog is open → no press", relBtn.clicks === 4 && S.auto === null);
  const panel = new El("div", { role: "dialog" }, "A docked panel");
  const drawer = new El("div", { role: "dialog", "aria-modal": "true", "aria-hidden": "true" }, "A closed drawer");
  const sheet = new El("div", { role: "dialog", "aria-modal": "true" }, "A collapsed sheet");
  sheet.rect = { width: 0, height: 0 };
  body.append(panel, drawer, sheet);
  check("a panel that only carries the dialog role, a drawer marked hidden and a collapsed one are not open dialogs", R.modalNow() === other);
  globalThis.window.innerWidth = 1200;
  globalThis.window.innerHeight = 800;
  other.rect = { width: 400, height: 800, left: 1300, right: 1700, top: 0, bottom: 800 };
  check("… nor is a modal drawer parked off screen", R.modalNow() === null);
  other.rect = { width: 400, height: 300, left: 100, right: 500, top: 100, bottom: 400 };
  check("… one inside the window is", R.modalNow() === other);
  delete globalThis.window.innerWidth;
  delete globalThis.window.innerHeight;
  panel.remove();
  drawer.remove();
  sheet.remove();
  other.remove();
  globalThis.document.activeElement = new El("input");
  R.tick();
  check("the user is typing → no press", relBtn.clicks === 4);
  globalThis.document.activeElement = null;
  globalThis.document.visibilityState = "hidden";
  R.tick();
  check("the tab is hidden → no press", relBtn.clicks === 4);
  globalThis.document.visibilityState = "visible";
  settings.vals["person.relationship"] = false;
  R.tick();
  check("the switch off → no press", relBtn.clicks === 4 && !S.tried.has("Z010-TST"));
  settings.vals["person.relationship"] = true;
  S.askedAt = t;
  R.tick();
  check("just after asking the page-world script what it knows → not yet", relBtn.clicks === 4);
  t += 500;
  R.tick();
  check("… then the press is made", relBtn.clicks === 5 && S.auto && S.auto.pid === "Z010-TST");
  R.receive({ pid: "Z010-TST", state: "error", status: 500 });
  R.autoStep();
  check("an error answer: the viewer is closed, no text, and no second try", S.auto === null && chips().length === 0 && S.autoOff === false);
  t += 5000;
  R.tick();
  check("… ever", relBtn.clicks === 5);

  // fail open: a viewer that will not close
  logs.length = 0;
  globalThis.FSSE.DEBUG = true;
  fs = { marker: true, closeControl: true, closes: false, escape: false, opens: true };
  person("Z011-TST");
  settle();
  R.receive({ pid: "Z011-TST", state: "asked" });
  check("a viewer that does not close: the close control is tried …", closeBtn.clicks === 1 && S.auto && S.auto.phase === "closing" && hiddenNow(viewer));
  t += 600;
  R.autoStep();
  check("… then Escape, sent to where the focus is inside the viewer …", (closeBtn.events || []).filter((e) => e.key === "Escape").length === 1);
  t += 600;
  R.autoStep();
  check("… then the control again", closeBtn.clicks === 2 && S.auto !== null);
  t += 1000;
  R.autoStep();
  check("after two seconds it is given up: everything hidden is shown again, the rule removed, and the quiet press is off for this document",
    S.auto === null && S.autoOff === true && !hiddenNow(viewer) && !hiddenNow(layer) && backdrop.getAttribute("style") === "position:fixed" && layer.getAttribute("style") === null && styles().length === 0);
  check("with diagnostics on the viewer met is described, and the fault is said", logs.some((l) => /quiet press — the viewer appeared after \d+ ms —\n {2}dialog → body: div#relationship-viewer/.test(l)) && logs.some((l) => /the viewer did not close/.test(l)), logs.join("\n"));
  check("… still without any of the viewer's text", !/Calculating/.test(logs.join("\n")));
  layer.remove();
  backdrop.remove();
  person("Z003-TST");
  settle();
  t += 5000;
  R.tick();
  check("no further quiet press in this document — the text then follows the user's own click, as in step 1", relBtn.clicks === 6 && S.auto === null);
  layer.remove();
  backdrop.remove();
  R.receive({ pid: "Z003-TST", state: "found", text: "My 2nd cousin", status: 200 });
  R.tick();
  check("… and still works", chips().length === 1 && chips()[0].textContent === "My 2nd cousin");

  // nothing happens at all
  S.autoOff = false;
  fs = { marker: true, closeControl: true, closes: true, escape: true, opens: false };
  person("Z004-TST");
  settle();
  check("pressed, but neither a viewer nor a request appears …", relBtn.clicks === 7 && S.auto !== null);
  check("a mark shows beside the button from the moment of the press", chips().length === 1 && chips()[0].textContent === "…");
  t += 3100;
  R.autoStep();
  check("… the viewer's code may still be loading: not given up after three seconds", S.auto !== null);
  t += R.PRESS_WAIT_MS;
  R.autoStep();
  check("… → given up after eight, the quiet press off, the mark gone", S.auto === null && S.autoOff === true && styles().length === 0 && chips().length === 0);

  // a viewer that opens but sends no request
  S.autoOff = false;
  fs = { marker: true, closeControl: true, closes: true, escape: true, opens: true };
  person("Z012-TST");
  settle();
  t += 2000;
  R.autoStep();
  check("a viewer that opened without a request is given three seconds …", S.auto && S.auto.phase === "pressed" && hiddenNow(viewer));
  t += 1200;
  R.autoStep();
  R.autoStep();
  check("… then closed, and the quiet press is off", S.auto === null && S.autoOff === true && layer.parentNode === null);

  // what the press says with Console diagnostics on — and nothing on the console by itself
  // (v1.1.8: the trial, in which these lines were written without the switch, is over)
  S.autoOff = false;
  S.silent = false;
  globalThis.FSSE.DEBUG = true;
  logs.length = 0;
  const said = [];
  const realLog = console.log;
  console.log = (...a) => said.push(a.join(" "));
  relBtn.disabled = true;
  person("Z013-TST");
  R.tick();
  relBtn.disabled = false;
  const other2 = new El("div", { role: "dialog", "aria-modal": "true", id: "some-panel" }, "A panel");
  body.append(other2);
  settle();
  other2.remove();
  settle();
  R.receive({ pid: "Z013-TST", state: "found", text: "My wife's 6th cousin", status: 200 });
  R.autoStep();
  console.log = realLog;
  S.silent = true;
  check("the trial is over: the feature writes nothing to the console by itself", R.TRIAL_LOG === false && said.length === 0, said.join("\n"));
  check("with Console diagnostics on, the lines say why a press is held back (no button yet; another dialog, named) …",
    logs.some((l) => /^relation: quiet press for Z013-TST held back — FamilySearch's View Relationship button is not there yet \(marked elements: 1, shown: 1, enabled: 0\)/.test(l)) && logs.some((l) => /held back — another dialog is open: div#some-panel\[role=dialog\]\[aria-modal=true\]/.test(l)), logs.join("\n"));
  check("… that the press was made and on what, how the viewer sat in the page, how it was closed, and how it ended",
    logs.some((l) => /pressing FamilySearch's View Relationship button \(button\[testid=relationship-viewer-button\], in div\)/.test(l)) && logs.some((l) => /the viewer appeared after \d+ ms —\n {2}dialog → body: div#relationship-viewer/.test(l)) &&
    logs.some((l) => /closing the viewer by button\[aria-label=Close\]/.test(l)) && logs.some((l) => /opened out of sight and closed again/.test(l)) && logs.some((l) => /Z013-TST — found "My wife's 6th cousin"/.test(l)), logs.join("\n"));

  // the request is heard but no viewer is recognised
  S.autoOff = false;
  fs = { marker: true, closeControl: true, closes: true, escape: true, opens: false };
  person("Z014-TST");
  settle();
  R.receive({ pid: "Z014-TST", state: "asked" });
  check("a request without a recognised viewer: a short wait …", S.auto !== null);
  t += 700;
  R.autoStep();
  check("… then given up, the quiet press off", S.auto === null && S.autoOff === true);
  // the button still belongs to the person just left: the page asks about THAT person
  S.autoOff = false;
  fs = { marker: true, closeControl: true, closes: true, escape: true, opens: true };
  person("Z015-TST");
  settle();
  const n0 = relBtn.clicks;
  R.receive({ pid: "Z006-TST", state: "found", text: "My 3rd great-grandfather", status: 200 });
  R.autoStep();
  check("the page asked about another person (the button had not caught up) → the viewer is closed, no fault, the person may be pressed for once more", S.auto === null && S.autoOff === false && !S.tried.has("Z015-TST") && layer.parentNode === null && S.again.get("Z015-TST") === 1);
  settle();
  check("… and is, after the button has settled again", relBtn.clicks === n0 + 1 && S.auto && S.auto.pid === "Z015-TST");
  R.receive({ pid: "Z015-TST", state: "found", text: "My great-grandmother", status: 200 });
  R.autoStep();
  R.tick();
  check("… this time for the right person", S.auto === null && chips()[0].textContent === "My great-grandmother");
  // the viewer's own buttons beside the button do not make its cell a row
  const inline = new El("div", { role: "dialog", id: "relationship-viewer" }).append(new El("button", { "aria-label": "Close" }));
  cRel.append(inline);
  check("FamilySearch's viewer rendered beside the button (its own buttons there) does not change where the text goes", R.cellOf(relBtn) === cRel);
  inline.remove();
  // FamilySearch hands the focus back to its button a moment AFTER the viewer has gone
  S.autoOff = false;
  fs = { marker: true, closeControl: true, closes: true, escape: true, opens: true };
  person("Z016-TST");
  settle();
  R.receive({ pid: "Z016-TST", state: "asked" });
  R.autoStep();
  check("the press is over …", S.auto === null && S.autoOff === false);
  const b0 = relBtn.blurred || 0;
  globalThis.document.activeElement = relBtn;
  globalThis.document.emit("focusin", { target: relBtn });
  check("… and focus that lands on FamilySearch's button a moment later is let go again (no focus ring left on it)", relBtn.blurred === b0 + 1 && globalThis.document.activeElement === null);
  const inp = new El("input");
  globalThis.document.emit("focusin", { target: inp });
  check("focus landing anywhere else is left alone", !inp.blurred);
  globalThis.document.emit("keydown", { key: "Escape", isTrusted: false });
  globalThis.document.emit("focusin", { target: relBtn });
  check("the extension's own Escape does not end the guard", relBtn.blurred === b0 + 2);
  globalThis.document.emit("pointerdown", {});
  globalThis.document.emit("focusin", { target: relBtn });
  check("the user's own click ends it: their focus on the button stays", relBtn.blurred === b0 + 2 && (docL.focusin || []).length === 0 && (docL.pointerdown || []).length === 0);
  check("the only presses are the chip's own click and the quiet press", (src.match(/\bpress\((?:btn)?\)/g) || []).length === 3 && /if \(!press\(btn\)\)/.test(src) && R.QUIET_PRESS === true);

  // =========================================================================================
  // 4. Under the life span (v1.1.5)
  // =========================================================================================
  S.autoOff = true; // the text alone first
  if (S.stopGuard) S.stopGuard();
  for (const k of body.children.slice()) k.remove();
  const mk = (tag, attrs, text) => new El(tag, attrs, text);
  // FamilySearch's header: the name, then one line "<life span> • <PID>", then the button row.
  const pidBtn = mk("button", { "aria-label": "Copy ID" }, "Z001-TST");
  const spanLine = mk("div").append(mk("span", {}, "29 August 1817 – 26 October 1885"), mk("span", {}, " • "), pidBtn);
  const nameBlock = mk("div").append(mk("h1", {}, "Barnaby Quux"), spanLine);
  const rel2 = mk("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const cell2 = mk("div").append(rel2);
  const bar2 = mk("div").append(mk("div").append(mk("button", { "data-testid": "view-tree-button" }, "View Tree")), cell2, mk("div").append(mk("button", {}, "Follow")));
  const hdr2 = mk("header").append(nameBlock, bar2);
  // the same person again in the Family Members card, lower on the page
  const famLine = mk("div").append(mk("span", {}, "1817–1885"), mk("span", {}, " • Z001-TST"));
  body.append(hdr2, mk("main").append(mk("section").append(mk("div").append(mk("span", {}, "Barnaby Quux"), famLine))));
  person("Z001-TST");
  S.known.clear();
  R.tick();
  let ch = chips();
  check("the life span line is found by the PID at its end: the whole line, not the PID alone, not the name's block, not the Family Members card", R.lifespanLine(body.all(), "Z001-TST", rel2) === spanLine);
  check("nothing known yet: an EMPTY line is kept right under the life span line, so the header does not jump when the answer arrives", ch.length === 1 && spanLine.nextSibling === ch[0] && ch[0].parentNode === nameBlock && ch[0].textContent === "\u00a0" && /visibility:hidden;pointer-events:none/.test(ch[0].getAttribute("style")) && ch[0].getAttribute("data-fsse-place") === "line");
  R.receive({ pid: "Z001-TST", state: "found", text: "My 3rd great-grandfather", status: 200 });
  R.tick();
  ch = chips();
  check("the answer → the text on that line, under the life span, not in the button row", ch.length === 1 && spanLine.nextSibling === ch[0] && ch[0].textContent === "My 3rd great-grandfather" && bar2.children.length === 3 && cell2.children.length === 1 && nameBlock.children.length === 3);
  check("… a block of its own, clickable, no wider than its text", /display:block/.test(ch[0].getAttribute("style")) && /width:fit-content/.test(ch[0].getAttribute("style")) && /cursor:pointer/.test(ch[0].getAttribute("style")) && !/visibility:hidden/.test(ch[0].getAttribute("style")));
  ch[0].click();
  check("a click on it still opens FamilySearch's chart", rel2.clicks === 1);
  R.tick();
  R.tick();
  check("further ticks: one line, the same element", chips().length === 1 && chips()[0] === ch[0]);
  globalThis.getComputedStyle = () => ({ fontFamily: '"Noto Sans", sans-serif', fontSize: "20px", fontWeight: "400", lineHeight: "28px", color: "rgb(32, 33, 33)" });
  R.tick();
  check("it takes the look of FamilySearch's own life span text, read from the page", /font-family:"Noto Sans", sans-serif;font-size:20px;font-weight:400;line-height:28px;color:rgb\(32, 33, 33\)/.test(chips()[0].getAttribute("style")), chips()[0].getAttribute("style"));
  delete globalThis.getComputedStyle;
  person("Z002-TST");
  pidBtn.textContent = "Z002-TST";
  R.receive({ pid: "Z002-TST", state: "none", status: 204 });
  R.tick();
  check("no relationship → FamilySearch's \"Relationship Unknown\" on that line", chips().length === 1 && chips()[0].textContent === "Relationship Unknown" && spanLine.nextSibling === chips()[0]);
  R.receive({ pid: "Z002-TST", state: "error", status: 500 });
  R.tick();
  check("an error → the line stays, empty", chips().length === 1 && chips()[0].textContent === "\u00a0" && /visibility:hidden/.test(chips()[0].getAttribute("style")));
  settings.vals["person.relationship"] = false;
  R.tick();
  check("the switch off → the line is removed", chips().length === 0 && nameBlock.children.length === 2);
  settings.vals["person.relationship"] = true;

  // FamilySearch's real header, as the console showed it at v1.1.5: the ID is a button in a cell
  // of its own, with hidden text after it; the life span and a bullet sit beside that cell.
  const pid8 = mk("button", { "data-testid": "pid", "aria-label": "Z017-TST, Select to copy.", tabindex: "0" }, "Z017-TST");
  const cell8 = mk("div").append(pid8, mk("span", { style: "position:absolute" }, "Copied"));
  const row8 = mk("div").append(mk("span", {}, "1713 – Deceased"), mk("span", {}, " • "), cell8);
  const block8 = mk("div").append(mk("h1", {}, "Tabitha Quux"), row8);
  const rel8 = mk("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const hdr8 = mk("header").append(block8, mk("div").append(mk("div").append(mk("button", {}, "View Tree")), mk("div").append(rel8), mk("div").append(mk("button", {}, "Follow"))));
  check("the ID in a cell of its own with hidden text after it: the line is the whole row (life span, bullet, ID), not the ID or its cell", R.lifespanLine(hdr8.all(), "Z017-TST", rel8) === row8);
  const stale = mk("span", { "data-fsse-relation": "chip" }, "Relationship Unknown");
  cell8.append(stale);
  pid8.rect = { width: 90, height: 24 };
  cell8.rect = { width: 160, height: 54 };
  row8.rect = { width: 400, height: 54 };
  block8.rect = { width: 600, height: 140 };
  check("… also while an earlier build's text still sits inside the ID's cell", R.lifespanLine(hdr8.all(), "Z017-TST", rel8) === row8);
  stale.textContent = "My wife's 6th cousin four times removed, through a line that is long enough to pass the limit";
  check("… whatever the length of that text (the extension's own text never counts)", R.lifespanLine(hdr8.all(), "Z017-TST", rel8) === row8);
  stale.remove();

  // other shapes of the header
  const one = mk("div", {}, "1701 – 1763 • Z018-TST");
  const block3 = mk("div").append(mk("div", {}, "Zebedee Quux"), one);
  const rel3 = mk("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const hdr3 = mk("header").append(block3, mk("div").append(mk("div").append(mk("button", {}, "View Tree")), mk("div").append(rel3)));
  one.rect = { width: 400, height: 28 };
  block3.rect = { width: 400, height: 84 };
  check("the life span and the PID in ONE element → that element is the line (the taller block with the name above it is not)", R.lifespanLine(hdr3.all(), "Z018-TST", rel3) === one);
  globalThis.document.title = "Zebedee Quux (1701–1763) • Person • Family Tree";
  const ls4 = mk("div").append(mk("span", {}, "1701 – 1763"), mk("span", {}, "• Z018-TST"));
  const nameIn = mk("div").append(mk("span", {}, "Zebedee Quux"), ls4);
  const rel4 = mk("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const hdr4 = mk("header").append(nameIn, mk("div").append(mk("div").append(mk("button", {}, "View Tree")), mk("div").append(rel4)));
  check("a name that is no heading: the page title's name stops the climb at the line", R.lifespanLine(hdr4.all(), "Z018-TST", rel4) === ls4);
  delete globalThis.document.title;
  const inH = mk("div").append(mk("span", {}, "1701 – 1763"), mk("span", {}, "• Z018-TST"));
  const h1 = mk("h1").append(mk("span", {}, "Zebedee Quux"), inH);
  const rel5 = mk("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const hdr5 = mk("header").append(h1, mk("div").append(mk("div").append(mk("button", {}, "View Tree")), mk("div").append(rel5)));
  check("the line inside the name's heading: still the line alone", R.lifespanLine(hdr5.all(), "Z018-TST", rel5) === inH);
  const bare = mk("div").append(mk("span", {}, "1701 – 1763"));
  bare._text = "";
  Object.defineProperty(bare, "textContent", { get() { return "1701 – 1763 • Z018-TST"; } });
  const rel6 = mk("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const hdr6 = mk("header").append(mk("div").append(mk("h1", {}, "Zebedee Quux"), bare), mk("div").append(mk("div").append(mk("button", {}, "View Tree")), mk("div").append(rel6)));
  body.append(hdr6);
  check("the PID as bare text beside the life span's element: the small element that holds both", R.lifespanLine(body.all(), "Z018-TST", rel6) === bare);
  hdr6.remove();
  const rel7 = mk("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  const hdr7 = mk("header").append(mk("h1", {}, "Zebedee Quux"), mk("div").append(mk("div").append(mk("button", {}, "View Tree")), mk("div").append(rel7)));
  check("no life span line in the header → none (the text then goes beside the button)", R.lifespanLine(hdr7.all().concat(famLine, famLine.children), "Z018-TST", rel7) === null);
  rel2.rect = { width: 120, height: 32, top: 540, bottom: 572 };
  pidBtn.rect = { width: 90, height: 24, top: 900, bottom: 924 };
  check("a PID line BELOW the button row is not the header's", R.lifespanLine(body.all(), "Z002-TST", rel2) === null);
  pidBtn.rect = { width: 90, height: 24, top: 446, bottom: 470 };
  spanLine.rect = { width: 600, height: 28, top: 444, bottom: 472 };
  nameBlock.rect = { width: 600, height: 110, top: 380, bottom: 490 };
  check("… one just above it is, and the taller block that also holds the name is not taken for the line", R.lifespanLine(body.all(), "Z002-TST", rel2) === spanLine);

  // the quiet press, with the text under the life span
  S.autoOff = false;
  fs = { marker: true, closeControl: true, closes: true, escape: true, opens: true };
  rel2.addEventListener("click", openViewer);
  pidBtn.textContent = "Z019-TST";
  person("Z019-TST");
  settle();
  check("the quiet press: a mark on the line under the life span from the moment of the press", rel2.clicks === 2 && S.auto && chips().length === 1 && chips()[0].textContent === "…" && spanLine.nextSibling === chips()[0] && !/visibility:hidden/.test(chips()[0].getAttribute("style")));
  R.receive({ pid: "Z019-TST", state: "asked" });
  R.autoStep();
  R.receive({ pid: "Z019-TST", state: "found", text: "My great-grandmother", status: 200 });
  R.tick();
  check("… then the relationship there, the viewer closed, nothing beside the button", S.auto === null && S.autoOff === false && chips().length === 1 && chips()[0].textContent === "My great-grandmother" && spanLine.nextSibling === chips()[0] && bar2.children.length === 3);

  // ---- the empty line is there from the moment the header is drawn (v1.1.7) ----------------
  S.autoOff = true;
  if (S.stopGuard) S.stopGuard();
  for (const k of body.children.slice()) k.remove();
  const pid9 = mk("button", { "data-testid": "pid", "aria-label": "Z020-TST, Select to copy." }, "Z020-TST");
  const row9 = mk("div").append(mk("span", {}, "1764 – 1804"), mk("span", {}, " • "), mk("div").append(pid9, mk("span", {}, "Copied")));
  const block9 = mk("div").append(mk("h1", {}, "Philippa Quux"), row9);
  const bar9 = mk("div"); // FamilySearch's buttons are not drawn yet
  const card9 = mk("section").append(mk("div").append(mk("span", {}, "Philippa Quux"), mk("div").append(mk("span", {}, "1764–1804 • "), mk("button", { "data-testid": "pid" }, "Z020-TST"))));
  body.append(mk("header").append(block9, bar9), card9);
  person("Z020-TST");
  S.known.clear();
  check("before the View Relationship button exists, the life span line is found from the ID's own marker — the header's, the first in the page", R.findButton() === null && R.lifespanLine(body.all(), "Z020-TST", null) === row9);
  globalThis.document.querySelector = (sel) => {
    const m = /^\[([\w-]+)="([^"]+)"\]$/.exec(sel);
    return m ? body.all().find((e) => e.getAttribute(m[1]) === m[2]) || null : null;
  };
  R.fastLook();
  check("the look made as the header is drawn puts the empty line in at once (no wait for the regular tick, no jump later)", chips().length === 1 && row9.nextSibling === chips()[0] && chips()[0].textContent === "\u00a0" && /visibility:hidden/.test(chips()[0].getAttribute("style")) && chips()[0].getAttribute("data-fsse-pid") === "Z020-TST");
  const line9 = chips()[0];
  let scans = 0;
  const realDeep = globalThis.FSSE.deepElements;
  globalThis.FSSE.deepElements = () => { scans++; return body.all(); };
  R.tick(); // a regular tick: the fast look may look again
  scans = 0;
  R.fastLook();
  R.fastLook();
  check("with the line in place, a further look costs two lookups and no scan of the page", scans === 0 && chips()[0] === line9);
  line9.remove();
  R.tick();
  scans = 0;
  line9.remove();
  chips().forEach((c) => c.remove());
  R.fastLook();
  const after1 = scans;
  chips().forEach((c) => c.remove());
  R.fastLook();
  R.fastLook();
  check("at most one full look between two regular ticks", after1 === 1 && scans === 1);
  globalThis.FSSE.deepElements = realDeep;
  R.tick();
  const rel9 = mk("button", { "data-testid": "relationship-viewer-button" }, "View Relationship");
  bar9.append(mk("div").append(mk("button", {}, "View Tree")), mk("div").append(rel9), mk("div").append(mk("button", {}, "Follow")));
  R.tick();
  check("when the button arrives the line is the same one, still in place", chips().length === 1 && row9.nextSibling === chips()[0] && R.lifespanLine(body.all(), "Z020-TST", rel9) === row9);
  R.receive({ pid: "Z020-TST", state: "found", text: "My 12th cousin five times removed", status: 200 });
  R.tick();
  check("… and the answer fills it", chips().length === 1 && chips()[0].textContent === "My 12th cousin five times removed" && row9.nextSibling === chips()[0]);
  settings.vals["person.relationship"] = false;
  chips().forEach((c) => c.remove());
  R.tick();
  R.fastLook();
  check("the switch off → the fast look does nothing", chips().length === 0);
  settings.vals["person.relationship"] = true;
  delete globalThis.document.querySelector;

  console.log(fails ? `\n${fails} FAILURE(S)` : "\nALL PASS");
  process.exit(fails ? 1 : 0);
})();
