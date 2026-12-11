import {componentProducts} from "../services/component-products.service.js";
import {userHasPermissionService} from "../../permissions/services/permissions.service.js";
import {timingController} from "@/helpers/commercial-timing.helper.js";
import {posCatalog,posReadSchema,posByBarcode,barcodeReadSchema} from "../services/pos-catalog.service.js";
import type { Request, Response } from "express";
import { z } from "zod";
import { getIdempotencyKeyFromRequest, isIdempotencyError } from "@/helpers/idempotency.helper.js";
import { WholesalePricingError } from "../../sales/helpers/wholesale-pricing.helper.js";
import { CommercialError } from "../types/index.js";
import { bundleSchema, commitSchema, idSchema, listSchema, previewSchema, promotionSchema, quoteSchema } from "../validations/commercial.validations.js";
import { archiveDefinition, getDefinition, listDefinitions, previewDefinition, saveDefinition } from "../services/definitions.service.js";
import type { Kind } from "../services/definitions.service.js";
import { commercialDetails, commercialQuote, commitCommercial } from "../services/commercial-sales.service.js";
import { publicBundles } from "../services/public-commercial.service.js";
function errorResponse(error: unknown, res: Response) {
    if (error instanceof z.ZodError)
        return res.status(400).json({ status: false, code: "VALIDATION_ERROR", errors: error.issues.map(function issue(i) { return { field: i.path.join("."), message: i.message }; }) });
    if (error instanceof CommercialError)
        return res.status(error.statusCode).json({ status: false, code: error.code, message: error.message });
    if (error instanceof WholesalePricingError)
        return res.status(400).json({ status: false, code: error.code, message: error.message });
    const e = error as {
        code?: string;
        message?: string;
        sqlMessage?: string;
        errno?: number;
    };
    if (e.code === "ER_LOCK_DEADLOCK" || e.code === "ER_LOCK_WAIT_TIMEOUT")
        return res.status(409).json({ status: false, code: "COMMERCIAL_RETRY_REQUIRED" });
    if (e.code === "ER_DUP_ENTRY")
        return res.status(409).json({ status: false, code: "COMMERCIAL_UNIQUE_CONFLICT" });
    if (isIdempotencyError(e.message ?? ""))
        return res.status(400).json({ status: false, code: e.message });
    // Known procedure guards, never arbitrary SQL messages.
    if (["El producto indicado no existe o esta inactivo", "IDEMPOTENCY_KEY_CONFLICT", "CASH_SESSION_CLOSED", "OPEN_CASH_SESSION_REQUIRED", "Stock insuficiente para procesar la venta", "PAYMENT_METHOD_INACTIVE", "PAYMENT_METHOD_NOT_FOUND", "PAYMENT_AMOUNT_EXCEEDS_SALE_TOTAL"].includes(e.sqlMessage ?? ""))
        return res.status(409).json({ status: false, code: "COMMERCIAL_REQUOTE_REQUIRED" });
    return res.status(500).json({ status: false, code: "INTERNAL_ERROR", message: "Error interno" });
}
export async function definitionController(req: Request, res: Response) {
    try {
        const kind: Kind = req.path.startsWith("/bundles") ? "bundles" : "promotions", id = req.params.id == null ? null : idSchema.parse(Number(req.params.id)), business = req.user!.idBusiness, actor = req.user!.idUser;
        let data: unknown;
        if (req.method === "GET" && id == null)
            data = await listDefinitions(business, kind, listSchema.parse(req.query));
        else if (req.method === "GET" && req.path.endsWith("/preview")) {
            const q = previewSchema.parse(req.query);
            data = await previewDefinition(business, kind, id!, q.idDeposit, q.pricingType);
        }
        else if (req.method === "GET")
            data = await getDefinition(business, kind, id!);
        else if (req.method === "DELETE")
            data = await archiveDefinition(business, actor, kind, id!);
        else
            data = await saveDefinition(business, actor, kind, id, kind === "bundles" ? bundleSchema.parse(req.body) : promotionSchema.parse(req.body));
        return res.status(req.method === "POST" ? 201 : 200).json({ status: true, message: "Operacion comercial completada", data });
    }
    catch (error) {
        return errorResponse(error, res);
    }
}
export async function quoteController(req: Request, res: Response) {
    timingController();
    try {
        return res.status(200).json({ status: true, data: await commercialQuote(req.user!.idBusiness, req.user!.idUser, quoteSchema.parse(req.body),(queries,duration)=>res.setHeader("Server-Timing",`quote;dur=${duration.toFixed(2)};desc="${queries} data queries"`)) });
    }
    catch (error) {
        return errorResponse(error, res);
    }
}
export async function commitController(req: Request, res: Response) {
    timingController();
    try {
        const data = await commitCommercial(req.user!.idBusiness, req.user!.idUser, getIdempotencyKeyFromRequest(req), commitSchema.parse(req.body));
        return res.status(data.idempotentReplay ? 200 : 201).json({ status: true, data });
    }
    catch (error) {
        return errorResponse(error, res);
    }
}
export async function detailsController(req: Request, res: Response) {
    try {
        return res.status(200).json({ status: true, data: await commercialDetails(req.user!.idBusiness, idSchema.parse(Number(req.params.id)), req.path.endsWith("commercial-costs")) });
    }
    catch (error) {
        return errorResponse(error, res);
    }
}
export async function publicBundlesController(req: Request, res: Response) {
    res.setHeader("Cache-Control", "no-store");
    try {
        const filter = listSchema.extend({contractVersion:z.coerce.number().pipe(z.union([z.literal(1),z.literal(2)])).default(1)}).parse(req.query);
        const slug = req.params.slug == null ? undefined : z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(160).parse(req.params.slug);
        const result = await publicBundles(filter, slug);
        return res.status(200).json({ status: true, data: slug ? { ...result.items[0], asOf: result.asOf, nextPriceChangeAt: result.nextPriceChangeAt, wholesaleIsEstimate: true } : result });
    }
    catch (error) {
        return errorResponse(error, res);
    }
}

export async function posCatalogController(req:Request,res:Response){try{const result=await posCatalog(req.user!.idBusiness,req.path.endsWith('/bundles')?'bundles':'products',posReadSchema.parse(req.query));res.setHeader('Cache-Control','no-store');res.setHeader('Server-Timing',`pos;dur=${result.metrics.durationMs.toFixed(2)};desc="${result.metrics.queries} queries"`);return res.json({status:true,data:result.data});}catch(error){return errorResponse(error,res);}}

export async function componentProductsController(req:Request,res:Response){
 timingController();
 try{const f=posReadSchema.parse(req.query),canCost=req.user!.role==='OWNER'||await userHasPermissionService(req.user!.idBusiness,req.user!.idUser,'commercial.costs.view');res.setHeader('Cache-Control','no-store');return res.json({status:true,data:await componentProducts(req.user!.idBusiness,f,canCost)});}catch(error){return errorResponse(error,res);}
}

export async function posBarcodeController(req:Request,res:Response){try{const result=await posByBarcode(req.user!.idBusiness,barcodeReadSchema.parse(req.query));res.setHeader("Cache-Control","no-store");res.setHeader("Server-Timing",`pos;dur=${result.metrics.durationMs.toFixed(2)};desc="${result.metrics.queries} queries"`);return res.json({status:true,data:result.data});}catch(error){return errorResponse(error,res);}}
