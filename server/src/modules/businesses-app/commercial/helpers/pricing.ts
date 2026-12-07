import { Decimal as DecimalJs } from "decimal.js";
import type { Bundle, Intent, PhysicalLine, Product, Promotion, Resolution, Tier, Window } from "../types/index.js";
import { CommercialError } from "../types/index.js";
const Decimal = DecimalJs.clone({ precision: 60, rounding: DecimalJs.ROUND_HALF_UP });
const MAX = new Decimal("9000000000000");
export function money(value: DecimalJs.Value): number {
    const n = new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (!n.isFinite() || n.abs().gt(MAX))
        throw new CommercialError("MONEY_OVERFLOW");
    return n.toNumber();
}
export function state(window: Window, now: Date): "DISABLED" | "SCHEDULED" | "ACTIVE" | "EXPIRED" {
    if (!window.enabled)
        return "DISABLED";
    if (window.startsAt && new Date(window.startsAt).getTime() > now.getTime())
        return "SCHEDULED";
    if (window.endsAt && new Date(window.endsAt).getTime() <= now.getTime())
        return "EXPIRED";
    return "ACTIVE";
}
export function intersects(a: Pick<Window, "startsAt" | "endsAt">, b: Pick<Window, "startsAt" | "endsAt">): boolean { return (!a.endsAt || !b.startsAt || a.endsAt > b.startsAt) && (!b.endsAt || !a.startsAt || b.endsAt > a.startsAt); }
export function basePrice(product: Product, tier: Tier): number {
    const price = tier === "RETAIL" ? product.retail : product.wholesale;
    if (price == null || !new Decimal(price).isFinite() || price <= 0)
        throw new CommercialError("BASE_PRICE_MISSING");
    return price;
}
export function financials(price: number, cost: number) { const profit = money(new Decimal(price).minus(cost)); return { cost, grossProfit: profit, marginPercentage: price > 0 ? money(new Decimal(profit).div(price).mul(100)) : null, markupPercentage: cost > 0 ? money(new Decimal(profit).div(cost).mul(100)) : null, warnings: price < cost ? ["BELOW_COST"] : price === cost ? ["ZERO_MARGIN"] : [] }; }
export function promotionPrice(product: Product, promo: Promotion, now: Date, publicOnly = false) {
    if (!product.active || !product.categoryActive || state(promo, now) !== "ACTIVE" || (publicOnly && !promo.published))
        return null;
    let base: number;
    try {
        base = basePrice(product, promo.tier);
    }
    catch {
        return null;
    }
    const effectivePrice = promo.mode === "FIXED_PRICE" ? money(promo.value) : money(new Decimal(base).mul(new Decimal(100).minus(promo.value)).div(100));
    if (effectivePrice <= 0 || effectivePrice >= base)
        return null;
    return { idPromotion: promo.idPromotion, originalPrice: base, effectivePrice, discountPercentage: money(new Decimal(base).minus(effectivePrice).div(base).mul(100)), startsAt: promo.startsAt, endsAt: promo.endsAt, showCountdown: promo.showCountdown && promo.endsAt != null };
}
export function bundlePrice(bundle: Bundle, products: Map<number, Product>, tier: Tier): number {
    if (bundle.mode === "AUTO_WHOLESALE" && tier !== "WHOLESALE")
        throw new CommercialError("WHOLESALE_REQUIRED");
    const reference = bundle.mode === "CUSTOM_PRICES" ? tier : bundle.mode === "AUTO_WHOLESALE" ? "WHOLESALE" : "RETAIL";
    let sum = new Decimal(0);
    for (const item of bundle.components) {
        const product = products.get(item.idProduct);
        if (!product?.active || !product.categoryActive || product.saleMode !== "STOCK" || product.unitType !== "UNIT")
            throw new CommercialError("BUNDLE_COMPONENT_UNAVAILABLE");
        if (tier === "WHOLESALE")
            basePrice(product, "WHOLESALE");
        sum = sum.plus(new Decimal(basePrice(product, reference)).mul(item.quantity));
    }
    const price = bundle.mode === "CUSTOM_PRICES" ? (tier==="RETAIL"?bundle.retailPriceOverride:bundle.wholesalePriceOverride) ?? money(sum) : bundle.mode === "FIXED_PRICE" ? bundle.fixedPrice : money(sum);
    if (price == null || price <= 0)
        throw new CommercialError("BUNDLE_PRICE_INVALID");
    return price;
}
// Allocate net cents by largest remainder; then at most two positive cent prices per component.
// No artificial accounting discount: sum(quantity * unitPrice) is exactly the bundle net.
export function allocate(bundle: Bundle, count: number, products: Map<number, Product>, tier: Tier): {
    idProduct: number;
    quantity: number;
    unitPrice: number;
}[] {
    const price = bundlePrice(bundle, products, tier), target = new Decimal(price).mul(count).mul(100);
    const reference = bundle.mode === "CUSTOM_PRICES" ? tier : bundle.mode === "AUTO_WHOLESALE" ? "WHOLESALE" : "RETAIL";
    const rows = [...bundle.components].sort(function byId(a, b) { return a.idProduct - b.idProduct; }).map(function weight(c) { const quantity = c.quantity * count; return { idProduct: c.idProduct, quantity, weight: new Decimal(basePrice(products.get(c.idProduct)!, reference)).mul(quantity), cents: new Decimal(0), remainder: new Decimal(0) }; });
    const sum = rows.reduce(function add(s, r) { return s.plus(r.weight); }, new Decimal(0));
    let assigned = new Decimal(0);
    for (const row of rows) {
        const share = target.mul(row.weight).div(sum);
        row.cents = share.floor();
        row.remainder = share.minus(row.cents);
        assigned = assigned.plus(row.cents);
    }
    const remaining = target.minus(assigned).toNumber();
    if (!Number.isSafeInteger(remaining) || remaining < 0 || remaining > rows.length)
        throw new CommercialError("BUNDLE_ALLOCATION_INVALID");
    const ranked = [...rows].sort(function remainder(a, b) { return b.remainder.cmp(a.remainder) || a.idProduct - b.idProduct; });
    for (let i = 0; i < remaining; i++)
        ranked[i].cents = ranked[i].cents.plus(1);
    const lines: {
        idProduct: number;
        quantity: number;
        unitPrice: number;
    }[] = [];
    for (const row of rows) {
        const unit = row.cents.div(row.quantity).floor(), high = row.cents.mod(row.quantity).toNumber();
        if (unit.lte(0))
            throw new CommercialError("BUNDLE_PRICE_NOT_REPRESENTABLE");
        if (row.quantity - high)
            lines.push({ idProduct: row.idProduct, quantity: row.quantity - high, unitPrice: unit.div(100).toNumber() });
        if (high)
            lines.push({ idProduct: row.idProduct, quantity: high, unitPrice: unit.plus(1).div(100).toNumber() });
    }
    return lines;
}
export function bundleCapacity(bundle: Bundle, products: Map<number, Product>, stocks: Map<number, number>): number {
    let capacity = Infinity;
    for (const c of bundle.components) {
        const p = products.get(c.idProduct);
        if (!p?.active || !p.categoryActive || p.unitType !== "UNIT" || p.saleMode !== "STOCK")
            return 0;
        capacity = Math.min(capacity, new Decimal(Math.max(0, stocks.get(c.idProduct) ?? 0)).div(c.quantity).floor().toNumber());
    }
    return Number.isFinite(capacity) ? capacity : 0;
}
export function resolve(intents: Intent[], products: Map<number, Product>, promotions: Promotion[], bundles: Map<number, Bundle>, tier: Tier, now: Date, v2?:{percentages:number[];globalPercent:number}): Resolution {
    const breakdown:NonNullable<Resolution["breakdown"]>=[];
    const lines: PhysicalLine[] = [], warnings = new Set<string>();
    for (const [index, intent] of intents.entries()) {
        if (intent.kind === "PRODUCT") {
            const p = products.get(intent.id);
            if (!p?.active || v2&&!p.categoryActive)
                throw new CommercialError("PRODUCT_UNAVAILABLE");
            const base = basePrice(p, tier);
            const active = promotions.filter(function eligible(x) { return x.idProduct === p.idProduct && x.tier === tier && promotionPrice(p, x, now) != null; });
            if (active.length > 1)
                throw new CommercialError("PROMOTION_OVERLAP", 409);
            const promo = intent.mode === "MANUAL" ? null : active[0] ?? null;
            const price = intent.mode === "MANUAL" ? intent.manualUnitPrice! : promo ? promotionPrice(p, promo, now)!.effectivePrice : base;
            if (!v2 && promo && intent.discount > 0)
                throw new CommercialError("DISCOUNT_STACKING_FORBIDDEN");
            const gross = money(new Decimal(price).mul(intent.quantity));
            const lineDiscount=v2?money(new Decimal(gross).mul(v2.percentages[index]).div(100)):intent.discount;
            const globalDiscount=v2&&!promo?money(new Decimal(gross).minus(lineDiscount).mul(v2.globalPercent).div(100)):0;
            const discount=money(new Decimal(lineDiscount).plus(globalDiscount));
            if(discount>gross)throw new CommercialError("INVALID_DISCOUNT");
            if(v2)breakdown.push({intentIndex:index,kind:"PRODUCT",id:intent.id,quantity:intent.quantity,unitPrice:price,baseUnitPrice:base,origin:intent.mode==="MANUAL"?"MANUAL":promo?"PROMOTION":"BASE",promotionSavings:promo?money(new Decimal(money(new Decimal(base).mul(intent.quantity))).minus(gross)):0,lineDiscountAmount:lineDiscount,globalDiscountAmount:globalDiscount,total:money(new Decimal(gross).minus(discount))});
            lines.push({ idProduct: p.idProduct, quantity: intent.quantity, unitPrice: price, discount, total: money(new Decimal(gross).minus(discount)), commercialSnapshot: { origin: intent.mode === "MANUAL" ? "MANUAL" : promo ? "PROMOTION" : "BASE", baseUnitPrice: base, promotion: promo, bundle: null } });
        }
        else {
            const b = bundles.get(intent.id);
            if (!b || state(b, now) !== "ACTIVE")
                throw new CommercialError("BUNDLE_UNAVAILABLE", 409);
            if (intent.mode !== "AUTO" || intent.discount > 0)
                throw new CommercialError("BUNDLE_OVERRIDE_FORBIDDEN");
            const price = bundlePrice(b, products, tier);
            if (tier === "WHOLESALE" && b.mode === "AUTO_RETAIL") {
                const wholesale = b.components.reduce(function sum(total, c) { return total.plus(new Decimal(basePrice(products.get(c.idProduct)!, "WHOLESALE")).mul(c.quantity)); }, new Decimal(0));
                if (new Decimal(price).gt(wholesale))
                    warnings.add("AUTO_RETAIL_ABOVE_WHOLESALE");
            }
            if(v2)breakdown.push({intentIndex:index,kind:"BUNDLE",id:intent.id,quantity:intent.quantity,unitPrice:price,baseUnitPrice:price,origin:"BUNDLE",promotionSavings:0,lineDiscountAmount:0,globalDiscountAmount:0,total:money(new Decimal(price).mul(intent.quantity))});
            const {idReferenceDeposit:_reference,...economicBundle}=b;
            if(b.mode==='CUSTOM_PRICES'){
                try{if(new Decimal(bundlePrice(b,products,'WHOLESALE')).gt(bundlePrice(b,products,'RETAIL')))warnings.add('RETAIL_BELOW_WHOLESALE');}catch{/* Missing tier remains ineligible; never invent a comparison. */}
            }
            const snapshot = { ...economicBundle, groupKey: `${index}:${b.idBundle}`, quantity: intent.quantity, unitPrice: price, total: money(new Decimal(price).mul(intent.quantity)) };
            for (const item of allocate(b, intent.quantity, products, tier))
                lines.push({ ...item, discount: 0, total: money(new Decimal(item.unitPrice).mul(item.quantity)), commercialSnapshot: { origin: "BUNDLE", baseUnitPrice: basePrice(products.get(item.idProduct)!, b.mode === "CUSTOM_PRICES" ? tier : b.mode === "AUTO_WHOLESALE" ? "WHOLESALE" : "RETAIL"), promotion: null, bundle: snapshot } });
        }
    }
    if (lines.length > 100)
        throw new CommercialError("EXPANDED_LINE_LIMIT");
    const demand = new Map<number, DecimalJs>();
    let subtotal = new Decimal(0), discount = new Decimal(0);
    for (const line of lines) {
        const p = products.get(line.idProduct)!;
        if ((p.unitType === "UNIT" && !Number.isInteger(line.quantity)) || new Decimal(line.quantity).decimalPlaces() > 2 || v2&&line.quantity>1000000)
            throw new CommercialError("INVALID_QUANTITY");
        demand.set(p.idProduct, (demand.get(p.idProduct) ?? new Decimal(0)).plus(line.quantity));
        subtotal = subtotal.plus(v2?money(new Decimal(line.unitPrice).mul(line.quantity)):new Decimal(line.unitPrice).mul(line.quantity));
        discount = discount.plus(line.discount);
        if (new Decimal(line.total).lt(new Decimal(p.cost).mul(line.quantity)))
            warnings.add("BELOW_COST");
    }
    // Cross-tier warning never changes the selected tier.
    for (const p of products.values()) {
        const prices = (["RETAIL", "WHOLESALE"] as const).map(function effective(t) {
            const promo = promotions.find(function match(x) { return x.idProduct === p.idProduct && x.tier === t && promotionPrice(p, x, now); });
            try {
                return promo ? promotionPrice(p, promo, now)!.effectivePrice : basePrice(p, t);
            }
            catch {
                return null;
            }
        });
        if (prices[0] != null && prices[1] != null && prices[0] < prices[1])
            warnings.add("RETAIL_BELOW_WHOLESALE");
    }
    if (money(subtotal.minus(discount)) !== money(lines.reduce(function sum(s, l) { return s.plus(l.total); }, new Decimal(0))))
        throw new CommercialError("LINE_ROUNDING_CONFLICT");
    return { ...(v2?{breakdown}:{}),lines, subtotal: money(subtotal), discountTotal: money(discount), total: money(subtotal.minus(discount)), warnings: [...warnings], demand: [...demand].sort(function byId(a, b) { return a[0] - b[0]; }).map(function output([idProduct, q]) { return { idProduct, quantity: q.toNumber() }; }) };
}

export function bundleFigures(bundle:Bundle,catalog:Map<number,Product>,wholesaleEnabled:boolean){
 const cost=money(bundle.components.reduce((s,c)=>s.plus(new Decimal(catalog.get(c.idProduct)?.cost??0).mul(c.quantity)),new Decimal(0)));
 const tier=(t:Tier)=>{try{if(t==='WHOLESALE'&&!wholesaleEnabled)throw new CommercialError('WHOLESALE_DISABLED');allocate(bundle,1,catalog,t);const original=money(bundle.components.reduce((s,c)=>s.plus(new Decimal(basePrice(catalog.get(c.idProduct)!,t)).mul(c.quantity)),new Decimal(0))),effectivePrice=bundlePrice(bundle,catalog,t);return {eligible:true,originalPrice:original,effectivePrice,savings:new Decimal(original).gt(effectivePrice)?money(new Decimal(original).minus(effectivePrice)):null,savingsPercentage:new Decimal(original).gt(effectivePrice)?money(new Decimal(original).minus(effectivePrice).div(original).mul(100)):null,reason:null,...financials(effectivePrice,cost)};}catch(e){return {eligible:false,originalPrice:null,effectivePrice:null,savings:null,savingsPercentage:null,reason:e instanceof CommercialError?e.code:'UNAVAILABLE',cost,grossProfit:null,marginPercentage:null,markupPercentage:null,warnings:[] as string[]};}};
 const retail=tier('RETAIL'),wholesale=tier('WHOLESALE'),inverted=retail.eligible&&wholesale.eligible&&new Decimal(wholesale.effectivePrice!).gt(retail.effectivePrice!);
 const commercialSavings=retail.eligible&&wholesale.eligible&&new Decimal(retail.effectivePrice!).gt(wholesale.effectivePrice!)?{amount:money(new Decimal(retail.effectivePrice!).minus(wholesale.effectivePrice!)),percentage:money(new Decimal(retail.effectivePrice!).minus(wholesale.effectivePrice!).div(retail.effectivePrice!).mul(100))}:null;
 return {retail,wholesale,commercialSavings,warnings:inverted?['RETAIL_BELOW_WHOLESALE']:[]};
}
