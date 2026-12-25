// Audyt kroków trybu gotowania: każdy przepis × urządzenie × MUM5 (te same reguły co tests/kroki.py).
// Uruchom z katalogu repo: node tests/kroki.js   (wymaga Playwrighta dla Node: npm i -g playwright albo lokalnie)
// Kod wyjścia 1 = naruszenie reguł kolejności lub błąd JS na stronie.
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

const MIX = /wyrabiaj|zagnieć|zagniataj|ubij|utrzyj|zmiksuj|wymieszaj|^MUM5:/i;
const BAKE = /^(?!Uwaga)(?!.*(nagrzej|rozgrzej|włącz|przygotuj)).*(\bpiecz(?!eni)|\bsmaż|^na koniec|wstaw do piekarnika|gotuj partiami|odsmaż)/i;
const AFTER = /lukier|polew|krem|nadzieni|farsz|glazur|sos|syrop|posyp|lukrem|po upieczeniu|kajmak|bit[ąa] śmietan|do podania|podawaj/i;
const DEVN = { air: "Air fryer", opti: "OptiGrill", fry: "Frytkownica", gorenje: "Gorenje", haier: "Haier" };
const OVEN = ["gorenje", "haier"];

(async () => {
  let code = 1;
  await new Promise(r => srv.listen(0, r));
  const port = srv.address().port;
  try {
    const b = await launch();
    const pg = await b.newPage();
    const errs = [];
    pg.on("pageerror", e => errs.push(e.message));
    await pg.goto(`http://localhost:${port}/`);
    await pg.waitForTimeout(800);
    const V = await pg.evaluate(async () => {
      const res = [];
      for (const d of DEV_ORDER) for (const m of [false, true]) {
        setDev(d); useMum = m;
        for (const b of BAKES) {
          const s = document.getElementById("bake"); s.value = b.id; s.dispatchEvent(new Event("change"));
          await new Promise(r => setTimeout(r, 0));
          res.push({ d, m, id: b.id, fit: ["uni", "stove", "gorenje", "haier"].includes(d) ? "yes" : devFit(b, d).ok, view: cookView(cur), miss: m ? (() => { const sp = mumSpec(b, cur.steps); if (!sp || sp.tool === "hand") return 0; const v = cookView(cur).join(" "); return sp.steps.filter((h, n) => n && sp.at[n] && !v.includes("MUM5: " + txt(h).replace(/\s*Czasy odliczysz minutnikiem.*$/, "").replace(/\.$/, ""))).length; })() : 0 });
        }
      }
      // „Wypróbowane”: bez ocen, dobra ocena, uwagi
      const t0 = calib.pita; delete calib.pita; const pb = BAKES.find(x => x.id === "pita"), T = [triedOf(pb).k];
      calib.pita = { log: [{ d: "2026-12-01", v: "Kleiste", s: 2 }] }; T.push(triedOf(pb).k);
      calib.pita.log.push({ d: "2026-12-02", v: "Wyszło idealnie", s: 0 }); T.push(triedOf(pb).k);
      if (t0) calib.pita = t0; else delete calib.pita;
      if (T.join() !== "no,fix,ok") res.push({ d: "uni", id: "oznaczenie wypróbowane: " + T, fit: "yes", view: ["", ""], tried: 1 });
      // Oceny: temperatura i czas z Haiera nie ruszają innych piekarników
      { const c0 = calib.babka, k = Object.keys(FBI).find(x => FBI[x][1].temp || FBI[x][1].time); delete calib.babka; setDev("haier"); applyFeedback("babka", new Set([k]), 3);
        const h = calFor("babka"); setDev("gorenje"); const g = calFor("babka");
        if (!(h.temp || h.time) || g.temp || g.time) res.push({ d: "uni", id: "oceny Haiera zmieniają Gorenje", fit: "yes", view: [""], tried: 1 });
        if (c0) calib.babka = c0; else delete calib.babka; }
      // Haier: program „Chleb” (bez nagrzewania i temperatur w kroku), „Wielopoziomowo” −20°C, powrót do trybu „Konwencjonalny”
      { setDev("haier"); useMum = false;
        const view = async (id, v) => { prefs["hv_" + id] = v; const s = document.getElementById("bake"); s.value = id; s.dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 0)); const t = cookView(cur).join(" "), o = cur.steps.join(" "); delete prefs["hv_" + id]; return [t, o]; };
        const bad = m => res.push({ d: "uni", id: m, fit: "yes", view: [""], tried: 1 });
        for (const id of HAI_PROG) { const [t] = await view(id, "prog"); if (/włącz piekarnik|nagrzanego|Na koniec: [^.]*°C/i.test(t) || !/programie „Chleb”/.test(t) || !/100 ml wody/.test(t)) bad("program Chleb: " + id); }
        const T = x => [...x.matchAll(/(?:piecz|susz)\S*[^.]*?(\d{3})\s*°C/gi)].map(m => +m[1]);
        for (const id of HAI_MULTI) { const [, a] = await view(id, "konw"), [t, o] = await view(id, ""); const x = T(a), y = T(o); if (!x.length || x.length !== y.length || x.some((v, i) => v - 20 !== y[i]) || !/Wielopoziomowo/.test(t)) bad("Wielopoziomowo: " + id + " " + x + " → " + y); }
        for (const id of HAI_SOFT) { const [t] = await view(id, ""), [k] = await view(id, "konw"); if (!/Soft\+/.test(t) || /Soft\+/.test(k)) bad("Soft+: " + id); } }
      setDev("uni"); useMum = false;
      if (BAKES.some(b => b.ovenVer && !b.device)) res.push({ d: "uni", id: "ovenVer nie wrócił do air fryera", fit: "yes", view: [""], tried: 1 });
      return res;
    });
    await b.close();

    const F = {};
    const add = (k, v) => (F[k] = F[k] || []).push(v);
    const idx = (s, fn) => s.map((x, i) => (fn(x) ? i : -1)).filter(i => i >= 0);
    for (const v of V) {
      if (v.tried) { add("oznaczenia i wersje", v.id); continue; }
      if (OVEN.includes(v.d) && /_air$/.test(v.id) && v.view.some(x => /frytkownic|air fryer|kosz/i.test(x))) add("frytkownica w wersji do piekarnika", v.id);
      const s = v.view, d = v.d, key = `${v.id}/${d}${v.m ? "/MUM5" : ""}`;
      const bi = idx(s, x => BAKE.test(x) && !Object.values(DEVN).some(n => x.startsWith(n)));
      if (bi.length && s.some((x, i) => i > bi[0] && MIX.test(x) && !AFTER.test(x))) add("mieszanie po pieczeniu", key);
      const mi = idx(s, x => x.startsWith("MUM5"));
      if (mi.length && bi.length && Math.max(...mi) > bi[0]) add("MUM5 po pieczeniu", key);
      if (DEVN[d] && v.fit !== "no") {
        const ds = idx(s, x => x.startsWith(DEVN[d] + " – przygotuj"));
        if (!ds.length && !OVEN.includes(d)) add("brak kroku urządzenia", key);
        if (ds.length && bi.length && ds[0] > bi[0] && !s[bi[0]].startsWith("Gotuj")) add("urządzenie po pierwszym pieczeniu", key);
        if (!OVEN.includes(d) && s.some(x => /piekarnik/i.test(x) && !x.startsWith(DEVN[d]))) add("„piekarnik” w innym urządzeniu", key);
      }
      if (DEVN[d] && v.fit === "no" && !s[0].startsWith("Uwaga")) add("brak ostrzeżenia", key);
      if (new Set(s).size < s.length) add("duplikat kroku", key);
      if (s.some(x => /NaN|undefined|\b0 g\b|ok\. 0 /.test(x))) add("pusta wartość", key);
      if (v.m && s.some(x => /mikserem/.test(x))) add("mikser przy MUM5", key);
      // v2.46: logika kolejności
      if (s.some(x => /Już teraz\s*$/.test(x))) add("urwane zdanie", key);
      const on = s.findIndex(x => /(włącz|nagrzej) piekarnik/i.test(x)), ov = s.findIndex(x => /(pod)?piecz\S* w \d{3}°C/i.test(x));
      if (d === "uni" && ov >= 0 && (on < 0 || on > ov)) add("piekarnik włączony po pieczeniu", key);
      const foam = s.findIndex(x => /ubij[^.]*(białka|jajka)|(białka|jajka)[^.]*ubij/i.test(x));
      if (d === "uni" && ov >= 0 && foam >= 0 && on > foam) add("piana czeka na piekarnik", key);
      if (/pampuchy|bao/.test(v.id) && d === "uni" && on >= 0) add("piekarnik przy gotowaniu na parze", key);
      if (s.filter(x => /^Na koniec: .*(sodow|obgotuj)/.test(x)).length) add("kąpiel w kroku pieczenia", key);
      if (d === "air" && v.fit !== "no" && s.some(x => /(ok\.|ustaw) 1–2 min/.test(x))) add("air fryer: za krótko", key);
      if (d === "air" && v.fit !== "no" && s.some(x => /^(smaż|rozgrzej olej)/i.test(x))) add("smażenie w oleju w air fryerze", key);
      // Haier: najwyżej 240°C (instrukcja), bez opisów z Gorenje; Gorenje bez opisów Haiera
      if (d === "haier" && s.some(x => [...x.matchAll(/(?<![–\d])(\d{3})\s*°C/g)].some(m => +m[1] > 240))) add("Haier: ponad 240°C", key);
      if (d === "haier" && s.some(x => /Gorenje|Pokrętło|Duży grill|\$\{/i.test(x))) add("Haier: opis innego piekarnika", key);
      if (d === "gorenje" && s.some(x => /Haier|\$\{/.test(x))) add("Gorenje: opis innego piekarnika", key);
      if (v.miss) add("punkt karty MUM5 bez kroku", key);
    }
    console.log(`Kroki: ${V.length} kombinacji, błędy JS: ${errs.length}`);
    errs.slice(0, 5).forEach(e => console.log("   JS:", e));
    for (const [k, L] of Object.entries(F)) console.log(` - ${k}: ${L.length} np. ${L.slice(0, 3).join(", ")}`);
    code = Object.keys(F).length || errs.length ? 1 : 0;
  } catch (e) {
    console.error("Błąd testu:", e.message);
  } finally {
    srv.close();
    process.exit(code);
  }
})();
