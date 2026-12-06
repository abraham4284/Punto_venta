import type { CreateSalePayload, SaleWithDetailsResponse } from "./index";
import type { BundleDefinition, ProductPromotion } from "../../commercial/types";
export type CommercialIntent = {
    kind: "PRODUCT" | "BUNDLE";
    id: number;
    quantity: number;
    mode: "AUTO" | "MANUAL";
    manualUnitPrice?: number;
    discount: number;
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
    idDeposit: number;
    idCustomer: number | null;
    pricingType: "RETAIL" | "WHOLESALE";
    items: CommercialIntent[];
    deliveryFee: number;
};
export type CommercialQuote = {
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
export type CommercialCommit = CommercialQuoteInput & Pick<CreateSalePayload, "idCashSession" | "payments" | "delivery" | "observation"> & {
    expectedSignature: string;
    expectedTotal: number;
    acceptBelowCost: boolean;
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
