import type { CriticalStockReportResponse } from "../types/stock.types";

export const restockKey = (item: { idProduct: number; idDeposit: number; }) => `${item.idProduct}-${item.idDeposit}`;
export const restockQuantity = (draft: string, unitType: string): number | null => {
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(draft.trim())) return null;
  const value = Number(draft.replace(",", "."));
  return Number.isFinite(value) && value > 0 && (unitType !== "UNIT" || Number.isSafeInteger(value)) ? value : null;
};
export const restockSnapshot = (row: CriticalStockReportResponse) => {
  const shortageQuantity = Math.max(Number((row.stockMin - row.quantity).toFixed(3)), 0);
  const purchaseQuantity = shortageQuantity || 1;
  return {
    idBusiness: row.idBusiness, idProduct: row.idProduct, idDeposit: row.idDeposit,
    productName: row.productName, barcode: row.barcode, imageUrl: row.imageUrl,
    idProductCategory: row.idProductCategory, categoryName: row.categoryName,
    depositName: row.depositName, unitType: row.unitType, currentStock: row.quantity,
    stockMin: row.stockMin, shortageQuantity, purchaseQuantity, quantityDraft: String(purchaseQuantity),
  };
};
export type RestockItem = Omit<ReturnType<typeof restockSnapshot>, "purchaseQuantity"> & { purchaseQuantity: number | null; };
export type RestockReport = { items: RestockItem[]; businessName: string; createdAt: Date; };
export const restockNumber = (value: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 }).format(value);
