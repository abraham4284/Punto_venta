import axios from "@/api/axios.config";
import type { CommercialDefinition,CommercialEnvelope,CommercialKind,CommercialPreview,DefinitionInput,PageData,PricingTier } from "../types";
export const listDefinitionsRequest = (kind:CommercialKind,query:{page:number;search:string},signal?:AbortSignal) => axios.get<CommercialEnvelope<PageData<CommercialDefinition>>>(`/${kind}`,{params:{page:query.page,search:query.search,limit:20},signal});
export const getDefinitionRequest = (kind:CommercialKind,id:number,signal?:AbortSignal) => axios.get<CommercialEnvelope<CommercialDefinition>>(`/${kind}/${id}`,{signal});
export const saveDefinitionRequest = (kind:CommercialKind,id:number|null,input:DefinitionInput) => id==null?axios.post<CommercialEnvelope<CommercialDefinition>>(`/${kind}`,input):axios.put<CommercialEnvelope<CommercialDefinition>>(`/${kind}/${id}`,input);
export const archiveDefinitionRequest = (kind:CommercialKind,id:number) => axios.delete<CommercialEnvelope<CommercialDefinition>>(`/${kind}/${id}`);
export const previewDefinitionRequest = (kind:CommercialKind,id:number,idDeposit:number,pricingType:PricingTier,signal?:AbortSignal) => axios.get<CommercialEnvelope<CommercialPreview>>(`/${kind}/${id}/preview`,{params:{idDeposit,pricingType},signal});

export const componentProductsRequest=(params:{idDeposit:number;search?:string;ids?:string;page?:number;limit?:number},signal?:AbortSignal)=>axios.get<CommercialEnvelope<PageData<import("../types").ProductOption>&{wholesaleEnabled?:boolean}>>('/bundles/component-products',{params,signal});
