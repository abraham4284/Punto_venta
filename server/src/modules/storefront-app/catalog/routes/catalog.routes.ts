import { publicBundlesController } from "@/modules/businesses-app/commercial/controllers/commercial.controller.js";
import { Router } from "express";
import {
  getPublicCatalogCategoriesController,
  getPublicCatalogController,
  getPublicCatalogProductBySlugController,
  getPublicCatalogProductsController,
} from "../controllers/catalog.controller.js";

const router = Router();
router.use("/catalog", function noStalePrices(_req,res,next){res.setHeader("Cache-Control","no-store");next();});
router.get("/catalog/bundles",publicBundlesController);
router.get("/catalog/bundles/:slug",publicBundlesController);

router.get("/catalog", getPublicCatalogController);
router.get("/catalog/categories", getPublicCatalogCategoriesController);
router.get("/catalog/products", getPublicCatalogProductsController);
router.get("/catalog/products/:slug", getPublicCatalogProductBySlugController);

export default router;
