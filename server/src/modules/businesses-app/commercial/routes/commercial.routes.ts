import { Router } from "express";
import { requirePermission } from "@/middlewares/requirePermission.middleware.js";
import { posBarcodeController,componentProductsController,posCatalogController,commitController, definitionController, detailsController, quoteController } from "../controllers/commercial.controller.js";
const router = Router();
router.get("/bundles/component-products",requirePermission("bundles.view"),requirePermission("products.view"),componentProductsController);
router.get("/sales/pos/products/by-barcode",requirePermission("sales.create"),posBarcodeController);
router.get("/sales/pos/products",requirePermission("sales.create"),posCatalogController);
router.get("/sales/pos/bundles",requirePermission("sales.create"),requirePermission("bundles.view"),posCatalogController);
for (const [path, permission] of [["bundles", "bundles"], ["product-promotions", "product_promotions"]]) {
    router.get(`/${path}`, requirePermission(`${permission}.view`), definitionController);
    router.get(`/${path}/:id/preview`, requirePermission(`${permission}.view`), requirePermission("commercial.costs.view"), definitionController);
    router.get(`/${path}/:id`, requirePermission(`${permission}.view`), definitionController);
    router.post(`/${path}`, requirePermission(`${permission}.manage`), definitionController);
    router.put(`/${path}/:id`, requirePermission(`${permission}.manage`), definitionController);
    router.delete(`/${path}/:id`, requirePermission(`${permission}.manage`), definitionController);
}
router.post("/sales/commercial-quote", requirePermission("sales.create"), quoteController);
router.post("/sales/commercial", requirePermission("sales.create"), commitController);
router.get("/sales/:id/commercial-details", requirePermission("sales.view"), detailsController);
router.get("/sales/:id/commercial-costs", requirePermission("sales.view"), requirePermission("commercial.costs.view"), detailsController);
export default router;
