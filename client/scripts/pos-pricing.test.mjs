import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = fileURLToPath(new URL("../src/", import.meta.url));
const commercial = resolve(root, "views/businesses-app/module/commercial");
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
    const dependency = [base, `${base}.ts`, `${base}.tsx`, resolve(base,"index.ts")].find((path) => existsSync(path) && statSync(path).isFile());
    assert.ok(dependency, specifier);
    return `from ${JSON.stringify(compile(dependency))}`;
  });
  const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  modules.set(file, url);
  return url;
};



const {projectPos,posEconomicIdentity,bundleResidualCapacity}=await import(compile(resolve(root,'views/businesses-app/module/sales/helpers/pos-pricing.helper.ts')));
const product=(id=1)=>({idProduct:id,name:'Test',barcode:'A'+id,imageUrl:null,priceSale:17000,priceWholesale:14000,unitType:'UNIT',stockQuantity:1000,isActive:true,idDeposit:3,asOf:'2026-12-06T20:00:00Z',prices:{retail:{basePrice:17000,effectivePrice:17000,offer:null,reason:null},wholesale:{basePrice:14000,effectivePrice:14000,offer:null,reason:null}}});
const cart=(p,extra={})=>({...p,quantity:1,manualUnitPrice:null,discountPercent:0,discountAmount:0,unitPrice:17000,total:17000,subtotalBeforeDiscount:17000,...extra});
test('net global exact 13770',()=>{const p=product();const q=projectPos([cart(p,{discountPercent:10})],[],[p],'RETAIL',10,0);assert.equal(q.total,13770);assert.equal(q.discountTotal,3230);});
test('promotion extra percent 8550 excludes global',()=>{const p=product();p.prices.retail={basePrice:10000,effectivePrice:9000,offer:{idPromotion:2,revision:3},reason:null};const q=projectPos([cart(p,{discountPercent:5})],[],[p],'RETAIL',10,0);assert.equal(q.total,8550);assert.equal(q.breakdown[0].promotionSavings,1000);assert.equal(q.breakdown[0].globalDiscountAmount,0);});
test('manual preserves explicit origin',()=>{const p=product();const q=projectPos([cart(p,{manualUnitPrice:17000})],[],[p],'RETAIL',0,0);assert.equal(q.breakdown[0].origin,'MANUAL');assert.equal(q.breakdown[0].promotionSavings,0);});
test('empty resets delivery and totals',()=>{const q=projectPos([],[],[],'RETAIL',100,500);assert.equal(q.total,0);assert.equal(q.discountTotal,0);assert.equal(q.canCommit,false);});
test('joint demand detects missing stock',()=>{const p=product();p.stockQuantity=1;const q=projectPos([cart(p,{quantity:2})],[],[p],'RETAIL',0,0);assert.equal(q.canCommit,false);});
for(const n of [1,10,50,100])test(`deterministic ${n} rows and 20 recalculations`,()=>{const products=Array.from({length:n},(_,i)=>product(i+1));const items=products.map(p=>cart(p));for(let edit=0;edit<20;edit++){const q=projectPos(items,[],products,'RETAIL',10,0);assert.equal(q.total,n*15300);assert.equal(q.breakdown.length,n);}});
test('identity detects equal-total origin, stock, revision and tier changes',()=>{const p=product(),q=projectPos([cart(p)],[],[p],'RETAIL',0,0);for(const mutate of [r=>r.pricingType='WHOLESALE',r=>r.breakdown[0].origin='MANUAL',r=>r.availability[0].availableQuantity--,r=>r.definitions[0].revision=2]){const changed=structuredClone(q);mutate(changed);assert.notEqual(posEconomicIdentity(q),posEconomicIdentity(changed));}});

test('combo residual subtracts loose items, itself and other combos exactly once',()=>{const p=product();p.stockQuantity=10;const a={idBundle:1,components:[{idProduct:1,quantity:2,product:p}]},b={idBundle:2,components:[{idProduct:1,quantity:1,product:p}]};const items=[cart(p,{quantity:3})],bundles=[{definition:a,quantity:2},{definition:b,quantity:2}];assert.equal(bundleResidualCapacity(a,items,bundles),0);assert.equal(bundleResidualCapacity(a,items,bundles.slice(0,1)),1);assert.equal(bundleResidualCapacity(a,items,[{definition:a,quantity:10}]),0);});

test('combo picker respects intent and quantity caps while still allowing existing lines',()=>{const p=product();p.stockQuantity=2000000;const a={idBundle:1,components:[{idProduct:1,quantity:1,product:p}]};assert.equal(bundleResidualCapacity(a,[],[{definition:a,quantity:1000000}]),0);assert.equal(bundleResidualCapacity(a,Array.from({length:100},(_,i)=>cart({...p,idProduct:i+2})),[]),0);});
