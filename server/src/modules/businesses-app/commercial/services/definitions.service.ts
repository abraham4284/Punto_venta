import { Decimal } from "decimal.js";
import type { ResultSetHeader } from "mysql2/promise";
import { pool } from "@/db/db.js";
import { sqlUtc } from "@/helpers/business-time.helper.js";
import { CommercialError } from "../types/index.js";
import type { Bundle, Promotion, Tier } from "../types/index.js";
import type {
  BundleInput,
  PromotionInput,
} from "../validations/commercial.validations.js";
import {
  allocate,
  basePrice,
  bundleCapacity,
  bundlePrice,
  financials,
  intersects,
  money,
  promotionPrice,
  state,
} from "../helpers/pricing.js";
import {
  rows,
  products,
  promotions,
  bundles,
  stock,
  transaction,
  promotion,
} from "./commercial-data.js";
export type Kind = "bundles" | "promotions";
const tables = {
  bundles: "product_bundles",
  promotions: "product_promotions",
} as const;
const ids = { bundles: "idBundle", promotions: "idPromotion" } as const;
export async function getDefinition(
  business: number,
  kind: Kind,
  id: number,
): Promise<Bundle | Promotion> {
  if (kind === "bundles") {
    const b = (await bundles(pool, business, [id])).get(id);
    if (!b) throw new CommercialError("NOT_FOUND", 404);
    return b;
  }
  const found = await rows(
    pool,
    "SELECT * FROM product_promotions WHERE idBusiness=? AND idPromotion=?",
    [business, id],
  );
  if (!found[0]) throw new CommercialError("NOT_FOUND", 404);
  return promotion(found[0]);
}
export async function listDefinitions(
  business: number,
  kind: Kind,
  filter: {
    page: number;
    limit: number;
    search: string;
  },
) {
  const now = new Date();
  const table = tables[kind],
    id = ids[kind],
    search = kind === "bundles" ? "x.name" : "p.name",
    join =
      kind === "bundles"
        ? ""
        : "JOIN products p ON p.idBusiness=x.idBusiness AND p.idProduct=x.idProduct";
  const predicate = `FROM ${table} x ${join} WHERE x.idBusiness=? AND (?='' OR ${search} LIKE CONCAT('%',?,'%'))`;
  const args = [business, filter.search, filter.search];
  const count = await rows(pool, `SELECT COUNT(*) AS total ${predicate}`, args);
  const found = await rows(
    pool,
    `SELECT x.* ${predicate} ORDER BY x.${id} DESC LIMIT ? OFFSET ?`,
    [...args, filter.limit, (filter.page - 1) * filter.limit],
  );
  const all =
    kind === "bundles"
      ? await bundles(
          pool,
          business,
          found.map(function key(r) {
            return Number(r.idBundle);
          }),
        )
      : null;
  return {
    items: found.map(function output(r) {
      const item =
        kind === "bundles" ? all!.get(Number(r.idBundle))! : promotion(r);
      return { ...item, state: state(item, now) };
    }),
    pagination: {
      page: filter.page,
      limit: filter.limit,
      totalRecords: Number(count[0].total),
      totalPages: Math.max(1, Math.ceil(Number(count[0].total) / filter.limit)),
    },
  };
}
export async function saveDefinition(
  business: number,
  actor: number,
  kind: Kind,
  id: number | null,
  input: BundleInput | PromotionInput,
) {
  const result = await transaction(async function save(db) {
    await rows(
      db,
      "SELECT idBusiness FROM businesses WHERE idBusiness=? AND is_active=1 FOR UPDATE",
      [business],
    );
    if (
      id != null &&
      !(
        await rows(
          db,
          `SELECT ${ids[kind]} FROM ${tables[kind]} WHERE idBusiness=? AND ${ids[kind]}=? FOR UPDATE`,
          [business, id],
        )
      ).length
    )
      throw new CommercialError("NOT_FOUND", 404);
    const componentIds =
      "components" in input
        ? input.components.map(function key(c) {
            return c.idProduct;
          })
        : [input.idProduct];
    const catalog = await products(db, business, componentIds, true);
    if (catalog.size !== componentIds.length)
      throw new CommercialError("PRODUCT_UNAVAILABLE");
    const now = new Date(),
      window = {
        ...input,
        showCountdown: input.showCountdown && input.endsAt != null,
      };
    if (kind === "promotions" && "idProduct" in input) {
      const candidate: Promotion = {
        ...window,
        ...input,
        idPromotion: id ?? 0,
        revision: 1,
      };
      const product = catalog.get(input.idProduct)!;
      const price = promotionPrice(
        product,
        { ...candidate, enabled: true, startsAt: null, endsAt: null },
        now,
      );
      if (!price) throw new CommercialError("PROMOTION_NOT_A_DISCOUNT");
      if (price.effectivePrice < product.cost && !input.confirmBelowCost)
        throw new CommercialError("BELOW_COST_CONFIRMATION_REQUIRED", 409);
      const existing = await promotions(db, business, [input.idProduct], true);
      if (
        input.enabled &&
        existing.some(function overlap(p) {
          return (
            p.idPromotion !== id &&
            p.enabled &&
            p.tier === input.tier &&
            intersects(p, candidate)
          );
        })
      )
        throw new CommercialError("PROMOTION_OVERLAP", 409);
    } else if ("components" in input) {
      const b: Bundle = { ...input, idBundle: id ?? 0, revision: 1 };
      const tier = b.mode === "AUTO_WHOLESALE" ? "WHOLESALE" : "RETAIL";
      allocate(b, 1, catalog, tier);
      const price = bundlePrice(b, catalog, tier),
        cost = input.components.reduce(function sum(s, c) {
          return s.plus(
            new Decimal(catalog.get(c.idProduct)!.cost).mul(c.quantity),
          );
        }, new Decimal(0));
      if (new Decimal(price).lt(cost) && !input.confirmBelowCost)
        throw new CommercialError("BELOW_COST_CONFIRMATION_REQUIRED", 409);
    }
    const common = [
      +input.enabled,
      +input.published,
      input.startsAt ? sqlUtc(new Date(input.startsAt)) : null,
      input.endsAt ? sqlUtc(new Date(input.endsAt)) : null,
      +window.showCountdown,
      actor,
    ];
    let sql: string, args: unknown[];
    if ("components" in input) {
      sql =
        "name=?,slug=?,description=?,image_url=?,mode=?,fixed_price=?,enabled=?,published=?,starts_at=?,ends_at=?,show_countdown=?,updated_by_user_id=?";
      args = [
        input.name,
        input.slug,
        input.description,
        input.imageUrl,
        input.mode,
        input.fixedPrice,
        ...common,
      ];
    } else {
      sql =
        "idProduct=?,tier=?,mode=?,value=?,enabled=?,published=?,starts_at=?,ends_at=?,show_countdown=?,updated_by_user_id=?";
      args = [input.idProduct, input.tier, input.mode, input.value, ...common];
    }
    let saved = id;
    if (saved == null) {
      const [result] = await db.query<ResultSetHeader>(
        `INSERT INTO ${tables[kind]} SET idBusiness=?,created_by_user_id=?,${sql}`,
        [business, actor, ...args],
      );
      saved = result.insertId;
    } else
      await db.query(
        `UPDATE ${tables[kind]} SET ${sql},revision=revision+1 WHERE idBusiness=? AND ${ids[kind]}=?`,
        [...args, business, saved],
      );
    if ("components" in input) {
      await db.query(
        "DELETE FROM product_bundle_items WHERE idBusiness=? AND idBundle=?",
        [business, saved],
      );
      for (const c of [...input.components].sort(function byId(a, b) {
        return a.idProduct - b.idProduct;
      }))
        await db.query(
          "INSERT INTO product_bundle_items (idBusiness,idBundle,idProduct,quantity) VALUES (?,?,?,?)",
          [business, saved, c.idProduct, c.quantity],
        );
    }
    return saved!;
  });
  return getDefinition(business, kind, result);
}
export async function archiveDefinition(
  business: number,
  actor: number,
  kind: Kind,
  id: number,
) {
  await transaction(async function archive(db) {
    await rows(
      db,
      "SELECT idBusiness FROM businesses WHERE idBusiness=? FOR UPDATE",
      [business],
    );
    const found = await rows(
      db,
      `SELECT ${ids[kind]} FROM ${tables[kind]} WHERE idBusiness=? AND ${ids[kind]}=? FOR UPDATE`,
      [business, id],
    );
    if (!found.length) throw new CommercialError("NOT_FOUND", 404);
    await db.query(
      `UPDATE ${tables[kind]} SET enabled=0,published=0,revision=revision+1,updated_by_user_id=? WHERE idBusiness=? AND ${ids[kind]}=?`,
      [actor, business, id],
    );
  });
  return getDefinition(business, kind, id);
}
export async function previewDefinition(
  business: number,
  kind: Kind,
  id: number,
  deposit: number,
  tier: Tier,
) {
  const definition = await getDefinition(business, kind, id),
    now = new Date();
  const catalog = await products(
    pool,
    business,
    "components" in definition
      ? definition.components.map(function key(c) {
          return c.idProduct;
        })
      : [definition.idProduct],
  );
  const stocks = await stock(pool, business, deposit, [...catalog.keys()]);
  if ("components" in definition) {
    allocate(definition, 1, catalog, tier);
    const price = bundlePrice(definition, catalog, tier),
      cost = money(
        definition.components.reduce(function sum(s, c) {
          return s.plus(
            new Decimal(catalog.get(c.idProduct)!.cost).mul(c.quantity),
          );
        }, new Decimal(0)),
      );
    let wholesale: number | null;
    try {
      wholesale = money(
        definition.components.reduce(function sum(s, c) {
          return s.plus(
            new Decimal(basePrice(catalog.get(c.idProduct)!, "WHOLESALE")).mul(
              c.quantity,
            ),
          );
        }, new Decimal(0)),
      );
    } catch {
      wholesale = null;
    }
    return {
      asOf: now.toISOString(),
      state: state(definition, now),
      effectivePrice: price,
      retail: money(
        definition.components.reduce(function sum(s, c) {
          return s.plus(
            new Decimal(basePrice(catalog.get(c.idProduct)!, "RETAIL")).mul(
              c.quantity,
            ),
          );
        }, new Decimal(0)),
      ),
      wholesale,
      stockAvailable: bundleCapacity(definition, catalog, stocks),
      ...financials(price, cost),
      warnings: [
        ...financials(price, cost).warnings,
        ...(tier === "WHOLESALE" &&
        definition.mode === "AUTO_RETAIL" &&
        wholesale != null &&
        price > wholesale
          ? ["AUTO_RETAIL_ABOVE_WHOLESALE"]
          : []),
      ],
    };
  }
  const p = catalog.get(definition.idProduct);
  if (!p) throw new CommercialError("PRODUCT_UNAVAILABLE");
  const offer = promotionPrice(p, definition, now);
  // Evaluate a draft/scheduled definition without activating it or changing its window.
  const planned = promotionPrice(
    p,
    { ...definition, enabled: true, startsAt: null, endsAt: null },
    now,
  );
  const price = planned?.effectivePrice ?? basePrice(p, definition.tier);
  const warnings = [...financials(price, p.cost).warnings];
  const allOffers = await promotions(pool, business, [p.idProduct]);
  const otherTier = definition.tier === "RETAIL" ? "WHOLESALE" : "RETAIL";
  const other = allOffers.find(function current(rule) {
    return (
      rule.idPromotion !== definition.idPromotion &&
      rule.tier === otherTier &&
      promotionPrice(p, rule, now) != null
    );
  });
  let otherPrice: number | null;
  try {
    otherPrice = other
      ? promotionPrice(p, other, now)!.effectivePrice
      : basePrice(p, otherTier);
  } catch {
    otherPrice = null;
  }
  if (
    otherPrice != null &&
    (definition.tier === "RETAIL" ? price < otherPrice : otherPrice < price)
  )
    warnings.push("RETAIL_BELOW_WHOLESALE");
  return {
    asOf: now.toISOString(),
    state: state(definition, now),
    offer,
    plannedOffer: planned,
    basePrice: planned?.originalPrice ?? null,
    effectivePrice: planned?.effectivePrice ?? null,
    savings: planned
      ? money(new Decimal(planned.originalPrice).minus(planned.effectivePrice))
      : null,
    invalidReason: planned ? null : "BASE_CHANGED_OR_PRODUCT_UNAVAILABLE",
    ...financials(price, p.cost),
    warnings,
  };
}
