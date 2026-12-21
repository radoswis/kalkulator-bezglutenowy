/* „Przygotuj wcześniej”: rzeczy, których nie ma na liście składników (farsz, posypka, forma, papier), i dłuższe czekanie.
   PREP – farsze i dodatki przepisu; ilości w ⟦…⟧ przeliczane jak w krokach (scaleMarks) i ZGODNE z krokami (pilnuje tests/logika.js).
   Reszta (papier, forma, jajko do smarowania, olej…) wykrywana z treści kroków, więc pasuje też do wybranego urządzenia. */
(function (global) {
  "use strict";
  const KRUSZONKA = "kruszonka (jeśli lubisz): ⟦30⟧ g masła, ⟦30⟧ g cukru, ⟦45⟧ g mąki";
  const PREP = {
    pizza_neapol: ["sos pomidorowy, odsączona mozzarella, oliwa"], pinsa: ["oliwa, sos, mozzarella i ulubione dodatki"],
    focaccia: ["oliwa, gruba sól i rozmaryn na wierzch"], pizza_blacha: ["sos, ser i dodatki na pizzę"], pizza_patelnia: ["sos, ser i dodatki na pizzę"],
    pizzerinki: ["sos pomidorowy, starty ser, szynka lub salami, oregano"],
    zapiekanki: ["pieczarki, cebula, starty ser i masło na zapiekanki (ilości w krokach po upieczeniu)", "ketchup i szczypiorek"],
    english_muffin: ["kaszka lub mąka kukurydziana do obtoczenia"], bajgle: ["1 łyżka cukru do gotowania, sezam lub mak"],
    precle: ["60 g sody oczyszczonej do kąpieli i gruboziarnista sól"],
    calzone: ["farsz: np. sos, mozzarella, szynka, pieczarki"], paszteciki: ["farsz (np. mięso albo kapusta z grzybami), wystudzony"], pierogi_drozdzowe: ["farsz (np. kapusta z grzybami albo mięso), wystudzony"],
    cynamonki: ["nadzienie: ⟦50⟧ g bardzo miękkiego masła, ⟦80⟧ g brązowego cukru, ⟦4|łyżeczka|łyżeczki|łyżeczek⟧ cynamonu"],
    brioche: ["mleko lub białko do posmarowania, sezam"],
    placek_kruszonka: ["kruszonka: ⟦60⟧ g zimnego masła, ⟦60⟧ g cukru, ⟦90⟧ g mąki", "owoce, jeśli chcesz"],
    chleb_ziarnisty: ["⟦100⟧ g ziaren (słonecznik, dynia, siemię) i trochę do posypania"], chleb_proteinowy: ["⟦80⟧ g ziaren i trochę do posypania"],
    chleb_owsiany: ["płatki owsiane bezglutenowe do posypania"], bulki_ziarniste: ["ziarna do obtoczenia (słonecznik, sezam, siemię, dynia)"],
    cebularze: ["farsz: ⟦2|duża cebula|duże cebule|dużych cebul⟧, ⟦1|łyżka|łyżki|łyżek⟧ oleju, ⟦1|łyżeczka|łyżeczki|łyżeczek⟧ maku"],
    pide: ["mleko lub jajko do posmarowania, sezam lub czarnuszka"],
    bulki_czosnkowe: ["masło czosnkowe: ⟦50⟧ g miękkiego masła, ⟦3|ząbek|ząbki|ząbków⟧ czosnku, natka pietruszki"],
    szneki: ["roztopione masło, cukier i cynamon do środka", "lukier: ⟦150⟧ g cukru pudru"],
    drozdzowki_budyn: ["budyń: mleko, skrobia ziemniaczana, żółtko, cukier, wanilia (ilości w pierwszym kroku)", KRUSZONKA],
    jagodzianki: ["jagody, trochę cukru i skrobi ziemniaczanej", KRUSZONKA],
    strucla_makowa: ["ok. ⟦500⟧ g gotowej masy makowej bez glutenu"], rogaliki_drozdzowe: ["gęsty dżem lub powidła"],
    rogale_marcinskie: ["⟦250⟧ g masy z białym makiem bez glutenu, ⟦2|łyżka|łyżki|łyżek⟧ pokruszonych biszkoptów, bakalie", "lukier i posiekane orzechy"],
    pampuchy: ["sos, jagody albo masło z cukrem do podania"], bao: ["nadzienie: np. boczek lub kurczak, ogórek, kolendra"],
    panzerotti: ["farsz: gęsta passata i odsączona mozzarella"], bomboloni: ["krem budyniowy, czekoladowy lub dżem; cukier do obtoczenia"], paczki: ["konfitura do nadziania, cukier puder lub lukier"],
    paczki_air: ["roztopione masło, cukier, konfitura lub budyń"], paska: ["⟦100⟧ g rodzynek i skórki pomarańczowej, ⟦1|cytryna|cytryny|cytryn⟧", "lukier i posypka"],
    langosz: ["czosnek, śmietana i starty ser na wierzch"], drozdzowki: ["ser, owoce lub dżem na wierzch, jeśli chcesz"],
    pierogi: ["gotowy, wystudzony farsz"], leniwe: ["masło, cukier lub bułka tarta bezglutenowa do podania"],
    uszka: ["farsz: ⟦30⟧ g suszonych grzybów (moczą się godzinę), ⟦1|cebula|cebule|cebul⟧, olej, ew. ⟦100⟧ g kapusty kiszonej"],
    ravioli: ["farsz: ⟦250⟧ g ricotty, ⟦150⟧ g szpinaku, ⟦40⟧ g parmezanu, gałka muszkatołowa"],
    gyoza: ["farsz: ⟦300⟧ g mielonej wieprzowiny, ⟦150⟧ g kapusty pekińskiej, ⟦2|dymka|dymki|dymek⟧, czosnek, imbir, sos sojowy bezglutenowy"],
    gozleme: ["farsz: ⟦200⟧ g szpinaku, ⟦200⟧ g fety, cebulka"], placki_dymka: ["ok. ⟦4|dymka|dymki|dymek⟧"], lasagne: ["sos boloński, beszamel i starty ser"],
    pyzy: ["mięsny farsz, jeśli robisz z mięsem"], knedle: ["śliwki (jedna na knedel), cukier, masło i bułka tarta bezglutenowa"],
    biscoff: ["wykałaczka i linijka do nakłuwania i wycinania"], lava_cake: ["masło i kakao do kokilek"],
    tarta: ["sucha fasola lub ryż do obciążenia", "nadzienie"],
    szarlotka: ["prażone, odsączone jabłka (ok. ⟦1,5–2,0⟧ kg) z cynamonem – zrób je wcześniej"],
    quiche: ["nadzienie: ⟦3|jajko|jajka|jajek⟧, ⟦250⟧ ml śmietanki 30%, ⟦150⟧ g boczku lub szpinaku, ⟦100⟧ g startego sera", "sucha fasola lub ryż do obciążenia"],
    crostata: ["⟦350⟧ g gęstego dżemu, skórka z cytryny"], mazurek: ["masa kajmakowa, krem lub dżem i bakalie"], tartaletki: ["krem i owoce albo farsz wytrawny"],
    rogaliki_serowe: ["dżem do środka"], crumble: ["ok. ⟦1000⟧ g owoców, ⟦2|łyżka|łyżki|łyżek⟧ cukru, ⟦1|łyżka|łyżki|łyżek⟧ skrobi"],
    clafoutis: ["⟦400–500⟧ g wiśni lub czereśni"], ciasto_jogurtowe: ["śliwki lub inne owoce, umyte i osuszone"], marchewkowe: ["krem: serek kremowy, masło i cukier puder"],
    rolada: ["dżem lub krem do przełożenia"], pavlova: ["bardzo zimna śmietanka 30–36%, cukier puder i owoce (ilości w ostatnim kroku)"],
    cantucci: ["⟦150⟧ g całych migdałów, skórka z cytryny lub pomarańczy"], lamance: ["⟦200⟧ g maku, ⟦3|łyżka|łyżki|łyżek⟧ miodu, bakalie, ⟦150⟧ ml mleka"],
    racuchy: ["⟦2–3|jabłko|jabłka|jabłek⟧"], jablka_w_ciescie: ["⟦4|jabłko|jabłka|jabłek⟧, cynamon"], tempura: ["ok. ⟦800⟧ g kurczaka, skrobia do obtoczenia, miska z lodem"],
    panierka: ["kotlety, ok. ⟦200⟧ g bezglutenowej bułki tartej"], krazki_cebulowe: ["⟦2–3|duża cebula|duże cebule|dużych cebul⟧ (albo ⟦500⟧ g kalmarów)"], pieczarki_w_ciescie: ["ok. 24 małe pieczarki"],
    muffinki_wytrawne: ["ok. ⟦200⟧ g dodatków: szynka, papryka, kukurydza"], muffinki: ["owoce lub czekolada, jeśli chcesz"], roze_karnawalowe: ["białko do sklejenia, konfitura różana"],
    paluchy_francuskie: ["papryka i kminek do posypania"], paluszki_serowe: ["sezam lub kminek do posypania"], krakersy: ["zioła lub sezam, gruboziarnista sól"], taralli: ["koper włoski lub pieprz"],
    piadina: ["szynka, rukola i miękki ser"], arepy: ["nadzienie: ser, awokado, fasola lub mięso"], donuty_air: ["polewa czekoladowa lub lukier, posypka"],
    nuggetsy_ziemniaczane: ["2 łyżki skrobi ziemniaczanej do obtoczenia, czosnek w proszku"], gofry_kukurydziane: ["szczypiorek i 2 łyżki kukurydzy"]
  };
  const has = (re, t) => re.test(t);
  /** @param {{id:string, unit?:string, lines:any[], view:string[], k?:number, dev?:string}} c  @returns {[string,string[]][]} grupy [tytuł, pozycje] */
  function prepList(c) {
    const S = global.GFEngine.scaleMarks, t = c.view.join(" "), own = (PREP[c.id] || []).map(x => S(x, c.k || 1)), o = own.join(" "), keys = new Set(c.lines.map(l => l.key));
    const extra = [...own], tools = [], cold = [], time = [];
    if (has(/(roztrzepanym|[Pp]osmaruj( \S+)?) jajkiem/, t) && !/jajko do posm/.test(o)) extra.push("1 jajko do posmarowania");
    if (has(/(oprósz\S*|posyp\S*|podsyp\S*)[^.]*mąką ryżową/i, t)) extra.push("mąka ryżowa do podsypania");
    if (has(/podsyp\S* skrobią/i, t)) extra.push("skrobia do podsypania");
    if (has(/wysmaru\S*[^.]*masłem/i, t) && !/masło i kakao/.test(o)) extra.push("masło do wysmarowania formy");
    if (has(/cukrem pudrem|cukrze pudrze/i, t) && !/cukier puder|cukru pudru/.test(o)) extra.push("cukier puder do posypania");
    if (c.dev === "fry" && has(/Frytkownica – przygotuj/, t)) extra.push("olej do frytkownicy");
    else if (has(/smaż(enie)?[^.]*(w|na) (rozgrzanym )?ole|rozgrzej olej|nagrzej olej|wlej olej|smażenie w \d/i, t)) extra.push("olej do smażenia");
    else if (has(/natłu|na maśle|patelni z o|olejem i piecz/i, t)) extra.push("trochę oleju lub masła do natłuszczenia");
    if (has(/(tortownic|form|blach|keksów|naczyni)/i, c.unit || "")) tools.push(c.unit);
    if (has(/kokil/i, c.unit || "")) tools.push("kokilki");
    if (has(/papilot/i, t)) tools.push("forma na muffinki i papilotki");
    if (has(/foremk/i, t)) tools.push("foremki");
    if (has(/form\S* na babkę/, t)) tools.push("forma na babkę lub keksówka");
    if (has(/papier/i, t.replace(/bez papieru do pieczenia/g, "").replace(/ręcznik\S* papierow\S*|nie na papierze|papier perforowan\S*/gi, ""))) tools.push("papier do pieczenia");
    if (has(/METALOWĄ/, t)) tools.push("metalowa blaszka na wrzątek (para)");
    if (has(/kamieniem lub odwróconą blachą/, t)) tools.push("kamień do pizzy albo druga blacha");
    if (has(/sitko lub parowar|parowar lub sitko/i, t)) tools.push("parowar lub sitko na garnek");
    if (has(/rękaw/i, t)) tools.push("rękaw cukierniczy");
    if (has(/gofrownic/i, t)) tools.push("gofrownica");
    if (has(/\d{2}°C w środku|w środku (jest |ma mieć |musi mieć )?(co najmniej )?(\d{2})|rozgrzanego? do 1\d\d|rozgrzanym do 1\d\d|do 170–/i, t)) tools.push("termometr kuchenny, jeśli masz");
    if (keys.has("softButter")) cold.push("masło – ma być miękkie (1–2 godziny wcześniej)");
    if ((keys.has("softButter") || has(/ubij/i, t)) && (keys.has("eggs") || keys.has("whites"))) cold.push(keys.has("whites") ? "białka (30–60 minut wcześniej)" : "jajka (godzinę wcześniej)");
    // długie czekanie: zdania o chłodzeniu/namaczaniu z godzinami
    for (const z of t.split(/(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ])/)) {
      const m = z.match(/(\d+(?:–\d+)?) godzin\S*/) || (/godzinę/.test(z) ? [0, "1"] : null);
      if (!m || !/schł|lodów|odstaw|stygn|wystud|studź|stud/i.test(z) || /wcześniej|Najpierw|przed podaniem/.test(z)) continue;
      const w = /namocz|grzyb/i.test(z) ? "namaczanie" : /studź|wystyg|stygn|wystud/i.test(z) && !/lodów/i.test(z) ? "studzenie" : "chłodzenie", n = m[1].split("–")[0], h = n === "1" ? "1 godzina" : `${m[1]} ${+m[1].split("–").pop() < 5 ? "godziny" : "godzin"}`;
      const s = `${w}: ${/co najmniej/.test(z) ? "co najmniej " : ""}${h}${/przez noc|na noc/.test(z) ? ", najlepiej przez noc" : ""}`; if (!time.includes(s)) time.push(s);
    }
    return [["Dodatkowo (nie ma na liście składników)", [...new Set(extra)]], ["Sprzęt", [...new Set(tools)]], ["Wyjmij z lodówki", cold], ["Zaplanuj czas", time]].filter(g => g[1].length);
  }
  global.GFPrep = { PREP, prepList };
  if (typeof module !== "undefined" && module.exports) module.exports = global.GFPrep;
})(typeof window !== "undefined" ? window : globalThis);
