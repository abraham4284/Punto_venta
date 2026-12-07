import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PoolConnection } from "mysql2/promise";
const mocks = vi.hoisted(function state() { return { query: vi.fn() }; });
vi.mock("@/db/db.js", function pool() { return { pool: { query: mocks.query } }; });
vi.mock("@/modules/notifications/services/notifications.service.js", function notifications() { return { safeEvaluateStockNotification: vi.fn() }; });
import { createSaleWithinTransaction } from "@/modules/businesses-app/sales/services/sales.service.js";
import type { CreateSalePayload } from "@/modules/businesses-app/sales/types/index.js";
function data(): CreateSalePayload { return { idBusiness: 7, idUser: 8, idDeposit: 1, idCashSession: 2, idempotencyKey: "00000000-0000-4000-8000-000000000001", subtotal: 10, discountTotal: 0, total: 10, payments: [{ idPaymentMethod: 1, amount: 10, status: "CONFIRMED" }], items: [{ idProduct: 1, quantity: 1, unitPrice: 10, discount: 0, total: 10, commercialSnapshot: { origin: "BASE", baseUnitPrice: 10, promotion: null, bundle: null } }] }; }
beforeEach(function reset() {
    vi.resetAllMocks();
    mocks.query.mockImplementation(async function execute(sql: string) {
        if (sql.startsWith("CALL sp_create_sale("))
            return [[[{ idSale: 9, alreadyProcessed: 0 }]]];
        if (sql.startsWith("CALL sp_create_sale_detail"))
            return [[[{ idSale: 9, idSaleDetail: 10 }]]];
        return [[]];
    });
});
describe("F1 shared Sales adapter", function adapter() {
    it("writes immutable metadata only for the exact physical detail on the same connection", async function snapshots() { const db = { query: mocks.query } as unknown as PoolConnection; const now = new Date("2026-12-05T00:15:00Z"); await createSaleWithinTransaction(db, data(), now); expect(mocks.query.mock.calls[0][1].at(-1)).toBe("2026-12-05 00:15:00"); const snapshot = mocks.query.mock.calls.find(function match(c) { return c[0].startsWith("INSERT INTO sale_commercial_lines"); }); expect(snapshot?.[1]).toEqual([7, 10, "BASE", 10, null, null, null]); expect(mocks.query.mock.calls.filter(function sale(c) { return c[0].startsWith("CALL sp_create_sale_detail"); })).toHaveLength(1); });
    it("metadata failure propagates before payments so caller can rollback everything", async function fail() {
        mocks.query.mockImplementation(async function execute(sql: string) {
            if (sql.startsWith("CALL sp_create_sale("))
                return [[[{ idSale: 9, alreadyProcessed: 0 }]]];
            if (sql.startsWith("CALL sp_create_sale_detail"))
                return [[[{ idSale: 9, idSaleDetail: 10 }]]];
            throw new Error("snapshot failed");
        });
        await expect(createSaleWithinTransaction({ query: mocks.query } as unknown as PoolConnection, data())).rejects.toThrow("snapshot failed");
        expect(mocks.query.mock.calls.some(function payment(c) { return c[0].startsWith("CALL sp_sale_payment_create"); })).toBe(false);
    });
    it("legacy and Order payloads keep the same procedure calls without metadata", async function legacy() { const legacy = data(); delete legacy.items[0].commercialSnapshot; await createSaleWithinTransaction({ query: mocks.query } as unknown as PoolConnection, { ...legacy, idOrder: 4 }); expect(mocks.query.mock.calls.some(function metadata(c) { return c[0].startsWith("INSERT INTO sale_commercial_lines"); })).toBe(false); expect(mocks.query.mock.calls[0][1][11]).toBe(4); });
    it('batches snapshots after deterministic detail calls using actual noncontiguous returned IDs',async()=>{
      const input=data();input.items=[{...input.items[0],idProduct:2},{...input.items[0],idProduct:1},{...input.items[0],idProduct:1}];const ids=[15,37,80];
      mocks.query.mockImplementation(async(sql:string)=>{if(sql.startsWith('CALL sp_create_sale('))return [[[{idSale:9,alreadyProcessed:0}]]];if(sql.startsWith('CALL sp_create_sale_detail'))return [[[{idSaleDetail:ids.shift()}]]];return [[]];});
      await createSaleWithinTransaction({query:mocks.query} as unknown as PoolConnection,input);
      const details=mocks.query.mock.calls.filter(c=>String(c[0]).startsWith('CALL sp_create_sale_detail'));expect(details.map(c=>c[1][3])).toEqual([1,1,2]);
      const snapshots=mocks.query.mock.calls.filter(c=>String(c[0]).startsWith('INSERT INTO sale_commercial_lines'));expect(snapshots).toHaveLength(1);expect([snapshots[0][1][1],snapshots[0][1][8],snapshots[0][1][15]]).toEqual([15,37,80]);
    });

    it('bounds snapshot batches to 50 rows without changing detail execution order',async()=>{
      const input=data();input.items=Array.from({length:100},(_,i)=>({...input.items[0],idProduct:i+1}));input.subtotal=1000;input.total=1000;input.payments[0].amount=1000;let id=15;
      mocks.query.mockImplementation(async(sql:string)=>{if(sql.startsWith('CALL sp_create_sale('))return [[[{idSale:9,alreadyProcessed:0}]]];if(sql.startsWith('CALL sp_create_sale_detail')){id+=7;return [[[{idSaleDetail:id}]]];}return [[]];});
      await createSaleWithinTransaction({query:mocks.query} as unknown as PoolConnection,input);const snapshots=mocks.query.mock.calls.filter(c=>String(c[0]).startsWith('INSERT INTO sale_commercial_lines'));expect(snapshots).toHaveLength(2);expect(snapshots.map(c=>c[1].length)).toEqual([350,350]);expect(snapshots[1][1][1]).toBe(15+7*51);
    });

});
