import {z} from "zod";
import {performance} from "node:perf_hooks";
import {operationNow,sqlUtc} from "@/helpers/business-time.helper.js";
import {rows,product,products,promotions,bundles,stock,transaction} from "./commercial-data.js";
import type {Db} from "./commercial-data.js";
import {allocate,basePrice,bundlePrice,bundleCapacity,promotionPrice} from "../helpers/pricing.js";
import {CommercialError} from "../types/index.js";
import type {Product,Promotion,Tier,Bundle} from "../types/index.js";
export const posReadSchema=z.object({idDeposit:z.coerce.number().int().positive(),page:z.coerce.number().int().min(1).max(100000).default(1),limit:z.coerce.number().int().min(1).max(100).default(50),search:z.string().trim().max(150).default(""),ids:z.string().max(1100).regex(/^\d+(,\d+)*$/).transform(v=>v.split(',').map(Number)).refine(ids=>ids.length<=100&&ids.every(n=>Number.isSafeInteger(n)&&n>0&&n<=2147483647)).optional()}).strict();
const boundary=(offers:{enabled:boolean;startsAt:string|null;endsAt:string|null}[],now:Date)=>offers.filter(o=>o.enabled).flatMap(o=>[o.startsAt,o.endsAt]).filter((v):v is string=>v!=null&&Date.parse(v)>now.getTime()).sort()[0]??null;
export const posProduct=(p:Product,barcode:string|null,quantity:number,offers:Promotion[],deposit:number,now:Date)=>{
 const price=(tier:Tier)=>{try{const active=offers.filter(o=>o.idProduct===p.idProduct&&o.tier===tier&&promotionPrice(p,o,now));if(active.length>1)throw new CommercialError("PROMOTION_OVERLAP");const rule=active[0],offer=rule?promotionPrice(p,rule,now):null;return {basePrice:basePrice(p,tier),effectivePrice:offer?.effectivePrice??basePrice(p,tier),offer:offer?{...offer,revision:rule.revision,mode:rule.mode,value:rule.value}:null,reason:null};}catch(e){return {basePrice:null,effectivePrice:null,offer:null,reason:e instanceof CommercialError?e.code:"UNAVAILABLE"};}};
 return {idProduct:p.idProduct,name:p.name,barcode,imageUrl:p.imageUrl,unitType:p.unitType,saleMode:p.saleMode,isActive:p.active&&p.categoryActive,idDeposit:deposit,stockQuantity:quantity,priceSale:p.retail,priceWholesale:p.wholesale,prices:{retail:price("RETAIL"),wholesale:price("WHOLESALE")},asOf:now.toISOString(),nextPriceChangeAt:boundary(offers.filter(o=>o.idProduct===p.idProduct),now)};
};
export const barcodeReadSchema=z.object({idDeposit:z.coerce.number().int().positive().max(2147483647),barcode:z.string().trim().min(1).max(100)}).strict();
// Cost is deliberately absent from this read projection; posProduct never uses it.
const projection=`p.idProduct,p.name,p.slug,p.barcode,p.image_url,p.price_sale,p.price_wholesale,p.unit_type,p.sale_mode,p.is_active,c.is_active AS category_active,COALESCE(s.quantity,0) AS stock_quantity`;
async function productRead(business:number,f:z.infer<typeof posReadSchema>|z.infer<typeof barcodeReadSchema>,exact:boolean){return transaction(async function readProducts(connection){
 let queries=0;const start=performance.now();const db:Db=new Proxy(connection,{get(target,key,receiver){if(key==='query')return(...args:unknown[])=>{queries++;return Reflect.apply(target.query,target,args);};return Reflect.get(target,key,receiver);}});
 const now=operationNow();
 await stock(db,business,f.idDeposit,[]);
 const common=`FROM products p JOIN product_categories c ON c.idBusiness=p.idBusiness AND c.idProductCategory=p.idProductCategory`;
 const join=` LEFT JOIN stock s ON s.idBusiness=p.idBusiness AND s.idProduct=p.idProduct AND s.idDeposit=?`;
 const active=`p.idBusiness=? AND p.is_active=1 AND c.is_active=1 AND p.sale_mode='STOCK'`;
 let page;let total=0;
 if('barcode' in f){
  page=await rows(db,`SELECT ${projection} ${common}${join} WHERE ${active} AND p.barcode=? LIMIT 2`,[f.idDeposit,business,f.barcode]);
  if(page.length>1)throw new CommercialError('BARCODE_AMBIGUOUS',409);
  // Preserve scanner string semantics while using the tenant/barcode index to find candidates.
  page=page.filter(r=>String(r.barcode).trim()===f.barcode);
 }else{
  const predicate=`${active} AND (?='' OR p.name LIKE CONCAT('%',?,'%') OR p.barcode=?) ${f.ids?'AND p.idProduct IN (?)':''}`;
  const args=[business,f.search,f.search,f.search,...(f.ids?[f.ids]:[])];
  total=Number((await rows(db,`SELECT COUNT(*) AS n ${common} WHERE ${predicate}`,args))[0].n);
  page=total?await rows(db,`SELECT ${projection} ${common}${join} WHERE ${predicate} ORDER BY (p.barcode=? AND ?<>'') DESC,p.name,p.idProduct LIMIT ? OFFSET ?`,[f.idDeposit,...args,f.search,f.search,f.limit,(f.page-1)*f.limit]):[];
 }
 const offers=await promotions(db,business,page.map(r=>Number(r.idProduct)));
 const items=page.map(r=>posProduct(product({...r,price_cost:0}),r.barcode??null,Number(r.stock_quantity),offers,f.idDeposit,now));
 const meta={asOf:now.toISOString(),nextPriceChangeAt:boundary(offers,now)};
 return {data:exact?{found:items.length===1,product:items[0]??null,...meta}:{items,pagination:{page:'page' in f?f.page:1,limit:'limit' in f?f.limit:1,totalRecords:total,totalPages:Math.max(1,Math.ceil(total/('limit' in f?f.limit:1)))},...meta},metrics:{queries,durationMs:performance.now()-start}};
},true);}
export function posByBarcode(business:number,filter:z.infer<typeof barcodeReadSchema>){return productRead(business,filter,true);}
export const posCatalog=async(business:number,kind:"products"|"bundles",filter:z.infer<typeof posReadSchema>)=>kind==='products'?productRead(business,filter,false):transaction(async connection=>{
 let queries=0;const start=performance.now();const db:Db=new Proxy(connection,{get(target,key,receiver){if(key==='query')return(...args:unknown[])=>{queries++;return Reflect.apply(target.query,target,args);};return Reflect.get(target,key,receiver);}});
 const now=operationNow(),date=sqlUtc(now),f=filter;
 const balancesCheck=await stock(db,business,f.idDeposit,[]);void balancesCheck;
 const predicate=`FROM product_bundles p WHERE p.idBusiness=? AND p.enabled=1 AND (p.starts_at IS NULL OR p.starts_at<=?) AND (p.ends_at IS NULL OR p.ends_at>?) AND (?='' OR p.name LIKE CONCAT('%',?,'%')) ${f.ids?'AND p.idBundle IN (?)':''}`;
 const args=[business,date,date,f.search,f.search,...(f.ids?[f.ids]:[])];
 const [count]=await rows(db,`SELECT COUNT(*) AS n ${predicate}`,args);
 const page=await rows(db,`SELECT p.idBundle ${predicate} ORDER BY p.name,p.idBundle LIMIT ? OFFSET ?`,[...args,f.limit,(f.page-1)*f.limit]);
 const definitions=await bundles(db,business,page.map(r=>Number(r.idBundle)));
 const ids=[...new Set([...definitions.values()].flatMap(b=>b.components.map((c:{idProduct:number})=>c.idProduct)))];
 const catalog=await products(db,business,ids),offers=await promotions(db,business,ids),stocks=await stock(db,business,f.idDeposit,ids,false,true);
 const dto=(p:Product)=>posProduct(p,p.barcode??null,stocks.get(p.idProduct)??0,offers,f.idDeposit,now);
 const dualWholesaleEnabled=[...definitions.values()].some(b=>b.mode==='CUSTOM_PRICES')?!!(await rows(db,'SELECT wholesale_enabled FROM businesses WHERE idBusiness=?',[business]))[0]?.wholesale_enabled:true;
 const items=page.map(r=>definitions.get(Number(r.idBundle))).filter((b):b is Bundle=>!!b).map(b=>{
 const tier=(t:Tier)=>{try{if(b.mode==='CUSTOM_PRICES'&&t==='WHOLESALE'&&!dualWholesaleEnabled)throw new CommercialError('WHOLESALE_DISABLED');allocate(b,1,catalog,t);return {eligible:true,effectivePrice:bundlePrice(b,catalog,t),reason:null};}catch(e){return {eligible:false,effectivePrice:null,reason:e instanceof CommercialError?e.code:'UNAVAILABLE'};}};
 return {...b,prices:{retail:tier('RETAIL'),wholesale:tier('WHOLESALE')},components:b.components.map((c:{idProduct:number;quantity:number})=>({idProduct:c.idProduct,quantity:c.quantity,product:catalog.get(c.idProduct)?dto(catalog.get(c.idProduct)!):null})),capacity:bundleCapacity(b,catalog,stocks),asOf:now.toISOString(),nextPriceChangeAt:boundary([b],now)};});
 const active=kind==='bundles'?(await rows(db,'SELECT COUNT(*) AS n FROM product_bundles WHERE idBusiness=? AND enabled=1 AND (starts_at IS NULL OR starts_at<=?) AND (ends_at IS NULL OR ends_at>?)',[business,date,date]))[0].n:null;
 const nextBundle=kind==='bundles'?(await rows(db,"SELECT MIN(changeAt) AS nextAt FROM (SELECT starts_at AS changeAt FROM product_bundles WHERE idBusiness=? AND enabled=1 AND starts_at>? UNION ALL SELECT ends_at AS changeAt FROM product_bundles WHERE idBusiness=? AND enabled=1 AND ends_at>?) upcoming",[business,date,business,date]))[0]?.nextAt:null;
 const nextChange=[boundary([...offers,...definitions.values()],now),nextBundle instanceof Date?nextBundle.toISOString():null].filter((s):s is string=>s!=null).sort()[0]??null;
 return {data:{items,pagination:{page:f.page,limit:f.limit,totalRecords:Number(count.n),totalPages:Math.max(1,Math.ceil(Number(count.n)/f.limit))},hasActiveBundles:active==null?undefined:Number(active)>0,asOf:now.toISOString(),nextPriceChangeAt:nextChange},metrics:{queries,durationMs:performance.now()-start}};
},true);
