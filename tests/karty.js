// Karty z przepisami i „Przygotuj wcześniej” w przeglądarce: node tests/karty.js  (Playwright; kod 1 = błąd)
const http=require("http"),fs=require("fs"),path=require("path"),assert=require("assert");const {chromium}=require("playwright");const ROOT=path.join(__dirname,"..");
const T={".html":"text/html",".js":"text/javascript"};
const srv=http.createServer((q,r)=>{let p=q.url.split("?")[0];if(p==="/")p="/index.html";const f=path.join(ROOT,path.normalize(p));if(p.startsWith("/api/")||!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);return r.end("{}")}r.writeHead(200,{"content-type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r)});
(async()=>{let code=1,b;await new Promise(r=>srv.listen(0,r));
 try{try{b=await chromium.launch()}catch(e){b=await chromium.launch({executablePath:["/opt/pw-browsers/chromium","/usr/bin/google-chrome","/usr/bin/chromium"].find(x=>fs.existsSync(x))})}
  const ctx=await b.newContext({viewport:{width:393,height:851},hasTouch:true,serviceWorkers:"block"}),g=await ctx.newPage(),errs=[];g.on("pageerror",e=>errs.push(e.message));g.on("dialog",d=>d.accept());
  const url=`http://localhost:${srv.address().port}/`,shot=async n=>{if(process.env.SHOTS)await g.screenshot({path:path.join(process.env.SHOTS,n+".png")})};
  const txt=()=>g.textContent("#cookText"),num=()=>g.textContent("#cookNum"),vis=s=>({click:async()=>{const c=await g.isVisible("#cook");await g.locator((c?"#cook ":".wrap ")+s).first().click({timeout:4000})}});
  const pick=id=>g.evaluate(i=>{pickBake(i);go("recipe")},id);
  await g.goto(url);await g.waitForTimeout(600);await shot("0-start");
  await pick("cynamonki");await g.waitForTimeout(50);assert(/nadzienie/.test(await g.textContent(".prepnote")),"brak ramki „Przygotuj wcześniej”");await shot("1-przepis");
  await g.click("[data-cook]");assert(/^Przygotuj wcześniej/.test(await txt()));assert(/50 g bardzo miękkiego masła/.test(await txt()));assert.equal(await g.locator("#cookTimerBtns [data-timer]").count(),0);await shot("2-przygotuj");
  for(let i=0;i<3;i++)await g.click("[data-cooknext]");const a=await num(),at=await txt();
  await g.locator("#cookTimerBtns [data-timer]").first().click();
  // druga karta
  await vis("[data-tabadd]").click();assert(await g.isVisible("#vStart"),"nowa karta nie otwiera startu");assert(!(await g.isVisible("#cook")));
  await pick("paczki");await g.evaluate(()=>{setDev("fry");calc()});await g.click("[data-cook]");
  while(!(await g.locator("[data-frystart]").count()))await g.click("[data-cooknext]");await g.click("[data-frystart]");const c=await num();await shot("3-druga-karta");
  assert(/krok 4 z/.test(await g.textContent("#cook [data-rtabs]")),"numer kroku na karcie w tle");await g.click("[data-cookclose]");await shot("3b-przepis-karty");await g.click("[data-cook]");while(!(await g.locator("[data-frystart]").count()))await g.click("[data-cooknext]");
  // powrót: krok, urządzenie, minutnik i licznik w tle
  await vis('[data-tab="0"]').click();assert.equal(await num(),a);assert.equal(await txt(),at);assert.equal(await g.evaluate(()=>curDev),"uni");
  assert(/Cynamonki/.test(await g.textContent("#cookTimers"))&&/Pączki/.test(await g.textContent("#cookTimers")),"minutniki obu przepisów");assert.equal(await g.evaluate(()=>pushList().length),2);await shot("4-powrot");
  await g.click('#cookTimers [data-frytab] [data-fry="pause"]');assert.equal(await g.evaluate(()=>!fry&&tabs[1].s.fry.left>0),true,"pauza licznika z drugiej karty");
  // przeładowanie strony
  await g.waitForTimeout(700);await g.reload();await g.waitForTimeout(700);assert.equal(await num(),a);assert.equal(await g.locator("#cook [data-tab]").count(),2);
  await vis('[data-tab="1"]').click();assert.equal(await num(),c);assert.equal(await g.evaluate(()=>curDev),"fry");assert(await g.evaluate(()=>fry&&fry.left>0),"licznik po przeładowaniu");
  // zamknięcie bieżącej karty
  await vis('[data-tabx="1"]').click();assert.equal(await g.locator("#cook [data-tab]").count(),0);assert.equal(await num(),a);assert.equal(await g.evaluate(()=>tabs.length+"|"+$("bake").value),"1|cynamonki");
  await vis("[data-tabadd]").click();await vis('[data-tabx="0"]').click();assert.equal(await g.evaluate(()=>tabs.length),1,"zamknięcie karty w tle");
  // zamknięcie gotowania i powrót: ten sam krok (też po ponownym wybraniu przepisu, zmianie ilości i przeładowaniu), od początku tylko po „Koniec”
  if(await g.isVisible("#cook"))await g.click("[data-cookclose]");await pick("szarlotka");await g.waitForTimeout(30);await g.click("[data-cook]");for(let i=0;i<4;i++)await g.click("[data-cooknext]");
  const n5=await num();await g.click("[data-cookclose]");assert(/Wróć do kroku 5 z/.test(await g.textContent("#out [data-cook]")),"przycisk powrotu");await shot("7-powrot-do-kroku");await g.click("#out [data-cook]");assert.equal(await num(),n5,"krok po zamknięciu");
  await g.click("[data-cookclose]");await pick("szarlotka");await g.evaluate(()=>{$("count").value=2;calc()});await g.click("#out [data-cook]");assert.equal(await num(),n5,"krok po ponownym wyborze i zmianie ilości");
  await g.click("[data-cookclose]");await g.waitForTimeout(700);await g.reload();await g.waitForTimeout(700);await g.click("#out [data-cook]");assert.equal(await num(),n5,"krok po przeładowaniu");
  while(await g.isVisible("#cook"))await g.click("[data-cooknext]");assert(/^Gotuj/.test(await g.textContent("#out [data-cook]")));await g.click("#out [data-cook]");assert.equal(await g.evaluate(()=>ci),0,"po „Koniec” od początku");
  await g.click("[data-cooknext]");await g.click("[data-cookclose]");await g.click("[data-cookreset]");assert.equal(await g.evaluate(()=>ci),0,"Zacznij od początku");await g.click("[data-cookclose]");
  // stuknięcie w minutnik otwiera krok: ta sama karta, inny przepis (nowa karta), minutnik ze starej wersji
  await g.evaluate(()=>{timers.length=0;tabs=[{fresh:false,s:null}];act=0;fry=null;setDev("uni");renderTimers()});await pick("pierniczki");await g.evaluate(()=>{$("count").value=17;calc()});await g.click("#out [data-cook]");
  while(!(await g.locator("#cookTimerBtns [data-timer]").count()))await g.click("[data-cooknext]");const tn=await num(),tt=await txt();await g.locator("#cookTimerBtns [data-timer]").first().click();assert.equal(await g.evaluate(()=>src+[...sel].every(x=>typeof x==="string")),"idealtrue","minutnik zmienia mąki");
  await g.click("[data-cooknext]");await g.locator("#cookTimers .timergo").click();assert.equal(await num(),tn,"minutnik → krok");await g.click("[data-cookclose]");
  await pick("biscoff");await g.waitForTimeout(30);await g.click("#out [data-cook]");await g.click("[data-cooknext]");await g.locator("#cookTimers .timergo").click();
  assert.equal(await txt(),tt);assert.equal(await num(),tn);assert.equal(await g.evaluate(()=>$("bake").value+$("count").value+tabs.length+tabs[0].s.bake),"pierniczki172biscoff","minutnik innego przepisu");await shot("8-minutnik");
  await g.evaluate(()=>{const b=BAKES.find(x=>x.id==="biscoff");timers.push({id:"old",label:b.name+": 2 godz.",end:Date.now()+9e5,done:false});renderTimers()});await g.locator("#cookTimers .timergo").nth(1).click();
  assert.equal(await g.evaluate(()=>$("bake").value+tabs.length),"biscoff2");assert(/2 godzin/.test(await txt()),"stary minutnik");
  // składniki nie zasłaniają kroku, przewijanie na skos nie zmienia kroku, przesunięcie w bok zmienia
  await g.click("[data-cooking]");assert(await g.evaluate(()=>{const e=$("cookIng");return e.scrollHeight<=e.clientHeight+1&&[...e.querySelectorAll("td")].every(t=>t.scrollWidth<=t.clientWidth+1)}),"lista składników w całości");assert(await g.evaluate(()=>{const n=$("cookNum").getBoundingClientRect(),l=$("cookIng").getBoundingClientRect();return n.top>=0&&n.bottom<innerHeight&&l.top<innerHeight*.75&&l.right<=innerWidth}),"krok i składniki razem na ekranie");await shot("9-skladniki");const c0=await g.evaluate(()=>ci);
  const swipe=(sel,dx,dy)=>g.evaluate(([s,dx,dy])=>{const el=document.querySelector(s),T=(x,y)=>new Touch({identifier:1,target:el,clientX:x,clientY:y});el.dispatchEvent(new TouchEvent("touchstart",{bubbles:true,touches:[T(200,400)],changedTouches:[T(200,400)]}));el.dispatchEvent(new TouchEvent("touchend",{bubbles:true,touches:[],changedTouches:[T(200+dx,400+dy)]}));return ci},[sel,dx,dy]);
  assert.equal(await swipe("#cookText",-80,-200),c0);assert.equal(await swipe("#cookIng td",-150,0),c0);assert.equal(await swipe("#cookText",-120,10),c0+1);await g.evaluate(()=>{closeCook();timers.length=0;renderTimers()});
  // ostrzeżenie o wspólnym piekarniku
  const two=async(x,y)=>{await g.evaluate(()=>{if(!$("cook").hidden)closeCook();tabs=[{fresh:false,s:null}];act=0;fry=null;setDev("uni")});await pick(x);await g.evaluate(()=>addTab());await pick(y);await g.waitForTimeout(30);return g.evaluate(()=>ovenClash().replace(/<[^>]+>/g," "))};
  let w=await two("szarlotka","cynamonki");console.log(" ",w);assert(/różne temperatury|potrzebny w obu/.test(w)&&/1\. Cynamonki/.test(w)&&/nie może czekać/.test(w));await shot("5-piekarnik");
  await g.click("[data-cook]");while(!/^Na koniec/.test(await txt()))await g.click("[data-cooknext]");await shot("6-piekarnik-krok");assert(await g.locator("#cook [data-rtwarn] details[open]").count(),"rozwinięte przy pieczeniu");
  await g.click("[data-cooknext]");assert.equal(await g.evaluate(()=>ovenClash()),"","po upieczeniu bez ostrzeżenia");
  assert.equal(await two("pierogi","szarlotka"),"");assert.equal(await two("paczki","kajzerki"),"");
  for(const p of [["chleb_jasny","kajzerki"],["biszkopt","pavlova"],["sernik","murzynek"],["bajgle","quiche"]]){w=await two(...p);console.log(" ",w);assert(w,p.join())}
  const nb=await g.evaluate(()=>{const o=[];setDev("uni");for(const x of BAKES){$("bake").value=x.id;setDefaults();calc();const n=needOf();if(/\d{3}°C/.test(x.bakeNote)&&!NO_OVEN.test(x.bakeNote)&&!n)o.push(x.id);if(n&&(n.k==="oven"&&!n.t.length||n.t.some(v=>v>300)))o.push("T "+x.id)}return o});assert.deepEqual(nb,[]);
  // każdy przepis × urządzenie: lista bez błędów
  const bad=await g.evaluate(()=>{const o=[];for(const d of DEV_ORDER){setDev(d);for(const x of BAKES){$("bake").value=x.id;setDefaults();calc();const t=stepsOf(cur)[0];if(/⟦|undefined|NaN/.test(t))o.push(d+"/"+x.id);if(d==="uni"&&!/^Przygotuj/.test(t))o.push("pusto "+x.id)}}return o});
  console.log(`Karty: OK, przepisy bez listy lub z błędem: ${bad.length} ${bad.slice(0,30).join(", ")}`);assert(!bad.some(x=>!x.startsWith("pusto")));assert.deepEqual(errs,[]);code=0}
 catch(e){console.error("Karty: BŁĄD",e.message)}finally{if(b)await b.close();srv.close();process.exit(code)}})();
