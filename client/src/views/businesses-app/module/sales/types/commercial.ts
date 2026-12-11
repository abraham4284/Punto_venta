import type { CreateSalePayload, SaleWithDetailsResponse } from "./index";
import type { BundleDefinition, ProductPromotion } from "../../commercial/types";
export type CommercialIntent = {
    kind: "PRODUCT" | "BUNDLE";
    id: number;
    quantity: number;
    mode: "AUTO" | "MANUAL";
    manualUnitPrice?: number;
    discount?: number;
    lineDiscountPercent?: number;
};
export type BundleCartLine = {
    key: string;
    definition: BundleDefinition;
    quantity: number;
};
export type CommercialSnapshot = {
    origin: "BASE" | "MANUAL" | "PROMOTION" | "BUNDLE";
    baseUnitPrice: number;
    promotion: ProductPromotion | null;
    bundle: (BundleDefinition & {
        groupKey: string;
        quantity: number;
        unitPrice: number;
        total: number;
    }) | null;
};
export type CommercialPhysicalLine = {
    idProduct: number;
    quantity: number;
    unitPrice: number;
    discount: number;
    total: number;
    commercialSnapshot: CommercialSnapshot;
};
export type CommercialQuoteInput = {
    pricingVersion?: 2;
    globalDiscountPercent?: number;
    idDeposit: number;
    idCustomer: number | null;
    pricingType: "RETAIL" | "WHOLESALE";
    items: CommercialIntent[];
    deliveryFee: number;
};
export type CommercialQuote = {
    pricingVersion?: 2;
    productLabels?: {idProduct:number;name:string;imageUrl:string|null}[];
    pricingType?: "RETAIL"|"WHOLESALE";
    breakdown?: PosBreakdown[];
    definitions?: PosDefinitionIdentity[];
    asOf: string;
    signature: string;
    canCommit: boolean;
    lines: CommercialPhysicalLine[];
    demand: {
        idProduct: number;
        quantity: number;
    }[];
    availability: {
        idProduct: number;
        quantity: number;
        availableQuantity: number;
    }[];
    subtotal: number;
    discountTotal: number;
    total: number;
    warnings: string[];
};
export type CommercialCommit = (
    (CommercialQuoteInput & {expectedSignature:string;expectedEconomy?:never}) |
    (Omit<CommercialQuoteInput,"pricingVersion"> & {pricingVersion:3;expectedSignature?:never;expectedEconomy:ReturnType<typeof import("../helpers/direct-expectation").directExpectation>})
) & Pick<CreateSalePayload,"idCashSession"|"payments"|"delivery"|"observation"> & {
    expectedTotal:number;
    acceptBelowCost:boolean;
};
export type CommercialCommitResult = {
    sale: SaleWithDetailsResponse;
    commercial: {
        lines: CommercialHistoryLine[];
    };
    idempotentReplay: boolean;
};
export type CommercialHistoryLine = {
    idSaleDetail: number;
    idProduct: number;
    quantity: number;
    unitPrice: number;
    total: number;
    origin: CommercialSnapshot["origin"] | "LEGACY";
    baseUnitPrice: number | null;
    promotion: ProductPromotion | null;
    bundle: CommercialSnapshot["bundle"];
    groupKey: string | null;
};
export type CommercialCostLine = CommercialHistoryLine & {
    unitCost: number | null;
    costTotal: number | null;
};

export type PosBreakdown={intentIndex:number;kind:"PRODUCT"|"BUNDLE";id:number;quantity:number;unitPrice:number;baseUnitPrice:number;origin:string;promotionSavings:number;lineDiscountAmount:number;globalDiscountAmount:number;total:number};
export type PosDefinitionIdentity={kind:"PRODUCT"|"BUNDLE";id:number;revision:number|null;components?:{idProduct:number;quantity:number}[]};
export type PosPrice={basePrice:number|null;effectivePrice:number|null;offer:import("../../commercial/types").OfferPreview & Pick<ProductPromotion,"revision"|"mode"|"value">|null;reason:string|null};
export type PosProduct=import("./index").SaleSelectableProduct & {idDeposit:number;saleMode:string;prices:{retail:PosPrice;wholesale:PosPrice};asOf:string;nextPriceChangeAt:string|null};
export type PosBundle=Omit<BundleDefinition,"components"> & {prices:{retail:{eligible:boolean;effectivePrice:number|null;reason:string|null};wholesale:{eligible:boolean;effectivePrice:number|null;reason:string|null}};components:(BundleDefinition["components"][number]&{product:PosProduct|null})[];capacity:number;asOf:string;nextPriceChangeAt:string|null};
export type PosPage<T>={items:T[];pagination:{page:number;limit:number;totalRecords:number;totalPages:number};hasActiveBundles?:boolean;asOf:string;nextPriceChangeAt:string|null};

export type PosBarcodeResult={asOf:string;nextPriceChangeAt:string|null}&({found:true;product:PosProduct}|{found:false;product:null});
