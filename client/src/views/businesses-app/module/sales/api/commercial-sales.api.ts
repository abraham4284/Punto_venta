import axios from "@/api/axios.config";
import type { ApiResponse } from "../types";
import type { AxiosResponse } from "axios";
import type { CommercialQuoteInput, CommercialQuote, CommercialCommit, CommercialCommitResult, CommercialHistoryLine, CommercialCostLine } from "../types/commercial";
export const quoteCommercialRequest = (input: CommercialQuoteInput, signal?: AbortSignal): Promise<AxiosResponse<ApiResponse<CommercialQuote>>> => axios.post("/sales/commercial-quote", input, { signal });
export const commitCommercialRequest = (input: CommercialCommit, key: string): Promise<AxiosResponse<ApiResponse<CommercialCommitResult>>> => axios.post("/sales/commercial", input, { headers: { "Idempotency-Key": key } });
export const commercialDetailsRequest = (id: number, signal?: AbortSignal): Promise<AxiosResponse<ApiResponse<CommercialHistoryLine[]>>> => axios.get(`/sales/${id}/commercial-details`, { signal });
export const commercialCostsRequest = (id: number, signal?: AbortSignal): Promise<AxiosResponse<ApiResponse<CommercialCostLine[]>>> => axios.get(`/sales/${id}/commercial-costs`, { signal });

export const posProductsRequest=(params:{idDeposit:number;page?:number;limit?:number;search?:string;ids?:string},signal?:AbortSignal)=>axios.get<import("../types").ApiResponse<import("../types/commercial").PosPage<import("../types/commercial").PosProduct>>>("/sales/pos/products",{params,signal});
export const posBundlesRequest=(params:{idDeposit:number;page?:number;limit?:number;search?:string;ids?:string},signal?:AbortSignal)=>axios.get<import("../types").ApiResponse<import("../types/commercial").PosPage<import("../types/commercial").PosBundle>>>("/sales/pos/bundles",{params,signal});

export const posBarcodeRequest=(params:{idDeposit:number;barcode:string},signal?:AbortSignal)=>axios.get<import("../types").ApiResponse<import("../types/commercial").PosBarcodeResult>>("/sales/pos/products/by-barcode",{params,signal});
