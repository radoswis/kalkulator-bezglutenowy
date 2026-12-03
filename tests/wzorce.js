// Wzorcowe przepisy: node tests/wzorce.js  (kod 1 = coś się zmieniło)
// Zapisuje „dobry” wynik wybranych przepisów (gramy, piekarnik, kroki bez drożdży) i porównuje po każdej zmianie.
// Zmiana zamierzona? Sprawdź różnice i uruchom: node tests/wzorce.js --update
const path=require("path"),fs=require("fs"),R=path.join(__dirname,"..");global.self=global;
["engine","pastry","nutrition"].forEach(f=>require(path.join(R,f+".js")));const G=GFEngine;
const FILE=path.join(__dirname,"wzorce.json");
const IDS=["zapiekanki","chleb_jasny","chleb_tostowy","english_muffin","kajzerki","pizza_neapol","drozdzowki","drozdzowki_budyn","paczki","croissant","bagietka",
 "pierogi","kopytka","nalesniki","kruche_ciastka","biszkopt","sernik","szarlotka","muffinki","uszka","pyzy"];
const PANTRIES={schar:["mixb","mixc","szi","tap","ryz","psy","sorgo"],mleko:["mixb","mixc","szi","tap","ryz","psy","sorgo","milkpow"],naturalne:["ryz","jag","gry","szi","tap","kuk","psy"]};
const snap={};
for(const id of IDS){const b=G.ALL_BAKES.find(x=>x.id===id);if(!b){snap[id]="BRAK PRZEPISU";continue}
 for(const [pn,ids] of Object.entries(PANTRIES)){const r=G.calculateRecipe({bakeId:id,pantryIds:ids,doughWeight:b.unitWeight*b.defaultCount});
  snap[`${id}/${pn}`]=r.empty?"pusty":{lines:(r.lines||[]).map(l=>`${l.label}: ${l.grams} g`),oven:b.family==="yeast"?(G.ovenPlan(b,{})||{}).note||"":b.bakeNote||"",steps:r.steps||[],warn:r.warnings||[]}}}
if(process.argv.includes("--update")||!fs.existsSync(FILE)){fs.writeFileSync(FILE,JSON.stringify(snap,null,1));console.log(`Wzorce: zapisano ${Object.keys(snap).length}`);process.exit(0)}
const old=JSON.parse(fs.readFileSync(FILE,"utf8"));const diff=[];
for(const k of new Set([...Object.keys(old),...Object.keys(snap)])){const a=JSON.stringify(old[k]),b=JSON.stringify(snap[k]);if(a===b)continue;
 if(typeof old[k]!=="object"||typeof snap[k]!=="object"){diff.push(`${k}: ${a} → ${b}`);continue}
 for(const f of ["lines","oven","steps","warn"]){const x=[].concat(old[k][f]),y=[].concat(snap[k][f]);
  for(let i=0;i<Math.max(x.length,y.length);i++)if(x[i]!==y[i])diff.push(`${k} [${f} ${i+1}]\n   było: ${x[i]}\n   jest: ${y[i]}`)}}
console.log(`Wzorce: ${Object.keys(snap).length} porównań, różnic ${diff.length}`);diff.slice(0,40).forEach(d=>console.log(" -",d));
if(diff.length)console.log("Jeśli zmiany są zamierzone: node tests/wzorce.js --update");
process.exit(diff.length?1:0);
