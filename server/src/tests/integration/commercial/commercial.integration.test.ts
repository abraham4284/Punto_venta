import {legacyPublicBundleSchema} from "@/tests/fixtures/legacy-public-bundle-contract.fixture.js";
import {directExpectation} from "@/modules/businesses-app/commercial/helpers/direct-expectation.js";
// Real gate, guarded loopback/test only. Explicit operator authorization required; no DDL/reset.
import { randomUUID } from "node:crypto";
import { readFileSync,mkdirSync,writeFileSync } from "node:fs";
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import request from "supertest";
import type { RowDataPacket } from "mysql2";
import { pool } from "@/db/db.js";
import { getTestApp } from "@/tests/helpers/test-app.helper.js";
import { querySingleRow, validateTestDatabaseEnvironment } from "@/tests/helpers/test-database.helper.js";
import { countRows } from "@/tests/helpers/economic-db-test.helper.js";
import { createOperationalBusinessFixture } from "@/tests/fixtures/business.fixture.js";
import type { OperationalBusinessFixture } from "@/tests/fixtures/business.fixture.js";
import { createProductCategoryFixture } from "@/tests/fixtures/product-category.fixture.js";
import { createProductFixture } from "@/tests/fixtures/product.fixture.js";
import { createDepositFixture } from "@/tests/fixtures/deposit.fixture.js";
import { createCustomerFixture } from "@/tests/fixtures/customer.fixture.js";
import { createCashSessionFixture } from "@/tests/fixtures/cash-session.fixture.js";
import { createBusinessUserFixture } from "@/tests/fixtures/business-user.fixture.js";
import { loginBusinessTestUser } from "@/tests/helpers/business-auth-test.helper.js";
import { publicCatalogConfig } from "@/config/public-catalog.config.js";
import * as operationClock from "@/helpers/business-time.helper.js";
const runTag = "commercialtest" + randomUUID().replaceAll("-", "").slice(0, 12);
let posCustomerId:number;
let tenant: OperationalBusinessFixture, other: OperationalBusinessFixture, fixturesStarted = false, cashId: number;
const evidence:{explain:unknown[];metrics:unknown[];preflight?:unknown}={explain:[],metrics:[]};
function saveEvidence(){const out=process.env.F22_QA_ROOT;if(out){mkdirSync(out,{recursive:true});writeFileSync(`${out}/gate-results.json`,JSON.stringify(evidence,null,2));}}
const savedPublic = { ...publicCatalogConfig };
async function assertTestConnection() {
    validateTestDatabaseEnvironment();
    if (process.env.NODE_ENV !== "test" || !["localhost", "127.0.0.1", "::1"].includes(process.env.DB_HOST ?? "") || (await querySingleRow<RowDataPacket>("SELECT DATABASE() AS db"))?.db !== "punto_venta_integration_test")
        throw new Error("Authorized loopback test DB only");
}
async function preflight() {
    await assertTestConnection();
    const session = await querySingleRow<RowDataPacket>("SELECT @@session.time_zone AS zone,TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(),NOW()) AS offsetSeconds");
    expect(session?.zone).toBe("+00:00");
    expect(Number(session?.offsetSeconds)).toBe(0);
    evidence.preflight=await querySingleRow<RowDataPacket>("SELECT DATABASE() AS db,@@version AS version,@@session.time_zone AS zone,@@session.foreign_key_checks AS foreignKeys");
    if(process.env.F25_FOCUSED==='true'){
      for(const column of ['id_reference_deposit','retail_price_override','wholesale_price_override'])expect(Number((await querySingleRow<RowDataPacket>("SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND COLUMN_NAME=?",[column]))?.n),`Operator must install 011: ${column}`).toBe(1);
      expect(Number((await querySingleRow<RowDataPacket>("SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND CONSTRAINT_NAME IN ('fk_bundle_reference_deposit','chk_bundle_dual_prices')"))?.n)).toBe(2);
    }
    const core = Reflect.get(pool, "pool") as {
        config?: {
            connectionConfig?: {
                timezone?: string;
            };
        };
    };
    expect(core.config?.connectionConfig?.timezone).toBe("Z");
    for (const table of ["product_bundles", "product_bundle_items", "product_promotions", "commercial_sale_requests", "sale_commercial_lines"]) {
        expect((await querySingleRow<RowDataPacket>("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?", [table]))?.n).toBe(1);
    }
    expect((await querySingleRow<RowDataPacket>("SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='sale_details' AND COLUMN_NAME='unit_cost_snapshot'"))?.n).toBe(1);
    expect(Number((await querySingleRow<RowDataPacket>("SELECT COUNT(*) AS n FROM permissions WHERE code IN ('bundles.view','bundles.manage','product_promotions.view','product_promotions.manage','commercial.costs.view') AND is_active=1"))?.n)).toBe(5);
    const migration = readFileSync(new URL("../../../db/manual/010_commercial_pricing.sql", import.meta.url), "utf8");
    const constraints = [...migration.matchAll(/ADD CONSTRAINT (\w+) (?:FOREIGN KEY|CHECK)/g)].map(function name(m) { return m[1]; });
    const installed = await querySingleRow<RowDataPacket>("SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_NAME IN (?)", [constraints]);
    expect(Number(installed?.n)).toBe(constraints.length);
    const indexes = await querySingleRow<RowDataPacket>("SELECT COUNT(DISTINCT INDEX_NAME) AS n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND INDEX_NAME IN ('uq_bundle_slug','ix_bundle_public','ix_bundle_product','ix_promotion_product_window','uq_commercial_sale')");
    expect(Number(indexes?.n)).toBe(5);
    const source = readFileSync(new URL("../../../db/procedures/sales.sql", import.meta.url), "utf8");
    for (const [name, arity] of [["sp_create_sale", 14], ["sp_create_sale_detail_and_discount_stock", 9]] as const) {
        const section = source.split(`CREATE PROCEDURE ${name}(`)[1].split("END$$")[0];
        const definition = await querySingleRow<RowDataPacket>(`SHOW CREATE PROCEDURE ${name}`);
        const body = String(definition?.["Create Procedure"] ?? "");
        function normalize(v: string) { return v.replace(/\s+/g, " ").toLowerCase().trim(); }
        expect(normalize(body.slice(body.indexOf("BEGIN")))).toBe(normalize(section.slice(section.indexOf("BEGIN")) + "END"));
        expect((await querySingleRow<RowDataPacket>("SELECT COUNT(*) AS n FROM information_schema.PARAMETERS WHERE SPECIFIC_SCHEMA=DATABASE() AND SPECIFIC_NAME=? AND PARAMETER_MODE='IN'", [name]))?.n).toBe(arity);
        const [parameters] = await pool.query<RowDataPacket[]>("SELECT PARAMETER_NAME,DATA_TYPE FROM information_schema.PARAMETERS WHERE SPECIFIC_SCHEMA=DATABASE() AND SPECIFIC_NAME=? AND PARAMETER_MODE='IN' ORDER BY ORDINAL_POSITION", [name]);
        const expected = [...section.slice(0, section.indexOf("BEGIN")).matchAll(/\bIN\s+(\w+)\s+(\w+)/g)].map(function expected(m) { return [m[1].toLowerCase(), m[2].toLowerCase()]; });
        expect(parameters.map(function actual(p) { return [String(p.PARAMETER_NAME).toLowerCase(), String(p.DATA_TYPE).toLowerCase()]; })).toEqual(expected);
    }
    if (!await querySingleRow<RowDataPacket>("SELECT idSubscriptionPlan FROM subscription_plans WHERE is_active=1 LIMIT 1"))
        throw new Error("Pre-existing test plan required");
}
function api(method: "get" | "post" | "put" | "delete" | "patch", path: string, business = tenant, key?: string) {
    let req = request(getTestApp())[method]("/api" + path).set("Cookie", business.auth.cookies);
    if (key)
        req = req.set("Idempotency-Key", key);
    return req;
}
async function pair() { const category = await createProductCategoryFixture(tenant.business.idBusiness); const first = await createProductFixture({ idBusiness: tenant.business.idBusiness, idProductCategory: category.idProductCategory, idDeposit: tenant.defaultDeposit.idDeposit, quantity: 100 }); const second = await createProductFixture({ idBusiness: tenant.business.idBusiness, idProductCategory: category.idProductCategory, idDeposit: tenant.defaultDeposit.idDeposit, quantity: 100 }); await pool.query("UPDATE products SET price_wholesale=15 WHERE idBusiness=? AND idProduct IN (?)", [tenant.business.idBusiness, [first.idProduct, second.idProduct]]); return [first, second]; }
function definition(ids: number[]) { return { name: "Combo QA", slug: "combo-" + randomUUID(), mode: "FIXED_PRICE", fixedPrice: 49, enabled: true, published: true, components: [{ idProduct: ids[0], quantity: 2 }, { idProduct: ids[1], quantity: 1 }] }; }
async function createBundle(ids: number[], extra: object = {}) { const payload = { ...definition(ids), ...extra }; const response = await api("post", "/bundles").send(payload); expect(response.status, response.text).toBe(201); return { id: Number(response.body.data.idBundle), payload }; }
async function quote(items: object[]) { const intent = { idDeposit: tenant.defaultDeposit.idDeposit, idCustomer:items.some(i=>"kind" in i&&i.kind==="BUNDLE")?posCustomerId:null,items }; const response = await api("post", "/sales/commercial-quote").send(intent); expect(response.status, response.text).toBe(200); return { intent, quote: response.body.data }; }
function paymentBody(q: {
    intent: object;
    quote: {
        signature: string;
        total: number;
    };
}) { return { ...q.intent, idCashSession: cashId, expectedSignature: q.quote.signature, expectedTotal: q.quote.total, payments: [{ idPaymentMethod: tenant.cashPaymentMethod.idPaymentMethod, amount: q.quote.total, status: "CONFIRMED" }] }; }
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
            for (const table of ["sale_commercial_lines", "commercial_sale_requests", "product_bundle_items", "product_promotions", "product_bundles", "sale_refunds", "sale_return_items", "sale_returns", "order_events", "order_details", "delivery_events", "sale_payment_events", "sale_deliveries", "sale_payments", "cash_settlements", "sale_details", "sales", "orders", "purchase_details", "purchases", "stock_movements", "cash_movements", "cash_session_payment_summaries", "cash_sessions", "stock", "product_images", "products", "product_categories", "customers", "suppliers", "deposits", "cash_registers", "payment_methods", "notifications", "legal_acceptances", "business_user_permissions", "business_subscriptions", "platform_audit_logs", "user_sessions", "business_users"]) {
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
    expect(Number((await querySingleRow<RowDataPacket>("SELECT @@session.foreign_key_checks AS n"))?.n)).toBe(1);saveEvidence();
    console.info(`Business-date cleanup OK: ${runTag}, tenants=${ids.length}, users=${userIds.length}, FK checks preserved`);
}
describe("F1 commercial HTTP/MySQL gate (operator only)", function gate() {
    beforeAll(async function setup() { await preflight(); fixturesStarted = true; tenant = await createOperationalBusinessFixture(runTag + "_a"); other = await createOperationalBusinessFixture(runTag + "_b"); posCustomerId=(await (await import("@/tests/fixtures/customer.fixture.js")).createCustomerFixture(tenant.business.idBusiness)).idCustomer; cashId = (await createCashSessionFixture({ idBusiness: tenant.business.idBusiness, idUser: tenant.owner.idUser, idCashRegister: tenant.defaultCashRegister.idCashRegister })).idCashSession; publicCatalogConfig.enabled = true; publicCatalogConfig.businessSlug = tenant.business.slug; });
    afterAll(async function cleanup() {
        Object.assign(publicCatalogConfig, savedPublic);
        if (fixturesStarted)
            await cleanupOwnFixtures();
    });
    it("anonymous and unprivileged roles cannot manage definitions or read costs", async function permissions() { expect((await request(getTestApp()).post("/api/sales/commercial-quote").send({})).status).toBe(401); const seller = await createBusinessUserFixture({ idBusiness: tenant.business.idBusiness, role: "SELLER", usernamePrefix: runTag }); const auth = await loginBusinessTestUser({ username: seller.username, password: seller.plainPasswordForTest }); expect((await request(getTestApp()).get("/api/bundles").set("Cookie", auth.cookies)).status).toBe(403);expect((await request(getTestApp()).get(`/api/sales/pos/products?idDeposit=${tenant.defaultDeposit.idDeposit}`).set("Cookie",auth.cookies)).status).toBe(200);expect((await request(getTestApp()).get(`/api/sales/pos/bundles?idDeposit=${tenant.defaultDeposit.idDeposit}`).set("Cookie",auth.cookies)).status).toBe(403); expect((await request(getTestApp()).get("/api/sales/1/commercial-costs").set("Cookie", auth.cookies)).status).toBe(403); });
    it("defaults disabled/unpublished and old product contract stays intact", async function defaults() {
        const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct], { enabled: false, published: false });
        const hidden = await request(getTestApp()).get("/api/public/catalog/bundles/" + bundle.payload.slug);
        expect(hidden.status).toBe(404);
        const products = await request(getTestApp()).get("/api/public/catalog/products");
        expect(products.status).toBe(200);
        expect(products.headers["cache-control"]).toBe("no-store");
        const row = products.body.data.items.find((p: {
            idProduct: number;
        }) => p.idProduct === a.idProduct);
        expect(row).toMatchObject({ price: 20, priceSale: 20, priceWholesale: 15, promotions: { retail: null, wholesale: null } });
    });
    it("tenant cannot edit another definition or compose foreign products", async function isolation() { const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct]); expect((await api("get", "/bundles/" + bundle.id, other)).status).toBe(404); expect((await api("post", "/bundles", other).send(bundle.payload)).status).toBe(400); expect((await api("post", "/sales/commercial-quote", other).send({ idDeposit: other.defaultDeposit.idDeposit, items: [{ kind: "BUNDLE", id: bundle.id, quantity: 1 }] })).status).toBeGreaterThanOrEqual(400); });
    it("concurrent overlapping rules serialize, adjacent windows are allowed", async function overlap() { const [a] = await pair(); const payload = { idProduct: a.idProduct, tier: "RETAIL", mode: "FIXED_PRICE", value: 18, enabled: true }; const responses = await Promise.all([api("post", "/product-promotions").send(payload), api("post", "/product-promotions").send(payload)]); expect(responses.map(r => r.status).sort()).toEqual([201, 409]); const otherProduct = (await pair())[0]; const split = "2027-01-01T03:00:00Z"; expect((await api("post", "/product-promotions").send({ ...payload, idProduct: otherProduct.idProduct, endsAt: split })).status).toBe(201); expect((await api("post", "/product-promotions").send({ ...payload, idProduct: otherProduct.idProduct, startsAt: split })).status).toBe(201); });
    it("tiers independent, scheduled/expired offers hidden and exact end exclusive", async function promotions() { const [a] = await pair(); const base = { idProduct: a.idProduct, tier: "WHOLESALE", mode: "FIXED_PRICE", value: 14, enabled: true, published: true }; const future = await api("post", "/product-promotions").send({ ...base, startsAt: "2090-01-01T00:00:00Z" }); expect(future.status).toBe(201); const response = await request(getTestApp()).get("/api/public/catalog/products/" + a.slug); expect(response.body.data).toMatchObject({ priceSale: 20, priceWholesale: 15, promotions: { retail: null, wholesale: null }, nextPriceChangeAt: "2090-01-01T00:00:00.000Z" }); expect((await api("delete", "/product-promotions/" + future.body.data.idPromotion)).status).toBe(200); const active = await api("post", "/product-promotions").send(base); expect(active.status).toBe(201); const detail = await request(getTestApp()).get("/api/public/catalog/products/" + a.slug); expect(detail.body.data.promotions.wholesale.effectivePrice).toBe(14); expect(detail.body.data.promotions.retail).toBeNull(); });
    it("public combo capacity is per-deposit and public payload never leaks costs", async function capacity() { const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct]); const response = await request(getTestApp()).get("/api/public/catalog/bundles/" + bundle.payload.slug); expect(response.status, response.text).toBe(200); expect(response.body.data.stockAvailable).toBe(50); expect(JSON.stringify(response.body.data)).not.toMatch(/unitCost|price_cost|margin|idBusiness|idDeposit|fingerprint/); await pool.query("UPDATE stock SET quantity=0 WHERE idBusiness=? AND idProduct=?", [tenant.business.idBusiness, b.idProduct]); const changed = await request(getTestApp()).get("/api/public/catalog/bundles/" + bundle.payload.slug); expect(changed.body.data.stockAvailable).toBe(0); expect(changed.body.data.availabilityStatus).toBe("out_of_stock"); });
    it("mixed sale deducts aggregate physical stock and stores cost/group snapshots exactly once", async function mixed() {
        const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct]);
        const q = await quote([{ kind: "BUNDLE", id: bundle.id, quantity: 2 }, { kind: "PRODUCT", id: a.idProduct, quantity: 1 }]);
        expect(q.quote.total).toBe(118);
        const key = randomUUID(), created = await api("post", "/sales/commercial", tenant, key).send(paymentBody(q));
        expect(created.status, created.text).toBe(201);
        const id = created.body.data.sale.idSale;
        const totals = await querySingleRow<RowDataPacket>("SELECT SUM(subtotal) AS net,SUM(quantity*unit_cost_snapshot) AS cost FROM sale_details WHERE idBusiness=? AND idSale=?", [tenant.business.idBusiness, id]);
        expect(Number(totals?.net)).toBe(118);
        expect(Number(totals?.cost)).toBe(70);
        const stock = await querySingleRow<RowDataPacket>("SELECT quantity FROM stock WHERE idBusiness=? AND idProduct=? AND idDeposit=?", [tenant.business.idBusiness, a.idProduct, tenant.defaultDeposit.idDeposit]);
        expect(Number(stock?.quantity)).toBe(95);
        expect(created.body.data.commercial.lines.some((l: {
            origin: string;
        }) => l.origin === "BUNDLE")).toBe(true);
        const replay = await api("post", "/sales/commercial", tenant, key).send(paymentBody(q));
        expect(replay.body.data.idempotentReplay).toBe(true);
        expect(replay.body.data.sale.idSale).toBe(id);
        const legacy = await api("post", "/sales", tenant, key).send({ idDeposit: tenant.defaultDeposit.idDeposit, idCashSession: cashId, subtotal: 20, discountTotal: 0, total: 20, items: [{ idProduct: a.idProduct, quantity: 1, unitPrice: 20, discount: 0, total: 20 }], payments: [{ idPaymentMethod: tenant.cashPaymentMethod.idPaymentMethod, amount: 20, status: "CONFIRMED" }] });
        expect(legacy.status).toBe(409);
    });
    it("replay survives definition/stock changes but a different intention conflicts", async function replay() { const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct]); const q = await quote([{ kind: "BUNDLE", id: bundle.id, quantity: 1 }]), body = paymentBody(q), key = randomUUID(); const first = await api("post", "/sales/commercial", tenant, key).send(body); expect(first.status, first.text).toBe(201); await api("delete", "/bundles/" + bundle.id); await pool.query("UPDATE stock SET quantity=0 WHERE idBusiness=? AND idProduct IN (?)", [tenant.business.idBusiness, [a.idProduct, b.idProduct]]); const replay = await api("post", "/sales/commercial", tenant, key).send(body); expect(replay.status, replay.text).toBe(200); expect(replay.body.data.sale.idSale).toBe(first.body.data.sale.idSale); const changed = await api("post", "/sales/commercial", tenant, key).send({ ...body, items: [{ kind: "BUNDLE", id: bundle.id, quantity: 2 }] }); expect(changed.status).toBe(409); });
    it("price or stock changed after quote is 409 with zero sales/payment/claim effects", async function requote() { const [a] = await pair(), q = await quote([{ kind: "PRODUCT", id: a.idProduct, quantity: 1 }]), key = randomUUID(); await pool.query("UPDATE products SET price_sale=21 WHERE idBusiness=? AND idProduct=?", [tenant.business.idBusiness, a.idProduct]); const response = await api("post", "/sales/commercial", tenant, key).send(paymentBody(q)); expect(response.status).toBe(409); expect(response.body.code).toBe("COMMERCIAL_REQUOTE_REQUIRED"); expect(await countRows("sales", "idBusiness=? AND idempotency_key=?", [tenant.business.idBusiness, key])).toBe(0); expect(await countRows("commercial_sale_requests", "idBusiness=? AND idempotency_key=?", [tenant.business.idBusiness, key])).toBe(0); });
    it("competing commits cannot make stock negative", async function concurrent() { const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct]); await pool.query("UPDATE stock SET quantity=CASE WHEN idProduct=? THEN 2 ELSE 1 END WHERE idBusiness=? AND idProduct IN (?)", [a.idProduct, tenant.business.idBusiness, [a.idProduct, b.idProduct]]); const q = await quote([{ kind: "BUNDLE", id: bundle.id, quantity: 1 }]); const responses = await Promise.all([api("post", "/sales/commercial", tenant, randomUUID()).send(paymentBody(q)), api("post", "/sales/commercial", tenant, randomUUID()).send(paymentBody(q))]); expect(responses.filter(r => r.status === 201)).toHaveLength(1); expect(responses.filter(r => r.status === 409)).toHaveLength(1); expect(Number((await querySingleRow<RowDataPacket>("SELECT MIN(quantity) AS n FROM stock WHERE idBusiness=? AND idProduct IN (?)", [tenant.business.idBusiness, [a.idProduct, b.idProduct]]))?.n)).toBe(0); });
    it("same-key concurrent requests produce one economic sale", async function keyRace() { const [a] = await pair(), q = await quote([{ kind: "PRODUCT", id: a.idProduct, quantity: 1 }]), key = randomUUID(); const responses = await Promise.all([api("post", "/sales/commercial", tenant, key).send(paymentBody(q)), api("post", "/sales/commercial", tenant, key).send(paymentBody(q))]); expect(responses.every(r => r.status === 201 || r.status === 200)).toBe(true); expect(new Set(responses.map(r => r.body.data.sale.idSale)).size).toBe(1); expect(await countRows("sales", "idBusiness=? AND idempotency_key=?", [tenant.business.idBusiness, key])).toBe(1); });
    it("wrong payment aborts entire transaction including idempotency claim", async function payment() { const [a] = await pair(), q = await quote([{ kind: "PRODUCT", id: a.idProduct, quantity: 1 }]), key = randomUUID(); const response = await api("post", "/sales/commercial", tenant, key).send({ ...paymentBody(q), payments: [{ idPaymentMethod: tenant.cashPaymentMethod.idPaymentMethod, amount: 19, status: "CONFIRMED" }] }); expect(response.status).toBe(400); expect(await countRows("commercial_sale_requests", "idBusiness=? AND idempotency_key=?", [tenant.business.idBusiness, key])).toBe(0); });
    it("legacy sale still accepts its exact payload and captures current cost", async function legacy() { const [a] = await pair(), key = randomUUID(); const response = await api("post", "/sales", tenant, key).send({ idDeposit: tenant.defaultDeposit.idDeposit, idCashSession: cashId, subtotal: 19, discountTotal: 0, total: 19, items: [{ idProduct: a.idProduct, quantity: 1, unitPrice: 19, discount: 0, total: 19 }], payments: [{ idPaymentMethod: tenant.cashPaymentMethod.idPaymentMethod, amount: 19, status: "CONFIRMED" }] }); expect(response.status, response.text).toBe(201); const cost = await querySingleRow<RowDataPacket>("SELECT unit_cost_snapshot FROM sale_details WHERE idBusiness=? AND idSale=?", [tenant.business.idBusiness, response.body.data.idSale]); expect(Number(cost?.unit_cost_snapshot)).toBe(10); });
    it("returns an individual component at its assigned net; cancellation preserves snapshots", async function refund() { const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct]); const q = await quote([{ kind: "BUNDLE", id: bundle.id, quantity: 1 }]), sale = await api("post", "/sales/commercial", tenant, randomUUID()).send(paymentBody(q)); expect(sale.status, sale.text).toBe(201); const dto = sale.body.data.sale; const line = dto.items[0]; const result = await api("post", `/sales/${dto.idSale}/returns`, tenant, randomUUID()).send({ reason: "QA component", idCashSession: cashId, items: [{ idSaleDetail: line.idSaleDetail, quantity: line.quantity, restock: true }], refunds: [{ idSalePayment: dto.payments[0].idSalePayment, amount: line.total }] }); expect(result.status, result.text).toBe(201); expect((await api("patch", `/sales/${dto.idSale}/cancel`)).status).toBe(409); expect(await countRows("sale_commercial_lines", "idBusiness=? AND idSaleDetail=?", [tenant.business.idBusiness, line.idSaleDetail])).toBe(1); });
    it("new Sale uses the same server instant for quote/number/header across local day", async function utc() {
        const [a] = await pair(), clock = vi.spyOn(operationClock, "operationNow").mockReturnValue(new Date("2026-12-05T00:15:00Z"));
        try {
            const q = await quote([{ kind: "PRODUCT", id: a.idProduct, quantity: 1 }]);
            const response = await api("post", "/sales/commercial", tenant, randomUUID()).send(paymentBody(q));
            expect(response.status, response.text).toBe(201);
            expect(response.body.data.sale.saleDate).toBe("2026-12-05T00:15:00.000Z");
            expect(response.body.data.sale.saleNumber).toMatch(/^VTA-20261204-/);
        }
        finally {
            clock.mockRestore();
        }
    });
    it("capacity sums complete deposits, never global component sums", async function coLocation() { const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct]); const depot = await createDepositFixture(tenant.business.idBusiness); await pool.query("UPDATE stock SET quantity=0 WHERE idBusiness=? AND idProduct=?", [tenant.business.idBusiness, b.idProduct]); await pool.query("INSERT INTO stock (idBusiness,idProduct,idDeposit,quantity) VALUES (?,?,?,100)", [tenant.business.idBusiness, b.idProduct, depot.idDeposit]); let response = await request(getTestApp()).get("/api/public/catalog/bundles/" + bundle.payload.slug); expect(response.body.data.stockAvailable).toBe(0); await pool.query("INSERT INTO stock (idBusiness,idProduct,idDeposit,quantity) VALUES (?,?,?,20)", [tenant.business.idBusiness, a.idProduct, depot.idDeposit]); response = await request(getTestApp()).get("/api/public/catalog/bundles/" + bundle.payload.slug); expect(response.body.data.stockAvailable).toBe(10); await pool.query("UPDATE stock SET quantity=6 WHERE idBusiness=? AND idProduct=? AND idDeposit=?", [tenant.business.idBusiness, b.idProduct, tenant.defaultDeposit.idDeposit]); response = await request(getTestApp()).get("/api/public/catalog/bundles/" + bundle.payload.slug); expect(response.body.data.stockAvailable).toBe(16); });
    it("cancellation restores only physical demand and keeps immutable groups/cost", async function cancellation() {
        const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct]), q = await quote([{ kind: "BUNDLE", id: bundle.id, quantity: 1 }]);
        const response = await api("post", "/sales/commercial", tenant, randomUUID()).send(paymentBody(q));
        expect(response.status, response.text).toBe(201);
        const id = response.body.data.sale.idSale;
        const before = await countRows("sale_commercial_lines", "idBusiness=? AND idSaleDetail IN (SELECT idSaleDetail FROM sale_details WHERE idBusiness=? AND idSale=?)", [tenant.business.idBusiness, tenant.business.idBusiness, id]);
        await pool.query("UPDATE products SET price_cost=99 WHERE idBusiness=? AND idProduct IN (?)", [tenant.business.idBusiness, [a.idProduct, b.idProduct]]);
        const costs = await api("get", `/sales/${id}/commercial-costs`);
        expect(costs.status).toBe(200);
        expect(costs.body.data.every((l: {
            unitCost: number;
        }) => l.unitCost === 10)).toBe(true);
        expect((await api("patch", `/sales/${id}/cancel`)).status).toBe(200);
        const [balances] = await pool.query<RowDataPacket[]>("SELECT quantity FROM stock WHERE idBusiness=? AND idProduct IN (?)", [tenant.business.idBusiness, [a.idProduct, b.idProduct]]);
        expect(balances.every(r => Number(r.quantity) === 100)).toBe(true);
        expect(await countRows("sale_commercial_lines", "idBusiness=? AND idSaleDetail IN (SELECT idSaleDetail FROM sale_details WHERE idBusiness=? AND idSale=?)", [tenant.business.idBusiness, tenant.business.idBusiness, id])).toBe(before);
    });
    it("Dashboard and ticket count one commercial header with correct physical total", async function metrics() { const [a, b] = await pair(), bundle = await createBundle([a.idProduct, b.idProduct]); const before = await api("get", "/dashboard/metrics"), q = await quote([{ kind: "BUNDLE", id: bundle.id, quantity: 1 }]); const sale = await api("post", "/sales/commercial", tenant, randomUUID()).send(paymentBody(q)); expect(sale.status, sale.text).toBe(201); const after = await api("get", "/dashboard/metrics"); expect(after.body.data.metrics.todaySalesTotal - before.body.data.metrics.todaySalesTotal).toBe(49); expect(after.body.data.metrics.todaySalesCount - before.body.data.metrics.todaySalesCount).toBe(1); const ticket = await api("get", `/tickets/sale/${sale.body.data.sale.idSale}`); expect(ticket.status, ticket.text).toBe(200); expect(ticket.body.data.sale.total).toBe(49); expect(ticket.body.data.sale.saleDate).toBe(sale.body.data.sale.saleDate); });
    it("Order conversion preserves pact price even with live promotions and captures cost", async function orders() {
        const [a] = await pair(), customer = await createCustomerFixture(tenant.business.idBusiness);
        const promo = await api("post", "/product-promotions").send({ idProduct: a.idProduct, tier: "RETAIL", mode: "FIXED_PRICE", value: 18, enabled: true });
        expect(promo.status).toBe(201);
        const order = await api("post", "/orders", tenant, randomUUID()).send({ idCustomer: customer.idCustomer, idDeposit: tenant.defaultDeposit.idDeposit, fulfillmentType: "PICKUP", subtotal: 19, discountTotal: 0, deliveryFee: 0, total: 19, items: [{ idProduct: a.idProduct, quantity: 1, unitPrice: 19, discount: 0, total: 19 }] });
        expect(order.status, order.text).toBe(201);
        const id = order.body.data.idOrder;
        for (const status of ["CONFIRMED", "PREPARING", "READY"])
            expect((await api("patch", `/orders/${id}/status`).send({ status })).status).toBe(200);
        const key = randomUUID(), body = { idCashSession: cashId, payments: [{ idPaymentMethod: tenant.cashPaymentMethod.idPaymentMethod, amount: 19, status: "CONFIRMED" }] };
        const response = await api("post", `/orders/${id}/convert-to-sale`, tenant, key).send(body);
        expect(response.status, response.text).toBeLessThan(300);
        const sale = response.body.data.sale ?? response.body.data;
        expect(sale.total).toBe(19);
        const cost = await querySingleRow<RowDataPacket>("SELECT unit_cost_snapshot FROM sale_details WHERE idBusiness=? AND idSale=?", [tenant.business.idBusiness, sale.idSale]);
        expect(Number(cost?.unit_cost_snapshot)).toBe(10);
        expect((await api("post", `/orders/${id}/convert-to-sale`, tenant, key).send(body)).status).toBeLessThan(300);
    });
    it("expiry between quote and commit requires requote without renewing the offer", async function expires() {
        const [a] = await pair();
        const promotion = await api("post", "/product-promotions").send({ idProduct: a.idProduct, tier: "RETAIL", mode: "FIXED_PRICE", value: 18, enabled: true, endsAt: "2090-01-01T00:00:00Z" });
        expect(promotion.status, promotion.text).toBe(201);
        const clock = vi.spyOn(operationClock, "operationNow").mockReturnValue(new Date("2089-12-31T23:59:59Z"));
        try {
            const q = await quote([{ kind: "PRODUCT", id: a.idProduct, quantity: 1 }]);
            expect(q.quote.total).toBe(18);
            clock.mockReturnValue(new Date("2090-01-01T00:00:00Z"));
            const key = randomUUID();
            const response = await api("post", "/sales/commercial", tenant, key).send(paymentBody(q));
            expect(response.status).toBe(409);
            expect(response.body.code).toBe("COMMERCIAL_REQUOTE_REQUIRED");
            expect(await countRows("sales", "idBusiness=? AND idempotency_key=?", [tenant.business.idBusiness, key])).toBe(0);
        }
        finally {
            clock.mockRestore();
        }
    });
    it("explains actual public batch/list/count and overlap reads", async function explain() {
        const publicSource = readFileSync(new URL("../../../modules/businesses-app/commercial/services/public-commercial.service.ts", import.meta.url), "utf8");
        const batch = publicSource.match(/"SELECT pp\.\*[^"\n]+"/)?.[0];
        const predicate = publicSource.match(/const predicate = `([\s\S]*?)`;/)?.[1]?.replace('${legacyVisibility}',"AND b.mode<>'CUSTOM_PRICES'");
        if (!batch || !predicate)
            throw new Error("Canonical queries moved; update this gate before running");
        const now = operationClock.sqlUtc(new Date()), id = tenant.business.idBusiness;
        const reads: {
            sql: string;
            args: unknown[];
        }[] = [
            {sql:"SELECT p.idProduct FROM products p JOIN product_categories c ON c.idBusiness=p.idBusiness AND c.idProductCategory=p.idProductCategory WHERE p.idBusiness=? AND p.is_active=1 AND c.is_active=1 AND p.sale_mode='STOCK' AND (?='' OR p.name LIKE CONCAT('%',?,'%') OR p.barcode=?) ORDER BY p.name,p.idProduct LIMIT ? OFFSET ?",args:[id,'','','',100,0]},
            {sql:"SELECT p.idBundle FROM product_bundles p WHERE p.idBusiness=? AND p.enabled=1 AND (p.starts_at IS NULL OR p.starts_at<=?) AND (p.ends_at IS NULL OR p.ends_at>?) AND (?='' OR p.name LIKE CONCAT('%',?,'%')) ORDER BY p.name,p.idBundle LIMIT ? OFFSET ?",args:[id,now,now,'','',50,0]},
            { sql: JSON.parse(batch), args: [tenant.business.slug, [1, 2]] },
            { sql: `SELECT COUNT(*) AS total ${predicate}`, args: [id, now, now, "", "", null, null] },
            { sql: `SELECT b.idBundle ${predicate} ORDER BY b.name,b.idBundle LIMIT ? OFFSET ?`, args: [id, now, now, "", "", null, null, 20, 0] },
            { sql: "SELECT * FROM product_promotions WHERE idBusiness=? AND idProduct IN (?) ORDER BY idProduct,idPromotion FOR UPDATE", args: [id, [1, 2]] },
            { sql: "SELECT s.idDeposit,s.idProduct,s.quantity FROM stock s JOIN deposits d ON d.idBusiness=s.idBusiness AND d.idDeposit=s.idDeposit AND d.is_active=1 WHERE s.idBusiness=? AND s.idProduct IN (?) ORDER BY s.idDeposit,s.idProduct", args: [id, [1, 2]] }
        ];
        for (const query of reads) {
            const [plan] = await pool.query<RowDataPacket[]>("EXPLAIN " + query.sql, query.args);
            expect(plan.length).toBeGreaterThan(0);
            evidence.explain.push({sql:query.sql,plan});
            console.info("COMMERCIAL_EXPLAIN", { query: query.sql, plan });
        }
    });
    it("F2.2 private POS batch preloads internal offers, tiers and no costs",async()=>{
      const [a,b]=await pair();const promo=await api('post','/product-promotions').send({idProduct:a.idProduct,tier:'RETAIL',mode:'FIXED_PRICE',value:18,enabled:true,published:false});expect(promo.status).toBe(201);
      const bundle=await createBundle([a.idProduct,b.idProduct],{published:false});
      const response=await api('get',`/sales/pos/products?idDeposit=${tenant.defaultDeposit.idDeposit}&ids=${a.idProduct},${b.idProduct}`);expect(response.status,response.text).toBe(200);expect(response.body.data.items).toHaveLength(2);expect(response.body.data.items.find((p:{idProduct:number})=>p.idProduct===a.idProduct).prices.retail.effectivePrice).toBe(18);expect(response.headers['server-timing']).toMatch(/queries/);evidence.metrics.push({kind:"products",timing:response.headers["server-timing"]});expect(JSON.stringify(response.body.data)).not.toMatch(/priceCost|price_cost|unitCost|margin|grossProfit/);
      const combos=await api('get',`/sales/pos/bundles?idDeposit=${tenant.defaultDeposit.idDeposit}&ids=${bundle.id}`);expect(combos.status,combos.text).toBe(200);evidence.metrics.push({kind:"bundles",timing:combos.headers["server-timing"]});expect(combos.body.data.items[0].prices.retail.effectivePrice).toBe(49);expect(combos.body.data.items[0].components[0].product.prices.wholesale.effectivePrice).toBe(15);
      expect((await api('get',`/sales/pos/products?idDeposit=${other.defaultDeposit.idDeposit}`)).status).toBe(400);
    });
    it("F2.2 consumer cannot quote or commit a new bundle, v1 and v2",async()=>{
      const [a,b]=await pair(),bundle=await createBundle([a.idProduct,b.idProduct]);
      for(const pricingVersion of [undefined,2]){const intent={idDeposit:tenant.defaultDeposit.idDeposit,pricingVersion,items:[{kind:'BUNDLE',id:bundle.id,quantity:1}]};const response=await api('post','/sales/commercial-quote').send(intent);expect(response.status).toBe(400);expect(response.body.code).toBe('COMBO_CUSTOMER_REQUIRED');const commit=await api('post','/sales/commercial',tenant,randomUUID()).send({...intent,idCashSession:cashId,expectedSignature:'0'.repeat(64),expectedTotal:49,payments:[{idPaymentMethod:tenant.cashPaymentMethod.idPaymentMethod,amount:49,status:'CONFIRMED'}]});expect(commit.status).toBe(400);expect(commit.body.code).toBe('COMBO_CUSTOMER_REQUIRED');}
    });
    it("F2.2 offer+extra discount and net global persist exact totals, replay and ticket",async()=>{
      const [a,b]=await pair();await pool.query('UPDATE products SET price_sale=10000 WHERE idBusiness=? AND idProduct=?',[tenant.business.idBusiness,a.idProduct]);await pool.query('UPDATE products SET price_sale=17000 WHERE idBusiness=? AND idProduct=?',[tenant.business.idBusiness,b.idProduct]);
      expect((await api('post','/product-promotions').send({idProduct:a.idProduct,tier:'RETAIL',mode:'FIXED_PRICE',value:9000,enabled:true,published:false})).status).toBe(201);
      const intent={pricingVersion:2,idDeposit:tenant.defaultDeposit.idDeposit,idCustomer:null,globalDiscountPercent:10,items:[{kind:'PRODUCT',id:a.idProduct,quantity:1,lineDiscountPercent:5},{kind:'PRODUCT',id:b.idProduct,quantity:1,lineDiscountPercent:10}]};
      const response=await api('post','/sales/commercial-quote').send(intent);expect(response.status,response.text).toBe(200);expect(response.body.data.total).toBe(22320);expect(response.body.data.breakdown.map((l:{total:number})=>l.total)).toEqual([8550,13770]);
      const q={intent,quote:response.body.data},body=paymentBody(q),key=randomUUID();const commit=await api('post','/sales/commercial',tenant,key).send(body);expect(commit.status,commit.text).toBe(201);expect(commit.body.data.sale.total).toBe(22320);expect((await api('post','/sales/commercial',tenant,key).send(body)).status).toBe(200);
      const ticket=await api('get',`/tickets/sale/${commit.body.data.sale.idSale}`);expect(ticket.body.data.sale.total).toBe(22320);
    });
    it("F2.2 first-buy AUTO_WHOLESALE includes prospective bundle physical units",async()=>{
      const [a,b]=await pair(),customer=await createCustomerFixture(tenant.business.idBusiness);await pool.query("UPDATE businesses SET wholesale_enabled=1,wholesale_qualification_type='QUANTITY',wholesale_minimum_quantity=3,wholesale_minimum_amount=NULL WHERE idBusiness=?",[tenant.business.idBusiness]);
      try{const bundle=await createBundle([a.idProduct,b.idProduct],{mode:'AUTO_WHOLESALE',fixedPrice:null,published:false});const intent={pricingVersion:2,idDeposit:tenant.defaultDeposit.idDeposit,idCustomer:customer.idCustomer,items:[{kind:'BUNDLE',id:bundle.id,quantity:1}]};const q=await api('post','/sales/commercial-quote').send(intent);expect(q.status,q.text).toBe(200);expect(q.body.data.pricingType).toBe('WHOLESALE');expect(q.body.data.total).toBe(45);const result=await api('post','/sales/commercial',tenant,randomUUID()).send({...paymentBody({intent,quote:q.body.data}),pricingType:'WHOLESALE'});expect(result.status,result.text).toBe(201);expect((await querySingleRow<RowDataPacket>('SELECT pricing_tier FROM customers WHERE idBusiness=? AND idCustomer=?',[tenant.business.idBusiness,customer.idCustomer]))?.pricing_tier).toBe('WHOLESALE');}
      finally{await pool.query("UPDATE businesses SET wholesale_enabled=0,wholesale_qualification_type='AMOUNT',wholesale_minimum_quantity=NULL,wholesale_minimum_amount=NULL WHERE idBusiness=?",[tenant.business.idBusiness]);}
    });


    it('F2.2 fractional physical gross is persisted per line without SQL changes',async()=>{
      const [a,b]=await pair();await pool.query("UPDATE products SET unit_type='KG',price_sale=0.5,price_cost=0.01 WHERE idBusiness=? AND idProduct IN (?)",[tenant.business.idBusiness,[a.idProduct,b.idProduct]]);
      const intent={pricingVersion:2,idDeposit:tenant.defaultDeposit.idDeposit,items:[a,b].map(p=>({kind:'PRODUCT',id:p.idProduct,quantity:0.03}))};
      const q=await api('post','/sales/commercial-quote').send(intent);expect(q.status,q.text).toBe(200);expect(q.body.data.subtotal).toBe(0.04);const response=await api('post','/sales/commercial',tenant,randomUUID()).send(paymentBody({intent,quote:q.body.data}));expect(response.status,response.text).toBe(201);
      const [physical]=await pool.query<RowDataPacket[]>('SELECT subtotal FROM sale_details WHERE idBusiness=? AND idSale=? ORDER BY idSaleDetail',[tenant.business.idBusiness,response.body.data.sale.idSale]);expect(physical.map(l=>Number(l.subtotal))).toEqual([0.02,0.02]);expect(response.body.data.sale.total).toBe(0.04);
    });


    it('F2.3 administrative components use selected deposit and never require sales.create',async()=>{
      const [a,b]=await pair(),depot=await createDepositFixture(tenant.business.idBusiness);await pool.query('INSERT INTO stock(idBusiness,idProduct,idDeposit,quantity) VALUES(?,?,?,0),(?,?,?,3)',[tenant.business.idBusiness,a.idProduct,depot.idDeposit,tenant.business.idBusiness,b.idProduct,depot.idDeposit]);
      const one=await api('get',`/bundles/component-products?idDeposit=${tenant.defaultDeposit.idDeposit}&ids=${a.idProduct},${b.idProduct}`),two=await api('get',`/bundles/component-products?idDeposit=${depot.idDeposit}&ids=${a.idProduct},${b.idProduct}`);expect(one.status,one.text).toBe(200);expect(two.status,two.text).toBe(200);expect(one.body.data.items.every((p:{stock:number})=>p.stock===100)).toBe(true);expect(two.body.data.items.map((p:{stock:number})=>p.stock).sort()).toEqual([0,3]);expect((await api('get',`/bundles/component-products?idDeposit=${depot.idDeposit}&search=${a.barcode}`)).body.data.items).toHaveLength(0);expect((await api('get',`/bundles/component-products?idDeposit=${other.defaultDeposit.idDeposit}`)).status).toBe(400);
      const user=await createBusinessUserFixture({idBusiness:tenant.business.idBusiness,role:'SELLER',usernamePrefix:runTag});
      for(const [code,effect] of [['bundles.view','ALLOW'],['products.view','ALLOW'],['commercial.costs.view','DENY'],['sales.create','DENY']])await pool.query('INSERT INTO business_user_permissions(idBusiness,idUser,idPermission,effect,created_by_user_id) SELECT ?,?,idPermission,?,? FROM permissions WHERE code=?',[tenant.business.idBusiness,user.idUser,effect,tenant.owner.idUser,code]);
      const auth=await loginBusinessTestUser({username:user.username,password:user.plainPasswordForTest});const allowed=await request(getTestApp()).get(`/api/bundles/component-products?idDeposit=${depot.idDeposit}&ids=${a.idProduct}`).set('Cookie',auth.cookies);expect(allowed.status,allowed.text).toBe(200);expect(allowed.body.data.items[0].cost).toBeNull();expect((await request(getTestApp()).get(`/api/sales/pos/products?idDeposit=${depot.idDeposit}`).set('Cookie',auth.cookies)).status).toBe(403);

    });
    it('F2.3 stock notification transitions and concurrent evaluations are deduplicated',async()=>{
      const {evaluateStockNotificationsBatch}=await import('@/modules/notifications/services/notifications.service.js');const [p]=await pair(),input={idBusiness:tenant.business.idBusiness,idDeposit:tenant.defaultDeposit.idDeposit,idProducts:[p.idProduct]};const keys=[`STOCK_CRITICAL:B${input.idBusiness}:P${p.idProduct}:D${input.idDeposit}`,`STOCK_OUT:B${input.idBusiness}:P${p.idProduct}:D${input.idDeposit}`];
      await pool.query('UPDATE products SET stock_min=3 WHERE idBusiness=? AND idProduct=?',[input.idBusiness,p.idProduct]);await pool.query('UPDATE stock SET quantity=2 WHERE idBusiness=? AND idDeposit=? AND idProduct=?',[input.idBusiness,input.idDeposit,p.idProduct]);await Promise.all([evaluateStockNotificationsBatch(input),evaluateStockNotificationsBatch(input)]);
      const active=async()=>{const [rows]=await pool.query<RowDataPacket[]>("SELECT type FROM notifications WHERE idBusiness=? AND deduplication_key IN (?) AND status='ACTIVE'",[input.idBusiness,keys]);return rows.map(r=>r.type);};expect(await active()).toEqual(['STOCK_CRITICAL']);
      await pool.query('UPDATE stock SET quantity=0 WHERE idBusiness=? AND idDeposit=? AND idProduct=?',[input.idBusiness,input.idDeposit,p.idProduct]);await evaluateStockNotificationsBatch(input);expect(await active()).toEqual(['STOCK_OUT']);await pool.query('UPDATE stock SET quantity=10 WHERE idBusiness=? AND idDeposit=? AND idProduct=?',[input.idBusiness,input.idDeposit,p.idProduct]);await evaluateStockNotificationsBatch(input);expect(await active()).toEqual([]);
    });
    it('F2.3 closed cash at commit remains authoritative without a frontend current fetch',async()=>{
      const [p]=await pair(),q=await quote([{kind:'PRODUCT',id:p.idProduct,quantity:1}]);const result=await api('post','/sales/commercial',tenant,randomUUID()).send({...paymentBody(q),idCashSession:2147483647});expect(result.status,result.text).toBe(409);expect(result.body.code).toBe('OPEN_CASH_SESSION_REQUIRED');
    });

    it('F2.3 timing headers expose safe stages only to the configured CORS origin',async()=>{
      const [p]=await pair(),key=randomUUID(),input={pricingVersion:2,idDeposit:tenant.defaultDeposit.idDeposit,items:[{kind:'PRODUCT',id:p.idProduct,quantity:1}]},origin=process.env.FRONTEND_URL!;
      const result=await api('post','/sales/commercial-quote',tenant,key).set('Origin',origin).set('X-CSRF-Protection','1').send(input);expect(result.status,result.text).toBe(200);expect(result.headers['server-timing']).toMatch(/http_backend;dur=/);expect(result.headers['server-timing']).toMatch(/serialization;dur=/);expect(result.headers['server-timing']).not.toContain(key);expect(result.headers['server-timing']).not.toContain(p.name);expect(result.headers['timing-allow-origin']).toBe(origin);expect(result.headers['access-control-expose-headers']).toContain('Server-Timing');expect(result.headers['x-operation-id']).not.toBe(key);
      const denied=await api('post','/sales/commercial-quote').set('Origin','https://untrusted.invalid').send(input);expect(denied.headers['access-control-allow-origin']).toBeUndefined();expect(denied.headers['timing-allow-origin']).toBeUndefined();
    });
    it('F2.6-A exact barcode isolates tenant/deposit, availability, promos and validation',async()=>{
      const [a,b]=await pair(),barcode='000AB-'+randomUUID().slice(0,8),deposit=tenant.defaultDeposit.idDeposit;
      await pool.query('UPDATE products SET barcode=? WHERE idBusiness=? AND idProduct=?',[barcode,tenant.business.idBusiness,a.idProduct]);
      const url=`/sales/pos/products/by-barcode?idDeposit=${deposit}&barcode=${barcode}`;
      for(const [tier,value]of [['RETAIL',18],['WHOLESALE',14]]as const){const r=await api('post','/product-promotions').send({idProduct:a.idProduct,tier,mode:'FIXED_PRICE',value,enabled:true,published:false});expect(r.status,r.text).toBe(201);}
      const found=await api('get',url);expect(found.status,found.text).toBe(200);expect(found.headers['cache-control']).toBe('no-store');expect(found.body.data).toMatchObject({found:true,product:{idProduct:a.idProduct,barcode,prices:{retail:{effectivePrice:18},wholesale:{effectivePrice:14}}}});
      const general=await api('get',`/sales/pos/products?idDeposit=${deposit}&ids=${a.idProduct}`);
      expect({...general.body.data.items[0],asOf:null}).toEqual({...found.body.data.product,asOf:null});
      expect((await api('get',url.replace(barcode,barcode.toLowerCase()))).body.data.found).toBe(false);
      expect((await api('get',url,other)).status).toBe(400);
      expect((await api('get',`/sales/pos/products/by-barcode?idDeposit=${other.defaultDeposit.idDeposit}&barcode=${barcode}`,other)).body.data).toMatchObject({found:false,product:null});
      expect((await request(getTestApp()).get('/api'+url)).status).toBe(401);
      const seller=await createBusinessUserFixture({idBusiness:tenant.business.idBusiness,role:'SELLER',usernamePrefix:runTag});
      await pool.query("INSERT INTO business_user_permissions(idBusiness,idUser,idPermission,effect,created_by_user_id) SELECT ?,?,idPermission,'DENY',? FROM permissions WHERE code='sales.create'",[tenant.business.idBusiness,seller.idUser,tenant.owner.idUser]);
      const auth=await loginBusinessTestUser({username:seller.username,password:seller.plainPasswordForTest});expect((await request(getTestApp()).get('/api'+url).set('Cookie',auth.cookies)).status).toBe(403);

      for(const suffix of ['&idBusiness=1','&page=1'])expect((await api('get',url+suffix)).status).toBe(400);
      expect((await api('get',`/sales/pos/products/by-barcode?idDeposit=${deposit}&barcode=${'x'.repeat(101)}`)).status).toBe(400);
      await expect(pool.query('UPDATE products SET barcode=? WHERE idBusiness=? AND idProduct=?',[barcode,tenant.business.idBusiness,b.idProduct])).rejects.toMatchObject({code:'ER_DUP_ENTRY'});
      await pool.query('UPDATE stock SET quantity=0 WHERE idBusiness=? AND idProduct=?',[tenant.business.idBusiness,a.idProduct]);expect((await api('get',url)).body.data.product.stockQuantity).toBe(0);
      for(const mutation of ["sale_mode='ON_ORDER'","is_active=0"]){await pool.query(`UPDATE products SET ${mutation} WHERE idBusiness=? AND idProduct=?`,[tenant.business.idBusiness,a.idProduct]);expect((await api('get',url)).body.data.found).toBe(false);await pool.query("UPDATE products SET sale_mode='STOCK',is_active=1 WHERE idBusiness=? AND idProduct=?",[tenant.business.idBusiness,a.idProduct]);}
      await pool.query('UPDATE product_categories SET is_active=0 WHERE idBusiness=? AND idProductCategory=(SELECT idProductCategory FROM products WHERE idBusiness=? AND idProduct=?)',[tenant.business.idBusiness,tenant.business.idBusiness,a.idProduct]);expect((await api('get',url)).body.data.found).toBe(false);
      await pool.query('UPDATE product_categories SET is_active=1 WHERE idBusiness=?',[tenant.business.idBusiness]);
    });
    it('F2.6-A exact barcode preserves UTC promotion boundaries and deposit status',async()=>{
      const [a]=await pair(),barcode='UTC-'+randomUUID(),deposit=tenant.defaultDeposit.idDeposit;
      await pool.query('UPDATE products SET barcode=? WHERE idBusiness=? AND idProduct=?',[barcode,tenant.business.idBusiness,a.idProduct]);
      const start='2027-02-01T00:00:00.000Z',end='2027-02-01T00:01:00.000Z';
      expect((await api('post','/product-promotions').send({idProduct:a.idProduct,tier:'RETAIL',mode:'FIXED_PRICE',value:18,enabled:true,startsAt:start,endsAt:end})).status).toBe(201);
      const clock=vi.spyOn(operationClock,'operationNow');
      try{for(const [instant,expected,next]of [['2027-01-31T23:59:59.000Z',20,start],[start,18,end],[end,20,null]]as const){clock.mockReturnValue(new Date(instant));const r=await api('get',`/sales/pos/products/by-barcode?idDeposit=${deposit}&barcode=${barcode}`);expect(r.status,r.text).toBe(200);expect(r.body.data.product.prices.retail.effectivePrice).toBe(expected);expect(r.body.data).toMatchObject({asOf:instant,nextPriceChangeAt:next});}}
      finally{clock.mockRestore();}
      const inactive=await createDepositFixture(tenant.business.idBusiness);await pool.query('UPDATE deposits SET is_active=0 WHERE idBusiness=? AND idDeposit=?',[tenant.business.idBusiness,inactive.idDeposit]);expect((await api('get',`/sales/pos/products/by-barcode?idDeposit=${inactive.idDeposit}&barcode=${barcode}`)).body.code).toBe('DEPOSIT_UNAVAILABLE');
    });
    it.runIf(process.env.F26A_PROFILE==='true')('F2.6-A search baseline/profile without economic writes',async()=>{
      const report:{label:string;fixtureSize:number;cases:unknown[];plans:unknown[]}= {label:process.env.F26A_LABEL??'current',fixtureSize:150,cases:[],plans:[]};
      const category=await createProductCategoryFixture(tenant.business.idBusiness),ids:number[]=[];
      await pool.query("UPDATE product_categories SET name='Auriculares',slug='auriculares' WHERE idBusiness=? AND idProductCategory=?",[tenant.business.idBusiness,category.idProductCategory]);
      for(let i=0;i<150;i++){const p=await createProductFixture({idBusiness:tenant.business.idBusiness,idProductCategory:category.idProductCategory,idDeposit:tenant.defaultDeposit.idDeposit,quantity:10,namePrefix:i<30?'Auricular Bluetooth Stratech':'Base QA'});ids.push(p.idProduct);}
      await pool.query("UPDATE products SET barcode='000AB-01',name='Auricular Bluetooth Stratech' WHERE idBusiness=? AND idProduct=?",[tenant.business.idBusiness,ids[0]]);
      const urls=[['pos-search',`/sales/pos/products?idDeposit=${tenant.defaultDeposit.idDeposit}&search=Auricular&limit=30`],['legacy-barcode',`/sales/pos/products?idDeposit=${tenant.defaultDeposit.idDeposit}&search=000AB-01&limit=100`],['public-single','/public/catalog/products?search=Stratech'],['public-multiple','/public/catalog/products?search=auricular%20stratech'],['public-category','/public/catalog/products?search=Stratech&categorySlug=auriculares'],['public-empty','/public/catalog/products?search=zz-no-match']];
      if(process.env.F26A_LABEL!=='before')urls.push(['exact-barcode',`/sales/pos/products/by-barcode?idDeposit=${tenant.defaultDeposit.idDeposit}&barcode=000AB-01`]);
      if(report.label!=='before'){
        const url=`/sales/pos/products?idDeposit=${tenant.defaultDeposit.idDeposit}&search=Base%20QA&limit=100`,first=await api('get',url),second=await api('get',url+'&page=2');
        expect(first.status,first.text).toBe(200);expect(first.body.data.items).toHaveLength(100);expect(second.body.data.items).toHaveLength(20);expect(first.body.data.pagination).toMatchObject({totalRecords:120,totalPages:2});
        expect(new Set([...first.body.data.items,...second.body.data.items].map((p:{idProduct:number})=>p.idProduct)).size).toBe(120);
        expect((await api('get',url.replace('limit=100','limit=101'))).status).toBe(400);
      }

      const {performance}=await import('node:perf_hooks');
      for(const [name,url]of urls){for(let i=0;i<6;i++){const start=performance.now(),r=await api('get',url);expect(r.status,r.text).toBe(200);if(i>0)report.cases.push({name,sample:i,httpMs:performance.now()-start,bytes:Buffer.byteLength(r.text),timing:r.headers['server-timing'],count:r.body.data?.items?.length??(r.body.data?.product?1:0)});}}
      const [index]=await pool.query<RowDataPacket[]>("SHOW INDEX FROM products WHERE Key_name='uk_product_business_barcode'");expect(index.map(i=>i.Column_name)).toEqual(['idBusiness','barcode']);expect(index.every(i=>Number(i.Non_unique)===0)).toBe(true);
      const [plan]=await pool.query<RowDataPacket[]>('EXPLAIN SELECT p.idProduct FROM products p WHERE p.idBusiness=? AND p.barcode=?',[tenant.business.idBusiness,'000AB-01']);report.plans.push({kind:'existing-barcode-index',plan});expect(plan[0].key).toBe('uk_product_business_barcode');
      if(report.label!=='before'){
        const source=readFileSync(new URL('../../../db/procedures/storefront_catalog.sql',import.meta.url),'utf8').split('CREATE PROCEDURE sp_storefront_get_products(')[1].split('END$$')[0];
        const select=source.slice(source.indexOf('  SELECT\n'),source.indexOf('  SELECT COUNT(DISTINCT'));
        for(const search of ['Stratech','auricular stratech','']){
          const values:Record<string,unknown>={v_search:search,v_pattern:search,v_tokens:JSON.stringify(search?search.split(' '):[]),p_business_slug:tenant.business.slug,p_limit:24,p_offset:0,p_category_slug:null},args:unknown[]=[];
          const sql=select.trim().replace(/\b(v_search|v_pattern|v_tokens|p_business_slug|p_limit|p_offset|p_category_slug)\b/g,key=>{args.push(values[key]);return '?';});
          const [plan]=await pool.query<RowDataPacket[]>('EXPLAIN '+sql,args);report.plans.push({kind:'public-page',search,plan});expect(plan.length).toBeGreaterThan(0);
        }
      }
      if(process.env.F22_QA_ROOT){mkdirSync(process.env.F22_QA_ROOT,{recursive:true});writeFileSync(`${process.env.F22_QA_ROOT}/search-${report.label}.json`,JSON.stringify(report,null,2));}
    },120000);
    it.runIf(process.env.F25_FOCUSED==='true')('F2.5 reference omission/null/tenant and economic revision are safe',async()=>{
      const [a,b]=await pair(),ref=await createDepositFixture(tenant.business.idBusiness,'Reference QA'),first=await createBundle([a.idProduct,b.idProduct],{idReferenceDeposit:tenant.defaultDeposit.idDeposit});
      const next=await api('put','/bundles/'+first.id).send({...first.payload,idReferenceDeposit:ref.idDeposit});expect(next.status,next.text).toBe(200);expect(next.body.data.idReferenceDeposit).toBe(ref.idDeposit);expect(next.body.data.revision).toBe(1);
      const omitted=await api('put','/bundles/'+first.id).send(first.payload);expect(omitted.status,omitted.text).toBe(200);expect(omitted.body.data.idReferenceDeposit).toBe(tenant.defaultDeposit.idDeposit);
      const {idReferenceDeposit:drop,...legacy}=first.payload as typeof first.payload&{idReferenceDeposit:number};const legacyUpdate=await api('put','/bundles/'+first.id).send(legacy);expect(legacyUpdate.status,legacyUpdate.text).toBe(200);expect(legacyUpdate.body.data.idReferenceDeposit).toBe(tenant.defaultDeposit.idDeposit);
      const foreign=await api('put','/bundles/'+first.id).send({...legacy,idReferenceDeposit:other.defaultDeposit.idDeposit});expect(foreign.status).toBe(400);expect(foreign.body.code).toBe('DEPOSIT_UNAVAILABLE');
      await pool.query('UPDATE deposits SET is_active=0 WHERE idBusiness=? AND idDeposit=?',[tenant.business.idBusiness,ref.idDeposit]);expect((await api('put','/bundles/'+first.id).send({...legacy,idReferenceDeposit:ref.idDeposit})).status).toBe(400);
      const cleared=await api('put','/bundles/'+first.id).send({...legacy,idReferenceDeposit:null});expect(cleared.status,cleared.text).toBe(200);expect(cleared.body.data.idReferenceDeposit).toBeNull();expect(cleared.body.data.revision).toBe(1);
    });
    it.runIf(process.env.F25_FOCUSED==='true')('F2.5 dual CRUD/public v2/POS v3 preserve economics and legacy contract',async()=>{
      const [a,b]=await pair(),policy=await querySingleRow<RowDataPacket>('SELECT wholesale_enabled,wholesale_qualification_type,wholesale_minimum_amount,wholesale_minimum_quantity FROM businesses WHERE idBusiness=?',[tenant.business.idBusiness]);
      try{
        await pool.query("UPDATE businesses SET wholesale_enabled=1,wholesale_qualification_type='QUANTITY',wholesale_minimum_quantity=1,wholesale_minimum_amount=NULL WHERE idBusiness=?",[tenant.business.idBusiness]);
        for(const [p,r,w] of [[a,17000,12000],[b,18000,13380]] as const)await pool.query('UPDATE products SET price_sale=?,price_wholesale=? WHERE idBusiness=? AND idProduct=?',[r,w,tenant.business.idBusiness,p.idProduct]);
        const payload={...definition([a.idProduct,b.idProduct]),name:'Dual QA '+runTag,slug:'dual-'+runTag,mode:'CUSTOM_PRICES',fixedPrice:null,retailPriceOverride:null,wholesalePriceOverride:23390,idReferenceDeposit:tenant.defaultDeposit.idDeposit,components:[{idProduct:a.idProduct,quantity:1},{idProduct:b.idProduct,quantity:1}]};
        const created=await api('post','/bundles').send(payload);expect(created.status,created.text).toBe(201);const id=created.body.data.idBundle;
        const preview=await api('get',`/bundles/${id}/preview?idDeposit=${tenant.defaultDeposit.idDeposit}&pricingType=WHOLESALE`);expect(preview.status,preview.text).toBe(200);expect(preview.body.data.prices.wholesale.savings).toBe(1990);expect(preview.body.data.prices.wholesale.savingsPercentage).toBe(7.84);expect(preview.body.data.commercialSavings).toEqual({amount:11610,percentage:33.17});
        const legacy=await request(getTestApp()).get('/api/public/catalog/bundles');expect(legacy.status).toBe(200);for(const item of legacy.body.data.items)expect(legacyPublicBundleSchema.safeParse(item).success).toBe(true);expect(legacy.body.data.items.some((b:{idBundle:number})=>b.idBundle===id)).toBe(false);expect(legacy.body.data.items.every((b:{mode:string;commercialSavings?:unknown})=>['AUTO_RETAIL','AUTO_WHOLESALE','FIXED_PRICE'].includes(b.mode)&&b.commercialSavings===undefined)).toBe(true);expect((await request(getTestApp()).get('/api/public/catalog/bundles/'+payload.slug)).status).toBe(404);
        const detail=await request(getTestApp()).get('/api/public/catalog/bundles/'+payload.slug+'?contractVersion=2'),list=await request(getTestApp()).get('/api/public/catalog/bundles?contractVersion=2&search='+encodeURIComponent(payload.name));expect(detail.status,detail.text).toBe(200);expect(list.status,list.text).toBe(200);expect(detail.body.data.mode).toBe('CUSTOM_PRICES');expect(detail.body.data.commercialSavings).toEqual({amount:11610,percentage:33.17});expect(detail.body.data.prices.wholesale.savings).toBe(1990);expect(JSON.stringify(detail.body)).not.toMatch(/idReferenceDeposit|id_reference_deposit|unitCost|price_cost|grossProfit|marginPercentage/);if(process.env.F22_QA_ROOT){writeFileSync(process.env.F22_QA_ROOT+'/dual-public-list.json',JSON.stringify(list.body,null,2));writeFileSync(process.env.F22_QA_ROOT+'/dual-public-detail.json',JSON.stringify(detail.body,null,2));}
        const {retailPriceOverride:omitRetail,wholesalePriceOverride:omitWholesale,...withoutOverrides}=payload;const kept=await api('put','/bundles/'+id).send(withoutOverrides);expect(kept.status,kept.text).toBe(200);expect(kept.body.data.wholesalePriceOverride).toBe(23390);expect(kept.body.data.revision).toBe(1);
        const intent={idDeposit:tenant.defaultDeposit.idDeposit,idCustomer:posCustomerId,pricingType:'WHOLESALE',items:[{kind:'BUNDLE',id,quantity:1}]};const body=await directBody(intent);const ref=await createDepositFixture(tenant.business.idBusiness,'Other reference QA');const refOnly=await api('put','/bundles/'+id).send({...payload,idReferenceDeposit:ref.idDeposit});expect(refOnly.status,refOnly.text).toBe(200);expect(refOnly.body.data.revision).toBe(1);
        const key=randomUUID(),sale=await api('post','/sales/commercial',tenant,key).send(body);expect(sale.status,sale.text).toBe(201);expect(sale.body.data.sale.total).toBe(23390);expect(JSON.stringify(sale.body.data.commercial)).not.toContain('idReferenceDeposit');expect((await api('post','/sales/commercial',tenant,key).send(body)).body.data.idempotentReplay).toBe(true);
        const staleBody=await directBody(intent);const changedOverride=await api('put','/bundles/'+id).send({...payload,retailPriceOverride:34000});expect(changedOverride.status,changedOverride.text).toBe(200);const staleKey=randomUUID(),stale=await api('post','/sales/commercial',tenant,staleKey).send(staleBody);expect(stale.body.code).toBe('COMMERCIAL_EXPECTATION_CHANGED');expect(await countRows('sales','idBusiness=? AND idempotency_key=?',[tenant.business.idBusiness,staleKey])).toBe(0);expect((await api('put','/bundles/'+id).send(payload)).status).toBe(200);
        await pool.query('UPDATE products SET price_wholesale=16000 WHERE idBusiness=? AND idProduct=?',[tenant.business.idBusiness,b.idProduct]);const updated=await api('get',`/bundles/${id}/preview?idDeposit=${tenant.defaultDeposit.idDeposit}&pricingType=WHOLESALE`);expect(updated.body.data.prices.wholesale.effectivePrice).toBe(23390);expect(updated.body.data.prices.wholesale.savings).toBe(4610);
        const reset=await api('put','/bundles/'+id).send({...payload,wholesalePriceOverride:null});expect(reset.status,reset.text).toBe(200);const resetPreview=await api('get',`/bundles/${id}/preview?idDeposit=${tenant.defaultDeposit.idDeposit}&pricingType=WHOLESALE`);expect(resetPreview.body.data.prices.wholesale.effectivePrice).toBe(28000);
        const inverted=await api('put','/bundles/'+id).send({...payload,retailPriceOverride:20000,wholesalePriceOverride:30000});expect(inverted.body.code).toBe('DUAL_PRICES_INVERTED');
        await pool.query('UPDATE businesses SET wholesale_enabled=0 WHERE idBusiness=?',[tenant.business.idBusiness]);const underRetail=await api('put','/bundles/'+id).send({...payload,retailPriceOverride:2,wholesalePriceOverride:1});expect(underRetail.body.code).toBe('BELOW_COST_CONFIRMATION_REQUIRED');await pool.query('UPDATE businesses SET wholesale_enabled=1 WHERE idBusiness=?',[tenant.business.idBusiness]);
        const under=await api('put','/bundles/'+id).send({...payload,wholesalePriceOverride:1});expect(under.body.code).toBe('BELOW_COST_CONFIRMATION_REQUIRED');expect((await api('put','/bundles/'+id).send({...payload,wholesalePriceOverride:1,confirmBelowCost:true})).status).toBe(200);
        await pool.query('UPDATE products SET price_sale=0.01 WHERE idBusiness=? AND idProduct IN (?)',[tenant.business.idBusiness,[a.idProduct,b.idProduct]]);const drift=await request(getTestApp()).get('/api/public/catalog/bundles/'+payload.slug+'?contractVersion=2');expect(drift.status,drift.text).toBe(200);expect(drift.body.data.commercialSavings).toBeNull();expect(drift.body.data.prices.wholesale.warnings).toContain('RETAIL_BELOW_WHOLESALE');
      }finally{await pool.query('UPDATE businesses SET wholesale_enabled=?,wholesale_qualification_type=?,wholesale_minimum_amount=?,wholesale_minimum_quantity=? WHERE idBusiness=?',[policy!.wholesale_enabled,policy!.wholesale_qualification_type,policy!.wholesale_minimum_amount,policy!.wholesale_minimum_quantity,tenant.business.idBusiness]);}
    });
    async function directBody(intent:object){const q=await api('post','/sales/commercial-quote').send({pricingVersion:2,...intent});expect(q.status,q.text).toBe(200);const b=paymentBody({intent:{pricingVersion:3,...intent},quote:q.body.data});return {...b,pricingType:q.body.data.pricingType,expectedSignature:undefined,expectedEconomy:directExpectation(q.body.data,('deliveryFee' in intent?Number(intent.deliveryFee):0))};}
    it('F2.4 direct simple, promotion discounts, combo and weighed Decimal keep persisted totals',async()=>{
      const [a,b]=await pair(),bundle=await createBundle([a.idProduct,b.idProduct]);
      for(const kind of ['simple','promotion','combo','weighed']){
        if(kind==='promotion'){const r=await api('post','/product-promotions').send({idProduct:a.idProduct,tier:'RETAIL',mode:'FIXED_PRICE',value:18,enabled:true});expect(r.status,r.text).toBe(201);}
        if(kind==='weighed')await pool.query("UPDATE products SET unit_type='KG',price_sale=13.37 WHERE idBusiness=? AND idProduct=?",[tenant.business.idBusiness,b.idProduct]);
        const body=await directBody({idDeposit:tenant.defaultDeposit.idDeposit,idCustomer:kind==='combo'?posCustomerId:null,globalDiscountPercent:3.25,items:kind==='combo'?[{kind:'BUNDLE',id:bundle.id,quantity:1},{kind:'PRODUCT',id:a.idProduct,quantity:1,lineDiscountPercent:5}]:[{kind:'PRODUCT',id:kind==='weighed'?b.idProduct:a.idProduct,quantity:kind==='weighed'?0.37:1,lineDiscountPercent:5}]});const r=await api('post','/sales/commercial',tenant,randomUUID()).send(body);expect(r.status,r.text).toBe(201);expect(r.body.data.sale.total).toBe(body.expectedTotal);expect(JSON.stringify(r.body.data.commercial)).not.toMatch(/unitCost|price_cost/);
      }
    });
    it('F2.4 detects compensated masters, stock and rule revision with rollback of claim',async()=>{
      const [a,b]=await pair();
      for(const change of ['compensated','stock','rule']){
        const body=await directBody({idDeposit:tenant.defaultDeposit.idDeposit,items:[{kind:'PRODUCT',id:a.idProduct,quantity:1},{kind:'PRODUCT',id:b.idProduct,quantity:1}]});
        if(change==='compensated')await pool.query('UPDATE products SET price_sale=CASE WHEN idProduct=? THEN 21 ELSE 19 END WHERE idBusiness=? AND idProduct IN (?)',[a.idProduct,tenant.business.idBusiness,[a.idProduct,b.idProduct]]);
        if(change==='stock')await pool.query('UPDATE stock SET quantity=quantity+1 WHERE idBusiness=? AND idDeposit=? AND idProduct=?',[tenant.business.idBusiness,tenant.defaultDeposit.idDeposit,a.idProduct]);
        if(change==='rule'){const r=await api('post','/product-promotions').send({idProduct:a.idProduct,tier:'RETAIL',mode:'FIXED_PRICE',value:18,enabled:true});expect(r.status,r.text).toBe(201);}
        const key=randomUUID(),r=await api('post','/sales/commercial',tenant,key).send(body);expect(r.status,r.text).toBe(409);expect(r.body.code).toBe('COMMERCIAL_EXPECTATION_CHANGED');expect(await countRows('sales','idBusiness=? AND idempotency_key=?',[tenant.business.idBusiness,key])).toBe(0);expect(await countRows('commercial_sale_requests','idBusiness=? AND idempotency_key=?',[tenant.business.idBusiness,key])).toBe(0);
      }
    });
    it('F2.4 direct first wholesale purchase retains manual price and atomic tier upgrade',async()=>{
      const [a]=await pair(),customer=await createCustomerFixture(tenant.business.idBusiness),policy=await querySingleRow<RowDataPacket>('SELECT wholesale_enabled,wholesale_qualification_type,wholesale_minimum_amount,wholesale_minimum_quantity FROM businesses WHERE idBusiness=?',[tenant.business.idBusiness]);
      try{await pool.query("UPDATE businesses SET wholesale_enabled=1,wholesale_qualification_type='QUANTITY',wholesale_minimum_amount=NULL,wholesale_minimum_quantity=3 WHERE idBusiness=?",[tenant.business.idBusiness]);const body=await directBody({idDeposit:tenant.defaultDeposit.idDeposit,idCustomer:customer.idCustomer,items:[{kind:'PRODUCT',id:a.idProduct,quantity:3,mode:'MANUAL',manualUnitPrice:17,lineDiscountPercent:5}],globalDiscountPercent:2});expect(body.pricingType).toBe('WHOLESALE');const r=await api('post','/sales/commercial',tenant,randomUUID()).send(body);expect(r.status,r.text).toBe(201);expect(r.body.data.sale.pricingType).toBe('WHOLESALE');expect((await querySingleRow<RowDataPacket>('SELECT pricing_tier FROM customers WHERE idBusiness=? AND idCustomer=?',[tenant.business.idBusiness,customer.idCustomer]))?.pricing_tier).toBe('WHOLESALE');}
      finally{await pool.query('UPDATE businesses SET wholesale_enabled=?,wholesale_qualification_type=?,wholesale_minimum_amount=?,wholesale_minimum_quantity=? WHERE idBusiness=?',[policy!.wholesale_enabled,policy!.wholesale_qualification_type,policy!.wholesale_minimum_amount,policy!.wholesale_minimum_quantity,tenant.business.idBusiness]);}
    });
    it('F2.4 direct equal-total composition and offer revision changes require review',async()=>{
      const [a,b]=await pair(),[c]=await pair(),bundle=await createBundle([a.idProduct,b.idProduct]);const body=await directBody({idDeposit:tenant.defaultDeposit.idDeposit,idCustomer:posCustomerId,items:[{kind:'BUNDLE',id:bundle.id,quantity:1}]});await pool.query('UPDATE product_bundle_items SET idProduct=? WHERE idBusiness=? AND idBundle=? AND idProduct=?',[c.idProduct,tenant.business.idBusiness,bundle.id,b.idProduct]);await pool.query('UPDATE product_bundles SET revision=revision+1 WHERE idBusiness=? AND idBundle=?',[tenant.business.idBusiness,bundle.id]);const key=randomUUID(),r=await api('post','/sales/commercial',tenant,key).send(body);expect(r.body.code).toBe('COMMERCIAL_EXPECTATION_CHANGED');expect(await countRows('sales','idBusiness=? AND idempotency_key=?',[tenant.business.idBusiness,key])).toBe(0);
      const promo=await api('post','/product-promotions').send({idProduct:a.idProduct,tier:'RETAIL',mode:'FIXED_PRICE',value:18,enabled:true});expect(promo.status,promo.text).toBe(201);const next=await directBody({idDeposit:tenant.defaultDeposit.idDeposit,items:[{kind:'PRODUCT',id:a.idProduct,quantity:1}]});await pool.query('UPDATE product_promotions SET revision=revision+1 WHERE idBusiness=? AND idPromotion=?',[tenant.business.idBusiness,promo.body.data.idPromotion]);const changed=await api('post','/sales/commercial',tenant,randomUUID()).send(next);expect(changed.body.code).toBe('COMMERCIAL_EXPECTATION_CHANGED');
    });
    it('F2.4 concurrent same direct attempt replays once and expectation conflict precedes current stock',async()=>{
      const [a]=await pair(),body=await directBody({idDeposit:tenant.defaultDeposit.idDeposit,items:[{kind:'PRODUCT',id:a.idProduct,quantity:1}]}),key=randomUUID();const r=await Promise.all([api('post','/sales/commercial',tenant,key).send(body),api('post','/sales/commercial',tenant,key).send(body)]);expect(r.map(x=>x.status).sort()).toEqual([200,201]);expect(new Set(r.map(x=>x.body.data.sale.idSale)).size).toBe(1);await pool.query('UPDATE stock SET quantity=0 WHERE idBusiness=? AND idProduct=?',[tenant.business.idBusiness,a.idProduct]);expect((await api('post','/sales/commercial',tenant,key).send(body)).status).toBe(200);const changed=structuredClone(body);changed.expectedEconomy.availability[0].availableQuantity--;const conflict=await api('post','/sales/commercial',tenant,key).send(changed);expect(conflict.body.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    });
    it('F2.4 direct current cost consent, invalid payments and closed cash never bypass guards',async()=>{
      const [a]=await pair(),body=await directBody({idDeposit:tenant.defaultDeposit.idDeposit,items:[{kind:'PRODUCT',id:a.idProduct,quantity:1}]});await pool.query('UPDATE products SET price_cost=30 WHERE idBusiness=? AND idProduct=?',[tenant.business.idBusiness,a.idProduct]);const rejected=await api('post','/sales/commercial',tenant,randomUUID()).send(body);expect(rejected.body.code).toBe('BELOW_COST_CONFIRMATION_REQUIRED');const badKey=randomUUID(),bad=await api('post','/sales/commercial',tenant,badKey).send({...body,acceptBelowCost:true,payments:[{...body.payments[0],amount:1}]});expect(bad.status).toBeGreaterThanOrEqual(400);expect(await countRows('sales','idBusiness=? AND idempotency_key=?',[tenant.business.idBusiness,badKey])).toBe(0);const foreign=await api('post','/sales/commercial',other,randomUUID()).send(body);expect(foreign.status).toBeGreaterThanOrEqual(400);const closed=await api('post','/sales/commercial',tenant,randomUUID()).send({...body,idCashSession:2147483647});expect(closed.body.code).toBe('OPEN_CASH_SESSION_REQUIRED');const accepted=await api('post','/sales/commercial',tenant,randomUUID()).send({...body,acceptBelowCost:true});expect(accepted.status,accepted.text).toBe(201);
    });
    it.runIf(process.env.F23_PROFILE==='true')('F2.3 profile commercial commit by physical lines',async()=>{
      const {performance}=await import('node:perf_hooks');const report:{environment:string;cases:unknown[];rttMs:number[]}={environment:'loopback test; not Railway/Hostinger',cases:[],rttMs:[]};
      for(let i=0;i<3;i++){const t=performance.now();await pool.query('SELECT 1');report.rttMs.push(performance.now()-t);}
      const category=await createProductCategoryFixture(tenant.business.idBusiness),items:Awaited<ReturnType<typeof createProductFixture>>[]=[];
      for(let i=0;i<30;i++)items.push(await createProductFixture({idBusiness:tenant.business.idBusiness,idProductCategory:category.idProductCategory,idDeposit:tenant.defaultDeposit.idDeposit,quantity:10000}));
      for(const count of (process.env.F24_FOCUSED? [1,3]:[1,3,10,30]))for(const critical of (process.env.F24_FOCUSED?[false]:[false,true]))for(const payments of (process.env.F24_FOCUSED?[1]:[1,2])){
        await pool.query('UPDATE products SET stock_min=? WHERE idBusiness=? AND idProduct IN (?)',[critical?10000:1,tenant.business.idBusiness,items.map(p=>p.idProduct)]);
        for(let sample=0;sample<3;sample++){
          const intent={pricingVersion:2,idDeposit:tenant.defaultDeposit.idDeposit,items:items.slice(0,count).map(p=>({kind:'PRODUCT',id:p.idProduct,quantity:1}))};
          const quoteStart=performance.now(),quote=await api('post','/sales/commercial-quote').send(intent),quoteMs=performance.now()-quoteStart;expect(quote.status,quote.text).toBe(200);const body=paymentBody({intent,quote:quote.body.data});if(payments===2)body.payments=[{...body.payments[0],amount:body.expectedTotal/2},{...body.payments[0],amount:body.expectedTotal/2}];
          const direct=process.env.F24_FOCUSED&&process.env.F23_PROFILE_LABEL!=='before';const confirmBody=direct?{...body,expectedSignature:undefined,pricingVersion:3,expectedEconomy:directExpectation(quote.body.data,0)}:body;
          const key=randomUUID(),start=performance.now(),response=await api('post','/sales/commercial',tenant,key).send(confirmBody),duration=performance.now()-start;expect(response.status,response.text).toBe(201);report.cases.push({count,critical,payments,sample,replay:false,direct:!!direct,httpMs:duration,quoteMs,quoteTiming:quote.headers['server-timing'],timing:response.headers['server-timing']});
          if(sample===0){const start=performance.now(),replay=await api('post','/sales/commercial',tenant,key).send(confirmBody);expect(replay.status,replay.text).toBe(200);report.cases.push({count,critical,payments,sample,replay:true,httpMs:performance.now()-start,timing:replay.headers['server-timing']});}
        }
      }
      if(process.env.F23_PROFILE_LABEL!=='before'&&!process.env.F24_FOCUSED){
        await pool.query('UPDATE products SET stock_min=1 WHERE idBusiness=? AND idProduct IN (?)',[tenant.business.idBusiness,items.map(p=>p.idProduct)]);const bundle=await createBundle([items[0].idProduct,items[1].idProduct],{published:false});
        for(const delivery of [false,true])for(let sample=0;sample<3;sample++){
          const intent={pricingVersion:2,idDeposit:tenant.defaultDeposit.idDeposit,idCustomer:posCustomerId,deliveryFee:delivery?3:0,items:[{kind:'BUNDLE',id:bundle.id,quantity:1},{kind:'PRODUCT',id:items[0].idProduct,quantity:1}]};const quote=await api('post','/sales/commercial-quote').send(intent);expect(quote.status,quote.text).toBe(200);
          const body={...paymentBody({intent,quote:quote.body.data}),delivery:delivery?{providerType:null,assignedToUserId:null,recipientName:'Fixture recipient',deliveryAddress:'Fixture address'}:null};body.payments=[{...body.payments[0],amount:body.expectedTotal/2},{...body.payments[0],amount:body.expectedTotal/2}];const key=randomUUID(),start=performance.now(),response=await api('post','/sales/commercial',tenant,key).send(body);expect(response.status,response.text).toBe(201);if(delivery)expect(response.body.data.sale.delivery.recipientName).toBe('Fixture recipient');report.cases.push({variant:delivery?'combo_delivery':'combo',physicalLines:quote.body.data.lines.length,payments:2,sample,replay:false,httpMs:performance.now()-start,timing:response.headers['server-timing']});
          if(sample===0){const start=performance.now(),replay=await api('post','/sales/commercial',tenant,key).send(body);expect(replay.status,replay.text).toBe(200);report.cases.push({variant:delivery?'combo_delivery':'combo',sample,replay:true,httpMs:performance.now()-start,timing:replay.headers['server-timing']});}
        }
      }
      const out=process.env.F22_QA_ROOT;if(out){mkdirSync(out,{recursive:true});writeFileSync(`${out}/profile-${process.env.F23_PROFILE_LABEL??'current'}.json`,JSON.stringify(report,null,2));}
    },180000);
    it.runIf(process.env.F22_BROWSER_QA==='true')('F2.2 authenticated browser against real isolated API',async()=>{
      const {spawn}=await import('node:child_process');
      // A fresh UUID tenant is covered by cleanupOwnFixtures's exact run prefix.
      const browserTenant=await createOperationalBusinessFixture(runTag+'_browser');
      const cash=await createCashSessionFixture({idBusiness:browserTenant.business.idBusiness,idUser:browserTenant.owner.idUser,idCashRegister:browserTenant.defaultCashRegister.idCashRegister});void cash;
      const customer=await createCustomerFixture(browserTenant.business.idBusiness,'QA navegador');
      await createDepositFixture(browserTenant.business.idBusiness,'Segundo depósito QA');
      const category=await createProductCategoryFixture(browserTenant.business.idBusiness),products:Awaited<ReturnType<typeof createProductFixture>>[]=[];
      for(let i=0;i<100;i++)products.push(await createProductFixture({idBusiness:browserTenant.business.idBusiness,idProductCategory:category.idProductCategory,idDeposit:browserTenant.defaultDeposit.idDeposit,quantity:100}));
      if(process.env.F24_FOCUSED||process.env.F25_FOCUSED){for(const [i,name] of ['Auriculares QA local','Parlante QA local'].entries()){await pool.query('UPDATE products SET name=? WHERE idBusiness=? AND idProduct=?',[name,browserTenant.business.idBusiness,products[i].idProduct]);products[i].name=name;}for(const name of ['Zeta Auriculares remoto','Zeta Busqueda remota'])await createProductFixture({idBusiness:browserTenant.business.idBusiness,idProductCategory:category.idProductCategory,idDeposit:browserTenant.defaultDeposit.idDeposit,quantity:100,namePrefix:name});}
      if(process.env.F25_FOCUSED)for(let i=0;i<50;i++)await createProductFixture({idBusiness:browserTenant.business.idBusiness,idProductCategory:category.idProductCategory,idDeposit:browserTenant.defaultDeposit.idDeposit,quantity:100,namePrefix:'Producto extra'});
      const combo2=await api('post','/bundles',browserTenant).send({...definition([products[0].idProduct,products[2].idProduct]),name:'Segundo combo QA',published:false});expect(combo2.status,combo2.text).toBe(201);
      const combo=await api('post','/bundles',browserTenant).send({...definition(products.slice(0,2).map(p=>p.idProduct)),published:false});expect(combo.status,combo.text).toBe(201);
      const readonlyUser=await createBusinessUserFixture({idBusiness:browserTenant.business.idBusiness,role:'SELLER',usernamePrefix:runTag});
      for(const [code,effect] of [['bundles.view','ALLOW'],['products.view','ALLOW'],['deposits.view','ALLOW'],['commercial.costs.view','DENY'],['bundles.manage','DENY']])await pool.query('INSERT INTO business_user_permissions(idBusiness,idUser,idPermission,effect,created_by_user_id) SELECT ?,?,idPermission,?,? FROM permissions WHERE code=?',[browserTenant.business.idBusiness,readonlyUser.idUser,effect,browserTenant.owner.idUser,code]);
      const readonlyAuth=await loginBusinessTestUser({username:readonlyUser.username,password:readonlyUser.plainPasswordForTest});
      const server=getTestApp().listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));
      try{const address=server.address();if(!address||typeof address==='string')throw Error('Loopback listener missing');
        const child=spawn(process.execPath,['scripts/f22-browser-qa.mjs'],{cwd:process.cwd(),windowsHide:true,stdio:['pipe','pipe','pipe','ipc']});
        if(!child.stdin||!child.stdout||!child.stderr)throw new Error('Browser runner pipes missing');
        child.stdin.end(JSON.stringify({phase:process.env.F25_FOCUSED?'f25':process.env.F24_FOCUSED?'f24':'f23',host:'127.0.0.1',database:'punto_venta_integration_test',port:address.port,deposit:browserTenant.defaultDeposit.idDeposit,cookies:browserTenant.auth.cookies,readonlyCookies:readonlyAuth.cookies,products,customer:customer.fullName,out:process.env.F22_QA_ROOT}));
        child.on('message',async(message:unknown)=>{const m=message as {id:number;action:string};if(m.action==='raise-price'){await pool.query('UPDATE products SET price_sale=21 WHERE idBusiness=? AND idProduct=?',[browserTenant.business.idBusiness,products[0].idProduct]);child.send({id:m.id,ok:true});}});
        let output='';child.stdout.on('data',chunk=>output+=String(chunk));child.stderr.on('data',chunk=>output+=String(chunk));
        const status=await new Promise<number|null>(resolve=>child.once('exit',resolve));expect(status,output).toBe(0);expect(await countRows('sales','idBusiness=?',[browserTenant.business.idBusiness])).toBe(process.env.F24_FOCUSED||process.env.F25_FOCUSED?2:1);const totals=await pool.query<RowDataPacket[]>('SELECT total FROM sales WHERE idBusiness=? ORDER BY idSale',[browserTenant.business.idBusiness]);expect(totals[0].map(r=>Number(r.total))).toEqual(process.env.F24_FOCUSED||process.env.F25_FOCUSED?[20,21]:[21]);
      }finally{await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
    },180000);

});
