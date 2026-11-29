import { create } from "zustand";
import { z } from "zod";
import { PRODUCT_UNIT_TYPES } from "../../products/types/products.types";
import type { CriticalStockReportResponse } from "../types/stock.types";
import { restockKey, restockQuantity, restockSnapshot } from "../helpers/restock.helpers";
import type { RestockItem } from "../helpers/restock.helpers";

const storageKey = "cajora-restock-cart";
const id = z.number().int().positive().safe();
const itemSchema = z.object({
  idBusiness: id, idProduct: id, idDeposit: id, productName: z.string(), barcode: z.string().nullable(),
  imageUrl: z.string().nullable(), idProductCategory: id.nullable(), categoryName: z.string().nullable(),
  depositName: z.string(), unitType: z.enum(PRODUCT_UNIT_TYPES),
  currentStock: z.number(), stockMin: z.number(), shortageQuantity: z.number().nonnegative(),
  purchaseQuantity: z.number().positive().nullable(), quantityDraft: z.string(),
}).refine((item) => restockQuantity(item.quantityDraft, item.unitType) === item.purchaseQuantity);
const persisted = z.object({ version: z.literal(1), idBusiness: id.nullable(), idUser: id.nullable(), items: z.array(itemSchema) })
  .refine((state) => (!state.items.length || state.idUser !== null) && state.items.every((item) => item.idBusiness === state.idBusiness) && new Set(state.items.map(restockKey)).size === state.items.length);
type Data = { idBusiness: number | null; idUser: number | null; items: RestockItem[]; };
const empty = (): Data => ({ idBusiness: null, idUser: null, items: [] });
const read = (): Data => {
  try {
    const value = sessionStorage.getItem(storageKey);
    if (!value) return empty();
    const { idBusiness, idUser, items } = persisted.parse(JSON.parse(value));
    return { idBusiness, idUser, items };
  } catch {
    try { sessionStorage.removeItem(storageKey); } catch { /* Storage may be disabled. */ }
    return empty();
  }
};
const save = (data: Data) => {
  try { sessionStorage.setItem(storageKey, JSON.stringify({ ...data, version: 1 })); } catch { /* Keep the in-memory cart usable. */ }
};
type Store = Data & {
  ensureSession: (idBusiness: number, idUser: number) => void;
  add: (idBusiness: number, idUser: number, rows: CriticalStockReportResponse[]) => number;
  edit: (key: string, draft: string) => void;
  remove: (key: string) => void;
  clear: () => void;
  reset: () => void;
};
export const useRestockCartStore = create<Store>((set, get) => {
  const update = ({ idBusiness, idUser, items }: Data) => {
    const data = { idBusiness, idUser, items };
    save(data);
    set(data);
  };
  return {
    ...read(),
    ensureSession: (idBusiness, idUser) => {
      if (get().idBusiness !== idBusiness || get().idUser !== idUser) update({ idBusiness, idUser, items: [] });
    },
    add: (idBusiness, idUser, rows) => {
      get().ensureSession(idBusiness, idUser);
      const items = [...get().items];
      const keys = new Set(items.map(restockKey));
      let added = 0;
      for (const row of rows) {
        if (row.idBusiness !== idBusiness || keys.has(restockKey(row))) continue;
        items.push(restockSnapshot(row)); keys.add(restockKey(row)); added++;
      }
      update({ idBusiness, idUser, items });
      return added;
    },
    edit: (key, quantityDraft) => update({
      ...get(), items: get().items.map((item) => restockKey(item) === key
        ? { ...item, quantityDraft, purchaseQuantity: restockQuantity(quantityDraft, item.unitType) } : item)
    }),
    remove: (key) => update({ ...get(), items: get().items.filter((item) => restockKey(item) !== key) }),
    clear: () => update({ ...get(), items: [] }),
    reset: () => update(empty()),
  };
});
