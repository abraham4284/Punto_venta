import { useEffect,useRef,useState } from "react";
import { getProductByIdRequest,getProductsRequest } from "../../products/api/products.api";
import type { ProductResponse } from "../../products/types/products.types";
import type { ProductOption } from "../types";
import { commercialFailure } from "../helpers/commercial.helpers";
export const productOption = (p:ProductResponse,canCost:boolean):ProductOption => ({idProduct:p.idProduct,name:p.name,barcode:p.barcode,slug:p.slug,imageUrl:p.imageUrl,retail:p.priceSale,wholesale:p.priceWholesale??null,cost:canCost&&Number.isFinite(p.priceCost)?p.priceCost:null,unitType:p.unitType,saleMode:p.saleMode,isActive:p.isActive,depositId:p.idDeposit??null,stock:Number.isFinite(p.stock)?p.stock:null});
export const useCommercialProducts = (canView:boolean,canCost:boolean,ids:number[]) => {
 const [search,setSearch]=useState(""),[results,setResults]=useState<ProductOption[]>([]),[cache,setCache]=useState(new Map<number,ProductOption>()),[unavailable,setUnavailable]=useState<Record<number,string>>({}),[missing,setMissing]=useState<Record<number,boolean>>({}),[loading,setLoading]=useState(false),[error,setError]=useState("");
 const cacheRef=useRef(cache);cacheRef.current=cache;const idsKey=[...new Set(ids)].sort((a,b)=>a-b).join(",");
 useEffect(()=>{if(!canView)return;let live=true;const timer=setTimeout(()=>{setLoading(true);setError("");void getProductsRequest({page:1,limit:20,search:search.trim()||null}).then(({data})=>{if(!live)return;const options=data.data.items.map(p=>productOption(p,canCost));setResults(options);setCache(prev=>new Map([...prev,...options.map(p=>[p.idProduct,p] as const)]));}).catch(e=>{if(live)setError(commercialFailure(e).message);}).finally(()=>{if(live)setLoading(false);});},250);return()=>{live=false;clearTimeout(timer);};},[search,canView,canCost]);
 useEffect(()=>{if(!canView||!idsKey)return;let live=true,next=0;const pending=idsKey.split(",").map(Number).filter(id=>!cacheRef.current.has(id));
 const worker=async()=>{while(live&&next<pending.length){const id=pending[next++];try{const response=await getProductByIdRequest(id);if(!live)return;const p=productOption(response.data.data,canCost);setCache(prev=>new Map(prev).set(id,p));}catch(e){if(live){setUnavailable(prev=>({...prev,[id]:commercialFailure(e).message}));if((e as {response?:{status:number}}).response?.status===404)setMissing(prev=>({...prev,[id]:true}));}}}};
 void Promise.all(Array.from({length:Math.min(4,pending.length)},worker));return()=>{live=false;};},[idsKey,canView,canCost]);
 return {search,setSearch,results,cache,unavailable,missing,loading,error};
};
