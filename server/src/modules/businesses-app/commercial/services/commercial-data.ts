import {timed} from "@/helpers/commercial-timing.helper.js";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { pool } from "@/db/db.js";
import type { Bundle, Product, Promotion, Window } from "../types/index.js";
import { CommercialError } from "../types/index.js";
export type Db = Pick<PoolConnection, "query">;
export async function rows(db: Db, sql: string, args: unknown[] = []): Promise<RowDataPacket[]> { return (await db.query<RowDataPacket[]>(sql, args))[0]; }
function iso(value: unknown): string | null {
    if (value == null)
        return null;
    if (!(value instanceof Date) || !Number.isFinite(value.getTime()))
        throw new CommercialError("INVALID_STORED_INSTANT", 500);
    return value.toISOString();
}
function window(row: RowDataPacket): Window { return { enabled: !!row.enabled, published: !!row.published, startsAt: iso(row.starts_at), endsAt: iso(row.ends_at), showCountdown: !!row.show_countdown }; }
export function product(row: RowDataPacket): Product { return { idProduct: Number(row.idProduct), name: row.name, slug: row.slug, barcode:row.barcode??null, imageUrl: row.image_url, retail: Number(row.price_sale), wholesale: row.price_wholesale == null ? null : Number(row.price_wholesale), cost: Number(row.price_cost), unitType: row.unit_type, saleMode: row.sale_mode, active: !!row.is_active, categoryActive: !!row.category_active }; }
export function promotion(row: RowDataPacket): Promotion { return { ...window(row), idPromotion: Number(row.idPromotion), idProduct: Number(row.idProduct), tier: row.tier, mode: row.mode, value: Number(row.value), revision: Number(row.revision) }; }
export function bundle(row: RowDataPacket, components: RowDataPacket[]): Bundle { return { ...window(row), idBundle: Number(row.idBundle), name: row.name, slug: row.slug, description: row.description, imageUrl: row.image_url, mode: row.mode, fixedPrice: row.fixed_price == null ? null : Number(row.fixed_price), idReferenceDeposit:row.id_reference_deposit==null?null:Number(row.id_reference_deposit), ...(row.mode==="CUSTOM_PRICES"?{retailPriceOverride:row.retail_price_override==null?null:Number(row.retail_price_override),wholesalePriceOverride:row.wholesale_price_override==null?null:Number(row.wholesale_price_override)}:{}), revision: Number(row.revision), components: components.filter(function same(c) { return Number(c.idBundle) === Number(row.idBundle); }).map(function item(c) { return { idProduct: Number(c.idProduct), quantity: Number(c.quantity) }; }) }; }
export async function products(db: Db, business: number, ids: number[], lock = false): Promise<Map<number, Product>> {
    if (!ids.length)
        return new Map();
    const unique = [...new Set(ids)].sort(function order(a, b) { return a - b; });
    // Lock products and categories explicitly; no category state may change during commit.
    const found = await rows(db, `SELECT p.*,c.is_active AS category_active FROM products p JOIN product_categories c ON c.idBusiness=p.idBusiness AND c.idProductCategory=p.idProductCategory WHERE p.idBusiness=? AND p.idProduct IN (?) ORDER BY p.idProduct ${lock ? "FOR UPDATE" : ""}`, [business, unique]);
    return new Map(found.map(function map(r) { const p = product(r); return [p.idProduct, p]; }));
}
export async function promotions(db: Db, business: number, ids: number[], lock = false): Promise<Promotion[]> {
    if (!ids.length)
        return [];
    return (await rows(db, `SELECT * FROM product_promotions WHERE idBusiness=? AND idProduct IN (?) ORDER BY idProduct,idPromotion ${lock ? "FOR UPDATE" : ""}`, [business, ids])).map(promotion);
}
export async function bundles(db: Db, business: number, ids: number[], lock = false): Promise<Map<number, Bundle>> {
    if (!ids.length)
        return new Map();
    const found = await rows(db, `SELECT * FROM product_bundles WHERE idBusiness=? AND idBundle IN (?) ORDER BY idBundle ${lock ? "FOR UPDATE" : ""}`, [business, [...new Set(ids)].sort(function order(a, b) { return a - b; })]);
    const components = await rows(db, `SELECT idBundle,idProduct,quantity FROM product_bundle_items WHERE idBusiness=? AND idBundle IN (?) ORDER BY idBundle,idProduct ${lock ? "FOR UPDATE" : ""}`, [business, ids]);
    return new Map(found.map(function map(r) { const b = bundle(r, components); return [b.idBundle, b]; }));
}
export async function stock(db: Db, business: number, deposit: number, ids: number[], lock = false, validatedDeposit = false): Promise<Map<number, number>> {
    const deposits = validatedDeposit?[{idDeposit:deposit}]:await rows(db, `SELECT idDeposit FROM deposits WHERE idBusiness=? AND idDeposit=? AND is_active=1 ${lock ? "LOCK IN SHARE MODE" : ""}`, [business, deposit]);
    if (!deposits.length)
        throw new CommercialError("DEPOSIT_UNAVAILABLE");
    if (!ids.length)
        return new Map();
    return new Map((await rows(db, `SELECT idProduct,quantity FROM stock WHERE idBusiness=? AND idDeposit=? AND idProduct IN (?) ORDER BY idProduct ${lock ? "FOR UPDATE" : ""}`, [business, deposit, ids])).map(function map(r) { return [Number(r.idProduct), Number(r.quantity)]; }));
}
export async function transaction<T>(work: (db: PoolConnection) => Promise<T>, consistentRead = false): Promise<T> {
    return timed("transaction_total",async()=>{
    const db = await pool.getConnection();
    try {
        // One transaction only; do not change pooled session isolation defaults.
        if (consistentRead) await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
        await db.beginTransaction();
        const result = await work(db);
        await db.commit();
        return result;
    }
    catch (error) {
        await db.rollback();
        throw error;
    }
    finally {
        db.release();
    }
    });
}
