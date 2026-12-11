import {beforeEach,describe,expect,it,vi} from "vitest";
const mock=vi.hoisted(()=>({query:vi.fn(),beginTransaction:vi.fn(),commit:vi.fn(),rollback:vi.fn(),release:vi.fn()}));
vi.mock("@/db/db.js",()=>({pool:{getConnection:async()=>mock}}));
import {barcodeReadSchema,posByBarcode,posCatalog,posReadSchema} from "@/modules/businesses-app/commercial/services/pos-catalog.service.js";
const row={idProduct:7,name:"Product",slug:"product",barcode:"000AB-01",image_url:null,price_sale:20,price_wholesale:15,unit_type:"UNIT",sale_mode:"STOCK",is_active:1,category_active:1,stock_quantity:0};
beforeEach(()=>{vi.clearAllMocks();mock.query.mockImplementation(async(sql:string)=>{
 if(sql.startsWith("SET "))return [[]];
 if(sql.includes("FROM deposits"))return [[{idDeposit:2}]];
 if(sql.includes("COUNT(*)"))return [[{n:1}]];
 if(sql.includes("FROM product_promotions"))return [[]];
 return [[row]];
});});
describe("F2.6-A POS reads without DB",()=>{
 it("keeps leading zeros and rejects malformed/oversized queries",()=>{
  expect(barcodeReadSchema.parse({idDeposit:"2",barcode:" 000AB-01 "})).toEqual({idDeposit:2,barcode:"000AB-01"});
  for(const query of [{idDeposit:2,barcode:1},{idDeposit:2,barcode:" "},{idDeposit:2,barcode:"a".repeat(101)},{idDeposit:2147483648,barcode:"x"},{idDeposit:2,barcode:["x"]},{idDeposit:2,barcode:"x",idBusiness:1}])expect(barcodeReadSchema.safeParse(query).success).toBe(false);
 });
 it("returns a sold-out exact product with shared DTO and no COUNT/name LIKE",async()=>{
  const result=await posByBarcode(1,{idDeposit:2,barcode:"000AB-01"});
  expect(result.data).toMatchObject({found:true,product:{idProduct:7,barcode:"000AB-01",stockQuantity:0,prices:{retail:{effectivePrice:20},wholesale:{effectivePrice:15}}}});
  expect(result.metrics.queries).toBe(3);
  const sql=mock.query.mock.calls.map(c=>c[0]).join("\n");
  expect(sql).not.toMatch(/COUNT|p\.name LIKE|p\.\*|price_cost/);
  expect(sql).toContain("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");expect(mock.commit).toHaveBeenCalledOnce();expect(mock.release).toHaveBeenCalledOnce();
 });
 it("does not return a collation-only or name-only match",async()=>{
  const result=await posByBarcode(1,{idDeposit:2,barcode:"000ab-01"});expect(result.data).toMatchObject({found:false,product:null});
  expect(result.metrics.queries).toBe(2);
 });
 it("fails closed on ambiguity and rolls back",async()=>{
  mock.query.mockImplementation(async(sql:string)=>[sql.includes("FROM products")?[row,row]:sql.includes("FROM deposits")?[{idDeposit:2}]:[]]);
  await expect(posByBarcode(1,{idDeposit:2,barcode:"000AB-01"})).rejects.toMatchObject({code:"BARCODE_AMBIGUOUS"});expect(mock.rollback).toHaveBeenCalledOnce();
 });
 it("rejects unavailable deposits before product access",async()=>{
  mock.query.mockResolvedValue([[]]);await expect(posByBarcode(1,{idDeposit:2,barcode:"x"})).rejects.toMatchObject({code:"DEPOSIT_UNAVAILABLE"});expect(mock.query.mock.calls.some(c=>String(c[0]).includes("FROM products"))).toBe(false);
 });
 it("pages products and stock together and preserves private DTO parity",async()=>{
  const general=await posCatalog(1,"products",posReadSchema.parse({idDeposit:2,search:"Product"}));
  const exact=await posByBarcode(1,{idDeposit:2,barcode:"000AB-01"});
  expect(general.metrics.queries).toBe(4);
  const a='items' in general.data?general.data.items[0]:null,b='product' in exact.data?exact.data.product:null;
  expect({...a,asOf:null}).toEqual({...b,asOf:null});
  expect(JSON.stringify(general)).not.toMatch(/price_cost|unitCost|"cost"/);
 });
});
