import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(function state() { return { query: vi.fn() }; });
vi.mock("@/db/db.js", function db() { return { pool: { query: mocks.query } }; });
import { scheduledInstantSchema } from "@/shared/temporal.validations.js";
import { businessFilterInstant } from "@/helpers/business-time.helper.js";
import { cashSettlementListQuerySchema } from "@/modules/businesses-app/cash-settlements/validations/cash-settlements.validations.js";
import { assignSubscriptionSchema, createSubscriptionPaymentSchema } from "@/modules/platform/subscriptions/validations/subscriptions.validations.js";
import { getSaleTicketService } from "@/modules/businesses-app/tickets/services/tickets.service.js";
beforeEach(function reset() { vi.resetAllMocks(); });
afterEach(function resetEnv() { vi.unstubAllEnvs(); });
describe("UTC secondary boundaries", function secondary() {
 it.each(["UTC", "America/Argentina/Tucuman", "Asia/Tokyo"])("scheduling, cash filters and SaaS civil periods remain stable under %s", async function timezone(tz) {
  vi.stubEnv("TZ", tz);
  expect(scheduledInstantSchema.parse("2026-12-04T21:15").toISOString()).toBe("2026-12-05T00:15:00.000Z");
  expect(scheduledInstantSchema.parse("2026-12-05T00:15:00Z").toISOString()).toBe("2026-12-05T00:15:00.000Z");
  const cash = cashSettlementListQuerySchema.parse({ idBusiness: 7, startDate: "2026-12-04", endDate: "2026-12-04" });
  expect(cash.startDate?.toISOString()).toBe("2026-12-04T03:00:00.000Z"); expect(cash.endDate?.toISOString()).toBe("2026-12-05T03:00:00.000Z");
  const period = assignSubscriptionSchema.parse({ idBusiness: 7, idSubscriptionPlan: 1, startMode: "ACTIVE", currentPeriodStart: "2026-12-01", currentPeriodEnd: "2027-01-01" });
  expect(period.currentPeriodStart).toBe("2026-12-01 00:00:00"); expect(period.currentPeriodEnd).toBe("2027-01-01 00:00:00");
  const payment = createSubscriptionPaymentSchema.parse({ idBusinessSubscription: 1, amount: 100, paymentMethod: "CASH", periodStart: "2026-12-01", periodEnd: "2026-12-31", paidAt: "2026-12-05T00:15:00Z" });
  expect(payment.paidAt).toBe("2026-12-05 00:15:00"); expect(payment.periodEnd).toBe("2026-12-31 23:59:59");
  const instant = new Date("2026-12-05T00:15:00Z");
  mocks.query.mockResolvedValue([[[{ idSale: 1, idBusiness: 7, sale_number: "VTA-20261204-ABC123", business_name: "QA", sale_date: instant, total: 20, subtotal: 20, discount_total: 0, status: "COMPLETED" }], []]]);
  const ticket = await getSaleTicketService(7, 1);
  expect(ticket.sale.saleDate).toBe(instant); expect(JSON.stringify(ticket.sale.saleDate)).toBe('"2026-12-05T00:15:00.000Z"');
  expect(ticket.htmlTemplate).toContain("4/12/26, 21:15");
 });
 it.each(["2026-02-30T12:00", "2026-12-04T24:00", "2026-12-04", "invalid"])("rejects invalid scheduled input %s", function invalid(value) { expect(scheduledInstantSchema.safeParse(value).success).toBe(false); });
 it("validates civil SaaS dates and ordered periods instead of normalizing invalid calendars", function invalidPeriods() {
  for (const date of ["2026-02-30", "2026-13-01", "2026-12-01T25:00", "2026-02-30T12:00:00Z", "2026-02-30T12:00:00-03:00", "December 1, 2026"]) expect(assignSubscriptionSchema.safeParse({ idBusiness: 7, idSubscriptionPlan: 1, startMode: "ACTIVE", currentPeriodStart: date, currentPeriodEnd: "2027-01-01" }).success).toBe(false);
  expect(assignSubscriptionSchema.safeParse({ idBusiness: 7, idSubscriptionPlan: 1, startMode: "ACTIVE", currentPeriodStart: "2027-01-01", currentPeriodEnd: "2026-12-01" }).success).toBe(false);
  expect(businessFilterInstant(null)).toBeNull(); expect(businessFilterInstant("2026-12-05T00:15:00Z", true)?.toISOString()).toBe("2026-12-05T00:15:00.001Z");
 });
});
