// Pisownia kroków: node tests/pisownia.js  (kod 1 = nieznane słowo)
// Sprawdza słownikiem polskim (nspell + dictionary-pl@2) teksty kroków wszystkich przepisów w 3 urządzeniach.
// Słowo poprawne, a nieznane słownikowi (marka, nazwa potrawy)? Dopisz je do tests/slownik.txt (jedno w linii).
// Wymaga: npm i nspell dictionary-pl@2 playwright
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css" };

// Prosty serwer plików (bez Pythona); /api/* = 404, jak bez Workera
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p === "/") p = "/index.html";
  const f = path.join(ROOT, path.normalize(p));
  if (p.startsWith("/api/") || !f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("{}"); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});

const CHROME = ["/opt/pw-browsers/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
async function launch() {
  try { return await chromium.launch(); } catch (e) {
    const exe = CHROME.find(p => fs.existsSync(p) && fs.statSync(p).isFile());
    if (!exe) throw e;
    return chromium.launch({ executablePath: exe });
  }
}


const nspell = require("nspell"), DIC = path.dirname(require.resolve("dictionary-pl"));
const sp = nspell(fs.readFileSync(path.join(DIC, "index.aff")), fs.readFileSync(path.join(DIC, "index.dic")));
const OK = new Set(fs.readFileSync(path.join(__dirname, "slownik.txt"), "utf8").split(/\r?\n/).map(x => x.trim().toLowerCase()).filter(Boolean));
(async () => {
  let code = 1;
  await new Promise(r => srv.listen(0, r));
  const port = srv.address().port;
  try {
    const b = await launch();
    const pg = await b.newPage();
    await pg.goto(`http://localhost:${port}/`);
    await pg.waitForFunction(() => typeof cookView === "function" && typeof BAKES !== "undefined");
    const T = await pg.evaluate(async () => {
      const out = [];
      for (const [d, m] of [["uni", false], ["gorenje", true], ["haier", false], ["air", false]]) {
        setDev(d); useMum = m;
        for (const b of BAKES) {
          const s = document.getElementById("bake"); s.value = b.id; s.dispatchEvent(new Event("change"));
          await new Promise(r => setTimeout(r, 0));
          out.push([b.id, b.name + " " + cookView(cur).join(" ") + " " + (cur.lines || []).map(l => l.label).join(" ")]);
        }
      }
      return out;
    });
    await b.close();
    const bad = {};
    for (const [id, txt] of T) for (const w of txt.match(/[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]{3,}/g) || []) {
      if (OK.has(w.toLowerCase()) || sp.correct(w) || sp.correct(w.toLowerCase())) continue;
      (bad[w] = bad[w] || new Set()).add(id);
    }
    const L = Object.entries(bad);
    console.log(`Pisownia: ${T.length} tekstów, nieznanych słów ${L.length}`);
    L.slice(0, 60).forEach(([w, ids]) => console.log(` - ${w}  (${[...ids].slice(0, 3).join(", ")}) → popraw albo dopisz do tests/slownik.txt; podpowiedź: ${sp.suggest(w).slice(0, 3).join(", ")}`));
    if (process.argv.includes("--slownik")) { fs.appendFileSync(path.join(__dirname, "slownik.txt"), L.map(([w]) => w.toLowerCase()).join("\n") + "\n"); console.log("Dopisano do słownika."); }
    code = L.length && !process.argv.includes("--slownik") ? 1 : 0;
  } catch (e) { console.error(e); }
  srv.close(); process.exit(code);
})();
