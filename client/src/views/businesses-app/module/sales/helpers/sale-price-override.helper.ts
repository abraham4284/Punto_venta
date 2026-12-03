import Decimal from "decimal.js";

export const parseManualUnitPrice = (input: string): { value: number | null; error: string | null } => {
  const text = input.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) {
    return { value: null, error: "Ingresá un precio mayor a cero, con hasta 2 decimales (coma o punto), sin separadores de miles." };
  }
  const amount = new Decimal(text.replace(",", "."));
  if (!amount.isFinite() || !amount.gt(0)) return { value: null, error: "El precio debe ser mayor a cero." };
  const value = amount.toNumber();
  // The existing HTTP contract uses numbers; reject conversion loss, without an arbitrary cap.
  if (!Number.isFinite(value) || !new Decimal(value).eq(amount)) {
    return { value: null, error: "El precio no puede enviarse como número sin perder precisión." };
  }
  return { value, error: null };
};
