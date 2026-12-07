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
    const dependency = [base,base.replace(/\.js$/,'.ts'), `${base}.ts`, `${base}.tsx`, resolve(base,"index.ts")].find((path) => existsSync(path) && statSync(path).isFile());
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

const {directExpectation}=await import(compile(resolve(root,'views/businesses-app/module/sales/helpers/direct-expectation.ts')));
const serverRoot=resolve(root,'../../server/src/modules/businesses-app/commercial');
const {resolve:serverResolve}=await import(compile(resolve(serverRoot,'helpers/pricing.ts')));
const {directExpectation:serverExpectation}=await import(compile(resolve(serverRoot,'helpers/direct-expectation.ts')));
for(const tier of ['RETAIL','WHOLESALE'])for(const mode of ['AUTO_RETAIL','AUTO_WHOLESALE','FIXED_PRICE','CUSTOM_PRICES'])for(const quantity of [1,2,3,7,13])test(`direct expectation client/server equivalent ${tier}/${mode}/${quantity}`,()=>{
 if(mode==='AUTO_WHOLESALE'&&tier==='RETAIL'){const p=product(),b={idBundle:7,mode,components:[{idProduct:1,quantity:1}],enabled:true,prices:{retail:{eligible:false,effectivePrice:null}}};assert.throws(()=>projectPos([],[{key:'b',definition:b,quantity}],[p],tier,0,0));assert.throws(()=>serverResolve([{kind:'BUNDLE',id:7,quantity,mode:'AUTO',discount:0}],new Map(),[],new Map([[7,{...b,startsAt:null,endsAt:null}]]),tier,new Date(),{percentages:[0],globalPercent:0}),/WHOLESALE_REQUIRED/);return;}
 const ps=[product(1),product(2)];for(const [i,p]of ps.entries()){p.priceSale=2.37+i;p.priceWholesale=1.59+i;p.prices={retail:{basePrice:p.priceSale,effectivePrice:p.priceSale,offer:null},wholesale:{basePrice:p.priceWholesale,effectivePrice:p.priceWholesale,offer:null}};p.stockQuantity=10000;}
 const b={idBundle:7,revision:2,mode,fixedPrice:mode==='FIXED_PRICE'?4.31:null,components:[{idProduct:2,quantity:1},{idProduct:1,quantity:2}],enabled:true,published:false,startsAt:null,endsAt:null,showCountdown:false,name:'QA'};
 if(mode==='CUSTOM_PRICES'){b.retailPriceOverride=6.11;b.wholesalePriceOverride=4.31;}const reference=mode==='AUTO_WHOLESALE'||mode==='CUSTOM_PRICES'&&tier==='WHOLESALE'?'priceWholesale':'priceSale',price=mode==='CUSTOM_PRICES'?(tier==='RETAIL'?b.retailPriceOverride:b.wholesalePriceOverride):mode==='FIXED_PRICE'?b.fixedPrice:Number((ps[0][reference]*2+ps[1][reference]).toFixed(2));b.prices={retail:{eligible:true,effectivePrice:price},wholesale:{eligible:true,effectivePrice:price}};
 const items=[cart(ps[0],{quantity:2,discountPercent:7.25})],local=projectPos(items,[{key:'b',definition:b,quantity}],ps,tier,3.17,1.29);
 const catalog=new Map(ps.map(p=>[p.idProduct,{idProduct:p.idProduct,retail:p.priceSale,wholesale:p.priceWholesale,cost:0,unitType:p.unitType,saleMode:'STOCK',active:true,categoryActive:true}]));
 const r=serverResolve([{kind:'PRODUCT',id:1,quantity:2,mode:'AUTO',discount:0},{kind:'BUNDLE',id:7,quantity,mode:'AUTO',discount:0}],catalog,[],new Map([[7,b]]),tier,new Date(),{percentages:[7.25,0],globalPercent:3.17});
 const server={...r,pricingType:tier,total:Number((r.total+1.29).toFixed(2)),canCommit:true,availability:r.demand.map(d=>({...d,availableQuantity:10000}))};
 assert.deepEqual(directExpectation(local,1.29),serverExpectation(server,1.29));
});
test('direct expectation excludes clock/labels/cost but detects compensated prices and rule changes',()=>{
 const ps=[product(1),product(2)],q=projectPos(ps.map(p=>cart(p)),[],ps,'RETAIL',0,0),before=directExpectation(q,0);const changed=structuredClone(q);changed.lines[0].unitPrice++;changed.lines[1].unitPrice--;assert.notDeepEqual(directExpectation(changed,0),before);
 const irrelevant={...q,asOf:'2099-01-01',productLabels:[{idProduct:1,name:'Other',imageUrl:null}]};assert.deepEqual(directExpectation(irrelevant,0),before);
});
const {matchingProducts}=await import(compile(resolve(root,'views/businesses-app/module/sales/helpers/product-search.helper.ts')));
test('search current normalized text only, exact barcode first and no stale fallback',()=>{
 const ps=[{...product(1),name:'Auriculares negros',barcode:'555'},{...product(2),name:'Parlante',barcode:'auriculares'},{...product(3),name:'CÁMARA',barcode:'x'}];assert.deepEqual(matchingProducts(ps,'auriculares').map(p=>p.idProduct),[2,1]);assert.deepEqual(matchingProducts(ps,'camara').map(p=>p.idProduct),[3]);assert.deepEqual(matchingProducts(ps,'zz'),[]);assert.deepEqual(matchingProducts(ps,'x').map(p=>p.idProduct),[3]);assert.deepEqual(matchingProducts(ps,''),[]);
});

test('direct expectation weighed rounding and promotion/manual rules match server',()=>{
 for(const manual of [false,true]){
 const p={...product(),unitType:'KG',priceSale:13.37,priceWholesale:10,prices:{retail:{basePrice:13.37,effectivePrice:12,offer:{idPromotion:9,revision:4,mode:'FIXED_PRICE',value:12,tier:'RETAIL',startsAt:null,endsAt:null,showCountdown:false}}}};
 const item=cart(p,{quantity:0.37,discountPercent:5.17,manualUnitPrice:manual?11.39:null}),q=projectPos([item],[],[p],'RETAIL',3.15,1.29),catalog=new Map([[1,{idProduct:1,retail:13.37,wholesale:10,cost:0,unitType:'KG',saleMode:'STOCK',active:true,categoryActive:true}]]),promotion={idPromotion:9,idProduct:1,revision:4,tier:'RETAIL',mode:'FIXED_PRICE',value:12,enabled:true,published:false,startsAt:null,endsAt:null};
 const r=serverResolve([{kind:'PRODUCT',id:1,quantity:0.37,mode:manual?'MANUAL':'AUTO',manualUnitPrice:manual?11.39:undefined,discount:0}],catalog,[promotion],new Map(),'RETAIL',new Date(),{percentages:[5.17],globalPercent:3.15});assert.deepEqual(directExpectation(q,1.29),serverExpectation({...r,pricingType:'RETAIL',canCommit:true,total:Number((r.total+1.29).toFixed(2)),availability:r.demand.map(d=>({...d,availableQuantity:1000}))},1.29));
 }
});
