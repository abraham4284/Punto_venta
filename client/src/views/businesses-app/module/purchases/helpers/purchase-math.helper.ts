import DecimalJs from "decimal.js";
import type {PurchaseCartItem} from "../types";
export const Decimal=DecimalJs.clone({precision:60,rounding:DecimalJs.ROUND_HALF_UP});
export const money=(value:DecimalJs.Value)=>new Decimal(value).toDecimalPlaces(2).toNumber();
export const amount=(text:string,positive=true):number|null=>{if(!/^\d+(?:[.,]\d{1,2})?$/.test(text.trim()))return null;const n=new Decimal(text.trim().replace(',','.'));return n.isFinite()&&n.gte(positive?0.01:0)&&n.lte('9000000000000')?n.toNumber():null;};
export const purchaseQuantity=(text:string,unit:string):number|null=>{const n=amount(text);return n!==null&&n<=1000000&&(unit!=='UNIT'||Number.isInteger(n))?n:null;};
export const itemKey=(p:{idProduct:number;idDeposit:number})=>`${p.idProduct}-${p.idDeposit}`;
export const lineMath=(p:Pick<PurchaseCartItem,'quantity'|'unitPrice'|'discountAmount'|'unitType'>)=>{
 const valid=purchaseQuantity(String(p.quantity),p.unitType)!==null&&amount(String(p.unitPrice))!==null&&amount(String(p.discountAmount),false)!==null;
 const gross=valid?new Decimal(p.quantity).mul(p.unitPrice):new Decimal(0);
 return {valid:valid&&gross.lte(9e12)&&gross.gte(p.discountAmount),gross:money(gross),subtotal:valid&&gross.gte(p.discountAmount)?money(gross.minus(p.discountAmount)):null};
};
/** Header gross rounds once; each physical line rounds independently as the existing API requires. */
export const purchaseMath=(cart:PurchaseCartItem[],percent='0')=>{
 const pct=amount(percent,false);const lines=cart.map(lineMath);const valid=cart.length>0&&cart.length<=100&&pct!==null&&pct<=100&&lines.every(l=>l.valid);
 if(!valid)return {valid:false,subtotal:0,itemDiscount:0,globalDiscount:0,discountTotal:0,total:0,roundingAdjustment:0,details:[] as {idProduct:number;idDeposit:number;quantity:number;unitPrice:number;discountAmount:number;subtotal:number}[]};
 const gross=cart.reduce((s,p)=>s.plus(new Decimal(p.quantity).mul(p.unitPrice)),new Decimal(0)),itemDiscount=cart.reduce((s,p)=>s.plus(p.discountAmount),new Decimal(0));
 const base=gross.minus(itemDiscount),globalDiscount=money(base.mul(pct!).div(100));
 // Largest remainder in cents, stable original line order; never allocate beyond each net line.
 const allocations=cart.map((p,index)=>{const net=new Decimal(p.quantity).mul(p.unitPrice).minus(p.discountAmount),exact=base.gt(0)?net.mul(globalDiscount).div(base).mul(100):new Decimal(0);return {index,cents:exact.floor().toNumber(),fraction:exact.minus(exact.floor()).toNumber()};});
 let remaining=new Decimal(globalDiscount).mul(100).minus(allocations.reduce((s,a)=>s+a.cents,0)).toNumber();
 for(const a of [...allocations].sort((a,b)=>b.fraction-a.fraction||a.index-b.index)){if(remaining<=0)break;a.cents++;remaining--;}
 const details=cart.map((p,i)=>{const discountAmount=money(new Decimal(p.discountAmount).plus(new Decimal(allocations[i].cents).div(100)));return {idProduct:p.idProduct,idDeposit:p.idDeposit,quantity:p.quantity,unitPrice:p.unitPrice,discountAmount,subtotal:money(new Decimal(p.quantity).mul(p.unitPrice).minus(discountAmount))};});
 const subtotal=money(gross),discountTotal=money(details.reduce((s,p)=>s.plus(p.discountAmount),new Decimal(0)));
 return {valid:subtotal<=9e12&&details.every(d=>d.subtotal>=0&&new Decimal(d.quantity).mul(d.unitPrice).gte(d.discountAmount)),subtotal,itemDiscount:money(itemDiscount),globalDiscount,discountTotal,total:money(new Decimal(subtotal).minus(discountTotal)),roundingAdjustment:money(new Decimal(subtotal).minus(discountTotal).minus(details.reduce((s,p)=>s.plus(p.subtotal),new Decimal(0)))),details};
};
export const budgetMath=(budget:string,total:number,complete=true)=>{const value=amount(budget),used=value===null?null:new Decimal(total).div(value).mul(100).toNumber(),excess=value===null?0:Decimal.max(0,new Decimal(total).minus(value)).toNumber();return {budget:value,total,complete,used,excess,remaining:value===null?null:money(new Decimal(value).minus(total)),status:!complete||value===null?'INCOMPLETE':excess>0?'OVER':used!>=90?'WARNING':'OK'};};
