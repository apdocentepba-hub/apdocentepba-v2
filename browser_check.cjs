const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=process.argv[2], lab='https://apd-static-lab-20261205.pages.dev';
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  const target=path.resolve(root,'.'+(p==='/'?'/index.html':p));
  if(!target.startsWith(path.resolve(root)+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[path.extname(target)]||'application/octet-stream');res.end(fs.readFileSync(target));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const local='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync','--no-first-run']});
 let fail=0;
 const record=(label,ok)=>{console.log(label+': '+(ok?'PASS':'FAIL'));if(!ok)fail++;};
 async function suite(origin,width){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:false});
  let localErrors=[], externalBlocked=0, errors=[];
  await ctx.route('**/*',async route=>{
    let req=route.request(), url=new URL(req.url());
    if(url.origin!==origin||!['GET','HEAD'].includes(req.method())||['fetch','xhr','websocket','eventsource'].includes(req.resourceType())){externalBlocked++;return route.abort();}
    return route.continue();
  });
  const p=await ctx.newPage();
  p.on('pageerror',e=>errors.push(e.name+': '+e.message.slice(0,180)));
  p.on('response',r=>{if(r.url().startsWith(origin+'/')&&r.status()>=400)localErrors.push(new URL(r.url()).pathname+' '+r.status());});
  const result={};
  async function run(name,fn){try{await fn();result[name]=true;}catch(e){result[name]=false;console.log('CHECK '+name+': '+String(e.message).slice(0,160));}}
  async function go(url){const r=await p.goto(origin+url,{waitUntil:'domcontentloaded',timeout:25000});assert.equal(r.status(),200);await p.waitForTimeout(600);}
  await run('home',async()=>{await go('/');assert.match(await p.title(),/APDocentePBA/);assert(await p.locator('h1').first().isVisible());});
  await run('login UI',async()=>{await p.locator('#btnLogin').click({timeout:5000});assert(await p.locator('#form-login').isVisible());});
  await run('registration UI',async()=>{await go('/');await p.locator('#btnRegistro').click({timeout:5000});assert(await p.locator('#form-registro').isVisible());});
  await run('tools search',async()=>{await go('/herramientas.html');const a=await p.locator('#resultados').innerText();assert(a.length>0);await p.locator('#q').fill('licencia');await p.waitForTimeout(400);const b=await p.locator('#resultados').innerText();assert(b.length>0&&b!==a);await p.locator('#limpiar').click();assert.equal(await p.locator('#q').inputValue(),'');});
  await run('salary calculator UI',async()=>{await go('/calculadora-haberes-docentes.html');assert(await p.locator('#btnCalcular2').isVisible());assert(await p.locator('#neto').count()===1);});
  await run('how it works',async()=>{await go('/como-funciona.html');assert.match(await p.locator('h1').innerText(),/Cómo funciona/);});
  await ctx.close();
  console.log('SUITE '+(origin===lab?'LAB':'LOCAL')+' '+width+' '+JSON.stringify({result,localErrors:[...new Set(localErrors)],pageErrors:[...new Set(errors)],blockedRequests:externalBlocked}));
  return {result,localErrors,errors};
 }
 try{
  for(const width of [1440,390]){
   const a=await suite(local,width), b=await suite(lab,width);
   for(const name of Object.keys(a.result)){
    record('Lab '+width+' '+name,b.result[name]===true);
    if(!a.result[name])console.log('BASELINE REVIEW '+width+' '+name);
   }
   record('Lab '+width+' no HTTP asset failures',b.localErrors.length===0);
   const novel=b.errors.filter(x=>!a.errors.includes(x));
   record('Lab '+width+' no new JS errors',novel.length===0);
  }
  const ctx=await browser.newContext({userAgent:'APD-static-delivery-audit'});
  for(const route of ['/worker_cloudflare.js','/wrangler.toml','/.github/workflows/apd-pages-access-check.yml','/supabase_perfil_docente_listados.sql','/docs/GITHUB_ACTIONS_DEPLOY_WORKER.md','/validate_frontend.py']){
   const r=await ctx.request.get(lab+route,{maxRedirects:0,timeout:15000});
   record('Excluded path '+route,[403,404,410].includes(r.status()));
  }
  await ctx.close();
 }finally{await browser.close();server.close();}
 console.log('Browser/static exclusion failures: '+fail);
 if(fail)process.exitCode=1;
})().catch(e=>{console.error(e.message);server.close();process.exitCode=1;});
