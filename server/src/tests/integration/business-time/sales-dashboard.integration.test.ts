import * as operationClock from "@/helpers/business-time.helper.js";
import { createProductCategoryFixture } from "@/tests/fixtures/product-category.fixture.js";
import { createProductFixture } from "@/tests/fixtures/product.fixture.js";
import { createCustomerFixture } from "@/tests/fixtures/customer.fixture.js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { RowDataPacket } from "mysql2";
import { pool } from "@/db/db.js";
import { getTestApp } from "@/tests/helpers/test-app.helper.js";
import { executeInsert, querySingleRow, validateTestDatabaseEnvironment } from "@/tests/helpers/test-database.helper.js";
import { countRows } from "@/tests/helpers/economic-db-test.helper.js";
import { createOperationalBusinessFixture } from "@/tests/fixtures/business.fixture.js";
import type { OperationalBusinessFixture } from "@/tests/fixtures/business.fixture.js";
import { createCashSessionFixture } from "@/tests/fixtures/cash-session.fixture.js";
import { businessDateTimeToDate, businessMonths, businessYears, businessPeriods, currentBusinessDate, nextBusinessDate, sqlUtc, sqlUtcToDate } from "@/helpers/business-time.helper.js";
import { getDashboardDataService } from "@/modules/businesses-app/dashboard/services/dashboard.service.js";

const runTag = "datetest_" + randomUUID().replaceAll("-", "").slice(0, 12);
let tenant: OperationalBusinessFixture;
let other: OperationalBusinessFixture;
let fixturesStarted = false;
let day: string;
const rows: { date: string; total: number; status: "COMPLETED" | "CANCELLED" }[] = [];

async function assertTestConnection() {
  validateTestDatabaseEnvironment();
  if (process.env.NODE_ENV !== "test" || !["localhost", "127.0.0.1", "::1"].includes(process.env.DB_HOST ?? "")) {
    throw new Error("Business-date gate is restricted to the authorized loopback test DB");
  }
  if ((await querySingleRow<RowDataPacket>("SELECT DATABASE() AS db"))?.db !== "punto_venta_integration_test") {
    throw new Error("Unexpected test database");
  }
}

async function preflight() {
  await assertTestConnection();
  const clock = await querySingleRow<RowDataPacket>(
    "SELECT VERSION() AS version, @@session.time_zone AS zone, TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(),NOW()) AS offsetSeconds",
  );
  const core = Reflect.get(pool, "pool") as { config?: { connectionConfig?: { timezone?: string } } };
  if (clock?.zone !== "+00:00" || Number(clock.offsetSeconds) !== 0 || core.config?.connectionConfig?.timezone !== "Z") throw new Error("UTC driver/session required on the application pool");
  if (!await querySingleRow<RowDataPacket>("SELECT idSubscriptionPlan FROM subscription_plans WHERE is_active=1 LIMIT 1")) {
    throw new Error("An existing active test plan is required");
  }
  // A signed-off SQL install is required, before this gate owns any fixture.
  for (const [file, name] of [
    ["sales", "sp_create_sale"], ["purchases", "sp_create_purchase"], ["sales", "sp_get_sales"], ["purchases", "sp_get_purchases_by_business"],
    ["dashboard", "sp_get_dashboard_metrics"], ["dashboard", "sp_get_dashboard_charts_and_lists"], ["orders", "sp_order_list"], ["cash_sessions", "sp_cash_session_list"], ["cash_settlements", "sp_cash_settlements_list"],
  ]) {
    const source = readFileSync(new URL(`../../../db/procedures/${file}.sql`, import.meta.url), "utf8");
    const body = source.split(`CREATE PROCEDURE ${name}(`)[1].split("END$$")[0];
    const definition = await querySingleRow<RowDataPacket>(`SHOW CREATE PROCEDURE ${name}`);
    const installed = String(definition?.["Create Procedure"] ?? "");
    const canonicalBody = body.slice(body.indexOf("BEGIN"));
    const installedBody = installed.slice(installed.indexOf("BEGIN"));
    const normalize = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();
    if (normalize(installedBody) !== normalize(canonicalBody + "END")) throw new Error("Install current canonical procedures before the gate");
    const expected = [...body.slice(0, body.indexOf("BEGIN")).matchAll(/\bIN\s+(\w+)/g)].map(function name(match) { return match[1].toLowerCase(); });
    const [params] = await pool.query<RowDataPacket[]>("SELECT PARAMETER_NAME, DATA_TYPE FROM information_schema.PARAMETERS WHERE SPECIFIC_SCHEMA=DATABASE() AND SPECIFIC_NAME=? AND PARAMETER_MODE='IN' ORDER BY ORDINAL_POSITION", [name]);
    expect(params.map(function param(p) { return String(p.PARAMETER_NAME).toLowerCase(); })).toEqual(expected);
    expect(params.map((p) => String(p.DATA_TYPE).toLowerCase())).toEqual([...body.slice(0, body.indexOf("BEGIN")).matchAll(/\bIN\s+\w+\s+(\w+)/g)].map((match) => /mariadb/i.test(String(clock?.version)) && match[1].toLowerCase() === "json" ? "longtext" : match[1].toLowerCase()));

  }
}

function api(path: string, business = tenant) {
  return request(getTestApp()).get("/api" + path).set("Cookie", business.auth.cookies);
}

function utcFixture(row: { date: string; total: number; status: string }): { date: string; total: number; status: "COMPLETED" | "CANCELLED" } { if (row.status !== "COMPLETED" && row.status !== "CANCELLED") throw new Error("Invalid fixture status"); return { ...row, status: row.status, date: sqlUtc(businessDateTimeToDate(row.date)) }; }

async function insertRecords(business: OperationalBusinessFixture, data: typeof rows) {
  const idBusiness = business.business.idBusiness;
  const session = await createCashSessionFixture({
    idBusiness, idUser: business.owner.idUser, idCashRegister: business.defaultCashRegister.idCashRegister,
  });
  for (const row of data) {
    const idSale = await executeInsert(
      `INSERT INTO sales (idBusiness, idDeposit, idCashSession, idUser, idPaymentMethod, sale_number,
        idempotency_key, sale_date, subtotal, discount_total, total, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [idBusiness, business.defaultDeposit.idDeposit, session.idCashSession, business.owner.idUser,
        business.cashPaymentMethod.idPaymentMethod, "DATE-" + randomUUID(), randomUUID(), row.date, row.total, row.total, row.status],
    );
    await executeInsert(
      "INSERT INTO sale_payments (idBusiness, idSale, idPaymentMethod, amount, status, created_by_user_id) VALUES (?, ?, ?, ?, 'CONFIRMED', ?)",
      [idBusiness, idSale, business.cashPaymentMethod.idPaymentMethod, row.total, business.owner.idUser],
    );
    await executeInsert(
      `INSERT INTO purchases (idBusiness, idUser, purchase_number, idempotency_key, purchase_date, subtotal, discount_total, total, status)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [idBusiness, business.owner.idUser, "DATE-" + randomUUID(), randomUUID(), row.date, row.total, row.total, row.status],
    );
  }
}

async function cleanupOwnFixtures(): Promise<void> {
    await assertTestConnection();
    const prefix = `negocio-${runTag}`;
    const [tenants] = await pool.query<RowDataPacket[]>("SELECT idBusiness FROM businesses WHERE LEFT(slug, ?) = ?", [prefix.length, prefix]);
    const [users] = await pool.query<RowDataPacket[]>("SELECT idUser FROM users WHERE LEFT(username, ?) = ?", [runTag.length, runTag]);
    const ids = tenants.map(function id(row) { return Number(row.idBusiness); });
    const userIds = users.map(function id(row) { return Number(row.idUser); });
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        if (ids.length) {
            await connection.query("DELETE nr FROM notification_recipients nr JOIN notifications n ON n.idNotification = nr.idNotification WHERE n.idBusiness IN (?)", [ids]);
            await connection.query("DELETE e FROM subscription_events e JOIN business_subscriptions s ON s.idBusinessSubscription = e.idBusinessSubscription WHERE s.idBusiness IN (?)", [ids]);
            await connection.query("DELETE p FROM subscription_payments p JOIN business_subscriptions s ON s.idBusinessSubscription = p.idBusinessSubscription WHERE s.idBusiness IN (?)", [ids]);
            // Dependency order; every deletion is restricted to UUID-tagged tenants.
            for (const table of ["sale_refunds", "sale_return_items", "sale_returns", "order_events", "order_details", "delivery_events", "sale_payment_events", "sale_deliveries", "sale_payments", "cash_settlements", "sale_details", "sales", "orders", "purchase_details", "purchases", "stock_movements", "cash_movements", "cash_session_payment_summaries", "cash_sessions", "stock", "product_images", "products", "product_categories", "customers", "suppliers", "deposits", "cash_registers", "payment_methods", "notifications", "legal_acceptances", "business_user_permissions", "business_subscriptions", "platform_audit_logs", "user_sessions", "business_users"]) {
                await connection.query(`DELETE FROM \`${table}\` WHERE idBusiness IN (?)`, [ids]);
            }
            await connection.query("DELETE FROM businesses WHERE idBusiness IN (?)", [ids]);
        }
        if (userIds.length) {
            await connection.query("DELETE FROM notification_recipients WHERE idUser IN (?)", [userIds]);
            await connection.query("DELETE FROM user_sessions WHERE idUser IN (?)", [userIds]);
            await connection.query("DELETE FROM users WHERE idUser IN (?)", [userIds]);
        }
        await connection.commit();
    }
    catch (error) {
        await connection.rollback();
        throw error;
    }
    finally {
        connection.release();
    }
    expect(await countRows("businesses", "LEFT(slug, ?) = ?", [prefix.length, prefix])).toBe(0);
    expect(await countRows("users", "LEFT(username, ?) = ?", [runTag.length, runTag])).toBe(0);
    console.info(`Business-date cleanup OK: ${runTag}, tenants=${ids.length}, users=${userIds.length}, FK checks preserved`);
}

describe("Business-date HTTP/MySQL gate, operator authorization required", function gate() {
  beforeAll(async function setup() {
    await preflight();
    fixturesStarted = true;
    tenant = await createOperationalBusinessFixture(runTag + "_a");
    other = await createOperationalBusinessFixture(runTag + "_b");
    day = currentBusinessDate(new Date());
    const previous = new Date(day + "T00:00:00Z");
    previous.setUTCDate(previous.getUTCDate() - 1);
    rows.push(...[
      { date: previous.toISOString().slice(0, 10) + " 23:59:00", total: 100000, status: "COMPLETED" },
      { date: day + " 00:00:00", total: 10000, status: "COMPLETED" },
      { date: day + " 00:30:00", total: 20000, status: "COMPLETED" },
      { date: day + " 20:59:00", total: 30000, status: "COMPLETED" },
      { date: day + " 21:00:00", total: 40000, status: "COMPLETED" },
      { date: day + " 23:59:00", total: 50000, status: "COMPLETED" },
      { date: day + " 15:00:00", total: 90000, status: "CANCELLED" },
      { date: nextBusinessDate(day) + " 00:00:00", total: 200000, status: "COMPLETED" },
    ].map(utcFixture));
    await insertRecords(tenant, rows);
    await insertRecords(other, [{ date: sqlUtc(businessDateTimeToDate(day + " 12:00:00")), total: 999999, status: "COMPLETED" }]);
  });
  afterAll(async function cleanup() { if (fixturesStarted) await cleanupOwnFixtures(); });

  it("matches History COMPLETED and Dashboard today for Sales and Purchases", async function parity() {
    expect(currentBusinessDate(new Date())).toBe(day); // Rerun if setup crossed a commercial midnight.
    const history = await api("/sales").query({ startDate: day, endDate: day, status: "COMPLETED", limit: 100 });
    const dashboard = await api("/dashboard/metrics");
    expect(history.status, history.text).toBe(200);
    expect(dashboard.status, dashboard.text).toBe(200);
    expect(history.body.data.metrics).toMatchObject({ total: 5, completed: 5, completedTotal: 150000 });
    expect(dashboard.body.data.metrics).toMatchObject({
      todaySalesCount: 5, todaySalesTotal: 150000, todayPurchasesCount: 5, todayPurchasesTotal: 150000,
    });
    expect(dashboard.body.data.metrics.todaySalesCount).toBe(history.body.data.sales.length);
    for (const sale of history.body.data.sales) expect(currentBusinessDate(new Date(sale.saleDate))).toBe(day);
    const purchases = await api("/purchases").query({ startDate: day, endDate: day, status: "COMPLETED", limit: 100 });
    expect(purchases.status, purchases.text).toBe(200);
    expect(purchases.body.data.purchases).toHaveLength(5);
  });
  it("keeps listing and summary aligned with open, multi-day and inclusive calendar ends", async function ranges() {
    const yesterday = currentBusinessDate(sqlUtcToDate(rows[0].date));
    for (const [filters, total] of [
      [{ startDate: yesterday, endDate: day }, 7],
      [{ startDate: day }, 7], [{ endDate: day }, 7],
      [{ startDate: day, endDate: day }, 6],
    ] as const) {
      const result = await api("/sales").query({ ...filters, limit: 100 });
      expect(result.status, result.text).toBe(200);
      expect(result.body.data.pagination.totalRecords).toBe(total);
      expect(result.body.data.sales).toHaveLength(total);
      expect(result.body.data.metrics.total).toBe(total);
    }
  });
  it("classifies monthly totals, tickets, payment chart and yearly graph in the commercial calendar", async function months() {
    const edges = [
      { date: "2026-11-30 23:59:00", total: 111, status: "COMPLETED" as const },
      { date: "2026-12-01 00:00:00", total: 222, status: "COMPLETED" as const },
      { date: "2026-12-01 00:30:00", total: 333, status: "COMPLETED" as const },
      { date: "2026-12-31 23:59:00", total: 444, status: "COMPLETED" as const },
      { date: "2027-01-01 00:00:00", total: 555, status: "COMPLETED" as const },
    ].map(utcFixture);
    await insertRecords(tenant, edges);
    for (const date of ["2026-11-30 23:59:00", "2026-12-01 00:30:00", "2027-01-01 00:00:00"]) {
      const now = businessDateTimeToDate(date);
      const bounds = businessPeriods(now);
      const matches = [...rows, ...edges].filter(function month(row) {
        return row.status === "COMPLETED" && row.date >= bounds.monthStart && row.date < bounds.nextMonthStart;
      });
      const sum = matches.reduce(function total(sum, row) { return sum + row.total; }, 0);
      const data = await getDashboardDataService(tenant.business.idBusiness, undefined, now);
      expect(data.metrics.monthSalesTotal).toBe(sum);
      expect(data.metrics.monthPurchasesTotal).toBe(sum);
      expect(data.metrics.monthAverageTicket).toBeCloseTo(sum / matches.length, 2);
      expect(data.metrics.monthAveragePurchase).toBeCloseTo(sum / matches.length, 2);
      expect(data.salesByPaymentMethod.reduce(function total(sum, method) { return sum + method.totalAmount; }, 0)).toBe(sum);
      expect(data.monthlySales[Number(date.slice(5, 7)) - 1].totalAmount).toBe(sum);
      expect(data.monthlySales[Number(date.slice(5, 7)) - 1].salesCount).toBe(matches.length);
    }
  });
  it("initializes recycled/reconnected sessions and defaults/on-update as UTC", async function sessions() {
    const dirty = await pool.getConnection(); await dirty.query("SET SESSION time_zone = '+09:00'"); dirty.release();
    for (let i = 0; i < 2; i++) {
      const c = await pool.getConnection();
      const [rows] = await c.execute<RowDataPacket[]>("SELECT VERSION() AS version, @@session.time_zone AS zone, TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(),NOW()) AS offsetSeconds");
      expect(rows[0].zone).toBe("+00:00"); expect(Number(rows[0].offsetSeconds)).toBe(0);
      if (i === 0) c.destroy(); else c.release();
    }
    const category = await createProductCategoryFixture(tenant.business.idBusiness);
    const product = await createProductFixture({ idBusiness: tenant.business.idBusiness, idProductCategory: category.idProductCategory, idDeposit: tenant.defaultDeposit.idDeposit });
    await pool.execute("UPDATE products SET name=CONCAT(name,' utc') WHERE idBusiness=? AND idProduct=?", [tenant.business.idBusiness, product.idProduct]);
    const row = await querySingleRow<RowDataPacket>("SELECT created_at, updated_at, TIMESTAMPDIFF(SECOND,created_at,UTC_TIMESTAMP()) AS createdAge, TIMESTAMPDIFF(SECOND,updated_at,UTC_TIMESTAMP()) AS updatedAge FROM products WHERE idBusiness=? AND idProduct=?", [tenant.business.idBusiness, product.idProduct]);
    expect(Number(row?.createdAge)).toBeGreaterThanOrEqual(0); expect(Number(row?.createdAge)).toBeLessThan(10);
    expect(Number(row?.updatedAge)).toBeGreaterThanOrEqual(0); expect(Number(row?.updatedAge)).toBeLessThan(10);
    expect(row?.created_at).toBeInstanceOf(Date);
  });
  it("HTTP creates Sales/Purchases with the same UTC instant and commercial number; replay keeps history", async function creates() {
    const category = await createProductCategoryFixture(tenant.business.idBusiness);
    const product = await createProductFixture({ idBusiness: tenant.business.idBusiness, idProductCategory: category.idProductCategory, idDeposit: tenant.defaultDeposit.idDeposit, quantity: 100 });
    const cash = await createCashSessionFixture({ idBusiness: tenant.business.idBusiness, idUser: tenant.owner.idUser, idCashRegister: tenant.defaultCashRegister.idCashRegister });
    const post = (path: string, body: object, key: string) => request(getTestApp()).post("/api" + path).set("Cookie", tenant.auth.cookies).set("Idempotency-Key", key).send(body);
    const saleBody = { idCustomer: null, idDeposit: tenant.defaultDeposit.idDeposit, idCashSession: cash.idCashSession, subtotal: 20, discountTotal: 0, total: 20,
      items: [{ idProduct: product.idProduct, quantity: 1, unitPrice: 20, discount: 0, total: 20 }], payments: [{ idPaymentMethod: tenant.cashPaymentMethod.idPaymentMethod, amount: 20, status: "CONFIRMED" }] };
    const purchaseBody = { subtotal: 10, discountTotal: 0, total: 10, details: [{ idProduct: product.idProduct, idDeposit: tenant.defaultDeposit.idDeposit, quantity: 1, unitPrice: 10, discountAmount: 0, subtotal: 10 }] };
    const key = randomUUID(), purchaseKey = randomUUID();
    const clock = vi.spyOn(operationClock, "operationNow").mockReturnValue(new Date("2026-12-05T00:15:00Z"));
    try {
      const sale = await post("/sales", saleBody, key); expect(sale.status, sale.text).toBe(201);
      expect(sale.body.data.saleDate).toBe("2026-12-05T00:15:00.000Z"); expect(sale.body.data.createdAt).toBe(sale.body.data.saleDate); expect(sale.body.data.saleNumber).toMatch(/^VTA-20261204-/);
      const stored = await querySingleRow<RowDataPacket>("SELECT sale_date, created_at FROM sales WHERE idBusiness=? AND idSale=?", [tenant.business.idBusiness, sale.body.data.idSale]);
      expect(stored?.sale_date.toISOString()).toBe(sale.body.data.saleDate); expect(stored?.created_at.toISOString()).toBe(sale.body.data.createdAt);
      const ticket = await api(`/tickets/sale/${sale.body.data.idSale}`); expect(ticket.status, ticket.text).toBe(200); expect(ticket.body.data.sale.saleDate).toBe(sale.body.data.saleDate);
      const foreign = await api(`/sales/${sale.body.data.idSale}`, other); expect(foreign.status).toBe(404);
      const purchase = await post("/purchases", purchaseBody, purchaseKey); expect(purchase.status, purchase.text).toBe(201);
      expect(purchase.body.data.purchaseDate).toBe(sale.body.data.saleDate); expect(purchase.body.data.purchaseNumber).toMatch(/^CMP-20261204-/);
      clock.mockReturnValue(new Date("2026-12-05T03:15:00Z"));
      const replay = await post("/sales", saleBody, key); expect(replay.status, replay.text).toBeLessThan(300); expect(replay.body.data.saleNumber).toBe(sale.body.data.saleNumber); expect(replay.body.data.saleDate).toBe(sale.body.data.saleDate);
      const purchaseReplay = await post("/purchases", purchaseBody, purchaseKey); expect(purchaseReplay.status, purchaseReplay.text).toBeLessThan(300); expect(purchaseReplay.body.data.purchaseNumber).toBe(purchase.body.data.purchaseNumber);
      const count = await countRows("sales", "idBusiness=? AND idempotency_key=?", [tenant.business.idBusiness, key]); expect(count).toBe(1);
      const before = await countRows("sales", "idBusiness=?", [tenant.business.idBusiness]);
      const impossible = { ...saleBody, subtotal: 20000000, total: 20000000, items: [{ ...saleBody.items[0], quantity: 1000000, total: 20000000 }], payments: [{ ...saleBody.payments[0], amount: 20000000 }] };
      const failed = await post("/sales", impossible, randomUUID()); expect(failed.status).toBeGreaterThanOrEqual(400); expect(await countRows("sales", "idBusiness=?", [tenant.business.idBusiness])).toBe(before);
      const bounds = businessPeriods(new Date("2026-12-05T00:15:00Z"));
      // Explain the exact canonical SELECTs, replacing only procedure parameters.
      const values: Record<string, unknown> = {
        p_idBusiness: tenant.business.idBusiness, p_todayStart: bounds.todayStart,
        p_tomorrowStart: bounds.tomorrowStart, p_monthStart: bounds.monthStart,
        p_nextMonthStart: bounds.nextMonthStart, p_currentYear: bounds.currentYear,
        p_monthBoundaries: JSON.stringify(businessMonths(2026)),
        p_yearBoundaries: JSON.stringify(businessYears(new Date("2026-01-01T03:00:00Z"), new Date("2027-01-01T02:59:59Z"), 2026)),
        p_startDate: bounds.todayStart, p_endDate: bounds.tomorrowStart,
        p_limit: 20, p_offset: 0, p_status: "COMPLETED",
      };
      for (const [file, routine] of [["sales", "sp_get_sales"], ["dashboard", "sp_get_dashboard_metrics"], ["dashboard", "sp_get_dashboard_charts_and_lists"]]) {
        const source = readFileSync(new URL(`../../../db/procedures/${file}.sql`, import.meta.url), "utf8");
        const body = source.split(`CREATE PROCEDURE ${routine}(`)[1].split("END$$")[0];
        const selects = [...body.matchAll(/(?:^|\n)  SELECT[\s\S]*?;/g)].map((match) => match[0].trim());
        expect(selects.length).toBeGreaterThan(0);
        for (const select of selects) {
          const args: unknown[] = [];
          const query = select.replace(/\bp_\w+\b/g, (name) => { args.push(values[name] ?? null); return "?"; });
          const [plan] = await pool.query<RowDataPacket[]>("EXPLAIN " + query, args);
          expect(plan.length).toBeGreaterThan(0);
          // Tiny fixtures may legitimately choose ALL; retain the full plan for review.
          console.info("UTC_EXPLAIN", { routine, query, plan: plan.map((row) => ({ table: row.table, type: row.type, key: row.key, possible_keys: row.possible_keys, rows: row.rows, Extra: row.Extra })) });
        }
      }
    } finally { clock.mockRestore(); }
  });
  it("Order conversion shares the creation clock and replay/tenant isolation", async function conversion() {
    const category = await createProductCategoryFixture(tenant.business.idBusiness), customer = await createCustomerFixture(tenant.business.idBusiness);
    const product = await createProductFixture({ idBusiness: tenant.business.idBusiness, idProductCategory: category.idProductCategory, idDeposit: tenant.defaultDeposit.idDeposit, quantity: 100 });
    const cash = await createCashSessionFixture({ idBusiness: tenant.business.idBusiness, idUser: tenant.owner.idUser, idCashRegister: tenant.defaultCashRegister.idCashRegister });
    const req = (method: "post" | "patch", path: string, key = randomUUID(), business = tenant) => request(getTestApp())[method]("/api" + path).set("Cookie", business.auth.cookies).set("Idempotency-Key", key);
    const order = await req("post", "/orders").send({ idCustomer: customer.idCustomer, idDeposit: tenant.defaultDeposit.idDeposit, fulfillmentType: "PICKUP", subtotal: 20, discountTotal: 0, deliveryFee: 0, total: 20, items: [{ idProduct: product.idProduct, quantity: 1, unitPrice: 20, discount: 0, total: 20 }] });
    expect(order.status, order.text).toBe(201); const id = order.body.data.idOrder;
    for (const status of ["CONFIRMED", "PREPARING", "READY"]) expect((await req("patch", `/orders/${id}/status`).send({ status })).status).toBe(200);
    const body = { idCashSession: cash.idCashSession, payments: [{ idPaymentMethod: tenant.cashPaymentMethod.idPaymentMethod, amount: 20, status: "CONFIRMED" }] }, key = randomUUID();
    const clock = vi.spyOn(operationClock, "operationNow").mockReturnValue(new Date("2026-12-05T00:15:00Z"));
    try {
      const first = await req("post", `/orders/${id}/convert-to-sale`, key).send(body); expect(first.status, first.text).toBeLessThan(300);
      const sale = first.body.data.sale ?? first.body.data; expect(sale.saleNumber).toMatch(/^VTA-20261204-/); expect(sale.saleDate).toBe("2026-12-05T00:15:00.000Z");
      clock.mockReturnValue(new Date("2026-12-05T03:15:00Z"));
      const replay = await req("post", `/orders/${id}/convert-to-sale`, key).send(body); expect(replay.status, replay.text).toBeLessThan(300);
      expect((replay.body.data.sale ?? replay.body.data).idSale).toBe(sale.idSale);
      expect((await req("post", `/orders/${id}/convert-to-sale`, randomUUID(), other).send(body)).status).toBeGreaterThanOrEqual(400);
      expect(await countRows("sales", "idBusiness=? AND idOrder=?", [tenant.business.idBusiness, id])).toBe(1);
    } finally { clock.mockRestore(); }
  });

});

