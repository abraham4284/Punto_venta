import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";

const root = fileURLToPath(new URL("../src/", import.meta.url));
const modules = new Map();
const axiosStub = "data:text/javascript," + encodeURIComponent("export default { get:(url,options)=>Promise.resolve({method:\"GET\",url,options}), post:(url,body)=>Promise.resolve({method:\"POST\",url,body}), put:(url,body)=>Promise.resolve({method:\"PUT\",url,body}), delete:(url)=>Promise.resolve({method:\"DELETE\",url}) };");
const compile = (file) => {
  if (modules.has(file)) return modules.get(file);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const code = outputText.replace(/^import ".+\.css";$/gm, "").replace(/from ["']([^"']+)["']/g, (_, specifier) => {
    if (specifier === "@/api/axios.config") return `from ${JSON.stringify(axiosStub)}`;
    if (!specifier.startsWith("@/") && !specifier.startsWith(".")) return `from ${JSON.stringify(import.meta.resolve(specifier))}`;
    const base = specifier.startsWith("@/") ? resolve(root, specifier.slice(2)) : resolve(dirname(file), specifier);
    const dependency = [base,base.replace(/\.js$/,'.ts'), `${base}.ts`, `${base}.tsx`, resolve(base,"index.ts")].find((path) => existsSync(path) && statSync(path).isFile());
    assert.ok(dependency, specifier);
    return `from ${JSON.stringify(compile(dependency))}`;
  });
  const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  modules.set(file, url);
  return url;
};



const {createScanQueue,posFreshUntil}=await import(compile(resolve(root,'views/businesses-app/module/sales/helpers/scan-queue.helper.ts')));
const {productResidualStock}=await import(compile(resolve(root,'views/businesses-app/module/sales/helpers/pos-pricing.helper.ts')));
const {posBarcodeRequest}=await import(compile(resolve(root,'views/businesses-app/module/sales/api/commercial-sales.api.ts')));
const tick=()=>new Promise(r=>setImmediate(r));
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const setup=(overrides={})=>{const calls=[],applied=[],errors=[],pending=[],discarded=[];const queue=createScanQueue({lookup:(code,signal)=>{const d=deferred();calls.push({code,signal,...d});return d.promise;},apply:(value,code)=>applied.push({value,code}),onError:(e,code)=>errors.push({e,code}),onPending:n=>pending.push(n),onDiscard:n=>discarded.push(n),...overrides});return {queue,calls,applied,errors,pending,discarded};};
test('exact transport uses only idDeposit and string barcode without generic fallback',async()=>{const r=await posBarcodeRequest({idDeposit:2,barcode:'000AB-01'});assert.equal(r.url,'/sales/pos/products/by-barcode');assert.deepEqual(r.options.params,{idDeposit:2,barcode:'000AB-01'});});
test('FIFO applies repeated and different codes once per intention',async()=>{const x=setup();for(const c of ['000AB-01','000AB-01','QA2'])assert.equal(x.queue.enqueue(c),'ACCEPTED');assert.equal(x.calls.length,1);x.calls[0].resolve(1);await tick();assert.equal(x.calls.length,2);x.calls[1].resolve(1);await tick();x.calls[2].resolve(2);await tick();assert.deepEqual(x.applied.map(p=>p.code),['000AB-01','000AB-01','QA2']);assert.equal(x.queue.pending(),0);});
test('queue keeps leading zeros/case and trims edges',()=>{const x=setup();x.queue.enqueue(' 000AB-01 ');assert.equal(x.calls[0].code,'000AB-01');x.queue.cancel(false);});
test('bounded queue explicitly rejects the 33rd pending intention',()=>{const x=setup();for(let i=0;i<32;i++)assert.equal(x.queue.enqueue('QA'+i),'ACCEPTED');assert.equal(x.queue.enqueue('FULL'),'FULL');assert.equal(x.queue.pending(),32);x.queue.cancel();assert.deepEqual(x.discarded,[32]);});
for(const value of ['','  ','a'.repeat(101)])test('invalid scan never invokes lookup: '+value.length,()=>{const x=setup();assert.equal(x.queue.enqueue(value),'INVALID');assert.equal(x.calls.length,0);});
test('cancel aborts and announces active+queued intentions, late response cannot apply',async()=>{const x=setup();x.queue.enqueue('A');x.queue.enqueue('B');x.queue.cancel();assert.equal(x.calls[0].signal.aborted,true);x.calls[0].resolve(1);await tick();assert.equal(x.applied.length,0);assert.equal(x.calls.length,1);assert.deepEqual(x.discarded,[2]);});
test('new sale queue survives completion of old canceled request',async()=>{const x=setup();x.queue.enqueue('old');x.queue.cancel();x.queue.enqueue('new');x.calls[0].resolve(1);await tick();assert.equal(x.queue.pending(),1);x.calls[1].resolve(2);await tick();assert.deepEqual(x.applied,[{value:2,code:'new'}]);});
test('network errors consume only failed intention and never retry automatically',async()=>{const x=setup();x.queue.enqueue('A');x.queue.enqueue('B');x.calls[0].reject(Error('network'));await tick();assert.equal(x.errors.length,1);assert.equal(x.calls[1].code,'B');x.calls[1].resolve(2);await tick();assert.equal(x.applied.length,1);});
test('apply refusal reports failure and continues without false success',async()=>{const x=setup({apply:()=>{throw Error('residual');}});x.queue.enqueue('A');x.calls[0].resolve(1);await tick();assert.equal(x.errors[0].e.message,'residual');assert.equal(x.queue.pending(),0);});
test('each queued scan observes latest cart and can reject excess stock',async()=>{let quantity=0;const errors=[];const q=createScanQueue({lookup:async()=>({stock:2}),apply:p=>{if(quantity+1>p.stock)throw Error('stock');quantity++;},onError:e=>errors.push(e),onPending:()=>{},onDiscard:()=>{}});for(let i=0;i<3;i++)q.enqueue('A');await tick();assert.equal(quantity,2);assert.equal(errors.length,1);});
for(const [boundary,expected]of [[null,30100],['2026-12-11T00:00:04Z',4100],['2026-12-11T00:00:00Z',100],['2026-12-10T23:59:59Z',100],['invalid',100]])test('monotonic freshness bounded by server boundary '+boundary,()=>{assert.equal(posFreshUntil({asOf:'2026-12-11T00:00:00Z',nextPriceChangeAt:boundary},100),expected);});
test('invalid server clock cannot authorize cache hit',()=>assert.equal(posFreshUntil({asOf:'invalid',nextPriceChangeAt:null},100),100));
test('stock residual includes individual plus all combo demands with Decimal precision',()=>{const p={idProduct:1,stockQuantity:10};const cart=[{idProduct:1,quantity:2.1}];const bundles=[{quantity:2,definition:{components:[{idProduct:1,quantity:1.2}]}},{quantity:1,definition:{components:[{idProduct:1,quantity:3}]}}];assert.equal(productResidualStock(p,cart,bundles),2.5);assert.equal(productResidualStock({...p,stockQuantity:0},cart,bundles),0);});
