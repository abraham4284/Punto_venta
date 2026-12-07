import {rows,stock,transaction} from "./commercial-data.js";
import type {posReadSchema} from "./pos-catalog.service.js";
import type {z} from "zod";
/** Administrative masters/stock only. No POS prices, public catalog or sales.create grant. */
export const componentProducts=async(business:number,f:z.infer<typeof posReadSchema>,canCost:boolean)=>transaction(async db=>{
 await stock(db,business,f.idDeposit,[]);
 const from=`FROM products p JOIN product_categories c ON c.idBusiness=p.idBusiness AND c.idProductCategory=p.idProductCategory LEFT JOIN stock s ON s.idBusiness=p.idBusiness AND s.idProduct=p.idProduct AND s.idDeposit=? WHERE p.idBusiness=? ${f.ids?'AND p.idProduct IN (?)':"AND p.is_active=1 AND c.is_active=1 AND p.unit_type='UNIT' AND p.sale_mode='STOCK' AND COALESCE(s.quantity,0)>0"} AND (?='' OR p.name LIKE CONCAT('%',?,'%') OR p.barcode=?)`;
 const args=[f.idDeposit,business,...(f.ids?[f.ids]:[]),f.search,f.search,f.search];
 const [count]=await rows(db,`SELECT COUNT(*) AS n ${from}`,args);
 const found=await rows(db,`SELECT p.idProduct,p.name,p.slug,p.barcode,p.image_url,p.price_sale,p.price_wholesale,p.unit_type,p.sale_mode,p.is_active,c.is_active AS category_active,COALESCE(s.quantity,0) AS quantity ${canCost?',p.price_cost':''} ${from} ORDER BY p.name,p.idProduct LIMIT ? OFFSET ?`,[...args,f.limit,(f.page-1)*f.limit]);
 const policy=(await rows(db,"SELECT wholesale_enabled FROM businesses WHERE idBusiness=?",[business]))[0];
 return {wholesaleEnabled:!!policy?.wholesale_enabled,items:found.map(p=>({idProduct:Number(p.idProduct),name:p.name,slug:p.slug,barcode:p.barcode,imageUrl:p.image_url,retail:Number(p.price_sale),wholesale:p.price_wholesale==null?null:Number(p.price_wholesale),cost:canCost?Number(p.price_cost):null,unitType:p.unit_type,saleMode:p.sale_mode==='STOCK'?'stock':'on_order',isActive:!!p.is_active&&!!p.category_active,depositId:f.idDeposit,stock:Number(p.quantity)})),pagination:{page:f.page,limit:f.limit,totalRecords:Number(count.n),totalPages:Math.max(1,Math.ceil(Number(count.n)/f.limit))}};
},true);
