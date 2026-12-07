import type { CreateSaleDetailPayload } from "../../sales/types/index.js";
export type Tier = "RETAIL" | "WHOLESALE";
export interface Product {
    idProduct: number;
    name: string;
    barcode?: string | null;
    slug: string;
    imageUrl: string | null;
    retail: number;
    wholesale: number | null;
    cost: number;
    unitType: string;
    saleMode: string;
    active: boolean;
    categoryActive: boolean;
}
export interface Window {
    startsAt: string | null;
    endsAt: string | null;
    enabled: boolean;
    published: boolean;
    showCountdown: boolean;
}
export interface Promotion extends Window {
    idPromotion: number;
    idProduct: number;
    tier: Tier;
    mode: "FIXED_PRICE" | "PERCENTAGE";
    value: number;
    revision: number;
}
export interface Bundle extends Window {
    idBundle: number;
    name: string;
    slug: string;
    description: string | null;
    imageUrl: string | null;
    mode: "AUTO_RETAIL" | "AUTO_WHOLESALE" | "FIXED_PRICE" | "CUSTOM_PRICES";
    idReferenceDeposit?: number | null;
    retailPriceOverride?: number | null;
    wholesalePriceOverride?: number | null;
    fixedPrice: number | null;
    revision: number;
    components: {
        idProduct: number;
        quantity: number;
    }[];
}
export interface Intent {
    kind: "PRODUCT" | "BUNDLE";
    id: number;
    quantity: number;
    mode: "AUTO" | "MANUAL";
    manualUnitPrice?: number;
    discount: number;
}
export interface Snapshot {
    origin: "BASE" | "MANUAL" | "PROMOTION" | "BUNDLE";
    baseUnitPrice: number;
    promotion: Promotion | null;
    bundle: (Bundle & {
        groupKey: string;
        quantity: number;
        unitPrice: number;
        total: number;
    }) | null;
}
export interface PhysicalLine extends CreateSaleDetailPayload {
    commercialSnapshot: Snapshot;
}
export interface Resolution {
    lines: PhysicalLine[];
    subtotal: number;
    discountTotal: number;
    total: number;
    warnings: string[];
    breakdown?: {intentIndex:number;kind:"PRODUCT"|"BUNDLE";id:number;quantity:number;unitPrice:number;baseUnitPrice:number;origin:string;promotionSavings:number;lineDiscountAmount:number;globalDiscountAmount:number;total:number}[];
    demand: {
        idProduct: number;
        quantity: number;
    }[];
}
export class CommercialError extends Error {
    constructor(public readonly code: string, public readonly statusCode = 400) { super(code); }
}
