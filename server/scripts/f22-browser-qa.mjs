import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {createServer} from '../../client/node_modules/vite/dist/node/index.js';
let input='';for await(const chunk of process.stdin)input+=chunk;const context=JSON.parse(input);
if(context.host!=='127.0.0.1'||context.database!=='punto_venta_integration_test')throw Error('Isolated test target required');
const out=resolve(context.out);mkdirSync(out,{recursive:true});
const vite=await createServer({root:resolve('../client'),server:{host:'127.0.0.1',port:4206,strictPort:true,proxy:{'/api':`http://127.0.0.1:${context.port}`}},logLevel:'error'});await vite.listen();
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=9258',`--user-data-dir=${out}/chrome-profile`,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 let tabs;for(let i=0;i<100;i++){try{tabs=await(await fetch('http://127.0.0.1:9258/json')).json();break;}catch{await sleep(100);}}
 const tab=tabs.find(t=>t.type==='page');socket=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
 let id=0,loseNextCommit=false;const pending=new Map(),requests=[],errors=[];
 const fixtureCommand=action=>new Promise(resolve=>{const id=Date.now();const receive=m=>{if(m.id===id){process.off('message',receive);resolve(m);}};process.on('message',receive);process.send({id,action});});
 socket.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.id){const promise=pending.get(m.id);if(promise){pending.delete(m.id);m.error?promise.reject(Error(m.error.message)):promise.resolve(m.result);}}else if(m.method==='Network.requestWillBeSent'&&new URL(m.params.request.url).pathname.startsWith('/api/'))requests.push({id:m.params.requestId,path:new URL(m.params.request.url).pathname,time:performance.now(),body:m.params.request.postData,key:Object.entries(m.params.request.headers).find(([k])=>k.toLowerCase()==='idempotency-key')?.[1]});else if(m.method==='Network.responseReceived'){const r=requests.find(r=>r.id===m.params.requestId);if(r){r.status=m.params.response.status;r.serverTiming=m.params.response.headers['server-timing']??m.params.response.headers['Server-Timing'];}}else if(m.method==='Fetch.requestPaused'){if(loseNextCommit){loseNextCommit=false;void cdp('Fetch.failRequest',{requestId:m.params.requestId,errorReason:'Aborted'});}else void cdp('Fetch.continueRequest',{requestId:m.params.requestId});}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params}));});
 const evaluate=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 const wait=async expression=>{for(let i=0;i<500;i++){if(await evaluate(`Boolean(${expression})`))return;await sleep(20);}throw Error(`Timeout ${expression}: `+await evaluate('document.body.innerText.slice(-1500)'));};
 const click=async text=>evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b||b.disabled)throw Error('Unavailable '+${JSON.stringify(text)});b.click();})()`);
 const fill=async(selector,value)=>{await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing '+${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');};
 await cdp('Network.enable');await cdp('Runtime.enable');await cdp('Page.enable');
 await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`window.f22Context=${JSON.stringify({deposit:context.deposit,product:context.products[0].idProduct})}`});
 await cdp('Network.setCookies',{cookies:context.cookies.map(cookie=>{const part=cookie.split(';')[0],at=part.indexOf('=');return {name:part.slice(0,at),value:part.slice(at+1),url:'http://127.0.0.1:4206',path:'/'};})});
 await cdp('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});await cdp('Page.navigate',{url:'http://127.0.0.1:4206/scripts/f22-pos-qa.html'});
 await wait("document.querySelector('#barcode-sale')&&!document.querySelector('#barcode-sale').disabled&&document.body.innerText.includes('Importes instantáneos')");await sleep(500);
 assert.equal(await evaluate("!!document.querySelector('[name=sale-mode]')"),false);
 const reports=[],latencies=[];
 for(let i=0;i<context.products.length;i++){
  const before=requests.length,t0=performance.now(),p=context.products[i];await fill('#barcode-sale',p.barcode);await click('Agregar por código');await wait(`document.querySelector('#pos-qty-${p.idProduct}')`);latencies.push(performance.now()-t0);assert.equal(requests.length,before,'loaded add must use zero HTTP');
  if([1,10,50,100].includes(i+1))reports.push({lines:i+1,requestsOnAdd:requests.length-before,addLatencyMs:latencies.at(-1)});
 }
 await cdp('Network.emulateNetworkConditions',{offline:false,latency:2000,downloadThroughput:1000000,uploadThroughput:1000000});
 const beforeEdits=requests.length,edits=[];
 for(let i=0;i<20;i++){const start=performance.now();await fill(`#pos-discount-${context.products[0].idProduct}`,i%2?10:5);edits.push(performance.now()-start);}
 const editHttp=requests.length-beforeEdits;
 assert.equal(requests.length,beforeEdits,'20 edits must use zero HTTP despite 2s network latency');
 await evaluate('window.f22QA.dismiss()');await sleep(350);
 for(const width of [390,768,1366,1920]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);await evaluate(`document.querySelector('[aria-label="Carrito comercial"]').scrollIntoView({block:'start'})`);writeFileSync(resolve(out,`pos-${width}.png`),Buffer.from((await cdp('Page.captureScreenshot')).data,'base64'));}
 await cdp('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 await click('Vaciar carrito');await wait("!document.querySelector('[id^=pos-qty-]')");assert.equal(await evaluate("document.querySelector('#pos-global-discount').value"),'0');assert.equal(requests.length,beforeEdits);
 // Actual combo selection, prospective prices, mixed demand, consumer restriction and last removal.
 assert.equal(await evaluate("document.querySelector('#add-commercial-bundle').disabled"),true);
 await click('Consumidor final');await wait("document.querySelector('[role=dialog]')?.textContent.includes('Seleccionar cliente')");
 await evaluate(`(()=>{const b=[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.includes(${JSON.stringify(context.customer)}));if(!b)throw Error('Customer missing');b.click();})()`);await wait("!document.querySelector('[role=dialog]')");
 await click('Agregar combo');await wait("[...document.querySelectorAll('[role=dialog] button')].some(b=>b.textContent==='Agregar a la venta'&&!b.disabled)");
 const beforeBundle=requests.length;await click('Agregar a la venta');await wait("document.querySelector('[id^=pos-bundle-]')");assert.equal(requests.length,beforeBundle);
 await fill('[id^=pos-bundle-]',2);await fill('#barcode-sale',context.products[0].barcode);await click('Agregar por código');await wait(`document.querySelector('#pos-qty-${context.products[0].idProduct}')`);assert.equal(requests.length,beforeBundle);assert.equal(await evaluate("document.body.innerText.includes('118,00')"),true);
 await fill('#pos-global-discount',10);await wait("document.body.innerText.includes('116,00')");
 await evaluate(`document.querySelector('[aria-label="Quitar ${context.products[0].name} de la venta"]').click()`);await wait(`!document.querySelector('#pos-qty-${context.products[0].idProduct}')`);
 await evaluate("[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Quitar Combo QA de la venta').click()");await wait("!document.querySelector('[id^=pos-bundle-]')");assert.equal(await evaluate("document.querySelector('#pos-global-discount').value"),'0');assert.equal(requests.length,beforeBundle);
 // Rebuild; change only the fixture master after preload to require explicit review.

 await fill('#barcode-sale',context.products[0].barcode);await click('Agregar por código');await wait(`document.querySelector('#pos-qty-${context.products[0].idProduct}')`);await fixtureCommand('raise-price');await cdp('Fetch.enable',{patterns:[{urlPattern:'*/api/sales/commercial',requestStage:'Response'}]});loseNextCommit=true;await click('Revisar y confirmar');
 await wait("document.body.innerText.includes('Venta registrada')||document.body.innerText.includes('Venta registrada exitosamente')||document.querySelector('[role=dialog]')");
 const dialog=await evaluate("document.querySelector('[role=dialog]')?.innerText??''");assert.match(dialog,/Revisar y confirmar venta/);assert.equal(requests.filter(r=>r.path==='/api/sales/commercial').length,0,'changed price cannot commit without review');
 await click('Confirmar y registrar venta');await wait("document.body.innerText.includes('Resultado pendiente de resolución')");
 const quotesBeforeRetry=requests.filter(r=>r.path==='/api/sales/commercial-quote').length;
 assert.equal(await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent==='Vaciar carrito').disabled"),true);
 await click('Reintentar exactamente la operación pendiente');await wait("/venta registrada/i.test(document.body.innerText)");
 const commits=requests.filter(r=>r.path==='/api/sales/commercial');assert.equal(commits.length,2);assert.match(commits[0].key,/^[a-f0-9-]{36}$/i);assert.equal(commits[0].body,commits[1].body);assert.equal(commits[0].key,commits[1].key);assert.equal(requests.filter(r=>r.path==='/api/sales/commercial-quote').length,quotesBeforeRetry);assert.equal(quotesBeforeRetry,1);assert.deepEqual(errors,[]);
 await cdp('Fetch.disable');
 await cdp('Page.navigate',{url:'http://127.0.0.1:4206/scripts/f22-pos-qa.html?baseline=1'});await wait("document.querySelector('#baseline-total')?.textContent==='21'");
 await cdp('Network.emulateNetworkConditions',{offline:false,latency:2000,downloadThroughput:1000000,uploadThroughput:1000000});
 const baselineStart=requests.length;let lastEdit=performance.now();
 for(let i=2;i<=21;i++){await fill('#baseline-quantity',i);lastEdit=performance.now();await sleep(350);}
 await wait("document.querySelector('#baseline-total')?.textContent==='441'");
 const baseline={scope:'F2.1 unchanged useCommercialQuote, same real API/product; not a historical whole-page benchmark',edits:20,http:requests.slice(baselineStart).filter(r=>r.path==='/api/sales/commercial-quote').length,settleAfterLastEditMs:performance.now()-lastEdit,networkLatencyMs:2000};assert.equal(baseline.http,20);
 const percentile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
 writeFileSync(resolve(out,'browser-results.json'),JSON.stringify({target:'127.0.0.1 / punto_venta_integration_test',baseline,scenarios:['loaded add 1/10/50/100','20 local edits with 2s latency','responsive 390/768/1366/1920','empty and last removal','consumer combo disabled','preloaded combo + product = 118','global excludes combo','changed master requires explicit review','lost committed response + exact replay, no extra quote'],reports,edits:{count:20,http:editHttp,p50:percentile(edits,.5),p95:percentile(edits,.95),networkLatencyMs:2000},add:{p50:percentile(latencies,.5),p95:percentile(latencies,.95)},requests:requests.map(({path,status,serverTiming})=>({path,status,serverTiming})),errors},null,2));
 process.stdout.write('F2.2 browser real API PASS\n');
}finally{socket?.close();chrome.kill();await vite.close();}
