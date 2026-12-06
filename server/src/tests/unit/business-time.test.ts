import { readFileSync } from "node:fs";
import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { businessDateRange, businessDateTimeToDate, businessPeriods, currentBusinessDate, parseBusinessLocalDate, sqlUtc, sqlUtcToDate, businessMonths, scheduledInstant, expiresAfterDays } from "@/helpers/business-time.helper.js";
import { businessDateTimeQuery } from "@/helpers/business-datetime-query.helper.js";

const { query } = vi.hoisted(function mocks() { return { query: vi.fn() }; });
vi.mock("@/db/db.js", function database() { return { pool: { query } }; });
vi.mock("@/modules/notifications/services/notifications.service.js", function notifications() {
  return { safeEvaluateStockNotification: vi.fn() };
});
import { getSalesController } from "@/modules/businesses-app/sales/controllers/sales.controller.js";
import { getPurchasesController } from "@/modules/businesses-app/purchases/controllers/purchases.controller.js";
import { getSalesService } from "@/modules/businesses-app/sales/services/sales.service.js";
import { getDashboardDataService } from "@/modules/businesses-app/dashboard/services/dashboard.service.js";

const now = new Date("2026-12-05T01:30:00Z");
const bounds = businessDateRange("2026-12-04", "2026-12-04");
const dataset = [
  { date: "2026-12-04 02:59:59", total: 100000, status: "COMPLETED" },
  { date: "2026-12-04 03:00:00", total: 10000, status: "COMPLETED" },
  { date: "2026-12-05 00:30:00", total: 20000, status: "COMPLETED" },
  { date: "2026-12-05 02:00:00", total: 50000, status: "CANCELLED" },
  { date: "2026-12-05 03:00:00", total: 200000, status: "COMPLETED" },
];
function response() { const res = { status: vi.fn(), json: vi.fn() }; res.status.mockReturnValue(res); res.json.mockReturnValue(res); return res; }
beforeEach(function reset() { vi.resetAllMocks(); });
describe("UTC storage and business calendar", function calendar() {
  it("strict civil dates and inclusive calendar ranges become exclusive UTC ranges", function ranges() {
    expect(bounds).toEqual({ startDate: "2026-12-04 03:00:00", endDate: "2026-12-05 03:00:00" });
    expect(businessDateRange(undefined, "2026-12-04")).toEqual({ startDate: null, endDate: bounds.endDate });
    expect(businessDateRange("2026-12-04", undefined)).toEqual({ startDate: bounds.startDate, endDate: null });
    expect(businessDateRange("", null)).toEqual({ startDate: null, endDate: null });
    expect(() => businessDateRange("2026-12-05", "2026-12-04")).toThrow();
    expect(businessDateRange("2024-02-29", "2024-02-29").endDate).toBe("2024-03-01 03:00:00");
  });
  it.each(["2026-02-30", "2026-13-01", "2026-00-01", "05/12/2026", "2026-12-05T00:00:00Z", " ", ["2026-12-05"]])("rejects invalid calendar %j", function invalid(value) {
    expect(() => parseBusinessLocalDate(value)).toThrow();
  });
  it.each([
    ["2026-12-04T23:59:59Z", "2026-12-04"], ["2026-12-05T00:00:00Z", "2026-12-04"],
    ["2026-12-05T02:59:59Z", "2026-12-04"], ["2026-12-05T03:00:00Z", "2026-12-05"],
    ["2026-12-05T03:30:00Z", "2026-12-05"], ["2026-12-01T02:59:59Z", "2026-11-30"],
    ["2026-12-01T03:00:00Z", "2026-12-01"], ["2027-01-01T02:59:59Z", "2026-12-31"],
    ["2027-01-01T03:00:00Z", "2027-01-01"],
  ])("classifies instant %s as commercial day %s", function boundary(instant, date) {
    expect(currentBusinessDate(new Date(instant))).toBe(date);
  });
  it("uses the commercial period, not UTC month/year", function periods() {
    expect(businessPeriods(new Date("2027-01-01T02:59:59Z"))).toEqual({ todayStart: "2026-12-31 03:00:00", tomorrowStart: "2027-01-01 03:00:00", monthStart: "2026-12-01 03:00:00", nextMonthStart: "2027-01-01 03:00:00", currentYear: 2026 });
    expect(businessMonths(2026)[11]).toEqual({ monthNumber: 12, startAt: "2026-12-01 03:00:00", endAt: "2027-01-01 03:00:00" });
  });
  it("UTC reads never reinterpret a SQL instant as Argentina", function reading() {
    expect(sqlUtcToDate("2026-12-05 00:07:52").toISOString()).toBe("2026-12-05T00:07:52.000Z");
    expect(sqlUtcToDate("2026-12-05 01:12:38.123").toISOString()).toBe("2026-12-05T01:12:38.123Z");
    expect(currentBusinessDate(sqlUtcToDate("2026-12-05 00:07:52"))).toBe("2026-12-04");
    expect(sqlUtc(new Date("2026-12-05T00:15:00.999Z"))).toBe("2026-12-05 00:15:00");
    expect(sqlUtc(new Date("2026-12-05T00:15:00.123Z"), 3)).toBe("2026-12-05 00:15:00.123");
    expect(businessDateTimeQuery("SELECT fixture")).toEqual({ sql: "SELECT fixture" });
  });
  it.each(["2026-02-30 00:00:00", "2026-12-05 24:00:00", "2026-12-05 00:60:00", "2026-12-05 00:00:60", "2026-12-05 00:00:00.123456"])('rejects invalid SQL clock %s', function invalid(value) { expect(() => sqlUtcToDate(value)).toThrow(); });
  it("local schedules convert once; offset instants remain identical", function scheduled() {
    expect(scheduledInstant("2026-12-04T21:15").toISOString()).toBe("2026-12-05T00:15:00.000Z");
    expect(scheduledInstant("2026-12-04T21:15:00-03:00").toISOString()).toBe("2026-12-05T00:15:00.000Z");
    expect(scheduledInstant("2026-12-05T00:15:00Z").toISOString()).toBe("2026-12-05T00:15:00.000Z");
    expect(businessDateTimeToDate("2026-12-04 21:15:00").toISOString()).toBe("2026-12-05T00:15:00.000Z");
  });
  it.each(["2026-03-08 02:30:00", "2026-11-01 01:30:00"])("rejects DST gaps and overlaps %s", function dst(value) {
    expect(() => businessDateTimeToDate(value, "America/New_York")).toThrow();
  });
});
describe("Sales and Dashboard forwarding, DB-free", function services() {
  it.each([getSalesController, getPurchasesController])("passes calendar boundaries directly from HTTP without Date coercion", async function http(handler) {
    query.mockResolvedValue([[[], [{ totalRecords: 0 }]]]);
    const res = response();
    await handler({ query: { startDate: "2026-12-04", endDate: "2026-12-04" }, user: { idBusiness: 7 } } as unknown as Request, res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(query.mock.calls[0][1].slice(7, 9)).toEqual([bounds.startDate, bounds.endDate]);
  });
  it("rejects invalid HTTP dates before querying", async function invalid() {
    const res = response();
    await getSalesController({ query: { startDate: "2026-02-30" }, user: { idBusiness: 7 } } as unknown as Request, res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(query).not.toHaveBeenCalled();
  });
  it("uses the same exclusive day for History, Dashboard sales and purchases after 21:00", async function parity() {
    query.mockImplementation(async function mock(sql: string | { sql: string }, params: unknown[]) {
      const name = typeof sql === "string" ? sql : sql.sql;
      const from = name.includes("sp_get_sales") ? params[7] : params[1];
      const until = name.includes("sp_get_sales") ? params[8] : params[2];
      if (name.includes("MIN(sale_date)")) return [[{ firstSaleDate: sqlUtcToDate(dataset[0].date), lastSaleDate: sqlUtcToDate(dataset[4].date) }]];
      if (name.includes("sp_get_dashboard_charts")) return [[[], [], [], [], [], []]];
      const matches = dataset.filter(function match(row) { return row.date >= String(from) && row.date < String(until); });
      const completed = matches.filter(function effective(row) { return row.status === "COMPLETED"; });
      const total = completed.reduce(function sum(total, row) { return total + row.total; }, 0);
      if (name.includes("sp_get_dashboard_metrics")) {
        return [[[{ todaySalesTotal: total, todaySalesCount: completed.length, todayPurchasesTotal: total, todayPurchasesCount: completed.length }]]];
      }
      return [[matches.map(function sale(row, index) { return { idSale: index + 1, total: row.total, status: row.status }; }), [{
        totalRecords: matches.length, completedRecords: completed.length, cancelledRecords: matches.length - completed.length, completedTotal: total,
      }]]];
    });
    const history = await getSalesService({ idBusiness: 7, page: 1, limit: 100, offset: 0, ...bounds });
    const dashboard = await getDashboardDataService(7, undefined, now);
    expect(history.metrics).toMatchObject({ total: 3, completed: 2, cancelled: 1, completedTotal: 30000 });
    expect(dashboard.metrics.todaySalesCount).toBe(history.metrics.completed);
    expect(dashboard.metrics.todaySalesTotal).toBe(history.metrics.completedTotal);
    expect(dashboard.metrics.todayPurchasesTotal).toBe(30000);
    expect(query.mock.calls[1][1]).toEqual([7, bounds.startDate, bounds.endDate, "2026-12-01 03:00:00", "2027-01-01 03:00:00"]);
    expect(query).toHaveBeenCalledTimes(4); // Extent metadata shares this business clock; no independent metric clock.
  });
  it("defaults the selected year from the same business clock", async function year() {
    query.mockResolvedValue([[[]]]);
    const data = await getDashboardDataService(7, undefined, new Date("2027-01-01T02:30:00Z"));
    expect(data.selectedYear).toBe(2026);
    expect(query.mock.calls[2][1]).toEqual([7, JSON.stringify(businessMonths(2026)), "2026-12-01 03:00:00", "2027-01-01 03:00:00", 2026, expect.any(String)]);
  });
  it("keeps row/summary SQL predicates identical and Dashboard ranges independent of the DB clock", function sql() {
    for (const [file, column] of [["sales", "s.sale_date"], ["purchases", "p.purchase_date"]]) {
      const source = readFileSync(new URL(`../../db/procedures/${file}.sql`, import.meta.url), "utf8");
      expect(source.match(new RegExp(column.replace(".", "\\.") + " < p_endDate", "g"))).toHaveLength(2);
      expect(source).not.toContain(column + " <= p_endDate");
    }
    const sql = readFileSync(new URL("../../db/procedures/dashboard.sql", import.meta.url), "utf8");
    expect(sql).not.toMatch(/CURDATE\(|UTC_DATE\(/);
    expect(sql.match(/s.sale_date >= p_todayStart/g)).toHaveLength(2);
    expect(sql.match(/s.sale_date < p_tomorrowStart/g)).toHaveLength(2);
    expect(sql.match(/s.sale_date >= p_monthStart/g)).toHaveLength(3);
    expect(sql.match(/s.sale_date < p_nextMonthStart/g)).toHaveLength(3);
    expect(sql).toContain("s.status = 'COMPLETED'");
    expect(sql).toContain("s.sale_date >= bounds.startAt");
    expect(sql).not.toMatch(/YEAR\(s.sale_date\)|MONTH\(s.sale_date\)/);
    expect(sql).toContain("p_yearBoundaries");
  });
});

it.each(["UTC", "America/Argentina/Tucuman", "Asia/Tokyo"])("refresh expiration is elapsed duration under TZ %s", function expiration(tz) {
  const prior = process.env.TZ; process.env.TZ = tz;
  try {
    expect(expiresAfterDays(new Date("2026-03-07T15:00:00Z"), 2).toISOString()).toBe("2026-03-09T15:00:00.000Z");
    expect(() => expiresAfterDays(new Date(NaN), 1)).toThrow();
  } finally { if (prior === undefined) delete process.env.TZ; else process.env.TZ = prior; }
});
