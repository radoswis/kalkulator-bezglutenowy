/**
 * Worker kalkulatora: serwuje aplikację i małe API.
 *  GET  /api/state       – stan spiżarni (mąki, własne mąki, preferencje) + wspólne dla wszystkich oceny (calib)
 *    Nagłówek x-home-id = kod spiżarni (10 znaków) → osobna spiżarnia. Bez nagłówka → pierwsza spiżarnia (dom Radka, "state:v1").
 *  GET  /api/state/code  – kod pierwszej spiżarni (do podłączenia drugiego telefonu)
 *  PUT  /api/state       – zapis wspólnych danych (JSON, do 100 KB); nagłówki x-base-version i x-calib-version → 409 przy nowszej wersji
 *  GET  /api/state/backups, POST /api/state/restore {at} – kopie zapasowe (najwyżej 1 na godzinę, 60 dni)
 *  Opcjonalny sekret HOME_CODE → wymagany nagłówek x-home-code (stan i etykiety)
 *  GET  /api/off?q=…     – wyszukiwanie mąki w Open Food Facts (nazwa lub kod kreskowy)
 *  POST /api/report      – zgłoszenie błędu (krok przepisu lub błąd JS); GET – lista; DELETE ?id= | ?all=1 – usuń (KV "reports:v1", najwyżej 300)
 *  POST /api/label       – zdjęcie etykiety → Workers AI odczytuje skład i wartości odżywcze (brakujące szacuje)
 * Wszystko w darmowym limicie Cloudflare (KV: 1000 zapisów/dzień, zapisy w aplikacji są grupowane).
 */
const STATE_KEY = "state:v1";
const BACKUP_PREFIX = "state:bak:";
const BACKUP_TTL = 60 * 24 * 3600; // kopie zapasowe trzymane 60 dni
const MAX_BODY = 100_000;
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

// Kod domowy (opcjonalny): gdy ustawiony sekret HOME_CODE (npx wrangler secret put HOME_CODE),
// zapis i odczyt danych domu oraz odczyt etykiet wymagają nagłówka x-home-code. Bez sekretu – jak dotąd, bez kodu.
const codeOk = (req, env) => !env.HOME_CODE || req.headers.get("x-home-code") === env.HOME_CODE;
const needCode = () => json({ error: "Podaj kod domowy, żeby korzystać ze wspólnych danych.", needCode: true }, 401);

// Ten sam warunek co GFSync.validState w sync.js
const validState = s => !!s && typeof s === "object" && !Array.isArray(s) && Array.isArray(s.pantry) && s.pantry.every(x => typeof x === "string")
  && (s.custom === undefined || Array.isArray(s.custom)) && (s.calib === undefined || (typeof s.calib === "object" && !Array.isArray(s.calib)))
  && (s.prefs === undefined || (typeof s.prefs === "object" && !Array.isArray(s.prefs)));

/** Kopia poprzedniego stanu: najwyżej jedna na godzinę (oszczędza darmowy limit 1000 zapisów KV na dzień). */
async function backup(env, home, state) {
  const key = home.bak + new Date().toISOString().slice(0, 13); // np. state:bak:2026-11-20T14
  if (await env.DATA.get(key)) return;
  const { ownAt, calibAt, calib, ...rest } = state;
  await env.DATA.put(key, JSON.stringify(home.main ? { ...rest, calib } : rest), { expirationTtl: BACKUP_TTL });
}

// ===== Osobne spiżarnie (v2.53) =====
// Klucze KV: pierwsza spiżarnia "state:v1" + kopie "state:bak:<godz>"; pozostałe "home:<kod>" + kopie "homebak:<kod>:<godz>".
// "home:main" = kod pierwszej spiżarni (losowany, gdy ktoś z domu o niego poprosi). Oceny są wspólne dla wszystkich: "calib:v1".
const CALIB_KEY = "calib:v1", MAIN_CODE_KEY = "home:main";
const HOME_ID_RE = /^[A-HJKMNP-Z2-9]{10}$/, ID_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // bez mylących znaków: I L O 0 1
const newHomeId = () => { let s = ""; while (s.length < 10) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && s.length < 10) s += ID_CHARS[b % 31]; return s; };
const MAIN_HOME = { main: true, key: STATE_KEY, bak: BACKUP_PREFIX };
/** @returns spiżarnia z nagłówka albo null, gdy kod ma zły format */
async function homeOf(req, env) {
  const id = req.headers.get("x-home-id");
  if (!id) return MAIN_HOME;
  if (!HOME_ID_RE.test(id)) return null;
  return id === await env.DATA.get(MAIN_CODE_KEY) ? MAIN_HOME : { main: false, key: "home:" + id, bak: "homebak:" + id + ":" };
}
/** Spiżarnia + wspólne oceny. ownAt / calibAt = wersje obu części, updatedAt = nowsza z nich (dla starszych wersji aplikacji). */
async function readState(env, home) {
  const [ownText, calibText] = await Promise.all([env.DATA.get(home.key), env.DATA.get(CALIB_KEY)]);
  const own = ownText ? JSON.parse(ownText) : null;
  let cal = calibText ? JSON.parse(calibText) : null;
  const calSaved = !!cal;
  if (!cal) { // przed pierwszym zapisem ocen osobno: oceny są jeszcze w pierwszej spiżarni
    const m = home.main ? own : JSON.parse((await env.DATA.get(STATE_KEY)) || "null");
    cal = { calib: (m && m.calib) || {}, updatedAt: (m && m.updatedAt) || "" };
  }
  const ownAt = (own && own.updatedAt) || "", calibAt = cal.updatedAt || "";
  return { own, calSaved, state: { ...(own || {}), calib: cal.calib, ownAt, calibAt, updatedAt: ownAt > calibAt ? ownAt : calibAt } };
}
const later = (now, prev) => prev && now <= prev ? new Date(Date.parse(prev) + 1).toISOString() : now;

async function handleState(req, env, url) {
  if (!codeOk(req, env)) return needCode();
  const sub = url.pathname.slice("/api/state".length);
  const home = await homeOf(req, env);
  if (!home) return json({ error: "Nieprawidłowy kod spiżarni." }, 400);
  if (sub === "/code" && req.method === "GET") {
    if (req.headers.get("x-home-id")) return json({ code: req.headers.get("x-home-id") });
    let code = await env.DATA.get(MAIN_CODE_KEY);
    if (!code) { code = newHomeId(); await env.DATA.put(MAIN_CODE_KEY, code); }
    return json({ code });
  }
  if (sub === "/backups" && req.method === "GET") {
    const list = await env.DATA.list({ prefix: home.bak });
    return json({ backups: list.keys.map(k => k.name.slice(home.bak.length)).sort().reverse() });
  }
  if (sub === "/restore" && req.method === "POST") {
    let at;
    try { at = (await req.json()).at; } catch { return json({ error: "Nieprawidłowe dane." }, 400); }
    const text = typeof at === "string" ? await env.DATA.get(home.bak + at) : null;
    if (!text) return json({ error: "Nie ma takiej kopii zapasowej." }, 404);
    const data = JSON.parse(text), cur = await readState(env, home);
    if (cur.own) await backup(env, home, cur.state);
    data.updatedAt = later(new Date().toISOString(), cur.state.updatedAt);
    data.restoredFrom = at;
    // Oceny wracają z kopii tylko w pierwszej spiżarni; pozostali przywracają same mąki i preferencje.
    if (home.main && data.calib) await env.DATA.put(CALIB_KEY, JSON.stringify({ calib: data.calib, updatedAt: data.updatedAt }));
    else delete data.calib;
    await env.DATA.put(home.key, JSON.stringify(data));
    const calib = data.calib || cur.state.calib, calibAt = data.calib ? data.updatedAt : cur.state.calibAt;
    return json({ ok: true, state: { ...data, calib, ownAt: data.updatedAt, calibAt } });
  }
  if (sub) return json({ error: "Nie ma takiego adresu." }, 404);
  if (req.method === "GET") return json((await readState(env, home)).state);
  if (req.method === "PUT") {
    const body = await req.text();
    if (body.length > MAX_BODY) return json({ error: "Za dużo danych do zapisania (limit 100 KB)." }, 413);
    let data;
    try { data = JSON.parse(body); } catch { return json({ error: "Nieprawidłowe dane (to nie jest JSON)." }, 400); }
    if (!validState(data)) return json({ error: "Nieprawidłowy format danych." }, 400);
    const { own, calSaved, state } = await readState(env, home);
    // Kontrola wersji: telefon podaje, na której wersji pracował. Jeśli na serwerze jest NOWSZA – zwracamy ją do scalenia.
    // (Starsza wersja z odczytu oznacza tylko opóźnienie KV, wtedy zapisujemy.) Aplikacja sprzed v2.53 wysyła samą x-base-version.
    const base = req.headers.get("x-base-version"), calBase = req.headers.get("x-calib-version") ?? base;
    if (base !== null && (state.ownAt > base || state.calibAt > calBase)) return json({ conflict: true, state }, 409);
    const at = later(new Date().toISOString(), state.updatedAt);
    let calibAt = state.calibAt;
    const calib = data.calib || state.calib;
    if (own) await backup(env, home, state);
    const changed = JSON.stringify(calib) !== JSON.stringify(state.calib);
    if (changed || !calSaved) { // pierwszy zapis po v2.53 zakłada osobny klucz ocen
      if (changed && !home.main) { const m = await readState(env, MAIN_HOME); if (m.own) await backup(env, MAIN_HOME, m.state); } // ocena od znajomych: najpierw kopia ocen
      calibAt = at;
      await env.DATA.put(CALIB_KEY, JSON.stringify({ calib, updatedAt: at }));
    }
    const rec = { pantry: data.pantry, custom: data.custom || [], prefs: data.prefs || {}, updatedAt: at };
    if (home.main) rec.calib = calib; // odpis ocen – dla kopii zapasowych
    await env.DATA.put(home.key, JSON.stringify(rec));
    return json({ ok: true, updatedAt: at, ownAt: at, calibAt });
  }
  return json({ error: "Metoda niedozwolona." }, 405);
}

// Słowa, po których rozpoznajemy mąkę, skrobię lub mieszankę mąk (nazwa lub kategoria)
const FLOUR_RE = /m[aą]k|mieszank|skrobi|mix|flour|farin|mehl|starch|amido|tapiok|psyllium|babk|otr[eę]b|kasza manna/i;
const NOT_FLOUR_RE = /chleb (krojony|tostowy)|bu[lł]k|pain |bread slice|ciastk|herbatnik|makaron|pieczywo|wafl/i;

const UA = { "User-Agent": "KalkulatorBezglutenowy/2.2 (prywatna aplikacja domowa)" };

// Nowa wyszukiwarka OFF (Search-a-licious) – szybsza i rzadziej przeciążona
async function salSearch(q, filter, fields) {
  const url = "https://search.openfoodfacts.org/search?" + new URLSearchParams({ q: filter ? `${q} ${filter}` : q, page_size: "24", langs: "pl", fields });
  const r = await fetch(url, { headers: UA, cf: { cacheTtl: 3600 } });
  if (!r.ok) throw new Error(`kod ${r.status}`);
  return (await r.json()).hits || [];
}
// Stara wyszukiwarka OFF – zapasowa
async function cgiSearch(params) {
  const r = await fetch("https://world.openfoodfacts.org/cgi/search.pl?" + new URLSearchParams(params), { headers: UA, cf: { cacheTtl: 3600 } });
  if (!r.ok) throw new Error(`kod ${r.status}`);
  return (await r.json()).products || [];
}

// Zgłoszenia błędów z aplikacji (przycisk „Zgłoś błąd w tym kroku” i automatyczne błędy JS)
const REPORTS_KEY = "reports:v1", REPORTS_MAX = 300;
async function handleReport(req, env, url) {
  const list = JSON.parse((await env.DATA.get(REPORTS_KEY)) || "[]");
  if (req.method === "GET") return json(list);
  if (req.method === "DELETE") {
    const id = url.searchParams.get("id");
    const left = url.searchParams.get("all") ? [] : list.filter(r => r.id !== id);
    await env.DATA.put(REPORTS_KEY, JSON.stringify(left));
    return json({ ok: true, left: left.length });
  }
  if (req.method !== "POST") return json({ error: "Metoda niedozwolona" }, 405);
  const body = await req.text();
  if (body.length > 8000) return json({ error: "Za długie zgłoszenie" }, 413);
  let r; try { r = JSON.parse(body); } catch (e) { return json({ error: "Zły format" }, 400); }
  const cut = (v, n) => String(v ?? "").slice(0, n);
  const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), kind: cut(r.kind, 10) || "krok",
    bake: cut(r.bake, 60), title: cut(r.title, 120), step: Number(r.step) || 0, text: cut(r.text, 1500), note: cut(r.note, 1000), dev: cut(r.dev, 30), ver: cut(r.ver, 20), err: cut(r.err, 1500) };
  // ten sam błąd JS tylko raz (oszczędza zapisy KV)
  if (item.kind === "js" && list.some(x => x.kind === "js" && x.err === item.err && x.ver === item.ver)) return json({ ok: true, dup: true });
  list.unshift(item);
  await env.DATA.put(REPORTS_KEY, JSON.stringify(list.slice(0, REPORTS_MAX)));
  return json({ ok: true, id: item.id });
}

async function handleOff(url) {
  const q = (url.searchParams.get("q") || "").trim();
  if (!q) return json({ error: "Podaj nazwę lub kod kreskowy." }, 400);
  const fields = "code,product_name,product_name_pl,brands,nutriments,ingredients_text_pl,ingredients_text,countries_tags,categories_tags";
  const isCode = /^\d{8,14}$/.test(q);
  let products = [];
  if (isCode) {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${q}.json?fields=${fields}`, { headers: { "User-Agent": "KalkulatorBezglutenowy/2.1" } });
    const d = r.ok ? await r.json() : {};
    products = d.product ? [d.product] : [];
  } else {
    // Kolejne próby: Polska + mąki, Polska, świat (stara wyszukiwarka). Błąd jednej próby nie przerywa wyszukiwania.
    const base = { search_terms: q, json: "1", page_size: "24", fields, sort_by: "unique_scans_n" };
    const tries = [
      () => salSearch(q, 'countries_tags:"en:poland" categories_tags:"en:flours"', fields),
      () => salSearch(q, 'countries_tags:"en:poland"', fields),
      () => cgiSearch({ ...base, tagtype_0: "countries", tag_contains_0: "contains", tag_0: "poland" }),
      () => cgiSearch({ ...base, tagtype_0: "categories", tag_contains_0: "contains", tag_0: "flours" })
    ];
    const seen = new Set(), errors = [];
    for (const run of tries) {
      let found = [];
      try { found = await run(); } catch (e) { errors.push(e.message); continue; }
      for (const p of found) {
        const name = p.product_name_pl || p.product_name || "";
        const cats = [].concat(p.categories_tags || []).join(" ");
        if (!name || seen.has(p.code)) continue;
        if (!(FLOUR_RE.test(name) || /flour|starch/.test(cats)) || NOT_FLOUR_RE.test(name)) continue;
        seen.add(p.code); products.push(p);
      }
      if (products.length >= 8) break;
    }
    if (!products.length && errors.length === tries.length)
      return json({ error: "Baza Open Food Facts jest chwilowo przeciążona. Spróbuj za kilka minut albo wpisz dane z etykiety." }, 502);
  }
  const list = products.slice(0, 8).map(p => ({
    code: p.code,
    name: p.product_name_pl || p.product_name || "",
    brands: p.brands || "",
    poland: [].concat(p.countries_tags || []).includes("en:poland"),
    protein: p.nutriments?.proteins_100g ?? null,
    fiber: p.nutriments?.fiber_100g ?? null,
    carbs: p.nutriments?.carbohydrates_100g ?? null,
    fat: p.nutriments?.fat_100g ?? null,
    composition: p.ingredients_text_pl || p.ingredients_text || ""
  })).filter(p => p.name)
    .sort((a, b) => Number(b.poland) - Number(a.poland));
  return json({ results: list });
}

// Odczyt etykiety przez Workers AI (darmowy limit dzienny). Modele z licencją Apache 2.0 (Llama 3.2 Vision ma ograniczenia w UE).
const LABEL_MODELS = ["@cf/mistralai/mistral-small-3.1-24b-instruct", "@cf/google/gemma-3-12b-it"];
const LABEL_PROMPT = `Na zdjęciu jest etykieta mąki, skrobi albo bezglutenowej mieszanki mąk (zwykle po polsku).
Zwróć WYŁĄCZNIE obiekt JSON, bez komentarzy:
{"name": nazwa produktu po polsku, "brands": marka lub null,
 "type": "pelna" (mąka z białkiem/błonnikiem) | "skrobia" (czysta skrobia, np. ziemniaczana, kukurydziana, tapioka) | "mix" (mieszanka z zagęstnikiem: HPMC/E464, guma ksantanowa/E415, guma guar/E412, psyllium, błonnik bambusowy),
 "protein": g/100 g, "fiber": g/100 g, "carbs": g/100 g, "fat": g/100 g,
 "composition": skład dosłownie z etykiety albo null,
 "wheatStarch": true jeśli w składzie jest skrobia pszenna,
 "glutenFree": true jeśli widać oznaczenie bez glutenu / przekreślony kłos, false jeśli wyraźnie go brak, null jeśli nie wiadomo,
 "estimated": lista pól, których NIE było na zdjęciu i które oszacowałeś}
Liczby przepisuj z tabeli wartości odżywczych (na 100 g). Jeśli wartości nie widać, oszacuj typową wartość dla tego rodzaju mąki i dopisz nazwę pola do "estimated". Liczby jako liczby (kropka dziesiętna).`;

function pickJson(out) {
  if (out && typeof out === "object" && !Array.isArray(out) && ("protein" in out || "name" in out)) return out;
  const t = typeof out === "string" ? out : JSON.stringify(out ?? "");
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}
const num = v => { if (v == null || v === "") return null; const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 10) / 10 : null; };

async function handleLabel(req, env) {
  if (req.method !== "POST") return json({ error: "Metoda niedozwolona." }, 405);
  if (!env.AI) return json({ error: "Odczyt etykiet nie jest jeszcze włączony na serwerze (brak Workers AI)." }, 503);
  const body = await req.text();
  if (body.length > 2_500_000) return json({ error: "Zdjęcie jest za duże." }, 413);
  let image;
  try { image = JSON.parse(body).image; } catch { return json({ error: "Nieprawidłowe dane." }, 400); }
  if (typeof image !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(image)) return json({ error: "Brak zdjęcia." }, 400);
  const messages = [{ role: "user", content: [{ type: "text", text: LABEL_PROMPT }, { type: "image_url", image_url: { url: image } }] }];
  let data = null; const errors = [];
  for (const model of LABEL_MODELS) {
    try {
      const out = await env.AI.run(model, { messages, max_tokens: 900, temperature: 0.1 });
      data = pickJson(out && out.response !== undefined ? out.response : out);
      if (data) break;
      errors.push(model + ": brak JSON");
    } catch (e) { errors.push(model + ": " + (e && e.message ? e.message : e)); }
  }
  if (!data) return json({ error: "AI nie odczytała etykiety. Zrób wyraźniejsze zdjęcie składu i tabelki wartości odżywczych.", detail: errors.join(" | ") }, 502);
  const type = ["pelna", "skrobia", "mix"].includes(data.type) ? data.type : "pelna";
  return json({
    name: typeof data.name === "string" ? data.name.slice(0, 120) : "",
    brands: typeof data.brands === "string" ? data.brands.slice(0, 80) : "",
    type,
    protein: num(data.protein), fiber: num(data.fiber), carbs: num(data.carbs), fat: num(data.fat),
    composition: typeof data.composition === "string" ? data.composition.slice(0, 1500) : "",
    wheatStarch: data.wheatStarch === true || /skrobi[aę] pszenn/i.test(String(data.composition || "")),
    glutenFree: typeof data.glutenFree === "boolean" ? data.glutenFree : null,
    estimated: Array.isArray(data.estimated) ? data.estimated.filter(x => typeof x === "string").slice(0, 8) : []
  });
}

// ===== Minutniki przy zamkniętej aplikacji: Web Push (VAPID, bez treści) =====
// Telefon zapisuje swoje minutniki (PUT /api/timers). Cron co minutę bierze te, które kończą się w tej minucie,
// czeka do sekundy końca i wysyła push; service worker telefonu pokazuje powiadomienie z opisem.
// Konfiguracja: vars.VAPID_PUBLIC (wrangler.jsonc) + sekret VAPID_PRIVATE_JWK. Bez sekretu funkcja jest wyłączona.
// KV: "push:index" = lista urządzeń (zmienia się rzadko), "push:dev:<id>" = {endpoint, timers:[{id,end}]}.
// Cron czyta tylko te klucze (bez list), więc mieści się w darmowych limitach.
const PUSH_INDEX = "push:index", PUSH_DEV = "push:dev:";
const MAX_TIMERS = 20, MISSED_MS = 10 * 60_000;
const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const devId = async endpoint => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint)))].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
const pushReady = env => !!(env.VAPID_PUBLIC && env.VAPID_PRIVATE_JWK);

async function handleTimers(req, env, url) {
  if (!codeOk(req, env)) return needCode();
  if (url.pathname === "/api/timers/key") return pushReady(env) ? json({ key: env.VAPID_PUBLIC }) : json({ error: "Powiadomienia nie są włączone na serwerze." }, 503);
  if (url.pathname !== "/api/timers") return json({ error: "Nie ma takiego adresu." }, 404);
  if (req.method !== "PUT") return json({ error: "Metoda niedozwolona." }, 405);
  if (!pushReady(env)) return json({ error: "Powiadomienia nie są włączone na serwerze." }, 503);
  let body;
  try { body = JSON.parse(await req.text()); } catch { return json({ error: "Nieprawidłowe dane." }, 400); }
  const endpoint = body && body.sub && body.sub.endpoint;
  if (typeof endpoint !== "string" || !/^https:\/\//.test(endpoint) || endpoint.length > 1000) return json({ error: "Brak subskrypcji powiadomień." }, 400);
  const now = Date.now();
  const timers = (Array.isArray(body.timers) ? body.timers : []).slice(0, MAX_TIMERS)
    .filter(t => t && typeof t.id === "string" && t.id.length <= 40 && Number.isFinite(t.end) && t.end > now && t.end < now + 2 * 864e5)
    .map(t => ({ id: t.id, end: Math.round(t.end) }));
  const id = await devId(endpoint), key = PUSH_DEV + id;
  if (timers.length) {
    await env.DATA.put(key, JSON.stringify({ endpoint, timers }), { expirationTtl: 3 * 86400 });
    const idx = JSON.parse((await env.DATA.get(PUSH_INDEX)) || "[]");
    if (!idx.includes(id)) await env.DATA.put(PUSH_INDEX, JSON.stringify(idx.concat(id).slice(-50)));
  } else if (await env.DATA.get(key)) await env.DATA.delete(key);
  return json({ ok: true, scheduled: timers.length });
}

let vapidKey = null;
async function vapidJwt(env, aud) {
  vapidKey = vapidKey || await crypto.subtle.importKey("jwk", JSON.parse(env.VAPID_PRIVATE_JWK), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const enc = o => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const data = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "https://github.com/radoswis/kalkulator-bezglutenowy" });
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, vapidKey, new TextEncoder().encode(data));
  return data + "." + b64u(sig);
}
/** Pusty push (bez treści) – wystarczy, żeby obudzić service worker telefonu. @returns {Promise<number>} kod HTTP */
async function sendPush(env, endpoint) {
  const jwt = await vapidJwt(env, new URL(endpoint).origin);
  const r = await fetch(endpoint, { method: "POST", headers: { Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC}`, TTL: "600", Urgency: "high", "Content-Length": "0" } });
  return r.status;
}

/** Cron co minutę. Okno tej minuty: [T, T+60 s); spóźnione (z poprzednich okien, do 10 min) – od razu. */
async function runPush(env, T) {
  if (!pushReady(env)) return;
  const idx = JSON.parse((await env.DATA.get(PUSH_INDEX)) || "[]");
  if (!idx.length) return;
  const inWindow = t => t.end < T + 60_000 && (t.end >= T || (t.end < T - 60_000 && t.end > T - MISSED_MS));
  const live = [];
  const jobs = idx.map(async id => {
    const raw = await env.DATA.get(PUSH_DEV + id);
    if (!raw) return;
    live.push(id);
    const dev = JSON.parse(raw);
    const due = dev.timers.filter(inWindow).sort((a, b) => a.end - b.end);
    if (!due.length) return;
    for (const t of due) {
      const wait = t.end - Date.now();
      if (wait > 0) await sleep(wait);
      // telefon mógł w międzyczasie anulować minutnik
      const cur = JSON.parse((await env.DATA.get(PUSH_DEV + id)) || "null");
      if (!cur || !cur.timers.some(x => x.id === t.id && x.end === t.end)) continue;
      const status = await sendPush(env, dev.endpoint).catch(() => 0);
      if (status === 404 || status === 410) { await env.DATA.delete(PUSH_DEV + id); live.splice(live.indexOf(id), 1); return; } // subskrypcja wygasła
      const left = cur.timers.filter(x => !(x.id === t.id && x.end === t.end));
      if (left.length) await env.DATA.put(PUSH_DEV + id, JSON.stringify({ ...cur, timers: left }), { expirationTtl: 3 * 86400 });
      else await env.DATA.delete(PUSH_DEV + id);
    }
  });
  await Promise.all(jobs);
  if (live.length === idx.length) return;
  // przed usunięciem z listy sprawdź jeszcze raz – telefon mógł właśnie ustawić nowy minutnik
  const dead = [];
  for (const id of idx) if (!live.includes(id) && !(await env.DATA.get(PUSH_DEV + id))) dead.push(id);
  const now = JSON.parse((await env.DATA.get(PUSH_INDEX)) || "[]");
  if (dead.length) await env.DATA.put(PUSH_INDEX, JSON.stringify(now.filter(i => !dead.includes(i))));
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runPush(env, event.scheduledTime));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/api/state" || url.pathname.startsWith("/api/state/")) return await handleState(req, env, url);
      if (url.pathname === "/api/timers" || url.pathname.startsWith("/api/timers/")) return await handleTimers(req, env, url);
      if (url.pathname === "/api/off") return await handleOff(url);
      if (url.pathname === "/api/report") return codeOk(req, env) ? await handleReport(req, env, url) : needCode();
      if (url.pathname === "/api/label") return codeOk(req, env) ? await handleLabel(req, env) : needCode();
      if (url.pathname.startsWith("/api/")) return json({ error: "Nie ma takiego adresu." }, 404);
    } catch (e) {
      return json({ error: "Błąd serwera: " + (e && e.message ? e.message : String(e)) }, 500);
    }
    return env.ASSETS.fetch(req);
  }
};
