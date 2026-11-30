import Decimal from "decimal.js";
import type { UpdateProductPricesPayload } from "../types/products.types";

// Local precision avoids changing Decimal configuration used by Sales and other modules.
const PricingDecimal = Decimal.clone({ precision: 40 });
const maxMoney = "9999999999999999.99"; // DECIMAL(18,2).
export type ProductPriceValues = { priceCost: string; priceSale: string; priceWholesale: string };
export type ProductPriceField = keyof ProductPriceValues;

export const normalizeDecimalInput = (value: string): string | null => {
  const text = value.trim();
  return /^\d+(?:[.,]\d{1,2})?$/.test(text) ? text.replace(",", ".") : null;
};

export const parseMoneyDecimal = (value: string): Decimal | null => {
  const normalized = normalizeDecimalInput(value);
  if (normalized === null) return null;
  const amount = new PricingDecimal(normalized);
  return amount.isFinite() && amount.gte(0) && amount.lte(maxMoney) ? amount : null;
};

export const isValidMoneyInput = (value: string, { allowZero = false, optional = false } = {}): boolean => {
  if (optional && value.trim() === "") return true;
  const amount = parseMoneyDecimal(value);
  return amount !== null && (allowZero || amount.gt(0));
};

export const parseMarkupDecimal = (value: string): Decimal | null => {
  const amount = parseMoneyDecimal(value);
  return amount !== null && amount.lte(10000) ? amount : null;
};

export const toMoneyString = (value: Decimal): string => value.toFixed(2, Decimal.ROUND_HALF_UP);

export const normalizeMoneyOnBlur = (value: string): string => {
  const amount = parseMoneyDecimal(value);
  return amount === null ? value : toMoneyString(amount);
};

export const calculateMarkupPrice = (cost: string, percentage: string): Decimal | null => {
  const amount = parseMoneyDecimal(cost);
  const markup = parseMarkupDecimal(percentage);
  if (amount === null || !amount.gt(0) || markup === null) return null;
  const price = amount.mul(markup.div(100).plus(1)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return price.isFinite() && price.lte(maxMoney) ? price : null;
};

export const getProductPriceErrors = (values: ProductPriceValues, allowZeroCostSale = false): Record<string, string> => {
  const errors: Record<string, string> = {};
  for (const field of ["priceCost", "priceSale", "priceWholesale"] as const) {
    if (!isValidMoneyInput(values[field], { allowZero: field === "priceWholesale" || allowZeroCostSale, optional: field === "priceWholesale" })) {
      errors[field] = `Ingresá un precio ${field === "priceWholesale" || allowZeroCostSale ? "mayor o igual a cero" : "mayor a cero"}, sin separadores de miles y con hasta dos decimales (coma o punto).`;
    }
  }
  return errors;
};

/** Convert only at the request boundary, after syntax, Decimal range and precision validation. */
export const parseProductPricePayload = (values: ProductPriceValues, allowZeroCostSale = false): {
  payload: UpdateProductPricesPayload | null; errors: Record<string, string>;
} => {
  const errors = getProductPriceErrors(values, allowZeroCostSale);
  if (Object.keys(errors).length) return { payload: null, errors };
  const payload: UpdateProductPricesPayload = { priceCost: 0, priceSale: 0, priceWholesale: null };
  for (const field of ["priceCost", "priceSale", "priceWholesale"] as const) {
    if (field === "priceWholesale" && values[field].trim() === "") continue;
    const amount = parseMoneyDecimal(values[field])!;
    const numeric = amount.toNumber();
    if (!Number.isFinite(numeric) || !new PricingDecimal(String(numeric)).eq(amount)) {
      errors[field] = "El importe es demasiado grande para enviarse como número sin perder precisión.";
    } else payload[field] = numeric;
  }
  return { payload: Object.keys(errors).length ? null : payload, errors };
};
