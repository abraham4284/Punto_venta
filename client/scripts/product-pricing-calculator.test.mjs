import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = fileURLToPath(new URL("../src/", import.meta.url));
const products = resolve(root, "views/businesses-app/module/products");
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

const pricing = await import(compile(resolve(products, "helpers/product-pricing.helper.ts")));
const validation = await import(compile(resolve(products, "validations/products.validations.ts")));
const { ProductPriceCalculator } = await import(compile(resolve(products, "components/pricing/ProductPriceCalculator.tsx")));
const { default: Decimal } = await import("decimal.js");
const form = { idProductCategory: "1", idDeposit: "2", barcode: "", name: "Producto", description: "", imageUrl: "",
  priceCost: "126600,50", priceSale: "202560.80", priceWholesale: "164580,65", unitType: "UNIT", saleMode: "stock", availabilityNote: "", stock: "0", stockMin: "0" };

for (const [input, normalized] of [["100", "100"], ["100,5", "100.5"], ["100,50", "100.50"], ["100.5", "100.5"], ["100.50", "100.50"], [" 100,50 ", "100.50"]]) {
  test(`normalizes ${JSON.stringify(input)} without numeric coercion`, () => {
    assert.equal(pricing.normalizeDecimalInput(input), normalized);
    assert.equal(pricing.parseMoneyDecimal(input).eq(normalized), true);
  });
}
for (const input of ["100,500", "100.500", "1,2,3", "1.2.3", "1,2.3", "1.2,3", "100abc", "-100", "+100", "NaN", "Infinity", "1e2", "126.600,50", "126,600.50", "1.000", "1,000", "", "10000000000000000"]) {
  test(`rejects invalid/ambiguous money ${JSON.stringify(input)}`, () => assert.equal(pricing.parseMoneyDecimal(input), null));
}
for (const input of ["100,", "100."]) test(`unfinished ${input} stays unchanged on blur and must be completed`, () => {
  assert.equal(pricing.normalizeMoneyOnBlur(input), input);
  assert.equal(pricing.parseMoneyDecimal(input), null);
});
for (const [cost, markup, expected] of [["10000", "60", "16000.00"], ["10000", "30", "13000.00"], ["126600,50", "30", "164580.65"],
  ["126600.50", "30", "164580.65"], ["100,50", "32,5", "133.16"], ["100.50", "32.5", "133.16"], ["0.10", "20", "0.12"], ["100", "0", "100.00"], ["0.05", "10", "0.06"], ["100", "10000", "10100.00"]]) {
  test(`Decimal markup ${cost} + ${markup}% produces ${expected}`, () => assert.equal(pricing.toMoneyString(pricing.calculateMarkupPrice(cost, markup)), expected));
}
for (const input of ["", "-1", "+1", "10000.01", "1.001", "abc", "1,2,3", "Infinity"]) test(`rejects invalid markup ${JSON.stringify(input)}`, () => assert.equal(pricing.calculateMarkupPrice("100", input), null));
for (const input of ["", "0", "-1", "10,500", "abc"]) test(`invalid calculator cost ${JSON.stringify(input)} produces no suggestion`, () => assert.equal(pricing.calculateMarkupPrice(input, "30"), null));
test("rejects calculated results outside DECIMAL(18,2)", () => assert.equal(pricing.calculateMarkupPrice("9999999999999999.99", "1"), null));
test("calculator has local Decimal precision and preserves the global configuration", () => {
  const previous = Decimal.precision;
  try { Decimal.set({ precision: 4 }); assert.equal(pricing.toMoneyString(pricing.calculateMarkupPrice("126600.50", "30")), "164580.65"); }
  finally { Decimal.set({ precision: previous }); }
});
test("blur normalizes valid amounts but never rounds a manually entered third decimal", () => {
  assert.equal(pricing.normalizeMoneyOnBlur("126600,5"), "126600.50");
  assert.equal(pricing.normalizeMoneyOnBlur("126600.500"), "126600.500");
});
test("both full-form schemas accept comma/point without introducing markup fields", () => {
  assert.equal(validation.productCreateFormSchema.safeParse(form).success, true);
  assert.equal(validation.productUpdateFormSchema.safeParse(form).success, true);
  for (const field of ["priceCost", "priceSale", "priceWholesale"]) assert.equal(validation.productCreateFormSchema.safeParse({ ...form, [field]: "1,000" }).success, false);
});
test("full form keeps positive cost/sale while quick adjustment still accepts zero", () => {
  assert.equal(validation.productCreateFormSchema.safeParse({ ...form, priceCost: "0" }).success, false);
  assert.equal(validation.productCreateFormSchema.safeParse({ ...form, priceSale: "0" }).success, false);
  assert.equal(pricing.parseProductPricePayload({ priceCost: "0", priceSale: "0", priceWholesale: "0" }, true).payload.priceCost, 0);
  assert.equal(pricing.parseProductPricePayload({ priceCost: "0", priceSale: "1", priceWholesale: "" }).payload, null);
});
test("request boundary sends numbers/null, never percentages or formatted strings", () => {
  const result = pricing.parseProductPricePayload({ ...form, retailMarkup: "60", wholesaleMarkup: "30" });
  assert.deepEqual(result.payload, { priceCost: 126600.5, priceSale: 202560.8, priceWholesale: 164580.65 });
  assert.deepEqual(result.errors, {});
  assert.equal(pricing.parseProductPricePayload({ ...form, priceWholesale: " " }).payload.priceWholesale, null);
  assert.equal(pricing.parseProductPricePayload({ ...form, priceWholesale: "0" }).payload.priceWholesale, 0);
});
test("payload rejects malformed input and values JSON numbers cannot preserve", () => {
  assert.equal(pricing.parseProductPricePayload({ ...form, priceSale: "1.000" }).payload, null);
  const large = pricing.parseProductPricePayload({ ...form, priceSale: "9999999999999999.99" });
  assert.equal(large.payload, null); assert.match(large.errors.priceSale, /precisión/);
});
test("calculator starts optional and disabled, renders accessible markup labels", () => {
  const html = renderToStaticMarkup(createElement(ProductPriceCalculator, { priceCost: "10000", onApply: () => assert.fail("render must not apply") }));
  for (const copy of ["Calcular precios desde el costo", "Recargo minorista sobre costo (%)", "Recargo mayorista sobre costo (%)", "Precio de venta sugerido", "Precio mayorista sugerido", "Aplicar precios"]) assert.ok(html.includes(copy), copy);
  assert.match(html, /type="button"[^>]*disabled/);
  assert.match(html, /inputmode="decimal"/i);
});

