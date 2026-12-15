import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = fileURLToPath(new URL("../src/", import.meta.url));
const stock = resolve(root, "views/businesses-app/module/stock");
const modules = new Map();
const axiosStub = `data:text/javascript,${encodeURIComponent("export default { get: (url, options) => Promise.resolve({ url, options }) };")}`;
const compile = (file) => {
  if (modules.has(file)) return modules.get(file);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const code = outputText.replace(/^import ".+\.css";$/gm, "").replace(/from ["']([^"']+)["']/g, (_, specifier) => {
    if (specifier === "@/api/axios.config") return `from ${JSON.stringify(axiosStub)}`;
    if (!specifier.startsWith("@/") && !specifier.startsWith(".")) return `from ${JSON.stringify(import.meta.resolve(specifier))}`;
    const base = specifier.startsWith("@/") ? resolve(root, specifier.slice(2)) : resolve(dirname(file), specifier);
    const dependency = [base, `${base}.ts`, `${base}.tsx`].find((path) => existsSync(path) && statSync(path).isFile());
    assert.ok(dependency, specifier);
    return `from ${JSON.stringify(compile(dependency))}`;
  });
  const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  modules.set(file, url);
  return url;
};

const memory = new Map();
const localMemory=new Map();
globalThis.localStorage={getItem:k=>localMemory.get(k)??null,setItem:(k,v)=>localMemory.set(k,v),removeItem:k=>localMemory.delete(k)};
globalThis.sessionStorage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value), removeItem: (key) => memory.delete(key) };
const storeUrl = compile(resolve(stock, "store/restockCart.store.ts"));
let reloadCount = 0;
const fresh=async(authorize=true)=>{const store=(await import(`${storeUrl}#${reloadCount++}`)).useRestockCartStore;if(authorize)store.getState().authorize(7,8,true);return store;};
const store = await fresh();
const { restockQuantity, restockSnapshot, restockKey } = await import(compile(resolve(stock, "helpers/restock.helpers.ts")));
const { RestockSheet } = await import(compile(resolve(stock, "components/critical/RestockPrintDocument.tsx")));
const api = await import(compile(resolve(stock, "api/stock.api.ts")));
const row = { idBusiness: 7, idStock: 1, idProduct: 4, idDeposit: 2, productName: "Perfume & jabón", barcode: "123",
  idProductCategory: 3, categoryName: "Perfumería", depositName: "Local", imageUrl: "https://example.test/image.webp",
  unitType: "UNIT", quantity: 1, stockMin: 4, priceCost: 10, alertStatus: "CRITICAL_LOW", alertMessage: "Bajo mínimo" };

test("request encodes filters, categories and zero without changing the authenticated scope", async () => {
  const signal = new AbortController().signal;
  const result = await api.getCriticalStockReportRequest({ search: " perfume ", categoryIds: [2, 3, 2], idDeposit: 1, minQuantity: 0, maxQuantity: 5, alertStatus: "CRITICAL_LOW" }, signal);
  assert.deepEqual(Object.fromEntries(new URL(result.url, "https://example.test").searchParams), {
    maxQuantity: "5", minQuantity: "0", categoryIds: "2,3", idDeposit: "1", search: "perfume", alertStatus: "CRITICAL_LOW",
  });
  assert.equal(result.options.signal, signal);
  assert.throws(() => api.getCriticalStockReportRequest({ categoryIds: Array.from({ length: 31 }, (_, i) => i + 1) }), RangeError);
});
test("initial quantity uses shortage or one, with decimal subtraction normalized", () => {
  assert.equal(restockSnapshot(row).purchaseQuantity, 3);
  assert.equal(restockSnapshot({ ...row, quantity: 4 }).purchaseQuantity, 1);
  assert.equal(restockSnapshot({ ...row, unitType: "KG", quantity: .1, stockMin: .3 }).purchaseQuantity, .2);
});
test("accumulates categories/deposits without duplicates or overwriting edited snapshots", () => {
  store.getState().reset();store.getState().authorize(7,8,true);
  assert.equal(store.getState().add(7, 8, [row, { ...row, idProduct: 5, categoryName: "Tecnología" }]), 2);
  store.getState().edit(restockKey(row), "12");
  assert.equal(store.getState().add(7, 8, [{ ...row, quantity: 0 }, { ...row, idDeposit: 3, categoryName: "Iluminación" }]), 1);
  assert.equal(store.getState().items.length, 3);
  assert.equal(store.getState().items[0].purchaseQuantity, 12);
  assert.equal(store.getState().items[0].currentStock, 1);
});
test("invalid drafts remain visible, UNIT requires integer, measured units follow actual purchase SQL precision (two decimals)", () => {
  for (const draft of ["", "0", "-1", "NaN", "Infinity", "1.5", "1e2", "9007199254740992"]) assert.equal(restockQuantity(draft, "UNIT"), null, draft);
  for (const draft of ["0.01", "1,12", "12.3"]) assert.ok(restockQuantity(draft, "KG") > 0);
  assert.equal(restockQuantity("1.1234", "KG"), null);assert.equal(restockQuantity("1.123", "KG"), null);
  store.getState().edit(restockKey(row), "1.5");
  assert.equal(store.getState().items[0].quantityDraft, "1.5");
  assert.equal(store.getState().items[0].purchaseQuantity, null);
});
test("refresh restores snapshots/invalid drafts, removing and emptying persist", async () => {
  const restored = await fresh();
  assert.equal(restored.getState().items.length, 3);
  assert.equal(restored.getState().items[0].quantityDraft, "1.5");
  restored.getState().remove(restockKey(row));
  assert.equal((await fresh()).getState().items.length, 2);
  restored.getState().clear();
  assert.equal((await fresh()).getState().items.length, 0);
});
test("tenant/user change clears previous cart, cross-tenant rows are rejected, logout resets", async () => {
  const isolated = await fresh();
  isolated.getState().add(7, 8, [row]); isolated.getState().ensureSession(9, 8);
  assert.equal(isolated.getState().items.length, 0);
  assert.equal(isolated.getState().add(9, 8, [row]), 0);
  isolated.getState().add(7, 8, [row]); isolated.getState().ensureSession(7, 99);
  assert.equal(isolated.getState().items.length, 0);
  isolated.getState().reset(); assert.equal((await fresh(false)).getState().idBusiness, null);
});
test("corrupt/incompatible legacy storage stays intact and cannot expose invalid lines", async () => {
  for (const value of ["{bad", JSON.stringify({ version: 2, items: [] }),
    JSON.stringify({ version: 1, idBusiness: 9, idUser: 8, items: [restockSnapshot(row)] }),
    JSON.stringify({ version: 1, idBusiness: 7, idUser: 8, items: [restockSnapshot(row), restockSnapshot(row)] }),
    JSON.stringify({ version: 1, idBusiness: 7, idUser: 8, items: [{ ...restockSnapshot(row), purchaseQuantity: 10 }] })]) {
    localMemory.clear();memory.set("cajora-restock-cart", value); assert.equal((await fresh()).getState().items.length, 0);
    assert.equal(memory.has("cajora-restock-cart"), true);
  }
});
test("printed snapshot shows edited quantities, categories, deposit, photos and safe names", () => {
  const items = [{ ...restockSnapshot(row), purchaseQuantity: 15 }, restockSnapshot({ ...row, idDeposit: 3, imageUrl: null, categoryName: "Iluminación" })];
  const report = { items, businessName: "Mi negocio", createdAt: new Date("2026-11-29T15:00:00Z") };
  const html = renderToStaticMarkup(createElement(RestockSheet, { report, loadedImages: new Set([0]) }));
  for (const text of ["Mi negocio", "2 líneas", "Perfumería", "Iluminación", "Local", "Perfume &amp; jabón", ">15</strong>", 'data-stock-image="0"', "Sin imagen"]) assert.ok(html.includes(text), text);
  const failed = renderToStaticMarkup(createElement(RestockSheet, { report, loadedImages: new Set() }));
  assert.ok(!failed.includes("<img")); assert.equal((failed.match(/Sin imagen/g) ?? []).length, 2);
});
test("photo preparation completes on load, error, timeout and cancellation", async () => {
  const { prepareInventoryImages } = await import(compile(resolve(stock, "helpers/stock-inventory.helper.ts")));
  class Image extends EventTarget { constructor(id) { super(); this.dataset = { stockImage: String(id) }; this.complete = false; this.naturalWidth = 0; } }
  const good = new Image(1), bad = new Image(2), slow = new Image(3);
  const waiting = prepareInventoryImages([good, bad, slow], new AbortController().signal, 15);
  good.naturalWidth = 20; good.dispatchEvent(new Event("load")); bad.dispatchEvent(new Event("error"));
  assert.deepEqual([...(await waiting)], [1]);
  const controller = new AbortController(); const aborted = prepareInventoryImages([slow], controller.signal); controller.abort();
  assert.equal((await aborted).size, 0);
});

test("disabled storage keeps the current in-memory cart usable", async () => {
  const original = globalThis.sessionStorage, originalLocal=globalThis.localStorage;
  globalThis.sessionStorage = { getItem() { throw Error("disabled"); }, setItem() { throw Error("disabled"); }, removeItem() { throw Error("disabled"); } };
  globalThis.localStorage=globalThis.sessionStorage;
  try {
    const unavailable = await fresh();
    assert.equal(unavailable.getState().items.length, 0);
    assert.equal(unavailable.getState().add(7, 8, [row]), 1);
    unavailable.getState().edit(restockKey(row), "8");
    assert.equal(unavailable.getState().items[0].purchaseQuantity, 8);
  } finally { globalThis.sessionStorage = original;globalThis.localStorage=originalLocal; }
});

test("purchase mappings and both Excel datasets preserve quantity/cost and escaped export", async () => {
  const helper = await import(compile(resolve(stock, "helpers/restock-excel.helper.ts")));
  assert.equal(helper.mapCriticalItemToProduct(row).categoryName, row.categoryName);
  assert.deepEqual(helper.mapCriticalItemToCartItem(row), {
    unitType:"UNIT",idProduct: 4, productName: row.productName, barcode: "123", imageUrl: row.imageUrl,
    idDeposit: 2, depositName: "Local", quantity: 3, unitPrice: 10, discountAmount: 0, subtotal: 30,
  });
  const originalCreate = URL.createObjectURL, originalRevoke = URL.revokeObjectURL;
  const originalDocument = globalThis.document;
  let blob;
  const downloads = [];
  URL.createObjectURL = (value) => { blob = value; return "blob:fixture"; };
  URL.revokeObjectURL = () => {};
  globalThis.document = { createElement: () => ({ click() { downloads.push(this.download); } }) };
  try {
    for (const [data, suffix] of [[[row, { ...row, idProduct: 5 }], "todos"], [[row], "seleccion"]]) {
      helper.exportToExcel(data, suffix);
      const content = await blob.text();
      assert.ok(content.includes("Perfume &amp; jabón"));
      assert.equal((content.match(/Perfume &amp; jabón/g) ?? []).length, data.length);
    }
    assert.deepEqual(downloads, ["reposicion-inventario-todos.xls", "reposicion-inventario-seleccion.xls"]);
  } finally { URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke; globalThis.document = originalDocument; }
});

