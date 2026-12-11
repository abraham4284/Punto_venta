import type {SaleSelectableProduct} from "../types";
export const normalizeProductSearch=(text:string)=>text.trim().replace(/\s+/g," ").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export const productResultKey=(text:string,page=1)=>`${normalizeProductSearch(text)}:${page}`;
export function matchingProducts<T extends SaleSelectableProduct>(products:T[],text:string){
 const value=normalizeProductSearch(text);if(!value)return [];
 return products.filter(p=>p.isActive&&(normalizeProductSearch(p.barcode??'')===value||value.length>=2&&(normalizeProductSearch(p.name).includes(value)||normalizeProductSearch(p.barcode??'').includes(value)))).sort((a,b)=>Number(normalizeProductSearch(b.barcode??'')===value)-Number(normalizeProductSearch(a.barcode??'')===value));
}
