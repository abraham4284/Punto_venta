import {Decimal as DecimalJs} from "decimal.js";
import type {Product,Tier} from "../types/index.js";
import {CommercialError} from "../types/index.js";
const D=DecimalJs.clone({precision:60,rounding:DecimalJs.ROUND_HALF_UP});
export type PosPolicy={enabled:boolean;type:string;minimumAmount:number|null;minimumQuantity:number|null};
export const posTier=(policy:PosPolicy,customer:{tier:Tier;active:boolean}|null,demand:{idProduct:number;quantity:number}[],catalog:Map<number,Product>):Tier=>{
 if(customer&&!customer.active)throw new CommercialError("CUSTOMER_UNAVAILABLE");
 if(!policy.enabled||!customer)return "RETAIL";
 const valid=policy.type==="AMOUNT"?policy.minimumAmount!=null&&new D(policy.minimumAmount).isFinite()&&new D(policy.minimumAmount).gt(0):policy.type==="QUANTITY"&&Number.isSafeInteger(policy.minimumQuantity)&&Number(policy.minimumQuantity)>0;
 if(!valid)throw new CommercialError("WHOLESALE_DISABLED");
 const all=demand.every(d=>{const p=catalog.get(d.idProduct);return p?.active&&p.categoryActive&&p.wholesale!=null&&new D(p.wholesale).gt(0);});
 if(customer.tier==="WHOLESALE"){if(!all)throw new CommercialError("WHOLESALE_PRICE_MISSING");return "WHOLESALE";}
 if(!all||!demand.length)return "RETAIL";
 const candidate=demand.reduce((sum,d)=>sum.plus(new D(d.quantity).mul(catalog.get(d.idProduct)!.wholesale!).toDecimalPlaces(2)),new D(0));
 const units=demand.reduce((sum,d)=>catalog.get(d.idProduct)?.unitType==="UNIT"?sum.plus(d.quantity):sum,new D(0));
 return (policy.type==="AMOUNT"?candidate.gte(policy.minimumAmount!):units.gte(policy.minimumQuantity!))?"WHOLESALE":"RETAIL";
};
