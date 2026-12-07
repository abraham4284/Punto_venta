import { Decimal as DecimalJs } from "decimal.js";
const Decimal=DecimalJs.clone({precision:60,rounding:DecimalJs.ROUND_HALF_UP});
import { pool } from "@/db/db.js";
import { publicCatalogConfig } from "@/config/public-catalog.config.js";
import { sqlUtc } from "@/helpers/business-time.helper.js";
import { CommercialError } from "../types/index.js";
import type { Product, Promotion, Tier } from "../types/index.js";
import { allocate, basePrice, bundleCapacity, bundlePrice, money, promotionPrice } from "../helpers/pricing.js";
import { rows, products, bundles, promotion, transaction } from "./commercial-data.js";
interface PublicProduct {
    idProduct: number;
    name: string;
    slug: string;
    imageUrl: string | null;
    priceSale: number;
    priceWholesale: number | null;
    unitType: string;
    saleMode: string;
}
export interface PublicCommercialPrice {
    asOf: string;
    nextPriceChangeAt: string | null;
    promotions: {
        retail: ReturnType<typeof promotionPrice>;
        wholesale: ReturnType<typeof promotionPrice>;
    };
}
function nextBoundary(offers: Pick<Promotion, "enabled" | "published" | "startsAt" | "endsAt">[], now: Date): string | null { const future = offers.filter(function visible(p) { return p.enabled && p.published; }).flatMap(function dates(p) { return [p.startsAt, p.endsAt]; }).filter(function future(d): d is string { return d != null && d > now.toISOString(); }).sort(); return future[0] ?? null; }
export async function publicProductPrices<T extends PublicProduct>(items: T[], now = new Date()): Promise<(T & PublicCommercialPrice)[]> {
    const found = items.length ? await rows(pool, "SELECT pp.* FROM product_promotions pp JOIN businesses b ON b.idBusiness=pp.idBusiness WHERE b.slug=? AND b.is_active=1 AND b.status='ACTIVE' AND pp.published=1 AND pp.enabled=1 AND pp.idProduct IN (?)", [publicCatalogConfig.businessSlug, items.map(function id(p) { return p.idProduct; })]) : [];
    const offers = found.map(promotion);
    return items.map(function enrich(item) { const product: Product = { idProduct: item.idProduct, name: item.name, slug: item.slug, imageUrl: item.imageUrl, retail: item.priceSale, wholesale: item.priceWholesale, cost: 0, active: true, categoryActive: true, unitType: item.unitType, saleMode: item.saleMode.toUpperCase() }; const applicable = offers.filter(function same(p) { return p.idProduct === item.idProduct; }); function offer(tier: Tier) { const matches = applicable.filter(function valid(p) { return p.tier === tier && promotionPrice(product, p, now, true) != null; }); return matches.length === 1 ? promotionPrice(product, matches[0], now, true) : null; } return { ...item, asOf: now.toISOString(), nextPriceChangeAt: nextBoundary(applicable, now), promotions: { retail: offer("RETAIL"), wholesale: offer("WHOLESALE") } }; });
}
export async function publicBundles(filter: {
    page: number;
    limit: number;
    search: string;
    contractVersion?:1|2;
}, slug?: string) {
    if (!publicCatalogConfig.enabled || !publicCatalogConfig.businessSlug)
        throw new CommercialError("CATALOG_UNAVAILABLE", 404);
    // A definition and its components must come from the same publication snapshot.
    return transaction(async function publishedSnapshot(db) {
    const business = (await rows(db, "SELECT idBusiness,wholesale_enabled FROM businesses WHERE slug=? AND is_active=1 AND status='ACTIVE'", [publicCatalogConfig.businessSlug]))[0];
    if (!business)
        throw new CommercialError("CATALOG_UNAVAILABLE", 404);
    const now = new Date(), sqlNow = sqlUtc(now), idBusiness = Number(business.idBusiness);
    const legacyVisibility=filter.contractVersion===2?'':"AND b.mode<>'CUSTOM_PRICES'";
    const predicate = `FROM product_bundles b WHERE b.idBusiness=? ${legacyVisibility} AND b.enabled=1 AND b.published=1 AND (b.starts_at IS NULL OR b.starts_at<=?) AND (b.ends_at IS NULL OR b.ends_at>?) AND (?='' OR b.name LIKE CONCAT('%',?,'%')) AND (? IS NULL OR b.slug=?) AND EXISTS (SELECT 1 FROM product_bundle_items bi WHERE bi.idBusiness=b.idBusiness AND bi.idBundle=b.idBundle) AND NOT EXISTS (SELECT 1 FROM product_bundle_items bi JOIN products p ON p.idBusiness=bi.idBusiness AND p.idProduct=bi.idProduct JOIN product_categories c ON c.idBusiness=p.idBusiness AND c.idProductCategory=p.idProductCategory WHERE bi.idBusiness=b.idBusiness AND bi.idBundle=b.idBundle AND (p.is_active<>1 OR c.is_active<>1 OR p.unit_type<>'UNIT' OR p.sale_mode<>'STOCK'))`;
    const args = [idBusiness, sqlNow, sqlNow, filter.search, filter.search, slug ?? null, slug ?? null];
    const count = await rows(db, `SELECT COUNT(*) AS total ${predicate}`, args);
    const page = await rows(db, `SELECT b.idBundle ${predicate} ORDER BY b.name,b.idBundle LIMIT ? OFFSET ?`, [...args, slug ? 1 : filter.limit, slug ? 0 : (filter.page - 1) * filter.limit]);
    if (slug && !page.length)
        throw new CommercialError("NOT_FOUND", 404);
    const definitions = await bundles(db, idBusiness, page.map(function id(r) { return Number(r.idBundle); }));
    const componentIds = [...new Set([...definitions.values()].flatMap(function components(b) { return b.components.map(function id(c) { return c.idProduct; }); }))];
    const catalog = await products(db, idBusiness, componentIds);
    const balances = componentIds.length ? await rows(db, "SELECT s.idDeposit,s.idProduct,s.quantity FROM stock s JOIN deposits d ON d.idBusiness=s.idBusiness AND d.idDeposit=s.idDeposit AND d.is_active=1 WHERE s.idBusiness=? AND s.idProduct IN (?) ORDER BY s.idDeposit,s.idProduct", [idBusiness, componentIds]) : [];
    const byDeposit = new Map<number, Map<number, number>>();
    for (const r of balances) {
        const id = Number(r.idDeposit);
        if (!byDeposit.has(id))
            byDeposit.set(id, new Map());
        byDeposit.get(id)!.set(Number(r.idProduct), Number(r.quantity));
    }
    const items = page.map(function ordered(row) { return definitions.get(Number(row.idBundle))!; }).map(function publicDto(b) {
        function tierPrice(tier: Tier) {
            if (tier === "WHOLESALE" && !business.wholesale_enabled)
                return { eligible: false, effectivePrice: null, savings: null, reason: "WHOLESALE_DISABLED" };
            try {
                allocate(b,1,catalog,tier);
            const price = bundlePrice(b, catalog, tier);
                const base = b.components.reduce(function sum(s, c) { return s.plus(new Decimal(basePrice(catalog.get(c.idProduct)!, tier)).mul(c.quantity)); }, new Decimal(0));
                return { eligible: true, effectivePrice: price, savings: base.gt(price) ? money(base.minus(price)) : null, reason: tier === "WHOLESALE" ? "CUSTOMER_QUALIFICATION_REQUIRED" : null, warnings: tier === "WHOLESALE" && b.mode === "AUTO_RETAIL" && new Decimal(price).gt(base) ? ["AUTO_RETAIL_ABOVE_WHOLESALE"] : [] };
            }
            catch (error) {
                return { eligible: false, effectivePrice: null, savings: null, reason: error instanceof CommercialError ? error.code : "UNAVAILABLE" };
            }
        }
        const capacity = [...byDeposit.values()].reduce(function sum(s, stocks) { return s + bundleCapacity(b, catalog, stocks); }, 0);
        const retail=tierPrice('RETAIL'),wholesale=tierPrice('WHOLESALE');
        if(b.mode==='CUSTOM_PRICES'&&retail.eligible&&wholesale.eligible&&new Decimal(wholesale.effectivePrice!).gt(retail.effectivePrice!)){retail.warnings?.push('RETAIL_BELOW_WHOLESALE');wholesale.warnings?.push('RETAIL_BELOW_WHOLESALE');}
        const commercialSavings=retail.eligible&&wholesale.eligible&&new Decimal(retail.effectivePrice!).gt(wholesale.effectivePrice!)?{amount:money(new Decimal(retail.effectivePrice!).minus(wholesale.effectivePrice!)),percentage:money(new Decimal(retail.effectivePrice!).minus(wholesale.effectivePrice!).div(retail.effectivePrice!).mul(100))}:null;
        return { idBundle: b.idBundle, name: b.name, slug: b.slug, description: b.description, imageUrl: b.imageUrl, mode: b.mode, components: b.components.map(function dto(c) { const p = catalog.get(c.idProduct)!; return { idProduct: p.idProduct, slug: p.slug, name: p.name, imageUrl: p.imageUrl, quantity: c.quantity }; }), stockAvailable: capacity, availabilityStatus: capacity > 0 ? "in_stock" : "out_of_stock", prices: { retail, wholesale }, ...(filter.contractVersion===2?{commercialSavings,contractVersion:2,canonicalMode:b.mode}:{}), startsAt: b.startsAt, endsAt: b.endsAt, showCountdown: b.showCountdown && b.endsAt != null };
    });
    return { items, asOf: now.toISOString(), wholesaleIsEstimate: true, nextPriceChangeAt: nextBoundary([...definitions.values()], now), pagination: { page: filter.page, limit: filter.limit, totalRecords: Number(count[0].total), totalPages: Math.max(1, Math.ceil(Number(count[0].total) / filter.limit)) } };
    }, true);
}
