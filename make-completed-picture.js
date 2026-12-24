// make-completed-picture.js — the picture of the "Completed summary" used by the help page and the
// feature guide: the REAL panel (familysearch-search-enhancer/src/completed.js) drawn by headless
// Chrome from INVENTED rows — sample figures, no real people, no real list.
//
//   node make-completed-picture.js            → store/guide-completed-summary.png + docs/img/ copy
//   node make-completed-picture.js <outdir>   → elsewhere (a preview; docs/img/ is left alone)
//
// Re-run after the panel's look changes. Needs Google Chrome (CHROME=<path> overrides the default).
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const HERE = __dirname;
const OUT_DIR = process.argv[2] || path.join(HERE, "store");
const WEB_DIR = process.argv[2] ? null : path.join(HERE, "docs", "img");
const NAME = "guide-completed-summary.png";
const W = 1280;
const H = 1010; // ends just under the "By gender" card (the three lists below it are left out)
const CHROME = process.env.CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const HARNESS = `<!doctype html>
<html><head><meta charset="utf-8"><title>Completed summary — sample</title>
<style>html,body{margin:0;background:#ffffff} #wrap{box-sizing:border-box;width:${W}px;padding:6px 20px 0}</style></head>
<body><div id="wrap"></div>
<script>window.FSSE = { log() {} };</script>
<script src="panel.js"></script>
<script src="completed.js"></script>
<script>
  // Invented rows: a list from 4 January 2025 to 18 December 2026.
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const MON = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const temples = ["Salt Lake Temple", "Salt Lake Temple", "Provo City Center Temple", "Ogden Utah Temple", "Denver Colorado Temple", "London England Temple", "Sydney Australia Temple"];
  const places = ["A, Yorkshire, England, United Kingdom", "B, Lanark, Scotland, United Kingdom", "C, Cork, Ireland", "D, Victoria, Australia", "E, Ohio, United States", "F, Ontario, Canada", "G, Kent, England, United Kingdom"];
  const totals = [9, 31, 36, 48, 41, 38, 45, 29, 37, 44, 52, 47, 33, 44, 51, 66, 58, 53, 62, 41, 55, 60, 71, 37];
  const rows = [];
  let pid = 0;
  totals.forEach((total, j) => {
    const y = 2025 + Math.floor(j / 12), m = j % 12;
    for (let i = 0; i < total; i++) {
      const r = rnd();
      const type = r < 0.24 ? "baptism" : r < 0.48 ? "confirmation" : r < 0.66 ? "initiatory" : r < 0.83 ? "endowment" : r < 0.95 ? "sealingToParents" : "sealingToSpouse";
      const n = rnd() < 0.4 ? ++pid : Math.max(1, pid - Math.floor(rnd() * 4));
      const day = j === 0 ? 4 + Math.floor(rnd() * 26) : j === 23 ? 1 + Math.floor(rnd() * 18) : 1 + Math.floor(rnd() * 28);
      rows.push({ key: "r" + rows.length, type, dateText: day + " " + MON[m] + " " + y, date: "", temple: temples[Math.floor(rnd() * temples.length)], pid: "P" + n,
        sex: type === "sealingToSpouse" || n % 9 < 5 ? "male" : "female", q: { type: type === "sealingToSpouse" ? "marriage" : "birth", date: String(1700 + (n * 37) % 220), place: places[n % places.length] } });
    }
  });
  const S = FSSE.completed._state;
  S.clock = () => new Date(2026, 11, 18);
  Object.assign(S, { rows, responses: 4, counts: { ordinances: rows.length, persons: pid }, open: true, view: "charts", mode: "type", press: { at: 0, done: true, timedOut: false, ms: 900, responses0: 0 } });
  const panel = FSSE.completed.build();
  // The picture ends under "By gender": the three lists and the closing line are left out.
  const temples3 = panel.querySelector('[data-fsse-completed="temples"]');
  if (temples3) temples3.parentElement.remove();
  const notes = panel.querySelector('[data-fsse-completed="notes"]');
  if (notes) notes.remove();
  panel.style.margin = "0";
  document.getElementById("wrap").appendChild(panel);
</script></body></html>`;

if (!fs.existsSync(CHROME)) {
  console.error("Google Chrome was not found at " + CHROME + " (set CHROME=<path to chrome.exe>).");
  process.exit(1);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fsse-completed-picture-"));
// (panel.js first: since 1.0.53 the summaries' shared look lives there, and completed.js draws nothing without it)
for (const name of ["panel.js", "completed.js"]) fs.copyFileSync(path.join(HERE, "familysearch-search-enhancer", "src", name), path.join(tmp, name));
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
