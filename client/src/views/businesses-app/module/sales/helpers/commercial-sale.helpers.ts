import { salePricingError } from "./wholesale-pricing.helpers";
import DecimalJs from "decimal.js";
const Decimal=DecimalJs.clone({precision:60,rounding:DecimalJs.ROUND_HALF_UP});
import { createIdempotencyKey } from "@/helpers/idempotency.helper";
import type { CartItem, SaleSelectableProduct, SaleDetailResponse } from "../types";
import type { BundleCartLine, CommercialIntent, CommercialCommit, CommercialHistoryLine, CommercialCostLine } from "../types/commercial";
export const commercialIntents = (cart: CartItem[], bundles: BundleCartLine[]): CommercialIntent[] => [
    ...cart.map(p => ({ kind: "PRODUCT" as const, id: p.idProduct, quantity: p.quantity, mode: p.manualUnitPrice == null ? "AUTO" as const : "MANUAL" as const, ...(p.manualUnitPrice == null ? {} : { manualUnitPrice: p.manualUnitPrice }), discount: p.discountAmount })),
    ...bundles.map(b => ({ kind: "BUNDLE" as const, id: b.definition.idBundle, quantity: b.quantity, mode: "AUTO" as const, discount: 0 }))
];
export const bundlePricingItems = (bundles: BundleCartLine[], products: SaleSelectableProduct[]) => bundles.flatMap(b => b.definition.components.map(c => { const p = products.find(p => p.idProduct === c.idProduct); return { priceWholesale: p?.priceWholesale ?? null, unitType: p?.unitType ?? "UNIT" as const, quantity: new Decimal(c.quantity).mul(b.quantity).toNumber() }; }));
export const commercialOrigins: Record<string, string> = { LEGACY: "Venta anterior", BASE: "Precio base", MANUAL: "Precio manual", PROMOTION: "Promoción", BUNDLE: "Combo" };
const messages: Record<string, string> = { COMMERCIAL_EXPECTATION_CHANGED:"Cambió el precio, composición, condición o stock. Revisá y confirmá nuevamente; no se registró la venta.", OPEN_CASH_SESSION_REQUIRED:"La caja se cerró o ya no está disponible. Actualizá la sesión antes de continuar.", MONEY_OVERFLOW:"El importe excede el máximo permitido de la venta.", DUPLICATE_INTENT:"Revisá las líneas duplicadas del carrito.", COMBO_CUSTOMER_REQUIRED:"Seleccioná un cliente para vender combos o quitalos del carrito.", COMMERCIAL_REQUOTE_REQUIRED: "Cambió la cotización. Revisá los nuevos importes, composición y stock, y aceptá antes de confirmar.", COMMERCIAL_RETRY_REQUIRED: "La operación se revirtió. Podés reintentar el mismo intento de forma controlada.", IDEMPOTENCY_KEY_CONFLICT: "La clave corresponde a otra intención. Conservamos el intento: revisá el historial antes de continuar; no se generará otra clave.", BELOW_COST_CONFIRMATION_REQUIRED: "El costo cambió o la venta queda bajo costo. Se requiere aceptación explícita antes de un nuevo intento.", DISCOUNT_STACKING_FORBIDDEN: "Una promoción no admite descuento adicional. Retirá el descuento o elegí un precio manual explícito.", INVALID_PRICE_INTENT: "Revisá el modo y precio manual de las líneas.", BUNDLE_UNAVAILABLE: "El combo no está habilitado o vigente.", BUNDLE_COMPONENT_UNAVAILABLE: "Un componente del combo ya no está disponible.", BASE_PRICE_MISSING: "Falta un precio maestro para la condición elegida.", BUNDLE_PRICE_NOT_REPRESENTABLE: "El precio del combo no puede distribuirse exactamente. Revisá su definición.", EXPANDED_LINE_LIMIT: "El carrito supera las 100 líneas físicas. Reducí cantidades o combos.", LINE_ROUNDING_CONFLICT: "Los importes no son representables exactamente en centavos. Revisá cantidades y precios.", INSUFFICIENT_STOCK: "Stock insuficiente para la demanda conjunta.", WHOLESALE_MINIMUM_NOT_REACHED: "La demanda física no alcanza el mínimo mayorista. Revisá cliente, política y cantidades.", WHOLESALE_PRICE_MISSING: "Falta precio mayorista de un producto o componente.", WHOLESALE_CUSTOMER_REQUIRED: "Seleccioná un cliente para vender al por mayor.", WHOLESALE_DISABLED: "La política mayorista cambió. Actualizá los datos.", CASH_SESSION_NOT_OPEN: "La caja no está abierta. Actualizá la sesión de caja." };
export const commercialSaleFailure = (error: unknown) => { const e = error as {
    response?: {
        status: number;
        data?: {
            code?: string;
            errors?: {
                field: string;
                message: string;
            }[];
        };
    };
}; const status = e?.response?.status; const code = e?.response?.data?.code ?? ""; return { status, code, uncertain: !status || status >= 500, message: messages[code] ?? salePricingError(code)?.message ?? (status === 403 ? "No tenés permiso para esta operación." : status === 401 ? "La sesión expiró." : status === 402 ? "Revisá la suscripción del negocio." : !status || status >= 500 ? "Resultado sin confirmar. Reintentá exactamente la misma operación; no inicies otra venta." : "No se pudo completar la operación. Revisá los datos indicados."), fields: Object.fromEntries((e?.response?.data?.errors ?? []).map(f => [f.field, f.message])) }; };
/** Frozen in-memory attempt. Never reprice or mint another key while unresolved. */
export class CommercialAttempt {
    readonly key: string;
    readonly json: string;
    constructor(body: CommercialCommit, key = createIdempotencyKey()) { this.key = key; this.json = JSON.stringify(body); }
    payload(): CommercialCommit { return JSON.parse(this.json) as CommercialCommit; }
}
export type HistoryGroup = {
    imageUrl: string | null;
    key: string;
    name: string;
    quantity: number;
    unitPrice: number;
    total: number;
    items: SaleDetailResponse[];
    origin: string;
};
export const groupCommercialHistory = (items: SaleDetailResponse[], metadata: CommercialHistoryLine[]): {
    groups: HistoryGroup[];
    error: string | null;
} => {
    const fallback = () => items.map(p => ({ key: `physical:${p.idSaleDetail}`, name: p.productName, imageUrl:p.productImageUrl??null, quantity: p.quantity, unitPrice: p.unitPrice, total: p.total, items: [p], origin: "LEGACY" }));
    if (!metadata.length)
        return { groups: fallback(), error: null };
    const fail = () => ({ groups: fallback(), error: "No se pudo verificar la agrupación histórica. Se muestran los detalles físicos originales." });
    if (metadata.length !== items.length || new Set(metadata.map(m => m.idSaleDetail)).size !== items.length)
        return fail();
    const groups = new Map<string, HistoryGroup>();
    for (const p of items) {
        const m = metadata.find(m => m.idSaleDetail === p.idSaleDetail);
        if (!m || !Number.isFinite(m.total) || !Number.isFinite(m.unitPrice) || !["LEGACY","BASE","MANUAL","PROMOTION","BUNDLE"].includes(m.origin) || m.idProduct !== p.idProduct || m.quantity !== p.quantity || m.unitPrice !== p.unitPrice || !new Decimal(m.total).eq(p.total))
            return fail();
        if (m.origin !== "BUNDLE") {
            groups.set(`physical:${p.idSaleDetail}`, { key: `physical:${p.idSaleDetail}`, name: p.productName, imageUrl:p.productImageUrl??null, quantity: p.quantity, unitPrice: p.unitPrice, total: p.total, items: [p], origin: m.origin });
            continue;
        }
        const b = m.bundle;
        if (!b || !m.groupKey || b.groupKey !== m.groupKey || !b.name || !Number.isSafeInteger(b.quantity) || b.quantity < 1 || !Number.isFinite(b.total) || !Number.isFinite(b.unitPrice) || !new Decimal(b.unitPrice).mul(b.quantity).eq(b.total))
            return fail();
        const key = `bundle:${m.groupKey}`, g = groups.get(key);
        if (g) {
            if (g.name !== b.name || g.quantity !== b.quantity || g.unitPrice !== b.unitPrice || g.total !== b.total)
                return fail();
            g.items.push(p);
        }
        else
            groups.set(key, { key, name: b.name, imageUrl:b.imageUrl??null, quantity: b.quantity, unitPrice: b.unitPrice, total: b.total, items: [p], origin: "BUNDLE" });
    }
    for (const g of groups.values()) {
        if (!g.items.reduce((a, p) => a.plus(p.total), new Decimal(0)).eq(g.total))
            return fail();
        if (g.origin === "BUNDLE") {
            const components = metadata.find(m => m.idSaleDetail === g.items[0].idSaleDetail)?.bundle?.components;
            if (!Array.isArray(components) || !components.length || new Set(components.map(c => c.idProduct)).size !== components.length)
                return fail();
            if (g.items.some(p => !components.some(c => c.idProduct === p.idProduct)))
                return fail();
            for (const c of components)
                if (!Number.isSafeInteger(c.quantity) || c.quantity < 1 || !g.items.filter(p => p.idProduct === c.idProduct).reduce((sum, p) => sum.plus(p.quantity), new Decimal(0)).eq(new Decimal(c.quantity).mul(g.quantity)))
                    return fail();
        }
    }
    return { groups: [...groups.values()], error: null };
};
export const historicalFinance = (items: SaleDetailResponse[], costs: CommercialCostLine[]) => {
    if (items.length === 0 || costs.length !== items.length || new Set(costs.map(c => c.idSaleDetail)).size !== items.length)
        return null;
    let cost = new Decimal(0), net = new Decimal(0);
    for (const p of items) {
        const c = costs.find(c => c.idSaleDetail === p.idSaleDetail);
        if (!c || !Number.isFinite(c.total) || c.idProduct !== p.idProduct || c.quantity !== p.quantity || c.unitCost == null || c.costTotal == null || !Number.isFinite(c.unitCost) || !Number.isFinite(c.costTotal) || c.unitCost < 0 || c.costTotal < 0 || !new Decimal(c.total).eq(p.total) || !new Decimal(c.unitCost).mul(p.quantity).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).eq(c.costTotal))
            return null;
        cost = cost.plus(c.costTotal);
        net = net.plus(p.total);
    }
    return { cost: cost.toNumber(), profit: net.minus(cost).toNumber() };
};
