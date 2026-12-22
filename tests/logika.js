// Logika przepisów (chemia, wymiary, zgodność kroków z nazwą): node tests/logika.js  (kod 1 = błąd)
const path=require("path"),R=path.join(__dirname,"..");global.self=global;
["engine","pastry"].forEach(f=>require(path.join(R,f+".js")));const G=GFEngine,err=[],E=(c,m)=>{if(!c)err.push(m)};
const all=G.INGREDIENT_MATRIX.map(i=>i.id),B=id=>G.ALL_BAKES.find(b=>b.id===id);
const calc=(id,o={})=>{const b=B(id);return G.calculateRecipe({bakeId:id,pantryIds:all,doughWeight:b.unitWeight*b.defaultCount,...o})};
const ln=(r,k)=>(r.lines.find(l=>l.key===k)||{grams:0}).grams;
// 1. Waga sztuki a wymiary z kroków: [pole cm², grubość cm, warstwy]
const DIM={faworki:[30,.1,1],uszka:[16,.15,1],lamance:[16,.2,1],ravioli:[25,.15,2],paluszki_serowe:[10,.5,1],pierogi:[50,.2,1],roze_karnawalowe:[91,.15,1],gyoza:[50,.15,1],paluchy_francuskie:[30,.4,1],biscoff:[32,.4,1]};
for(const [id,[a,t,n]] of Object.entries(DIM)){const g=a*t*n*1.2,u=B(id).unitWeight;E(u/g>.75&&u/g<1.35,`${id}: sztuka ${u} g, z wymiarów ${g.toFixed(1)} g`)}
for(const b of G.PASTRY_BAKES){const r=calc(b.id),f=ln(r,"flour"),soda=ln(r,"bakingSoda");
 E(soda/f<=.014,`${b.id}: soda ${(soda/f*100).toFixed(1)}% mąk`);
 E(!(soda&&ln(r,"vinegarOrSpirit")),`${b.id}: spirytus nie zobojętnia sody`);
 for(const p of [all,["mixc","ryz","szi","psy","xan"]]){const q=calc(b.id,{pantryIds:p});E(!q.warnings.some(w=>/Dodaję trochę gumy/.test(w))||ln(q,"xan")>0,`${b.id}: ksantan w uwadze, brak na liście`);E(!q.warnings.some(w=>/Mało płynu/.test(w)),`${b.id}: alarm „Mało płynu”`)}
 const x=calc(b.id,{doughWeight:b.unitWeight*b.defaultCount*2}).steps.join(" ");E(!/[⟦⟧]/.test(x),`${b.id}: nieprzeliczony znacznik`)}
const mig=calc("torta_caprese").blend.find(x=>x.ingredient.id==="mig");E(mig&&mig.share>=.45,`torta_caprese: migdałowa ${mig?mig.share:0}`);
// 2. Piec: czas zależy od wagi, korekta temperatury liczona raz, każdy pieczony ma plan
for(const b of G.BAKES)if(/°C/.test(b.bakeNote)&&!b.device)E(b.oven||b.doneness,`${b.id}: brak w OVEN_BASE`);
const m=(id,c,pw)=>G.ovenPlan(B(id),c,pw).minutes[0];
E(m("chleb_jasny",{},350)<m("chleb_jasny",{},700)&&m("chleb_jasny",{},1400)>m("chleb_jasny",{},700),"czas nie zależy od wagi");
E(m("chleb_jasny",{temp:-10})/m("chleb_jasny",{})<=1.12,"podwójna korekta temperatury");
// 3. Kroki zgodne z nazwą i kolejnością
const c={pcs:8,pw:90};E(/cynamon/.test(B("cynamonki").shapeStep(c)),"cynamonki bez cynamonu");E(/sody/.test(B("precle").preBake),"precle bez sody");E(B("chleb_owsiany").sugarWord==="miód","chleb owsiany bez miodu");
for(const b of G.BAKES)E(!/[Pp]o upieczeniu/.test(b.preBake||""),`${b.id}: „po upieczeniu” przed pieczeniem`);
for(const b of G.BAKES)if(b.oven===undefined||b.oven.temp>=240||b.hotStone){const n=/(2[4-9]\d|300)°C/.test(b.bakeNote);if(n)E(b.noPaper||(b.shapeStep&&/bez papieru/.test(b.shapeStep(c))),`${b.id}: papier przy ${b.bakeNote.slice(0,60)}`)}
E(G.scaleMarks("⟦250⟧ g, ⟦2–3|jabłko|jabłka|jabłek⟧, ⟦1,5–2,0⟧ kg",2)==="500 g, 4–6 jabłek, 3–4 kg","scaleMarks ×2");
// 4. „Przygotuj wcześniej”: ilości takie same jak w krokach
const PP=require(path.join(R,"prep.js"));
for(const [id,l] of Object.entries(PP.PREP)){const b=B(id);if(!b){err.push(`PREP: nieznany przepis ${id}`);continue}
 const src=b.family==="pastry"?b.steps.toString():[b.shapeStep,b.preBake,b.afterBake,b.prepStep].map(String).join(" ");
 for(const m of l.join(" ").matchAll(/⟦([\d,–]+)/g))E(src.includes("⟦"+m[1]),`${id}: „Przygotuj wcześniej” podaje ${m[1]}, a kroki nie`)}
// 5. Formowanie: rzadkie ciasto ma podaną formę, a kawałki – wymiary; smażone i cienkie nie mogą zostać „kulką”
const PLAIN=["chleb_jasny","chleb_gryczany","bagietka","kajzerki","zapiekanki","buleczki_maslane","brioche","bulki_ziarniste","bulka_tarta"];
for(const b of G.BAKES){const x={pcs:b.defaultCount,pw:b.unitWeight,dev:"uni"};
 if(b.rheologyClass.includes("POURABLE"))E(b.panStep&&/\d+ (× \d+ )?cm/.test(b.panStep(x)),`${b.id}: brak formy`);
 else E(b.shapeStep||PLAIN.includes(b.id)||b.laminate,`${b.id}: brak kroku formowania`);
 for(const f of [b.panStep,b.shapeStep])if(f)E(!/undefined|NaN/.test(f(x)),`${b.id}: błąd w kroku formowania`)}
{const p=calc("pierogi",{pantryIds:["ryz","szi","psy"]}),m=calc("pierogi",{pantryIds:["mixb","psy"]});E(ln(p,"psy")>1.8*ln(m,"psy"),"pierogi bez mieszanki: za mało psyllium")}
console.log(`Logika: błędy ${err.length}`);err.forEach(x=>console.log(" -",x));process.exit(err.length?1:0);
