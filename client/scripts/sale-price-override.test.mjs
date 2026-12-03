import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = fileURLToPath(new URL("../src/", import.meta.url));
const sales = resolve(root, "views/businesses-app/module/sales");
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


const { parseManualUnitPrice } = await import(compile(resolve(sales, "helpers/sale-price-override.helper.ts")));
const { priceSaleItem, priceSaleCart, saleItemPayload, getWholesalePricing } = await import(compile(resolve(sales, "helpers/wholesale-pricing.helpers.ts")));
const { saleDetailSchema } = await import(compile(resolve(sales, "validations/sales.validations.ts")));
const { CartUnitPrice } = await import(compile(resolve(sales, "components/table/CartUnitPrice.tsx")));
const item = Object.freeze({ idProduct: 123, name: "Producto", barcode: "123", imageUrl: null, stockQuantity: 100,
  priceSale: 5000, priceWholesale: 4000, unitType: "UNIT", quantity: 1, manualUnitPrice: null,
  unitPrice: 5000, discountPercent: 0, discountAmount: 0, subtotalBeforeDiscount: 5000, total: 5000 });
const price = (row, qty = row.quantity, discount = row.discountPercent, type = "RETAIL") => priceSaleItem(row, qty, discount, type);
test("RETAIL starts at catalog price and override never mutates the reference", () => {
  assert.equal(price(item).unitPrice, 5000);
  const manual = price({ ...item, manualUnitPrice: 4900 });
  assert.equal(manual.unitPrice, 4900); assert.equal(manual.total, 4900);
  assert.equal(manual.priceSale, 5000); assert.equal(manual.priceWholesale, 4000);
  assert.equal(item.unitPrice, 5000); assert.equal(item.manualUnitPrice, null);
});
test("manual survives quantity, repeated product addition and discounts", () => {
  const manual = price({ ...item, manualUnitPrice: 4900 });
  assert.equal(price(manual, 2).total, 9800);
  assert.equal(price(manual, manual.quantity + 1).manualUnitPrice, 4900);
  const three = price(manual, 3, 10);
  assert.equal(three.subtotalBeforeDiscount, 14700); assert.equal(three.discountAmount, 1470); assert.equal(three.total, 13230);
  const two = price(manual, 2, 10); assert.equal(two.total, 8820);
  const global = saleItemPayload(two, 5); assert.equal(global.unitPrice, 4900); assert.equal(global.discount, 1470); assert.equal(global.total, 8330);
});
test("payload includes actual price and no new HTTP fields", () => {
  assert.deepEqual(saleItemPayload(price({ ...item, manualUnitPrice: 4900 }, 2), 0),
    { idProduct: 123, quantity: 2, unitPrice: 4900, discount: 0, total: 9800 });
});
test("refresh keeps intentional manual while reference and reset use latest price", () => {
  const refreshed = price({ ...item, manualUnitPrice: 4900, priceSale: 5200 });
  assert.equal(refreshed.unitPrice, 4900); assert.equal(refreshed.priceSale, 5200);
  assert.equal(price({ ...refreshed, manualUnitPrice: null }).unitPrice, 5200);
});
test("WHOLESALE uses automatic or manual prices while missing catalog wholesale stays blocked", () => {
  assert.equal(priceSaleCart([item], "WHOLESALE")[0].unitPrice, 4000);
  const [manual] = priceSaleCart([{ ...item, manualUnitPrice: 3900 }], "WHOLESALE");
  assert.equal(manual.unitPrice, 3900); assert.equal(manual.manualUnitPrice, 3900);
  assert.equal(price({ ...item, manualUnitPrice: 4900, priceWholesale: null }, 1, 0, "WHOLESALE").unitPrice, 0);
});
test("WHOLESALE manual survives quantity, repeated addition and both discounts", () => {
  const manual = price({ ...item, priceWholesale: 5000, manualUnitPrice: 4800 }, 1, 0, "WHOLESALE");
  const added = price(manual, manual.quantity + 1, 0, "WHOLESALE");
  assert.equal(added.subtotalBeforeDiscount, 9600); assert.equal(added.manualUnitPrice, 4800);
  const three = price(manual, 3, 10, "WHOLESALE");
  assert.equal(three.subtotalBeforeDiscount, 14400); assert.equal(three.discountAmount, 1440); assert.equal(three.total, 12960);
  const payload = saleItemPayload(three, 5); assert.equal(payload.unitPrice, 4800); assert.equal(payload.discount, 2160); assert.equal(payload.total, 12240);
  assert.equal(manual.priceWholesale, 5000); assert.equal(manual.priceSale, 5000);
});
test("WHOLESALE refresh preserves manual, reset uses current wholesale and payload stays unchanged", () => {
  const manual = price({ ...item, priceWholesale: 5200, manualUnitPrice: 4800 }, 2, 0, "WHOLESALE");
  assert.equal(manual.unitPrice, 4800);
  assert.equal(price({ ...manual, manualUnitPrice: null }, 2, 0, "WHOLESALE").unitPrice, 5200);
  assert.deepEqual(saleItemPayload(manual, 0), { idProduct: 123, quantity: 2, unitPrice: 4800, discount: 0, total: 9600 });
});
test("critical AMOUNT uses catalog 25000×2 even when actual manual sale charges 40000", () => {
  const row = { ...item, priceWholesale: 25000, manualUnitPrice: 20000, quantity: 2 };
  const business = { wholesaleEnabled: true, wholesaleQualificationType: "AMOUNT", wholesaleMinimumAmount: 50000 };
  const pricing = getWholesalePricing(business, { isActive: true, pricingTier: "RETAIL" }, [row]);
  assert.equal(pricing.wholesaleCandidateAmount, 50000); assert.equal(pricing.effectivePricingType, "WHOLESALE");
  assert.equal(priceSaleCart([row], "WHOLESALE")[0].total, 40000);
});
test("existing WHOLESALE customer can use 8500 below initial minimum", () => {
  const row = { ...item, priceWholesale: 10000, manualUnitPrice: 8500 };
  const business = { wholesaleEnabled: true, wholesaleQualificationType: "AMOUNT", wholesaleMinimumAmount: 50000 };
  assert.equal(getWholesalePricing(business, { isActive: true, pricingTier: "WHOLESALE" }, [row]).effectivePricingType, "WHOLESALE");
  assert.equal(priceSaleCart([row], "WHOLESALE")[0].unitPrice, 8500);
});
for (const policy of [{ wholesaleQualificationType: "AMOUNT", wholesaleMinimumAmount: 8000 },
 { wholesaleQualificationType: "QUANTITY", wholesaleMinimumQuantity: 2 }]) {
 test(`override does not change ${policy.wholesaleQualificationType} qualification`, () => {
  const business = { wholesaleEnabled: true, ...policy };
  const customer = { isActive: true, pricingTier: "RETAIL" };
  for (const manualUnitPrice of [null, 1, 100000]) {
   assert.equal(getWholesalePricing(business, customer, [{ ...item, manualUnitPrice, quantity: 2 }]).effectivePricingType, "WHOLESALE");
   assert.equal(getWholesalePricing(business, customer, [{ ...item, manualUnitPrice }]).effectivePricingType, "RETAIL");
  }
 });
}
for (const input of ["4900", "4900,50", "4900.50", " 4900,5 ", "0.01", "999999999999.99"]) {
 test(`accept decimal price ${input}`, () => {
  const parsed = parseManualUnitPrice(input); assert.equal(parsed.error, null); assert.equal(parsed.value, Number(input.trim().replace(",", ".")));
 });
}
for (const input of ["", " ", "0", "0.00", "-1", "NaN", "Infinity", "1e3", "1.001", "4.900,50", "4,900.50", "4900,", "9999999999999999.99"]) {
 test(`reject invalid price ${JSON.stringify(input)}`, () => {
  const parsed = parseManualUnitPrice(input); assert.equal(parsed.value, null); assert.ok(parsed.error);
 });
}
for (const unitPrice of [0, -1, NaN, Infinity, 1.001]) test(`form rejects price ${unitPrice}`, () => {
 assert.equal(saleDetailSchema.safeParse({ ...item, unitPrice, discount: 0 }).success, false);
});
for (const unitPrice of [0.01, 4900, 4900.5]) test(`form accepts price ${unitPrice}`, () => {
 assert.equal(saleDetailSchema.safeParse({ ...item, unitPrice, discount: 0 }).success, true);
});
test("both pricing contexts have editors, correct reference and reset", () => {
 const props = { item: { ...item, manualUnitPrice: 4900, unitPrice: 4900 }, pricingType: "RETAIL", onChange() {}, onReset() {}, onBlur() {} };
 const html = renderToStaticMarkup(createElement(CartUnitPrice, props));
 for (const text of ["Lista:", "Precio manual", "Restablecer", 'inputMode="decimal"'.toLowerCase()]) assert.ok(html.toLowerCase().includes(text.toLowerCase()),text);
 const wholesale = renderToStaticMarkup(createElement(CartUnitPrice, { ...props, pricingType: "WHOLESALE" }));
 assert.match(wholesale, /<input/); assert.match(wholesale, /Restablecer/); assert.match(wholesale, /Lista mayorista:/);
 assert.ok(wholesale.includes("4.000,00"));
});

test("WHOLESALE without a catalog price disables editor and labels missing reference", () => {
 const html = renderToStaticMarkup(createElement(CartUnitPrice, { item: { ...item, priceWholesale: null }, pricingType: "WHOLESALE", onChange() {}, onReset() {}, onBlur() {} }));
 assert.match(html, /disabled/); assert.match(html, /No disponible/);
});
