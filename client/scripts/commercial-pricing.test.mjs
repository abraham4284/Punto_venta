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


const helpers=await import(compile(resolve(commercial,'helpers/commercial.helpers.ts')));
const api=await import(compile(resolve(commercial,'api/commercial.api.ts')));
const {CommercialWindowFields}=await import(compile(resolve(commercial,'components/CommercialWindowFields.tsx')));
const {CommercialFigures}=await import(compile(resolve(commercial,'components/CommercialFigures.tsx')));
const initial=(kind='bundles')=>helpers.draftDefinition(kind,null);
const bundle=()=>({...initial(),name:'Combo de prueba',slug:'combo-prueba',mode:'FIXED_PRICE',fixedPrice:'9660,00',components:[{idProduct:1,quantity:1},{idProduct:2,quantity:2}]});
const promotion=()=>({...initial('product-promotions'),idProduct:'1',tier:'WHOLESALE',mode:'FIXED_PRICE',value:'13000'});
const p=(id,extra={})=>({idProduct:id,name:'Producto '+id,barcode:null,slug:'producto-'+id,imageUrl:null,retail:17000,wholesale:14000,cost:10000,unitType:'UNIT',saleMode:'stock',isActive:true,depositId:3,stock:100,...extra});
for(const kind of ['bundles','product-promotions'])test(`draft ${kind} defaults disabled/private without dates/consent`,()=>{assert.equal(initial(kind).enabled,false);assert.equal(initial(kind).published,false);assert.equal(initial(kind).confirmBelowCost,false);assert.equal(initial(kind).startLocal,'');assert.equal(initial(kind).endLocal,'');});
for(const [name,expected] of [['Cuidado personal','cuidado-personal'],['Árbol & Té 100','arbol-te-100'],['  Perfume   Nº9  ','perfume-n-9']])test(`slug ${name}`,()=>assert.equal(helpers.slugSuggestion(name),expected));
for(const zone of ['UTC','America/Argentina/Tucuman','Asia/Tokyo'])test(`commercial UTC roundtrip under ${zone}`,()=>{const old=process.env.TZ;try{process.env.TZ=zone;for(const [iso,local] of [['2026-12-05T00:15:00Z','2026-12-04T21:15:00'],['2027-01-01T02:59:59Z','2026-12-31T23:59:59'],['2026-12-01T03:00:00Z','2026-12-01T00:00:00']]){assert.equal(helpers.businessInputFromIso(iso),local);const body=helpers.buildDefinitionInput('product-promotions',{...promotion(),startLocal:local});assert.equal(body.startsAt,new Date(iso).toISOString());}assert.equal(helpers.inclusiveDayEnd('2026-12-14'),'2026-12-15T03:00:00.000Z');assert.equal(helpers.inclusiveDayEnd('2026-12-31'),'2027-01-01T03:00:00.000Z');}finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}});
for(const date of ['2026-02-30T12:00:00Z','2026-12-05T24:00:00Z','2026-12-05T12:00','garbage'])test(`invalid instant ${date}`,()=>assert.throws(()=>helpers.businessInputFromIso(date)));
for(const date of ['2026-02-30','2026-13-01','2026-1-1',''])test(`invalid inclusive civil date ${date}`,()=>assert.throws(()=>helpers.inclusiveDayEnd(date)));
for(const [window,expected] of [[{enabled:false},'DISABLED'],[{enabled:true,startsAt:'2026-12-07T00:00:00Z'},'SCHEDULED'],[{enabled:true,startsAt:'2026-12-06T00:00:00Z'},'ACTIVE'],[{enabled:true,endsAt:'2026-12-06T00:00:00Z'},'EXPIRED']])test(`state ${expected}`,()=>assert.equal(helpers.windowState({startsAt:null,endsAt:null,...window},new Date('2026-12-06T00:00:00Z')),expected));
test('payload whitelist never sends IDs, actor, cost, preview, revision or UI fields',()=>{const body=helpers.buildDefinitionInput('bundles',{...bundle(),idBusiness:99,idUser:1,revision:7,cost:100,preview:{},ui:true});assert.deepEqual(Object.keys(body).sort(),['name','slug','description','imageUrl','mode','fixedPrice','components','enabled','published','startsAt','endsAt','showCountdown','confirmBelowCost'].sort());assert.equal(body.fixedPrice,9660);assert.equal(body.description,null);assert.equal(body.imageUrl,null);});
for(const mode of ['AUTO_RETAIL','AUTO_WHOLESALE'])test(`auto ${mode} serializes null fixedPrice`,()=>assert.equal(helpers.buildDefinitionInput('bundles',{...bundle(),mode}).fixedPrice,null));
for(const text of ['13000,50','13000.50'])test(`promotion comma/dot ${text}`,()=>assert.equal(helpers.buildDefinitionInput('product-promotions',{...promotion(),value:text}).value,13000.5));
for(const text of ['','1e3','13.000,50','13,000.50','-1','0','1.001','Infinity'])test(`reject invalid monetary value ${text}`,()=>assert.throws(()=>helpers.buildDefinitionInput('product-promotions',{...promotion(),value:text})));
for(const components of [[],[{idProduct:1,quantity:1},{idProduct:1,quantity:2}],[{idProduct:1,quantity:1.5}],[{idProduct:1,quantity:0}],[{idProduct:1,quantity:1000001}]])test(`reject invalid bundle components ${JSON.stringify(components)}`,()=>assert.throws(()=>helpers.buildDefinitionInput('bundles',{...bundle(),components})));
for(const value of ['0','100','100.01'])test(`invalid percentage ${value}`,()=>assert.throws(()=>helpers.buildDefinitionInput('product-promotions',{...promotion(),mode:'PERCENTAGE',value})));
test('reject invalid interval and countdown without end; partial/open windows work',()=>{assert.throws(()=>helpers.buildDefinitionInput('bundles',{...bundle(),startLocal:'2026-12-07T12:00',endLocal:'2026-12-06T12:00'}));assert.throws(()=>helpers.buildDefinitionInput('bundles',{...bundle(),showCountdown:true}));for(const window of [{startLocal:'2026-12-06T12:00'},{endLocal:'2026-12-07T12:00'},{}])assert.ok(helpers.buildDefinitionInput('bundles',{...bundle(),...window}));});
test('wholesale promo 14000 to 13000 has real 7.14%, retail stays 17000',()=>{const estimate=helpers.estimateDefinition('product-promotions',promotion(),new Map([[1,p(1)]]),true,3);assert.equal(estimate.retail,17000);assert.equal(estimate.wholesale,14000);assert.equal(estimate.effective,13000);assert.equal(estimate.discountPercentage,7.14);assert.equal(estimate.invalidOffer,false);});
test('retail promo compares retail, not wholesale; percent uses same tier',()=>{const catalog=new Map([[1,p(1)]]);assert.equal(helpers.estimateDefinition('product-promotions',{...promotion(),tier:'RETAIL',value:'15000'},catalog,true,3).discountPercentage,11.76);assert.equal(helpers.estimateDefinition('product-promotions',{...promotion(),mode:'PERCENTAGE',value:'10'},catalog,true,3).effective,12600);});
test('missing wholesale cannot invent an estimate',()=>{const r=helpers.estimateDefinition('product-promotions',promotion(),new Map([[1,p(1,{wholesale:null})]]),true,3);assert.equal(r.effective,null);assert.equal(r.discountPercentage,null);});
test('base becoming cheaper invalidates promotion without changing master',()=>{const product=p(1,{wholesale:12000}),r=helpers.estimateDefinition('product-promotions',promotion(),new Map([[1,product]]),true,3);assert.equal(r.invalidOffer,true);assert.equal(r.discountPercentage,null);assert.equal(product.wholesale,12000);});
test('bundle finance illustration exact 9660/6460 and zero-cost markup',()=>{const draft={...bundle(),components:[{idProduct:1,quantity:1}]};const catalog=new Map([[1,p(1,{cost:6460})]]);const r=helpers.estimateDefinition('bundles',draft,catalog,true,3);assert.equal(r.profit,3200);assert.equal(r.margin,33.13);assert.equal(r.markup,49.54);assert.equal(helpers.estimateDefinition('bundles',draft,new Map([[1,p(1,{cost:0})]]),true,3).markup,null);});
test('cost permission denies finance even if master technically includes it',()=>{const r=helpers.estimateDefinition('bundles',bundle(),new Map([[1,p(1)],[2,p(2)]]),false,3);for(const key of ['cost','profit','margin','markup'])assert.equal(r[key],null);assert.equal(r.belowCost,false);});
test('unknown product/cost cannot produce a fictitious zero-profit estimate',()=>{const r=helpers.estimateDefinition('bundles',bundle(),new Map([[1,p(1)]]),true,3);assert.equal(r.cost,null);assert.equal(r.profit,null);assert.equal(r.capacity,null);});
test('capacity 100/100/40 with two units required is 20, other deposit unknown',()=>{const draft={...bundle(),components:[{idProduct:1,quantity:1},{idProduct:2,quantity:1},{idProduct:3,quantity:2}]};const catalog=new Map([[1,p(1)],[2,p(2)],[3,p(3,{stock:40})]]);assert.equal(helpers.estimateDefinition('bundles',draft,catalog,true,3).capacity,20);assert.equal(helpers.estimateDefinition('bundles',draft,catalog,true,9).capacity,null);});
for(const change of [{isActive:false},{unitType:'KG'},{saleMode:'on_order'},{stock:null}])test(`invalid/unknown component stock ${JSON.stringify(change)}`,()=>assert.equal(helpers.estimateDefinition('bundles',bundle(),new Map([[1,p(1,change)],[2,p(2)]]),true,3).capacity,null));
test('temporarily empty quantity cannot display Infinity capacity',()=>{const r=helpers.estimateDefinition('bundles',{...bundle(),components:[{idProduct:1,quantity:0}]},new Map([[1,p(1)]]),true,3);assert.equal(r.capacity,null);assert.equal(r.profit,null);});
test('errors keep fields and never expose server SQL messages',()=>{const r=helpers.commercialFailure({response:{status:400,data:{message:'SQL SECRET',errors:[{field:'components.0.quantity',message:'Cantidad inválida'}]}}});assert.equal(r.fields['components.0.quantity'],'Cantidad inválida');assert.ok(!r.message.includes('SQL SECRET'));assert.match(helpers.commercialFailure({response:{status:409,data:{code:'PROMOTION_OVERLAP'}}}).message,/otra promoción/);assert.match(helpers.commercialFailure({response:{status:403}}).message,/permiso/);assert.ok(helpers.commercialFailure(null).message);});
test('window DOM has associated labels, separate flags and disabled activation',()=>{const html=renderToStaticMarkup(createElement(CommercialWindowFields,{draft:bundle(),disabled:false,onChange:()=>{}}));assert.match(html,/for="commercial-start"/);assert.match(html,/for="commercial-end"/);assert.match(html,/type="checkbox" disabled=""/);assert.match(html,/fin excluido/);assert.match(html,/provisional/);});
test('server preview renders persisted asOf and null percentages without invented values',()=>{const html=renderToStaticMarkup(createElement(CommercialFigures,{preview:{asOf:'2026-12-05T00:15:00Z',state:'DISABLED',effectivePrice:9660,cost:0,grossProfit:9660,marginPercentage:100,markupPercentage:null,warnings:['BELOW_COST'],stockAvailable:20}}));assert.match(html,/No disponible/);assert.match(html,/04\/12\/2026/);assert.match(html,/21:15/);assert.match(html,/20.*combos/);});
test('relative API paths, full PUT, bounded list and abort supported',async()=>{const controller=new AbortController();const list=await api.listDefinitionsRequest('bundles',{page:2,search:'Cuidado'},controller.signal);assert.equal(list.url,'/bundles');assert.deepEqual(list.options.params,{page:2,search:'Cuidado',limit:20});assert.equal(list.options.signal,controller.signal);const body=helpers.buildDefinitionInput('bundles',bundle());assert.deepEqual(await api.saveDefinitionRequest('bundles',9,body),{method:'PUT',url:'/bundles/9',body});assert.equal((await api.saveDefinitionRequest('bundles',null,body)).method,'POST');assert.equal((await api.archiveDefinitionRequest('product-promotions',4)).url,'/product-promotions/4');assert.deepEqual((await api.previewDefinitionRequest('bundles',9,3,'RETAIL')).options.params,{idDeposit:3,pricingType:'RETAIL'});});

test("commercial percentages use locale without inventing missing values",()=>{assert.equal(helpers.formatCommercialPercentage(7.14),"7,14%");assert.equal(helpers.formatCommercialPercentage(0),"0%");assert.equal(helpers.formatCommercialPercentage(null),"No disponible");});
