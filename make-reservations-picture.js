// make-reservations-picture.js — the picture of the "Reservations summary" used by the help page
// and the feature guide: the REAL panel (familysearch-search-enhancer/src/reservations.js, with
// panel.js and extend.js) drawn by headless Chrome from INVENTED rows — sample figures, no real
// people, no real list.
//
//   node make-reservations-picture.js            → store/guide-reservations-summary.png + docs/img/ copy
//   node make-reservations-picture.js <outdir>   → elsewhere (a preview; docs/img/ is left alone)
//
// Re-run after the panel's look changes. Needs Google Chrome (CHROME=<path> overrides the default).
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const HERE = __dirname;
const OUT_DIR = process.argv[2] || path.join(HERE, "store");
const WEB_DIR = process.argv[2] ? null : path.join(HERE, "docs", "img");
const NAME = "guide-reservations-summary.png";
const W = 1280;
const H = +process.env.PICTURE_H || 790; // ends just under "When Reservations Expire" (the three lists below it are left out)
const CHROME = process.env.CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const SCRIPTS = ["panel.js", "extend.js", "reservations.js"];

const HARNESS = `<!doctype html>
<html><head><meta charset="utf-8"><title>Reservations summary — sample</title>
<style>html,body{margin:0;background:#ffffff} #wrap{box-sizing:border-box;width:${W}px;padding:6px 20px 0}</style></head>
<body><div id="wrap"></div>
<script>window.FSSE = { log() {} };</script>
${SCRIPTS.map((s) => `<script src="${s}"></script>`).join("\n")}
<script>
  // Invented rows: 84 people, "today" 22 December 2026.
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const MON = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const day = (d) => d.getDate() + " " + MON[d.getMonth()] + " " + d.getFullYear();
  const NOW = new Date(2026, 11, 22);
  const rows = [];
  for (let i = 0; i < 84; i++) {
    const female = i % 3 === 0;
    const stage = Math.floor(rnd() * 6); // how far the person's ordinances have come
    const off = i < 2 ? -3 - i : i < 6 ? 2 + i : 20 + Math.floor(rnd() * 700);
    const exp = new Date(2026, 11, 22 + off);
    const short = rnd() < 0.1;
    const res = new Date(exp.getFullYear() - (short ? 0 : 2), exp.getMonth() - (short ? 4 : 0), exp.getDate());
    const mine = (printed) => ({ type: "", status: printed ? "InProgressPrinted" : "InProgressNotPrinted", canUnreserve: true, assignedToTemple: false, printed, reservedDate: day(res), expiryDate: day(exp), templeHeld: short });
    const done = () => ({ status: "Completed", canUnreserve: false });
    const ords = [];
    ["baptism", "confirmation", "initiatory", "endowment"].forEach((t, k) => {
      const o = k < stage ? done() : (rnd() < 0.8 ? mine(rnd() < 0.28) : { status: "Ready", canUnreserve: false });
      o.type = t;
      ords.push(o);
    });
    if (rnd() < 0.45) ords.push(Object.assign(mine(rnd() < 0.2), { type: "sealingToParents" }));
    if (rnd() < 0.22) ords.push(Object.assign(mine(false), { type: "sealingToSpouse" }));
    const born = 1740 + Math.floor(rnd() * 180);
    rows.push({ id: "P" + i, sex: female ? "FEMALE" : "MALE", lifespan: born + "–" + (born + 60), ords });
  }
  const R = FSSE.reservations;
  const S = R._state;
  S.clock = () => NOW;
  R.receive({ rows, mine: null, counts: { used: 84, limit: 300 } });
  Object.assign(S, { open: true, view: "charts", mode: "ready" });
  const panel = R.build(R.summary());
  // The picture ends under "When Reservations Expire": the three lists are left out.
  const cards = panel.querySelector('[data-fsse-reservations="cards"]');
  if (cards) cards.parentElement.remove();
  panel.style.margin = "0";
  document.getElementById("wrap").appendChild(panel);
</script></body></html>`;

if (!fs.existsSync(CHROME)) {
  console.error("Google Chrome was not found at " + CHROME + " (set CHROME=<path to chrome.exe>).");
  process.exit(1);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fsse-reservations-picture-"));
for (const s of SCRIPTS) fs.copyFileSync(path.join(HERE, "familysearch-search-enhancer", "src", s), path.join(tmp, s));
fs.writeFileSync(path.join(tmp, "harness.html"), HARNESS);
const shot = path.join(tmp, NAME);
const url = "file:///" + path.join(tmp, "harness.html").replace(/\\/g, "/");
const run = spawnSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2", `--window-size=${W},${H}`, "--virtual-time-budget=3000",
  "--user-data-dir=" + path.join(tmp, "profile"), "--screenshot=" + shot, url], { stdio: "ignore" });
if (!fs.existsSync(shot)) {
  console.error("Chrome wrote no picture (exit " + run.status + ").");
  process.exit(1);
}
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.copyFileSync(shot, path.join(OUT_DIR, NAME));
console.log("wrote", path.join(OUT_DIR, NAME), fs.statSync(shot).size, "bytes");
if (WEB_DIR && fs.existsSync(WEB_DIR)) {
  fs.copyFileSync(shot, path.join(WEB_DIR, NAME));
  console.log("docs/img: copied");
}
