import DecimalJs from "decimal.js";
import type { CartItem, SalePricingType } from "../types";
import type { BundleCartLine, CommercialQuote, PosProduct, PosBundle, PosBreakdown, PosDefinitionIdentity, CommercialPhysicalLine } from "../types/commercial";
const Decimal = DecimalJs.clone({precision:60,rounding:DecimalJs.ROUND_HALF_UP});
const round=(n:DecimalJs.Value)=>new Decimal(n).toDecimalPlaces(2);
const money=(n:DecimalJs.Value)=>{const value=round(n);if(!value.isFinite()||value.abs().gt("9000000000000"))throw new Error("El importe excede el límite permitido.");return value.toNumber();};
export function projectPos(cart:CartItem[],bundles:BundleCartLine[],products:PosProduct[],tier:SalePricingType,globalPercent:number,deliveryFee:number):CommercialQuote {
 const lines:CommercialPhysicalLine[]=[],breakdown:PosBreakdown[]=[],definitions:PosDefinitionIdentity[]=[],demand=new Map<number,DecimalJs>();
 const add=(id:number,q:DecimalJs.Value)=>demand.set(id,(demand.get(id)??new Decimal(0)).plus(q));
 for(const [intentIndex,p] of cart.entries()){
  const dto=products.find(d=>d.idProduct===p.idProduct),price=dto?.prices[tier==='RETAIL'?'retail':'wholesale'];
  if(!dto?.isActive||!price||price.effectivePrice==null||price.basePrice==null)throw new Error(`Actualizá los precios disponibles de ${p.name}.`);
  const origin=p.manualUnitPrice!=null?'MANUAL':price.offer?'PROMOTION':'BASE',unitPrice=p.manualUnitPrice??price.effectivePrice;
  const gross=round(new Decimal(unitPrice).mul(p.quantity)),line=round(gross.mul(p.discountPercent).div(100));
  const global=origin==='PROMOTION'?new Decimal(0):round(gross.minus(line).mul(globalPercent).div(100));
  breakdown.push({intentIndex,kind:'PRODUCT',id:p.idProduct,quantity:p.quantity,unitPrice,baseUnitPrice:price.basePrice,origin,promotionSavings:origin==='PROMOTION'?money(round(new Decimal(price.basePrice).mul(p.quantity)).minus(gross)):0,lineDiscountAmount:money(line),globalDiscountAmount:money(global),total:money(gross.minus(line).minus(global))});
  lines.push({idProduct:p.idProduct,quantity:p.quantity,unitPrice,discount:money(line.plus(global)),total:money(gross.minus(line).minus(global)),commercialSnapshot:{origin,baseUnitPrice:price.basePrice,promotion:origin==='PROMOTION'?{...price.offer!,idProduct:p.idProduct,tier,enabled:true,published:false}:null,bundle:null}});
  definitions.push({kind:'PRODUCT',id:p.idProduct,revision:origin==='PROMOTION'?price.offer!.revision:null});add(p.idProduct,p.quantity);
 }
 for(const [index,b] of bundles.entries()){
  const dto=b.definition as PosBundle,price=dto.prices?.[tier==='RETAIL'?'retail':'wholesale'];
  if(!dto.enabled||!price?.eligible||price.effectivePrice==null)throw new Error(`${b.definition.name}: el combo no es compatible con la condición actual. Quitalo o ajustá la compra.`);
  const total=money(new Decimal(price.effectivePrice).mul(b.quantity));
  breakdown.push({intentIndex:cart.length+index,kind:'BUNDLE',id:dto.idBundle,quantity:b.quantity,unitPrice:price.effectivePrice,baseUnitPrice:price.effectivePrice,origin:'BUNDLE',promotionSavings:0,lineDiscountAmount:0,globalDiscountAmount:0,total});
  definitions.push({kind:'BUNDLE',id:dto.idBundle,revision:dto.revision,components:dto.components.map(c=>({idProduct:c.idProduct,quantity:c.quantity})).sort((a,b)=>a.idProduct-b.idProduct)});
  const snapshot={...dto,components:dto.components.map(c=>({idProduct:c.idProduct,quantity:c.quantity})),groupKey:`${cart.length+index}:${dto.idBundle}`,quantity:b.quantity,unitPrice:price.effectivePrice,total};
  for(const l of allocatePosBundle(dto,b.quantity,products,price.effectivePrice,tier))lines.push({...l,discount:0,total:money(new Decimal(l.unitPrice).mul(l.quantity)),commercialSnapshot:{origin:'BUNDLE',baseUnitPrice:products.find(p=>p.idProduct===l.idProduct)![dto.mode==='AUTO_WHOLESALE'||dto.mode==='CUSTOM_PRICES'&&tier==='WHOLESALE'?'priceWholesale':'priceSale']!,promotion:null,bundle:snapshot}});
  for(const c of dto.components)add(c.idProduct,new Decimal(c.quantity).mul(b.quantity));
 }
 const availability=[...demand].sort(([a],[b])=>a-b).map(([idProduct,q])=>({idProduct,quantity:q.toNumber(),availableQuantity:products.find(p=>p.idProduct===idProduct)?.stockQuantity??0}));
 const subtotal=breakdown.reduce((a,l)=>a.plus(round(new Decimal(l.unitPrice).mul(l.quantity))),new Decimal(0)),discount=breakdown.reduce((a,l)=>a.plus(l.lineDiscountAmount).plus(l.globalDiscountAmount),new Decimal(0));
 return {signature:'',asOf:products[0]?.asOf??'',pricingVersion:2,pricingType:tier,breakdown,definitions,lines,demand:availability.map(({idProduct,quantity})=>({idProduct,quantity})),availability,subtotal:money(subtotal),discountTotal:money(discount),total:breakdown.length?money(subtotal.minus(discount).plus(deliveryFee)):0,warnings:[],canCommit:breakdown.length>0&&lines.length<=100&&lines.every(l=>l.quantity<=1000000)&&availability.every(a=>new Decimal(a.quantity).lte(a.availableQuantity))};
}
/** Same largest-remainder cent allocation as authoritative v2; equivalence covered against server resolve. */
export function allocatePosBundle(bundle:PosBundle,count:number,products:PosProduct[],price:number,tier:SalePricingType='RETAIL'){
 const rows=[...bundle.components].sort((a,b)=>a.idProduct-b.idProduct).map(c=>{const p=products.find(p=>p.idProduct===c.idProduct);const base=p?.[bundle.mode==='AUTO_WHOLESALE'||bundle.mode==='CUSTOM_PRICES'&&tier==='WHOLESALE'?'priceWholesale':'priceSale'];if(base==null||base<=0)throw new Error('Falta precio maestro de un componente.');const quantity=new Decimal(c.quantity).mul(count);return {idProduct:c.idProduct,quantity,weight:new Decimal(base).mul(quantity),cents:new Decimal(0),remainder:new Decimal(0)};});
 const target=new Decimal(price).mul(count).mul(100),sum=rows.reduce((s,r)=>s.plus(r.weight),new Decimal(0));let assigned=new Decimal(0);
 for(const r of rows){const share=target.mul(r.weight).div(sum);r.cents=share.floor();r.remainder=share.minus(r.cents);assigned=assigned.plus(r.cents);}
 const ranked=[...rows].sort((a,b)=>b.remainder.cmp(a.remainder)||a.idProduct-b.idProduct),remaining=target.minus(assigned).toNumber();if(!Number.isSafeInteger(remaining)||remaining<0||remaining>rows.length)throw new Error('Revisá la asignación del combo.');for(let i=0;i<remaining;i++)ranked[i].cents=ranked[i].cents.plus(1);
 const lines:{idProduct:number;quantity:number;unitPrice:number}[]=[];for(const r of rows){const unit=r.cents.div(r.quantity).floor(),high=r.cents.mod(r.quantity);if(unit.lte(0))throw new Error('El precio del combo no es representable en centavos.');if(r.quantity.minus(high).gt(0))lines.push({idProduct:r.idProduct,quantity:r.quantity.minus(high).toNumber(),unitPrice:unit.div(100).toNumber()});if(high.gt(0))lines.push({idProduct:r.idProduct,quantity:high.toNumber(),unitPrice:unit.plus(1).div(100).toNumber()});}return lines;
}
/** Compare the whole displayed economic projection, including revisions and physical demand. */
export function posEconomicIdentity(q:CommercialQuote):string {
 const definitions=q.definitions??q.breakdown?.map(b=>{
  const l=q.lines.find(l=>b.kind==='PRODUCT'?!l.commercialSnapshot.bundle&&l.idProduct===b.id:l.commercialSnapshot.bundle?.groupKey===`${b.intentIndex}:${b.id}`),s=l?.commercialSnapshot;
  return {kind:b.kind,id:b.id,revision:b.kind==='BUNDLE'?s?.bundle?.revision??null:s?.promotion?.revision??null,...(b.kind==='BUNDLE'?{components:s?.bundle?.components.map(c=>({idProduct:c.idProduct,quantity:c.quantity})).sort((a,b)=>a.idProduct-b.idProduct)}:{})};
 });
 return JSON.stringify({tier:q.pricingType,breakdown:q.breakdown,definitions,availability:[...q.availability].sort((a,b)=>a.idProduct-b.idProduct),subtotal:q.subtotal,discount:q.discountTotal,total:q.total,canCommit:q.canCommit});
}

export const posPromotionPercent=(base:number,effective:number)=>base>0?money(new Decimal(base).minus(effective).div(base).mul(100)):0;

/** Additional whole combos possible after all current physical demand, without reserving stock. */
export function bundleResidualCapacity(bundle:PosBundle,cart:CartItem[],bundles:BundleCartLine[]):number{
 const demand=new Map<number,DecimalJs>();const add=(id:number,q:DecimalJs.Value)=>demand.set(id,(demand.get(id)??new Decimal(0)).plus(q));
 for(const p of cart)add(p.idProduct,p.quantity);for(const b of bundles)for(const c of b.definition.components)add(c.idProduct,new Decimal(c.quantity).mul(b.quantity));
 if(!bundle.components.length)return 0;const existing=bundles.find(b=>b.definition.idBundle===bundle.idBundle);if(!existing&&cart.length+bundles.length>=100)return 0;let capacity=Decimal.max(new Decimal(1000000).minus(existing?.quantity??0),0);
 for(const c of bundle.components){if(!c.product||!c.product.isActive||!Number.isSafeInteger(c.quantity)||c.quantity<=0)return 0;const residual=Decimal.max(new Decimal(c.product.stockQuantity).minus(demand.get(c.idProduct)??0),0).div(c.quantity).floor();capacity=Decimal.min(capacity,residual);}
 return capacity.toNumber();
}

export const productResidualStock=(product:Pick<PosProduct,'idProduct'|'stockQuantity'>,cart:CartItem[],bundles:BundleCartLine[])=>{
 const demand=bundles.reduce((sum,b)=>sum.plus(b.definition.components.reduce((n,c)=>c.idProduct===product.idProduct?n.plus(new Decimal(c.quantity).mul(b.quantity)):n,new Decimal(0))),new Decimal(cart.find(p=>p.idProduct===product.idProduct)?.quantity??0));
 return Decimal.max(0,new Decimal(product.stockQuantity).minus(demand)).toNumber();
};
