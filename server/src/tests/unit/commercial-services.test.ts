import {directExpectation} from "@/modules/businesses-app/commercial/helpers/direct-expectation.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Decimal } from "decimal.js";
const mocks = vi.hoisted(function state() { return { query: vi.fn(), begin: vi.fn(), commit: vi.fn(), rollback: vi.fn(), release: vi.fn(), getConnection: vi.fn(), create: vi.fn(), sale: vi.fn(), notify: vi.fn() }; });
vi.mock("@/db/db.js", function db() { return { pool: { query: mocks.query, getConnection: mocks.getConnection } }; });
vi.mock("@/modules/businesses-app/sales/services/sales.service.js", function sales() { return { createSaleWithinTransaction: mocks.create, getSaleByIdService: mocks.sale }; });
vi.mock("@/modules/notifications/services/notifications.service.js", function notify() { return { safeEvaluateStockNotificationsBatch: mocks.notify }; });
vi.mock("@/config/public-catalog.config.js", function config() { return { publicCatalogConfig: { enabled: true, businessSlug: "qa-only" } }; });
import { commercialQuote, commitCommercial, intentFingerprint } from "@/modules/businesses-app/commercial/services/commercial-sales.service.js";
import { publicProductPrices, publicBundles } from "@/modules/businesses-app/commercial/services/public-commercial.service.js";
import { saveDefinition, previewDefinition } from "@/modules/businesses-app/commercial/services/definitions.service.js";
import { bundleSchema, commitSchema, commitV1Schema,commitV3Schema,quoteV2Schema, promotionSchema, quoteV1Schema as quoteSchema } from "@/modules/businesses-app/commercial/validations/commercial.validations.js";
import { calculateReturn } from "@/modules/businesses-app/sale-returns/helpers/sale-returns.helper.js";
import type { ReturnContext } from "@/modules/businesses-app/sale-returns/types/index.js";
const key = "00000000-0000-4000-8000-000000000001";
const p = { idProduct: 1, idBusiness: 7, name: "QA", slug: "qa", image_url: null, price_sale: "20", price_wholesale: "15", price_cost: "5", unit_type: "UNIT", sale_mode: "STOCK", is_active: 1, category_active: 1 };
const offer = { idPromotion: 2, idProduct: 1, tier: "RETAIL", mode: "FIXED_PRICE", value: "18", enabled: 1, published: 1, revision: 1, starts_at: null, ends_at: null, show_countdown: 0 };
let offers: typeof offer[], cost: string, quantity: number, request: {
    fingerprint: string;
    idSale: number | null;
} | null, sqls: string[];
function input() { return quoteSchema.parse({ idDeposit: 3, items: [{ kind: "PRODUCT", id: 1, quantity: 2 }] }); }
async function body() { const q = await commercialQuote(7, 8, input()); return commitV1Schema.parse({ ...input(), idCashSession: 4, expectedSignature: q.signature, expectedTotal: q.total, payments: [{ idPaymentMethod: 1, amount: q.total, status: "CONFIRMED" }] }); }
async function query(sql: string, args: unknown[] = []): Promise<unknown[]> {
    sqls.push(sql);
    if(sql.startsWith("SET TRANSACTION"))return [[]];
    if (sql.startsWith("INSERT INTO commercial_sale_requests")) {
        if (!request)
            request = { fingerprint: String(args[2]), idSale: null };
        return [{}];
    }
    if (sql.startsWith("SELECT fingerprint"))
        return [[request]];
    if (sql.startsWith("UPDATE commercial_sale_requests")) {
        request!.idSale = Number(args[0]);
        return [{}];
    }
    if (sql.startsWith("SELECT idSale FROM sales"))
        return [sql.includes("idempotency_key") ? [] : [{ idSale: 10 }]];
    if (sql.startsWith("SELECT cs.status"))
        return [[{ status: "OPEN", is_active: 1 }]];
    if (sql.startsWith("SELECT is_active FROM customers")||sql.startsWith("SELECT is_active,pricing_tier FROM customers"))
        return [[{ is_active: 1,pricing_tier:"RETAIL" }]];
    if (sql.startsWith("SELECT idBusiness FROM businesses")||sql.startsWith("SELECT idBusiness,wholesale_enabled"))
        return [[{ idBusiness: 7,wholesale_enabled:0 }]];
    if (sql.startsWith("SELECT wholesale_enabled"))
        return [[{ wholesale_enabled: 1, wholesale_qualification_type: "AMOUNT", wholesale_minimum_amount: "30", wholesale_minimum_quantity: null }]];
    if (sql.startsWith("SELECT pricing_tier"))
        return [[{ pricing_tier: "RETAIL", is_active: 1 }]];
    if (sql.startsWith("SELECT price_wholesale"))
        return [[{ price_wholesale: 15, unit_type: "UNIT" }]];
    if (sql.startsWith("SELECT p.*"))
        return [[{ ...p, price_cost: cost }]];
    if (sql.startsWith("SELECT * FROM product_promotions"))
        return [offers];
    if (sql.startsWith("SELECT idDeposit FROM deposits"))
        return [[{ idDeposit: 3 }]];
    if (sql.startsWith("SELECT idProduct,quantity FROM stock"))
        return [[{ idProduct: 1, quantity }]];
    if (sql.startsWith("SELECT sd.idSaleDetail"))
        return [[{ idSaleDetail: 100, idProduct: 1, quantity: 2, unit_price: 20, subtotal: 40, price_origin: "BASE", base_unit_price: 20 }]];
    throw new Error("Unexpected SQL " + sql);
}
beforeEach(function setup() { vi.clearAllMocks(); offers = []; cost = "5"; quantity = 100; request = null; sqls = []; mocks.query.mockImplementation(query); mocks.getConnection.mockResolvedValue({ query: mocks.query, beginTransaction: mocks.begin, commit: mocks.commit, rollback: mocks.rollback, release: mocks.release }); mocks.create.mockResolvedValue({ idSale: 10, alreadyProcessed: 0 }); mocks.sale.mockResolvedValue({ idSale: 10, total: 40 }); });
describe("F1 transaction boundary with mocked DB", function transactions() {
    it("quote returns exact price and stock without any economic write", async function quote() { const q = await commercialQuote(7, 8, input()); expect(q).toMatchObject({ total: 40, canCommit: true, availability: [{ idProduct: 1, quantity: 2, availableQuantity: 100 }] }); expect(sqls.some(function mutation(s) { return /^(INSERT|UPDATE|DELETE|CALL)/.test(s); })).toBe(false); expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.notify).not.toHaveBeenCalled(); });
    it("commit reuses the shared Sales transaction and one UTC instant", async function commit() { const b = await body(); sqls = []; await commitCommercial(7, 8, key, b); expect(mocks.create).toHaveBeenCalledOnce(); const [db, data, now] = mocks.create.mock.calls[0]; expect(db.query).toBe(mocks.query); expect(data).toMatchObject({ idBusiness: 7, idUser: 8, total: 40, items: [{ idProduct: 1, quantity: 2, unitPrice: 20, commercialSnapshot: { origin: "BASE" } }] }); expect(now).toBeInstanceOf(Date); expect(mocks.commit).toHaveBeenCalledTimes(2); expect(mocks.notify).toHaveBeenCalledExactlyOnceWith({ idBusiness: 7, idProducts: [1], idDeposit: 3 }); expect(sqls.findIndex(function claim(s) { return s.startsWith("SELECT fingerprint"); })).toBeLessThan(sqls.findIndex(function price(s) { return s.startsWith("SELECT p.*"); })); });
    it.each(["promotion", "stock"])("changed %s requires 409 with rollback and no sale", async function changed(kind) {
        const b = await body();
        if (kind === "promotion")
            offers = [offer];
        else
            quantity = 1;
        await expect(commitCommercial(7, 8, key, b)).rejects.toMatchObject({ code: "COMMERCIAL_REQUOTE_REQUIRED", statusCode: 409 });
        expect(mocks.rollback).toHaveBeenCalledOnce();
        expect(mocks.create).not.toHaveBeenCalled();
        expect(mocks.notify).not.toHaveBeenCalled();
    });
    it("activation invalidating a previously valid discounted base quote is a 409 requote",async function activation(){
        const intent=quoteSchema.parse({...input(),items:[{kind:"PRODUCT",id:1,quantity:2,discount:1}]});
        const q=await commercialQuote(7,8,intent);
        const b=commitSchema.parse({...intent,idCashSession:4,expectedSignature:q.signature,expectedTotal:q.total,payments:[{idPaymentMethod:1,amount:q.total,status:"CONFIRMED"}]});
        offers=[offer];
        await expect(commitCommercial(7,8,key,b)).rejects.toMatchObject({code:"COMMERCIAL_REQUOTE_REQUIRED",statusCode:409});
        expect(mocks.create).not.toHaveBeenCalled();expect(mocks.rollback).toHaveBeenCalledOnce();
    });
    it("changing cost does not invalidate price signature but requires explicit below-cost consent", async function costs() { const b = await body(); cost = "30"; await expect(commitCommercial(7, 8, key, b)).rejects.toMatchObject({ code: "BELOW_COST_CONFIRMATION_REQUIRED" }); request = null; await commitCommercial(7, 8, key, { ...b, acceptBelowCost: true }); expect(mocks.create).toHaveBeenCalledOnce(); });
    it.each(["payments", "delivery", "snapshot"])("failure in shared Sales %s rolls back claim and economic transaction", async function rollback(reason) { const b = await body(); mocks.create.mockRejectedValueOnce(new Error(reason)); await expect(commitCommercial(7, 8, key, b)).rejects.toThrow(reason); expect(mocks.rollback).toHaveBeenCalledOnce(); expect(mocks.notify).not.toHaveBeenCalled(); expect(request?.idSale).toBeNull(); });
    it("replay returns original sale before reading changed offers/stock; new quote reference is not intention", async function replay() { const b = await body(); await commitCommercial(7, 8, key, b); offers = [offer]; quantity = 0; cost = "999"; sqls = []; await expect(commitCommercial(7, 8, key, { ...b, expectedSignature: "a".repeat(64) })).resolves.toMatchObject({ idempotentReplay: true, sale: { idSale: 10 } }); expect(mocks.create).toHaveBeenCalledOnce(); expect(sqls.some(function repricing(s) { return s.startsWith("SELECT p.*") || s.startsWith("SELECT * FROM product_promotions"); })).toBe(false); expect(mocks.notify).toHaveBeenCalledOnce(); });
    it("same key different normalized intention is conflict before reprice", async function conflict() { const b = await body(); await commitCommercial(7, 8, key, b); await expect(commitCommercial(7, 8, key, { ...b, items: [{ ...b.items[0], quantity: 3 }] })).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_CONFLICT" }); expect(mocks.create).toHaveBeenCalledOnce(); });
    it("fingerprint ignores dynamic quote and JSON body order but includes deliberate manual intent", async function hash() { const b = await body(); expect(intentFingerprint({ ...b, expectedSignature: "f".repeat(64) })).toBe(intentFingerprint(b)); expect(intentFingerprint({ ...b, items: [{ ...b.items[0], mode: "MANUAL", manualUnitPrice: 20 }] })).not.toBe(intentFingerprint(b)); });
    it("wholesale AMOUNT uses catalog prices before manual/promo/discount and never promotes during quote", async function wholesale() { const q = await commercialQuote(7, 8, quoteSchema.parse({ idDeposit: 3, idCustomer: 2, pricingType: "WHOLESALE", items: [{ kind: "PRODUCT", id: 1, quantity: 2, mode: "MANUAL", manualUnitPrice: 1 }] })); expect(q.total).toBe(2); expect(sqls.some(function writes(s) { return s.startsWith("UPDATE"); })).toBe(false); });
    it("draft preview calculates the configured discount without activation", async function draft() { offers = [{ ...offer, enabled: 0, published: 0 }]; mocks.query.mockImplementation(async function route(sql: string, args: unknown[]) { if (sql.startsWith("SELECT * FROM product_promotions WHERE idBusiness=? AND idPromotion=?"))
        return [[offers[0]]]; return query(sql, args); }); const preview = await previewDefinition(7, "promotions", 2, 3, "RETAIL"); expect(preview).toMatchObject({ state: "DISABLED", offer: null, effectivePrice: 18, cost: 5, grossProfit: 13 }); expect(sqls.some(function writes(s) { return /^(INSERT|UPDATE|DELETE)/.test(s); })).toBe(false); });
    it("a lost response after commit is recovered without rolling back confirmed effects", async function responseLost() { const b = await body(); mocks.sale.mockRejectedValueOnce(new Error("response lost")); await expect(commitCommercial(7, 8, key, b)).rejects.toThrow("response lost"); expect(mocks.rollback).not.toHaveBeenCalled(); expect(request?.idSale).toBe(10); await expect(commitCommercial(7, 8, key, b)).resolves.toMatchObject({ idempotentReplay: true }); expect(mocks.create).toHaveBeenCalledOnce(); expect(mocks.notify).toHaveBeenCalledOnce(); });
    it("cannot publish an unrepresentable bundle even after below-cost confirmation",async function unrepresentable(){
        const input=bundleSchema.parse({name:"QA",slug:"qa",mode:"FIXED_PRICE",fixedPrice:0.01,components:[{idProduct:1,quantity:3}],enabled:true,published:true,confirmBelowCost:true});
        await expect(saveDefinition(7,8,"bundles",null,input)).rejects.toMatchObject({code:"BUNDLE_PRICE_NOT_REPRESENTABLE"});
        expect(mocks.rollback).toHaveBeenCalledOnce();
        expect(sqls.some(function insert(s){return s.startsWith("INSERT INTO product_bundles");})).toBe(false);
    });
    it("promotion management locks stable parent and rejects overlapping enabled windows", async function overlap() { offers = [offer]; const parsed = promotionSchema.parse({ idProduct: 1, tier: "RETAIL", mode: "FIXED_PRICE", value: 17, enabled: true }); await expect(saveDefinition(7, 8, "promotions", null, parsed)).rejects.toMatchObject({ code: "PROMOTION_OVERLAP" }); expect(sqls.find(function parent(s) { return s.includes("FROM businesses"); })).toContain("FOR UPDATE"); expect(sqls.findIndex(function products(s) { return s.startsWith("SELECT p.*"); })).toBeLessThan(sqls.findIndex(function rules(s) { return s.startsWith("SELECT * FROM product_promotions"); })); expect(mocks.rollback).toHaveBeenCalledOnce(); });
});
describe("F1 public batching/privacy", function publicDto() {
    it("keeps master fields, adds independent offers, schedules cache boundary without exposing future values", async function enrichment() { mocks.query.mockResolvedValue([[offer, { ...offer, idPromotion: 3, tier: "WHOLESALE", value: 14, starts_at: new Date("2027-01-01T03:00:00Z") }]]); const base = { idProduct: 1, name: "QA", slug: "qa", imageUrl: null, price: 20, priceSale: 20, priceWholesale: 15, unitType: "UNIT", saleMode: "stock" }; const [dto] = await publicProductPrices([base], new Date("2026-12-05T00:15:00Z")); expect(dto).toMatchObject({ price: 20, priceSale: 20, priceWholesale: 15, promotions: { retail: { effectivePrice: 18 }, wholesale: null }, nextPriceChangeAt: "2027-01-01T03:00:00.000Z" }); expect(JSON.stringify(dto)).not.toMatch(/cost|margin|idBusiness|idDeposit|revision/); expect(mocks.query).toHaveBeenCalledOnce(); expect(mocks.query.mock.calls[0][1]).toEqual(["qa-only", [1]]); });
    it("batch enrichment uses one query for 100 products, none for empty collection", async function batch() { mocks.query.mockResolvedValue([[]]); await publicProductPrices(Array.from({ length: 100 }, function item(_, i) { return { idProduct: i + 1, name: "QA", slug: "qa", imageUrl: null, priceSale: 20, priceWholesale: null, unitType: "UNIT", saleMode: "stock" }; })); expect(mocks.query).toHaveBeenCalledOnce(); await publicProductPrices([]); expect(mocks.query).toHaveBeenCalledOnce(); });
    it("public bundle reads preserve SQL page order and a consistent publication snapshot",async function snapshot(){
        sqls=[];
        mocks.query.mockImplementation(async function read(sql:string){sqls.push(sql);
            if(sql.startsWith("SELECT idBusiness"))return [[{idBusiness:7,wholesale_enabled:1}]];
            if(sql.startsWith("SELECT COUNT"))return [[{total:2}]];
            if(sql.startsWith("SELECT b.idBundle"))return [[{idBundle:2},{idBundle:1}]];
            if(sql.startsWith("SELECT * FROM product_bundles"))return [[1,2].map(function definition(id){return {idBundle:id,name:id===1?"Z":"A",slug:"qa-"+id,description:null,image_url:null,mode:"FIXED_PRICE",fixed_price:10,revision:1,enabled:1,published:1,starts_at:null,ends_at:null,show_countdown:0};})];
            if(sql.startsWith("SELECT idBundle,idProduct"))return [[{idBundle:1,idProduct:1,quantity:1},{idBundle:2,idProduct:1,quantity:1}]];
            if(sql.startsWith("SELECT p.*"))return [[p]];
            if(sql.startsWith("SELECT s.idDeposit"))return [[{idDeposit:1,idProduct:1,quantity:10},{idDeposit:2,idProduct:1,quantity:5}]];
            if(sql.startsWith("SET TRANSACTION"))return [[]];
            throw new Error(sql);
        });
        const result=await publicBundles({page:1,limit:20,search:""});
        expect(result.items.map(function id(b){return b.idBundle;})).toEqual([2,1]);
        expect(result.items.map(function stock(b){return b.stockAvailable;})).toEqual([15,15]);
        expect(sqls[0]).toBe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
        expect(mocks.query).toHaveBeenCalledTimes(8);expect(mocks.begin).toHaveBeenCalledOnce();expect(mocks.commit).toHaveBeenCalledOnce();
    });
    it("empty public bundles are SQL-paged, tenant-scoped and return no private fields", async function empty() {
        mocks.query.mockImplementation(async function lookup(sql: string) {
            if (sql.startsWith("SELECT idBusiness"))
                return [[{ idBusiness: 7, wholesale_enabled: 1 }]];
            if (sql.startsWith("SELECT COUNT"))
                return [[{ total: 0 }]];
            return [[]];
        });
        const result = await publicBundles({ page: 1, limit: 20, search: "qa" });
        expect(result).toMatchObject({ items: [], wholesaleIsEstimate: true, pagination: { totalRecords: 0 } });
        expect(mocks.query.mock.calls.some(function paged(call) { return call[0].includes("LIMIT ? OFFSET ?"); })).toBe(true);
        expect(mocks.query.mock.calls.filter(function select(call) { return call[0].includes("FROM product_bundles b"); }).every(function tenant(call) { return call[1][0] === 7; })).toBe(true);
    });
});
describe("F1 refunds keep the paid physical allocation", function returns() {
    it.each([true, false])("partial then final refund never exceeds assigned cents, restock=%s", function partial(restock) {
        const ctx: ReturnContext = { sale: { idSale: 1, idDeposit: 1, sale_number: "QA", total: "1.00", delivery_fee: "0", status: "COMPLETED" }, delivery: null, deliveryRefunded: "0", items: [{ idSaleDetail: 1, idProduct: 1, quantity: "3", subtotal: "1.00", unit_type: "UNIT", productName: "QA", barcode: null, returnedQuantity: "0", returnedAmount: "0" }], payments: [{ idSalePayment: 1, idPaymentMethod: 1, amount: "1.00", status: "CONFIRMED", affects_cash: 0, paymentMethodName: "QA", refundedAmount: "0", idCashSettlement: null }] };
        function body(quantity: number, amount: number) { return { reason: "QA refund", deliveryFeeRefund: 0, items: [{ idSaleDetail: 1, quantity, restock }], refunds: [{ idSalePayment: 1, amount }] }; }
        const first = calculateReturn(ctx, body(1, 0.33));
        expect(first.total).toBe("0.33");
        ctx.items[0].returnedQuantity = "1";
        ctx.items[0].returnedAmount = "0.33";
        ctx.payments[0].refundedAmount = "0.33";
        const final = calculateReturn(ctx, body(2, 0.67));
        expect(final.total).toBe("0.67");
        expect(new Decimal(first.total).plus(final.total).toNumber()).toBe(1);
        expect(() => calculateReturn(ctx, body(3, 1))).toThrow();
    });
});

it('historical anonymous bundle replay precedes the new customer rule',async()=>{const original=await body(),historical={...original,idCustomer:null,items:[{...original.items[0],kind:'BUNDLE' as const,id:1}]};request={fingerprint:intentFingerprint(historical),idSale:10};const response=await commitCommercial(7,8,key,historical);expect(response.idempotentReplay).toBe(true);expect(mocks.create).not.toHaveBeenCalled();});

async function directBody(){const intent=quoteV2Schema.parse({idDeposit:3,pricingVersion:2,items:[{kind:"PRODUCT",id:1,quantity:2}]});const quote=await commercialQuote(7,8,intent);return commitV3Schema.parse({...intent,pricingVersion:3,idCashSession:4,expectedTotal:quote.total,expectedEconomy:directExpectation(quote,0),payments:[{idPaymentMethod:1,amount:quote.total,status:'CONFIRMED'}]});}
describe('F2.4 direct commit',()=>{
 it('resolves once under write transaction, no quote signature and stores original snapshots',async()=>{const b=await directBody();sqls=[];await commitCommercial(7,8,key,b);expect(sqls.filter(s=>s.startsWith('SELECT p.*'))).toHaveLength(1);expect(mocks.create).toHaveBeenCalledOnce();expect(mocks.create.mock.calls[0][1].items[0].commercialSnapshot.origin).toBe('BASE');});
 it.each(['base','stock','origin','discount','revision','allocation'])('rejects changed expectation %s before any economic write',async(field)=>{const b=await directBody();if(field==='base')b.expectedEconomy.lines[0].baseUnitPrice++;if(field==='stock')b.expectedEconomy.availability[0].availableQuantity--;if(field==='origin')b.expectedEconomy.lines[0].origin='MANUAL';if(field==='discount')b.expectedEconomy.breakdown[0].lineDiscountAmount++;if(field==='revision')b.expectedEconomy.lines[0].promotion={idPromotion:2,revision:2,mode:'FIXED_PRICE',tier:'RETAIL',value:20};if(field==='allocation')b.expectedEconomy.lines[0].quantity++;await expect(commitCommercial(7,8,key,b)).rejects.toMatchObject({code:'COMMERCIAL_EXPECTATION_CHANGED',statusCode:409});expect(mocks.create).not.toHaveBeenCalled();expect(mocks.rollback).toHaveBeenCalledOnce();});
 it('replays before changed stock/cost, expectation is part of new fingerprint',async()=>{const b=await directBody();await commitCommercial(7,8,key,b);quantity=0;cost='999';sqls=[];await expect(commitCommercial(7,8,key,b)).resolves.toMatchObject({idempotentReplay:true});expect(sqls.some(s=>s.startsWith('SELECT p.*'))).toBe(false);const changed=structuredClone(b);changed.expectedEconomy.availability[0].availableQuantity--;await expect(commitCommercial(7,8,key,changed)).rejects.toMatchObject({code:'IDEMPOTENCY_KEY_CONFLICT'});expect(mocks.create).toHaveBeenCalledOnce();});
 it('below-cost consent still enforced using current private costs',async()=>{const b=await directBody();cost='30';await expect(commitCommercial(7,8,key,b)).rejects.toMatchObject({code:'BELOW_COST_CONFIRMATION_REQUIRED'});expect(mocks.create).not.toHaveBeenCalled();});
 it('strict schema forbids signatures, costs, oversized expectations and old/new shape confusion',async()=>{const b=await directBody();expect(commitV3Schema.safeParse({...b,expectedSignature:'a'.repeat(64)}).success).toBe(false);expect(commitV3Schema.safeParse({...b,expectedEconomy:{...b.expectedEconomy,cost:1}}).success).toBe(false);expect(commitV3Schema.safeParse({...b,expectedEconomy:{...b.expectedEconomy,lines:Array(101).fill(b.expectedEconomy.lines[0])}}).success).toBe(false);});
});
