import {performance} from "node:perf_hooks";
import {posTier} from "../helpers/pos-pricing.js";
import { createHash } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import { Decimal as DecimalJs } from "decimal.js";
const Decimal=DecimalJs.clone({precision:60,rounding:DecimalJs.ROUND_HALF_UP});
import { pool } from "@/db/db.js";
import { operationNow } from "@/helpers/business-time.helper.js";
import { safeEvaluateStockNotification } from "@/modules/notifications/services/notifications.service.js";
import {
  createSaleWithinTransaction,
  getSaleByIdService,
} from "../../sales/services/sales.service.js";
import { createSaleSchema,createCommercialSaleV2Schema } from "../../sales/validations/sales.validations.js";
import type { CreateSalePayload } from "../../sales/types/index.js";
import {
  applyWholesalePricing,
  WholesalePricingError,
} from "../../sales/helpers/wholesale-pricing.helper.js";
import type {
  CommitInput,
  QuoteInput,
} from "../validations/commercial.validations.js";
import { CommercialError } from "../types/index.js";
import { money, resolve } from "../helpers/pricing.js";
import {
  rows,
  products,
  promotions,
  bundles,
  stock,
  transaction,
} from "./commercial-data.js";
export function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export function intentFingerprint(input: CommitInput): string {
  if("pricingVersion" in input)return digest({pricingVersion:2,idDeposit:input.idDeposit,idCustomer:input.idCustomer,pricingType:input.pricingType,globalDiscountPercent:input.globalDiscountPercent,items:input.items.map(i=>({kind:i.kind,id:i.id,quantity:i.quantity,mode:i.mode,manualUnitPrice:i.manualUnitPrice??null,lineDiscountPercent:i.lineDiscountPercent})),deliveryFee:input.deliveryFee,idCashSession:input.idCashSession,expectedTotal:input.expectedTotal,acceptBelowCost:input.acceptBelowCost,payments:input.payments,delivery:input.delivery??null,observation:input.observation??null});
  // Explicit ordered shape: no clock, current costs, quote signature or dynamic config.
  return digest({
    idDeposit: input.idDeposit,
    idCustomer: input.idCustomer,
    pricingType: input.pricingType,
    items: input.items.map(function item(i) {
      return {
        kind: i.kind,
        id: i.id,
        quantity: i.quantity,
        mode: i.mode,
        manualUnitPrice: i.manualUnitPrice ?? null,
        discount: i.discount,
      };
    }),
    deliveryFee: input.deliveryFee,
    idCashSession: input.idCashSession,
    expectedTotal: input.expectedTotal,
    acceptBelowCost: input.acceptBelowCost,
    payments: input.payments,
    delivery: input.delivery ?? null,
    observation: input.observation ?? null,
  });
}
async function context(
  db: PoolConnection,
  business: number,
  input: QuoteInput,
  cashSession?: number,
) {
  if (cashSession != null) {
    const cs = await rows(
      db,
      "SELECT cs.status,cr.is_active FROM cash_sessions cs JOIN cash_registers cr ON cr.idBusiness=cs.idBusiness AND cr.idCashRegister=cs.idCashRegister WHERE cs.idBusiness=? AND cs.idCashSession=? FOR UPDATE",
      [business, cashSession],
    );
    if (cs[0]?.status !== "OPEN" || !cs[0]?.is_active)
      throw new CommercialError("OPEN_CASH_SESSION_REQUIRED", 409);
  }
  if (input.idCustomer != null) {
    const c = await rows(
      db,
      "SELECT is_active FROM customers WHERE idBusiness=? AND idCustomer=?"+(cashSession!=null?" FOR UPDATE":""),
      [business, input.idCustomer],
    );
    if (!c[0]?.is_active) throw new CommercialError("CUSTOMER_UNAVAILABLE");
  }
  const policy = await rows(
    db,
    "SELECT idBusiness FROM businesses WHERE idBusiness=? AND is_active=1 LOCK IN SHARE MODE",
    [business],
  );
  if (!policy.length) throw new CommercialError("BUSINESS_UNAVAILABLE");
}
async function prepare(
  db: PoolConnection,
  business: number,
  actor: number,
  input: QuoteInput,
  now: Date,
  lock=true,
) {
  if(input.idCustomer==null&&input.items.some(i=>i.kind==="BUNDLE"))throw new CommercialError("COMBO_CUSTOMER_REQUIRED");
  const definitions = await bundles(
    db,
    business,
    input.items
      .filter(function bundle(i) {
        return i.kind === "BUNDLE";
      })
      .map(function id(i) {
        return i.id;
      }),
    lock,
  );
  const ids = [
    ...new Set([
      ...input.items
        .filter(function product(i) {
          return i.kind === "PRODUCT";
        })
        .map(function id(i) {
          return i.id;
        }),
      ...[...definitions.values()].flatMap(function components(b) {
        return b.components.map(function id(c) {
          return c.idProduct;
        });
      }),
    ]),
  ].sort(function order(a, b) {
    return a - b;
  });
  const catalog = await products(db, business, ids, lock),
    offers = await promotions(db, business, ids, lock);
  let effectiveTier=input.pricingType;
  if("pricingVersion" in input){
    const demand=new Map<number,DecimalJs>();
    for(const i of input.items){if(i.kind==="PRODUCT")demand.set(i.id,(demand.get(i.id)??new Decimal(0)).plus(i.quantity));else for(const c of definitions.get(i.id)?.components??[])demand.set(c.idProduct,(demand.get(c.idProduct)??new Decimal(0)).plus(new Decimal(c.quantity).mul(i.quantity)));}
    const p=(await rows(db,"SELECT wholesale_enabled,wholesale_qualification_type,wholesale_minimum_amount,wholesale_minimum_quantity FROM businesses WHERE idBusiness=? AND is_active=1"+(lock?" LOCK IN SHARE MODE":""),[business]))[0];
    const c=input.idCustomer==null?null:(await rows(db,"SELECT pricing_tier,is_active FROM customers WHERE idBusiness=? AND idCustomer=?"+(lock?" FOR UPDATE":""),[business,input.idCustomer]))[0];
    if(!p)throw new CommercialError("BUSINESS_UNAVAILABLE");if(input.idCustomer!=null&&!c)throw new CommercialError("CUSTOMER_UNAVAILABLE");
    effectiveTier=posTier({enabled:!!p.wholesale_enabled,type:p.wholesale_qualification_type,minimumAmount:p.wholesale_minimum_amount==null?null:Number(p.wholesale_minimum_amount),minimumQuantity:p.wholesale_minimum_quantity==null?null:Number(p.wholesale_minimum_quantity)},c?{tier:c.pricing_tier,active:!!c.is_active}:null,[...demand].map(([idProduct,q])=>({idProduct,quantity:q.toNumber()})),catalog);
  }
  const resolution=resolve(input.items.map(i=>({...i,discount:"lineDiscountPercent" in i?0:i.discount})),catalog,offers,definitions,effectiveTier,now,"pricingVersion" in input?{percentages:input.items.map(i=>i.lineDiscountPercent),globalPercent:input.globalDiscountPercent}:undefined);
  const stockByProduct = await stock(db, business, input.idDeposit, ids, lock);
  const available = resolution.demand.every(function fits(d) {
    return new Decimal(stockByProduct.get(d.idProduct) ?? 0).gte(d.quantity);
  });
  const dummy: CreateSalePayload = {
    idBusiness: business,
    idUser: actor,
    idDeposit: input.idDeposit,
    idCustomer: input.idCustomer,
    pricingType: effectiveTier,
    idCashSession: 0,
    idempotencyKey: "",
    payments: [],
    subtotal: resolution.subtotal,
    discountTotal: resolution.discountTotal,
    total: resolution.total,
    items: resolution.lines,
  };
  if(!("pricingVersion" in input))await applyWholesalePricing(db, dummy, 0, true);
  const total = money(new Decimal(resolution.total).plus(input.deliveryFee));
  const signature = digest({
    ...("pricingVersion" in input?{pricingVersion:2,breakdown:resolution.breakdown}:{}),
    pricingType: effectiveTier,
    lines: resolution.lines,
    deliveryFee: input.deliveryFee,
    total,
    stocks: ids.map(function current(id) {
      return [id, stockByProduct.get(id) ?? 0];
    }),
  });
  return {
    ...resolution,
    ...("pricingVersion" in input?{pricingVersion:2,pricingType:effectiveTier,productLabels:[...catalog.values()].map(p=>({idProduct:p.idProduct,name:p.name,imageUrl:p.imageUrl}))}:{}),
    total,
    asOf: now.toISOString(),
    signature,
    canCommit: available,
    warnings: available
      ? resolution.warnings
      : [...resolution.warnings, "INSUFFICIENT_STOCK"],
    availability: resolution.demand.map(function availability(d) {
      return { ...d, availableQuantity: stockByProduct.get(d.idProduct) ?? 0 };
    }),
  };
}
export async function commercialQuote(
  business: number,
  actor: number,
  input: QuoteInput,
  measured?:(queries:number,durationMs:number)=>void,
) {
  const start=performance.now();let queries=0;
  const result=await transaction(async function quote(connection) {
    const db=new Proxy(connection,{get(target,key,receiver){if(key==='query')return(...args:unknown[])=>{queries++;return Reflect.apply(target.query,target,args);};return Reflect.get(target,key,receiver);}});
    await context(db,business,input);
    return prepare(db,business,actor,input,operationNow(),false);
  },true);
  measured?.(queries,performance.now()-start);return result;
}
export async function commercialDetails(
  business: number,
  idSale: number,
  includeCosts = false,
) {
  const exists = await rows(
    pool,
    "SELECT idSale FROM sales WHERE idBusiness=? AND idSale=?",
    [business, idSale],
  );
  if (!exists.length) throw new CommercialError("NOT_FOUND", 404);
  const found = await rows(
    pool,
    `SELECT sd.idSaleDetail,sd.idProduct,sd.quantity,sd.unit_price,sd.subtotal,c.price_origin,c.base_unit_price,c.promotion_snapshot,c.bundle_snapshot,c.group_key ${includeCosts ? ",sd.unit_cost_snapshot" : ""} FROM sale_details sd LEFT JOIN sale_commercial_lines c ON c.idBusiness=sd.idBusiness AND c.idSaleDetail=sd.idSaleDetail WHERE sd.idBusiness=? AND sd.idSale=? ORDER BY sd.idSaleDetail`,
    [business, idSale],
  );
  return found.map(function allowlist(r) {
    function json(value: unknown): unknown {
      return typeof value === "string" ? JSON.parse(value) : (value ?? null);
    }
    return {
      idSaleDetail: Number(r.idSaleDetail),
      idProduct: Number(r.idProduct),
      quantity: Number(r.quantity),
      unitPrice: Number(r.unit_price),
      total: Number(r.subtotal),
      origin: r.price_origin ?? "LEGACY",
      baseUnitPrice:
        r.base_unit_price == null ? null : Number(r.base_unit_price),
      promotion: json(r.promotion_snapshot),
      bundle: json(r.bundle_snapshot),
      groupKey: r.group_key ?? null,
      ...(includeCosts
        ? {
            unitCost:
              r.unit_cost_snapshot == null
                ? null
                : Number(r.unit_cost_snapshot),
            costTotal:
              r.unit_cost_snapshot == null
                ? null
                : money(new Decimal(r.unit_cost_snapshot).mul(r.quantity)),
          }
        : {}),
    };
  });
}
export async function commitCommercial(
  business: number,
  actor: number,
  key: string,
  input: CommitInput,
) {
  const fingerprint = intentFingerprint(input);
  const result = await transaction(async function commit(db) {
    // Stable unique row serializes same-key races before re-quoting. No generic duplicate recovery.
    await db.query(
      "INSERT INTO commercial_sale_requests (idBusiness,idempotency_key,fingerprint) VALUES (?,?,?) ON DUPLICATE KEY UPDATE idempotency_key=idempotency_key",
      [business, key, fingerprint],
    );
    const request = (
      await rows(
        db,
        "SELECT fingerprint,idSale FROM commercial_sale_requests WHERE idBusiness=? AND idempotency_key=? FOR UPDATE",
        [business, key],
      )
    )[0];
    if (request.fingerprint !== fingerprint)
      throw new CommercialError("IDEMPOTENCY_KEY_CONFLICT", 409);
    if (request.idSale != null)
      return {
        idSale: Number(request.idSale),
        replay: true,
        ids: [] as number[],
      };
    const existing = await rows(
      db,
      "SELECT idSale FROM sales WHERE idBusiness=? AND idempotency_key=? FOR UPDATE",
      [business, key],
    );
    if (existing.length)
      throw new CommercialError("IDEMPOTENCY_KEY_CONFLICT", 409);
    if(input.idCustomer==null&&input.items.some(i=>i.kind==="BUNDLE"))throw new CommercialError("COMBO_CUSTOMER_REQUIRED");
    let quote: Awaited<ReturnType<typeof prepare>>;
    let now: Date;
    try {
      await context(db, business, input, input.idCashSession);
      now = operationNow();
      quote = await prepare(db, business, actor, input, now);
    } catch (error) {
      // A once-valid quote can become invalid (activation, component/tier changes).
      // Never turn that race into another charge or a generic validation response.
      if (
        (error instanceof CommercialError && error.statusCode < 500) ||
        error instanceof WholesalePricingError
      )
        throw new CommercialError("COMMERCIAL_REQUOTE_REQUIRED", 409);
      throw error;
    }
    if (
      ("pricingVersion" in input&&quote.pricingType!==input.pricingType)||
      quote.signature !== input.expectedSignature ||
      quote.total !== input.expectedTotal ||
      !quote.canCommit
    )
      throw new CommercialError("COMMERCIAL_REQUOTE_REQUIRED", 409);
    if (quote.warnings.includes("BELOW_COST") && !input.acceptBelowCost)
      throw new CommercialError("BELOW_COST_CONFIRMATION_REQUIRED", 409);
    const data = ("pricingVersion" in input?createCommercialSaleV2Schema:createSaleSchema).parse({
      idBusiness: business,
      idUser: actor,
      idDeposit: input.idDeposit,
      idCustomer: input.idCustomer,
      pricingType: input.pricingType,
      idCashSession: input.idCashSession,
      idempotencyKey: key,
      subtotal: quote.subtotal,
      discountTotal: quote.discountTotal,
      total: quote.total,
      deliveryFee: input.deliveryFee,
      observation: input.observation,
      payments: input.payments,
      delivery: input.delivery,
      items: quote.lines.map(function plain(line) {
        return {
          idProduct: line.idProduct,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
          total: line.total,
        };
      }),
    });
    const created = await createSaleWithinTransaction(
      db,
      { ...data, items: quote.lines },
      now,
    );
    if (created.alreadyProcessed)
      throw new CommercialError("IDEMPOTENCY_KEY_CONFLICT", 409);
    await db.query(
      "UPDATE commercial_sale_requests SET idSale=? WHERE idBusiness=? AND idempotency_key=?",
      [created.idSale, business, key],
    );
    return {
      idSale: Number(created.idSale),
      replay: false,
      ids: quote.demand.map(function id(d) {
        return d.idProduct;
      }),
    };
  });
  if (!result.replay)
    for (const idProduct of result.ids)
      await safeEvaluateStockNotification({
        idBusiness: business,
        idProduct,
        idDeposit: input.idDeposit,
      });
  return {
    sale: await getSaleByIdService(business, result.idSale),
    commercial: { lines: await commercialDetails(business, result.idSale) },
    idempotentReplay: result.replay,
  };
}
