import DecimalJs from "decimal.js";
import type { CartItem, SalePricingType } from "../types";
import type { BundleCartLine, CommercialQuote, PosProduct, PosBundle, PosBreakdown, PosDefinitionIdentity } from "../types/commercial";
const Decimal = DecimalJs.clone({precision:60,rounding:DecimalJs.ROUND_HALF_UP});
const round=(n:DecimalJs.Value)=>new Decimal(n).toDecimalPlaces(2);
const money=(n:DecimalJs.Value)=>{const value=round(n);if(!value.isFinite()||value.abs().gt("9000000000000"))throw new Error("El importe excede el límite permitido.");return value.toNumber();};
export function projectPos(cart:CartItem[],bundles:BundleCartLine[],products:PosProduct[],tier:SalePricingType,globalPercent:number,deliveryFee:number):CommercialQuote {
 const breakdown:PosBreakdown[]=[],definitions:PosDefinitionIdentity[]=[],demand=new Map<number,DecimalJs>();
 const add=(id:number,q:DecimalJs.Value)=>demand.set(id,(demand.get(id)??new Decimal(0)).plus(q));
 for(const [intentIndex,p] of cart.entries()){
  const dto=products.find(d=>d.idProduct===p.idProduct),price=dto?.prices[tier==='RETAIL'?'retail':'wholesale'];
  if(!dto?.isActive||!price||price.effectivePrice==null||price.basePrice==null)throw new Error(`Actualizá los precios disponibles de ${p.name}.`);
  const origin=p.manualUnitPrice!=null?'MANUAL':price.offer?'PROMOTION':'BASE',unitPrice=p.manualUnitPrice??price.effectivePrice;
  const gross=round(new Decimal(unitPrice).mul(p.quantity)),line=round(gross.mul(p.discountPercent).div(100));
  const global=origin==='PROMOTION'?new Decimal(0):round(gross.minus(line).mul(globalPercent).div(100));
  breakdown.push({intentIndex,kind:'PRODUCT',id:p.idProduct,quantity:p.quantity,unitPrice,baseUnitPrice:price.basePrice,origin,promotionSavings:origin==='PROMOTION'?money(round(new Decimal(price.basePrice).mul(p.quantity)).minus(gross)):0,lineDiscountAmount:money(line),globalDiscountAmount:money(global),total:money(gross.minus(line).minus(global))});
  definitions.push({kind:'PRODUCT',id:p.idProduct,revision:origin==='PROMOTION'?price.offer!.revision:null});add(p.idProduct,p.quantity);
 }
 for(const [index,b] of bundles.entries()){
  const dto=b.definition as PosBundle,price=dto.prices?.[tier==='RETAIL'?'retail':'wholesale'];
  if(!dto.enabled||!price?.eligible||price.effectivePrice==null)throw new Error(`${b.definition.name}: el combo no es compatible con la condición actual. Quitalo o ajustá la compra.`);
  const total=money(new Decimal(price.effectivePrice).mul(b.quantity));
  breakdown.push({intentIndex:cart.length+index,kind:'BUNDLE',id:dto.idBundle,quantity:b.quantity,unitPrice:price.effectivePrice,baseUnitPrice:price.effectivePrice,origin:'BUNDLE',promotionSavings:0,lineDiscountAmount:0,globalDiscountAmount:0,total});
  definitions.push({kind:'BUNDLE',id:dto.idBundle,revision:dto.revision,components:dto.components.map(c=>({idProduct:c.idProduct,quantity:c.quantity})).sort((a,b)=>a.idProduct-b.idProduct)});
  for(const c of dto.components)add(c.idProduct,new Decimal(c.quantity).mul(b.quantity));
 }
 const availability=[...demand].sort(([a],[b])=>a-b).map(([idProduct,q])=>({idProduct,quantity:q.toNumber(),availableQuantity:products.find(p=>p.idProduct===idProduct)?.stockQuantity??0}));
 const subtotal=breakdown.reduce((a,l)=>a.plus(round(new Decimal(l.unitPrice).mul(l.quantity))),new Decimal(0)),discount=breakdown.reduce((a,l)=>a.plus(l.lineDiscountAmount).plus(l.globalDiscountAmount),new Decimal(0));
 return {signature:'',asOf:products[0]?.asOf??'',pricingVersion:2,pricingType:tier,breakdown,definitions,lines:[],demand:availability.map(({idProduct,quantity})=>({idProduct,quantity})),availability,subtotal:money(subtotal),discountTotal:money(discount),total:breakdown.length?money(subtotal.minus(discount).plus(deliveryFee)):0,warnings:[],canCommit:breakdown.length>0&&breakdown.length<=100&&availability.every(a=>new Decimal(a.quantity).lte(a.availableQuantity))};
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
