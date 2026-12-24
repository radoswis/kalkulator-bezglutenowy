// Osobne spiżarnie w przeglądarce, z prawdziwym worker.js i udawanym KV: node tests/spizarnie.js  (Playwright; kod 1 = błąd)
const http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),assert=require("assert");const {chromium}=require("playwright");const ROOT=path.join(__dirname,"..");
const T={".html":"text/html",".js":"text/javascript"};
(async()=>{let code=1,b;const tmp=path.join(os.tmpdir(),"gf-spiz-"+process.pid+".mjs");fs.copyFileSync(path.join(ROOT,"worker.js"),tmp);
 const worker=(await import(require("url").pathToFileURL(tmp).href)).default;fs.unlinkSync(tmp);
 const T0="2026-12-20T10:00:00.000Z",old={pantry:["ryz","gry","psy"],custom:[],calib:{babka:{water:2,log:[{d:"2026-12-01",s:5}]}},prefs:{taste:"wheat"}};
 const store=new Map([["state:v1",JSON.stringify({...old,updatedAt:T0})]]);let puts=0;
 const env={DATA:{get:async k=>store.get(k)??null,put:async(k,v)=>{puts++;store.set(k,v)},delete:async k=>{store.delete(k)},list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name}))})}};
 const srv=http.createServer(async(q,r)=>{let p=q.url.split("?")[0];
  if(p.startsWith("/api/")){const ch=[];for await(const c of q)ch.push(c);const res=await worker.fetch(new Request("http://x"+q.url,{method:q.method,headers:q.headers,body:ch.length?Buffer.concat(ch):undefined}),env);r.writeHead(res.status,{"content-type":"application/json"});return r.end(await res.text())}
  if(p==="/")p="/index.html";const f=path.join(ROOT,path.normalize(p));if(!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[path.extname(f)]||"application/octet-stream"});fs.createReadStream(f).pipe(r)});
 await new Promise(r=>srv.listen(0,r));const url=`http://localhost:${srv.address().port}/`,errs=[];
 const main=()=>JSON.parse(store.get("state:v1")).pantry,sel=p=>p.evaluate(()=>[...sel].sort()),W=2300;
 try{try{b=await chromium.launch()}catch(e){b=await chromium.launch({executablePath:["/opt/pw-browsers/chromium","/usr/bin/google-chrome","/usr/bin/chromium"].find(x=>fs.existsSync(x)&&fs.statSync(x).isFile())})}
  const phone=async seed=>{const c=await b.newContext({viewport:{width:393,height:851},serviceWorkers:"block"}),p=await c.newPage();p.on("pageerror",e=>errs.push(e.message));p.on("dialog",d=>d.accept());
   if(seed)await p.addInitScript(s=>{if(!localStorage.getItem("gf_state_v2")){localStorage.setItem("gf_state_v2",JSON.stringify(s.o));localStorage.setItem("gf_sync_v1",JSON.stringify({dirty:false,base:s.o,ver:s.t}))}},{o:old,t:T0});
   await p.goto(url);await p.evaluate(()=>go("pantry"));await p.waitForTimeout(W);return p};
  const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,n+".png"),fullPage:n.endsWith("full")})};
  // telefon domowy sprzed v2.53 zostaje przy swojej spiżarni
  const dom=await phone(true);assert.deepEqual(await sel(dom),["gry","psy","ryz"]);assert.equal(await dom.evaluate(()=>homeId),"");
  await dom.click('.chip[data-id="tap"]');await dom.waitForTimeout(W);assert(main().includes("tap"),"zapis domowy");
  // nowa osoba: pusta spiżarnia, zmiany nie ruszają domu, widać wspólne oceny
  const now=await phone();assert.deepEqual(await sel(now),[]);assert.equal(await now.evaluate(()=>calib.babka.water),2);
  await now.click('.chip[data-id="szi"]');await now.waitForTimeout(W);assert(!main().includes("szi"),"znajomy zmienił dom");await shot(now,"nowa");
  await now.reload();await now.waitForTimeout(W);assert.deepEqual(await sel(now),["szi"]);
  // ocena znajomego dociera do domu
  await now.evaluate(()=>{calib.pizza_blacha={water:1,log:[]};save()});await now.waitForTimeout(W);await dom.evaluate(()=>loadShared());await dom.waitForTimeout(500);
  assert.equal(await dom.evaluate(()=>calib.pizza_blacha&&calib.pizza_blacha.water),1);assert.deepEqual(await sel(dom),["gry","psy","ryz","tap"]);
  // drugi telefon domowy: kod
  await dom.evaluate(()=>go("settings"));await dom.click("#homeBox summary");await dom.click("#homeShow");await dom.waitForSelector("#homeCodeOut:not([hidden])");const kod=await dom.textContent("#homeCodeOut");assert.match(kod,/^.{5}-.{5}$/);await shot(dom,"kod-full");
  const drugi=await phone();await drugi.evaluate(()=>go("settings"));await drugi.click("#homeBox summary");await drugi.fill("#homeIn","AAAAA-AAAAA");await drugi.click("#homeJoin");await drugi.waitForTimeout(500);assert.match(await drugi.textContent("#homeMsg"),/Nie ma spiżarni/);
  await drugi.fill("#homeIn",kod.toLowerCase());await drugi.click("#homeJoin");await drugi.waitForTimeout(W);assert.deepEqual(await sel(drugi),["gry","psy","ryz","tap"]);
  await drugi.evaluate(()=>go("pantry"));await drugi.click('.chip[data-id="tap"]');await drugi.waitForTimeout(W);assert(!main().includes("tap"),"drugi telefon zmienia dom");
  // znajomy, który otworzył aplikację przed v2.53: zakłada własną i może wrócić
  const zn=await phone(true);await zn.evaluate(()=>go("settings"));await zn.click("#homeBox summary");await zn.click("#homeNew");await zn.waitForTimeout(W);assert.deepEqual(await sel(zn),[]);
  await zn.evaluate(()=>go("pantry"));await zn.click('.chip[data-id="szi"]');await zn.waitForTimeout(W);assert.deepEqual(main().sort(),["gry","psy","ryz"]);
  await zn.evaluate(()=>go("settings"));await zn.click("#homeBack");await zn.waitForTimeout(W);assert.deepEqual(await sel(zn),["gry","psy","ryz"]);await zn.click("#homeBack");await zn.waitForTimeout(W);assert.deepEqual(await sel(zn),["szi"]);
  // pusta spiżarnia nie psuje przepisu
  const pusty=await phone();await pusty.evaluate(()=>{pickBake("pizza_blacha");go("recipe")});await pusty.waitForTimeout(400);assert((await pusty.textContent("#out")).length>200);await shot(pusty,"przepis-pusta");
  await pusty.evaluate(()=>{src="pantry";calc()});await pusty.waitForTimeout(300);assert.match(await pusty.textContent("#out"),/Zaznacz w spiżarni/);
  assert.deepEqual(errs,[]);console.log("Spiżarnie: bez błędów (zapisów KV: "+puts+")");code=0}
 catch(e){console.log("BŁĄD:",e.message,errs)}finally{if(b)await b.close();srv.close();process.exit(code)}})();
