import { z } from "zod";
import { scheduledInstant } from "@/helpers/business-time.helper.js";
import { createSaleSchema } from "../../sales/validations/sales.validations.js";
export const idSchema = z.number().int().positive().max(2147483647);
const cash = z.number().finite().min(0).max(9000000000000).multipleOf(0.01);
const instant = z.string().regex(/(Z|[+-]\d{2}:\d{2})$/).transform(function parse(value, ctx) {
    try {
        const d = scheduledInstant(value);
        d.setUTCMilliseconds(0);
        return d.toISOString();
    }
    catch {
        ctx.addIssue({ code: "custom", message: "UTC_ISO_REQUIRED" });
        return z.NEVER;
    }
}).nullable().default(null);
const window = { enabled: z.boolean().default(false), published: z.boolean().default(false), startsAt: instant, endsAt: instant, showCountdown: z.boolean().default(false), confirmBelowCost: z.boolean().default(false) };
function validateWindow(data: {
    startsAt: string | null;
    endsAt: string | null;
    showCountdown: boolean;
}, ctx: z.RefinementCtx) {
    if (data.startsAt && data.endsAt && data.endsAt <= data.startsAt)
        ctx.addIssue({ code: "custom", path: ["endsAt"], message: "INVALID_WINDOW" });
    if (data.showCountdown && !data.endsAt)
        ctx.addIssue({ code: "custom", path: ["showCountdown"], message: "COUNTDOWN_REQUIRES_END" });
}
export const promotionSchema = z.object({ ...window, idProduct: idSchema, tier: z.enum(["RETAIL", "WHOLESALE"]), mode: z.enum(["FIXED_PRICE", "PERCENTAGE"]), value: cash.positive() }).strict().superRefine(function validate(data, ctx) {
    validateWindow(data, ctx);
    if (data.mode === "PERCENTAGE" && data.value >= 100)
        ctx.addIssue({ code: "custom", path: ["value"], message: "INVALID_PERCENTAGE" });
});
export const bundleSchema = z.object({ ...window, name: z.string().trim().min(2).max(160), slug: z.string().min(1).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), description: z.string().trim().max(2000).nullable().default(null), imageUrl: z.url().max(2048).refine(function protocol(v) { return /^https?:\/\//.test(v); }).nullable().default(null), mode: z.enum(["AUTO_RETAIL", "AUTO_WHOLESALE", "FIXED_PRICE", "CUSTOM_PRICES"]), fixedPrice: cash.positive().nullable().default(null), idReferenceDeposit:idSchema.nullable().optional(), retailPriceOverride:cash.positive().nullable().optional(), wholesalePriceOverride:cash.positive().nullable().optional(), components: z.array(z.object({ idProduct: idSchema, quantity: z.number().int().positive().max(1000000) }).strict()).min(1).max(30) }).strict().superRefine(function validate(data, ctx) {
    validateWindow(data, ctx);
    if ((data.mode === "FIXED_PRICE") !== (data.fixedPrice != null))
        ctx.addIssue({ code: "custom", path: ["fixedPrice"], message: "INVALID_BUNDLE_PRICE" });
    if(data.mode!=="CUSTOM_PRICES"&&(data.retailPriceOverride!=null||data.wholesalePriceOverride!=null))ctx.addIssue({code:"custom",message:"OVERRIDE_REQUIRES_CUSTOM_PRICES"});
    if (new Set(data.components.map(function id(c) { return c.idProduct; })).size !== data.components.length)
        ctx.addIssue({ code: "custom", path: ["components"], message: "DUPLICATE_COMPONENT" });
});
export const listSchema = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), search: z.string().trim().max(150).default("") }).strict();
export const previewSchema = z.object({ idDeposit: z.coerce.number().int().positive(), pricingType: z.enum(["RETAIL", "WHOLESALE"]).default("RETAIL") }).strict();
export const intentSchema = z.object({ kind: z.enum(["PRODUCT", "BUNDLE"]), id: idSchema, quantity: z.number().positive().max(1000000).multipleOf(0.01), mode: z.enum(["AUTO", "MANUAL"]).default("AUTO"), manualUnitPrice: cash.positive().optional(), discount: cash.default(0) }).strict().superRefine(function validate(data, ctx) {
    if ((data.mode === "MANUAL") !== (data.manualUnitPrice != null) || data.kind === "BUNDLE" && (data.mode !== "AUTO" || data.discount > 0 || !Number.isInteger(data.quantity)))
        ctx.addIssue({ code: "custom", message: "INVALID_PRICE_INTENT" });
});
const quoteShape = { idDeposit: idSchema, idCustomer: idSchema.nullable().default(null), pricingType: z.enum(["RETAIL", "WHOLESALE"]).default("RETAIL"), items: z.array(intentSchema).min(1).max(100), deliveryFee: cash.default(0) };
const percentage=z.number().finite().min(0).max(100).multipleOf(0.01);
export const intentV2Schema=z.object({kind:z.enum(["PRODUCT","BUNDLE"]),id:idSchema,quantity:z.number().positive().max(1000000).multipleOf(0.01),mode:z.enum(["AUTO","MANUAL"]).default("AUTO"),manualUnitPrice:cash.positive().optional(),lineDiscountPercent:percentage.default(0)}).strict().superRefine((data,ctx)=>{if((data.mode==="MANUAL")!==(data.manualUnitPrice!=null)||data.kind==="BUNDLE"&&(data.mode!=="AUTO"||data.lineDiscountPercent!==0||!Number.isInteger(data.quantity)))ctx.addIssue({code:"custom",message:"INVALID_PRICE_INTENT"});});
const v2Shape={...quoteShape,pricingVersion:z.literal(2),globalDiscountPercent:percentage.default(0),items:z.array(intentV2Schema).min(1).max(100).superRefine((items,ctx)=>{const seen=new Set<string>();items.forEach((i,index)=>{const key=`${i.kind}:${i.id}`;if(seen.has(key))ctx.addIssue({code:"custom",path:[index],message:"DUPLICATE_INTENT"});seen.add(key);});})};
export const quoteV1Schema=z.object(quoteShape).strict();
export const quoteV2Schema=z.object(v2Shape).strict();
export const quoteSchema=z.union([quoteV2Schema,quoteV1Schema]);
const commitExtra={ idCashSession: createSaleSchema.shape.idCashSession, expectedSignature: z.string().regex(/^[a-f0-9]{64}$/), expectedTotal: cash, acceptBelowCost: z.boolean().default(false), payments: createSaleSchema.shape.payments, delivery: createSaleSchema.shape.delivery, observation: createSaleSchema.shape.observation };
export const commitV1Schema=z.object({...quoteShape,...commitExtra}).strict();
export const commitV2Schema=z.object({...v2Shape,...commitExtra}).strict();
// Direct commit expectation is data from the operator, never a server signature.
const quantity=z.number().finite().nonnegative().max(1000000000000).multipleOf(0.01);
const component=z.object({idProduct:idSchema,quantity:z.number().int().positive().max(1000000)}).strict();
const rule=z.object({idPromotion:idSchema,revision:idSchema,tier:z.enum(["RETAIL","WHOLESALE"]),mode:z.enum(["FIXED_PRICE","PERCENTAGE"]),value:cash}).strict();
const group=z.object({idBundle:idSchema,revision:idSchema,mode:z.enum(["AUTO_RETAIL","AUTO_WHOLESALE","FIXED_PRICE","CUSTOM_PRICES"]),fixedPrice:cash.nullable(),groupKey:z.string().max(40),quantity,unitPrice:cash,total:cash,components:z.array(component).min(1).max(30),retailPriceOverride:cash.positive().nullable().optional(),wholesalePriceOverride:cash.positive().nullable().optional()}).strict();
const breakdown=z.object({intentIndex:z.number().int().min(0).max(99),kind:z.enum(["PRODUCT","BUNDLE"]),id:idSchema,quantity,unitPrice:cash,baseUnitPrice:cash,origin:z.enum(["BASE","MANUAL","PROMOTION","BUNDLE"]),promotionSavings:cash,lineDiscountAmount:cash,globalDiscountAmount:cash,total:cash}).strict();
export const expectationSchema=z.object({version:z.literal(1),pricingType:z.enum(["RETAIL","WHOLESALE"]),breakdown:z.array(breakdown).min(1).max(100),lines:z.array(z.object({idProduct:idSchema,quantity,unitPrice:cash,discount:cash,total:cash,origin:z.enum(["BASE","MANUAL","PROMOTION","BUNDLE"]),baseUnitPrice:cash,promotion:rule.nullable(),bundle:group.nullable()}).strict()).min(1).max(100),availability:z.array(z.object({idProduct:idSchema,quantity,availableQuantity:z.number().finite().max(1000000000000).min(-1000000000000)}).strict()).min(1).max(100),subtotal:cash,discountTotal:cash,deliveryFee:cash,total:cash,canCommit:z.boolean()}).strict();
const directExtra={idCashSession:commitExtra.idCashSession,expectedTotal:commitExtra.expectedTotal,acceptBelowCost:commitExtra.acceptBelowCost,payments:commitExtra.payments,delivery:commitExtra.delivery,observation:commitExtra.observation};
export const commitV3Schema=z.object({...v2Shape,...directExtra,pricingVersion:z.literal(3),expectedEconomy:expectationSchema}).strict();
export const commitSchema=z.union([commitV3Schema,commitV2Schema,commitV1Schema]);
export type QuoteInput = z.infer<typeof quoteSchema>;
export type CommitInput = z.infer<typeof commitSchema>;
export type PromotionInput = z.infer<typeof promotionSchema>;
export type BundleInput = z.infer<typeof bundleSchema>;
