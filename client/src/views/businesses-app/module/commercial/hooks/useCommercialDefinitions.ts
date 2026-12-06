import { useCallback,useEffect,useRef,useState } from "react";
import { listDefinitionsRequest } from "../api/commercial.api";
import { commercialFailure } from "../helpers/commercial.helpers";
import type { CommercialDefinition,CommercialKind } from "../types";
export const useCommercialDefinitions = (kind:CommercialKind) => {
 const [search,setSearchValue]=useState(""),[page,setPage]=useState(1),[revision,setRevision]=useState(0);
 const [result,setResult]=useState<{items:CommercialDefinition[];total:number;pages:number;key:string}>({items:[],total:0,pages:1,key:""});
 const [loading,setLoading]=useState(true),[error,setError]=useState("");const request=useRef(0);
 const key=`${kind}:${page}:${search}:${revision}`;
 const refresh=useCallback(()=>setRevision(n=>n+1),[]);
 const setSearch=useCallback((value:string)=>{setSearchValue(value);setPage(1);},[]);
 useEffect(()=>{const id=++request.current,controller=new AbortController();const timer=setTimeout(()=>{setLoading(true);setError("");void listDefinitionsRequest(kind,{page,search:search.trim()},controller.signal).then(({data})=>{if(id!==request.current||controller.signal.aborted)return;const {items,pagination}=data.data;if(page>pagination.totalPages){setPage(Math.max(1,pagination.totalPages));return;}setResult({items,total:pagination.totalRecords,pages:pagination.totalPages,key});}).catch(error=>{if(id===request.current&&!controller.signal.aborted)setError(commercialFailure(error).message);}).finally(()=>{if(id===request.current&&!controller.signal.aborted)setLoading(false);});},250);return()=>{clearTimeout(timer);controller.abort();};},[kind,page,search,revision,key]);
 return {search,setSearch,page,setPage,...result,loading:loading||result.key!==key,error,refresh};
};
