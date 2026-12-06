import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PoolConnection } from "mysql2/promise";
const mocks = vi.hoisted(function state() { return { query: vi.fn(), clock: vi.fn(), notify: vi.fn() }; });
vi.mock("@/db/db.js", function db() { return { pool: { query: mocks.query } }; });
vi.mock("@/modules/notifications/services/notifications.service.js", function notifications() { return { safeEvaluateStockNotification: mocks.notify }; });
vi.mock("@/helpers/business-time.helper.js", async function clock(importOriginal) {
  const actual = await importOriginal<typeof import("@/helpers/business-time.helper.js")>();
  return { ...actual, operationNow: mocks.clock };
});
import { createSaleWithinTransaction } from "@/modules/businesses-app/sales/services/sales.service.js";
import { createPurchaseService } from "@/modules/businesses-app/purchases/services/purchases.service.js";
import { createSaleSchema } from "@/modules/businesses-app/sales/validations/sales.validations.js";
import { generateSaleNumber } from "@/modules/businesses-app/sales/helpers/saleNumber.helper.js";
import { generatePurchaseNumber } from "@/modules/businesses-app/purchases/helpers/generatePurchaseNumber.helper.js";
import { sqlUtcToDate } from "@/helpers/business-time.helper.js";
const key = "00000000-0000-4000-8000-000000000001";
function sale() { return createSaleSchema.parse({ idBusiness: 7, idUser: 4, idDeposit: 2, idCashSession: 3, idempotencyKey: key, subtotal: 10, discountTotal: 0, total: 10,
  items: [{ idProduct: 5, quantity: 1, unitPrice: 10, discount: 0, total: 10 }], payments: [{ idPaymentMethod: 1, amount: 10, status: "CONFIRMED" }] }); }
const purchase = { idBusiness: 7, idUser: 4, idempotencyKey: key, subtotal: 10, discountTotal: 0, total: 10,
  details: [{ idProduct: 5, idDeposit: 2, quantity: 1, unitPrice: 10, discountAmount: 0, subtotal: 10 }] };
beforeEach(function reset() { vi.resetAllMocks(); mocks.clock.mockReturnValue(new Date("2026-12-05T00:15:00.999Z")); });
afterEach(function resetZone() { vi.unstubAllEnvs(); });
describe("single operation instant and business number, DB-free", function creation() {
  it.each(["UTC", "America/Argentina/Tucuman", "Asia/Tokyo"])("Sales shared creation direct/Order uses same clock under TZ %s", async function single(tz) {
    vi.stubEnv("TZ", tz);
    mocks.query.mockImplementation(async function sql(query: string) { return query.includes("sp_create_sale(") ? [[[{ idSale: 20, alreadyProcessed: 0 }]]] : [[]]; });
    const data = sale();
    await createSaleWithinTransaction({ query: mocks.query } as unknown as PoolConnection, { ...data, idOrder: 9 });
    expect(mocks.clock).toHaveBeenCalledOnce();
    const args = mocks.query.mock.calls[0][1];
    expect(args[2]).toMatch(/^VTA-20261204-[A-Z2-9]{6}$/); expect(args[13]).toBe("2026-12-05 00:15:00"); expect(args[11]).toBe(9);
    expect(data).not.toHaveProperty("recordedAtUtc"); expect(data).not.toHaveProperty("saleNumber");
    expect(JSON.stringify(sqlUtcToDate(args[13]))).toBe('"2026-12-05T00:15:00.000Z"');
  });
  it("Purchase passes that instant/number and reads the same UTC ISO", async function purchaseClock() {
    mocks.query.mockImplementation(async function sql(_query: string, args: unknown[]) {
      const at = sqlUtcToDate(String(args[10]));
      return [[[{ idPurchase: 30, purchase_number: args[2], purchase_date: at, created_at: at, subtotal: 10, discount_total: 0, total: 10, status: "COMPLETED" }], [], [{ alreadyProcessed: 0 }]]];
    });
    const result = await createPurchaseService(purchase);
    expect(mocks.clock).toHaveBeenCalledOnce();
    expect(mocks.query.mock.calls[0][1][2]).toMatch(/^CMP-20261204-[A-Z2-9]{6}$/);
    expect(mocks.query.mock.calls[0][1][10]).toBe("2026-12-05 00:15:00");
    expect(JSON.stringify(result.purchase.purchaseDate)).toBe('"2026-12-05T00:15:00.000Z"');
    expect(result.purchase.createdAt).toEqual(result.purchase.purchaseDate);
  });
  it("Sales replay does not repeat economic writes after crossing midnight", async function replay() {
    mocks.query.mockResolvedValue([[[{ idSale: 20, alreadyProcessed: 1 }]]]);
    mocks.clock.mockReturnValue(new Date("2026-12-05T03:15:00Z"));
    const result = await createSaleWithinTransaction({ query: mocks.query } as unknown as PoolConnection, sale());
    expect(result.idSale).toBe(20); expect(result.alreadyProcessed).toBe(1); expect(mocks.query).toHaveBeenCalledTimes(1);
  });
  it("numbers switch only at local midnight and retain original format", function boundary() {
    for (const [instant, day] of [["2027-01-01T02:59:59Z", "20261231"], ["2027-01-01T03:00:00Z", "20270101"]]) {
      expect(generateSaleNumber(new Date(instant))).toMatch(new RegExp(`^VTA-${day}-[A-Z2-9]{6}$`));
      expect(generatePurchaseNumber(new Date(instant))).toMatch(new RegExp(`^CMP-${day}-[A-Z2-9]{6}$`));
    }
  });
});
