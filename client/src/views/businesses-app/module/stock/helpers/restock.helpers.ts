import {purchaseQuantity,amount,Decimal,money} from "../../purchases/helpers/purchase-math.helper";
import type { CriticalStockReportResponse } from "../types/stock.types";

export const restockKey = (item: { idProduct: number; idDeposit: number; }) => `${item.idProduct}-${item.idDeposit}`;
export const restockQuantity=purchaseQuantity;
export const restockSnapshot = (row: CriticalStockReportResponse) => {
  const shortageQuantity = Math.max(Number((row.stockMin - row.quantity).toFixed(3)), 0);
  const purchaseQuantity = shortageQuantity || 1;
  return {
    costDraft:row.priceCost>0?String(row.priceCost):"", referenceCost:row.priceCost>0?row.priceCost:null, costCheckedAt:new Date().toISOString() as string|null,
    idBusiness: row.idBusiness, idProduct: row.idProduct, idDeposit: row.idDeposit,
    productName: row.productName, barcode: row.barcode, imageUrl: row.imageUrl,
    idProductCategory: row.idProductCategory, categoryName: row.categoryName,
    depositName: row.depositName, unitType: row.unitType, currentStock: row.quantity,
    stockMin: row.stockMin, shortageQuantity, purchaseQuantity, quantityDraft: String(purchaseQuantity),
  };
};
export type RestockItem = Omit<ReturnType<typeof restockSnapshot>, "purchaseQuantity"> & { purchaseQuantity: number | null; };
export type RestockReport = { items: RestockItem[]; businessName: string; createdAt: Date; budget?:string; includePhotos?:boolean; kind?:"purchase"|"restock"; supplier?:string; observation?:string; purchaseTotals?:{subtotal:number;discountTotal:number;total:number;globalDiscount:number;itemDiscount:number;roundingAdjustment?:number;details:{idProduct:number;idDeposit:number;discountAmount:number;subtotal:number}[]}; };
export const restockNumber = (value: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 }).format(value);

export const restockMath=(items:RestockItem[])=>{let total=new Decimal(0);const units:Record<string,number>={};let valid=items.length>0;for(const p of items){const cost=amount(p.costDraft??''),q=restockQuantity(p.quantityDraft,p.unitType);if(cost===null||q===null||new Decimal(q).mul(cost).gt(9e12)){valid=false;continue;}total=total.plus(new Decimal(q).mul(cost));units[p.unitType]=new Decimal(units[p.unitType]??0).plus(q).toNumber();}return {total:money(total),valid:valid&&total.lte(9e12),units,products:new Set(items.map(p=>p.idProduct)).size};};
