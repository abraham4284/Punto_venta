import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {componentProductsRequest} from "../api/commercial.api";
import {commercialFailure} from "../helpers/commercial.helpers";
import type {ProductOption} from "../types";
export function useBundleComponents(enabled:boolean,canCost:boolean,ids:number[],deposit:number|null){
 const [search,setSearch]=useState(''),[revision,setRevision]=useState(0);
 const key=`${enabled}:${canCost}:${deposit}`,idsKey=[...new Set(ids)].sort((a,b)=>a-b).join(',');
 const [state,setState]=useState<{key:string;search:string;cache:Map<number,ProductOption>;results:ProductOption[];missing:Record<number,boolean>;error:string;loading:boolean;wholesaleEnabled:boolean|null}>({key:'',search:'',cache:new Map(),results:[],missing:{},error:'',loading:false,wholesaleEnabled:null});
 const current=useRef({key,idsKey,cache:new Map<number,ProductOption>()});
 const cache=useMemo(()=>state.key===key?state.cache:new Map<number,ProductOption>(),[state.key,state.cache,key]);useLayoutEffect(()=>{current.current={key,idsKey,cache};},[key,idsKey,cache]);
 const merge=useCallback((scope:string,items:ProductOption[],extra:Partial<typeof state>)=>setState(old=>{
  const base=old.key===scope?old:{key:scope,search:'',cache:new Map<number,ProductOption>(),results:[],missing:{},error:'',loading:false,wholesaleEnabled:null};
  const next=new Map([...base.cache,...items.map(p=>[p.idProduct,p] as const)]),keep=new Set(current.current.idsKey.split(',').map(Number)),fresh=new Set(items.map(p=>p.idProduct));
  const entries=[...next].sort(([a],[b])=>Number(keep.has(b))-Number(keep.has(a))||Number(fresh.has(b))-Number(fresh.has(a))).slice(0,200);
  const missing={...base.missing,...extra.missing};for(const p of items)delete missing[p.idProduct];
  return {...base,...extra,key:scope,cache:new Map(entries),missing};
 }),[]);
 useEffect(()=>{if(!enabled||!deposit||!idsKey)return;const pending=idsKey.split(',').map(Number).filter(id=>!current.current.cache.has(id));if(!pending.length)return;
  const controller=new AbortController();void componentProductsRequest({idDeposit:deposit,ids:pending.join(','),limit:100},controller.signal).then(r=>{if(controller.signal.aborted||current.current.key!==key)return;const found=new Set(r.data.data.items.map(p=>p.idProduct));merge(key,r.data.data.items,{missing:Object.fromEntries(pending.filter(id=>!found.has(id)).map(id=>[id,true])),error:'',wholesaleEnabled:r.data.data.wholesaleEnabled??null});}).catch(e=>{if(!controller.signal.aborted&&current.current.key===key)merge(key,[],{error:commercialFailure(e).message});});return()=>controller.abort();
 },[enabled,deposit,idsKey,key,revision,merge]);
 useEffect(()=>{if(!enabled||!deposit||search.trim().length<2)return;const controller=new AbortController(),term=search.trim();const timer=setTimeout(()=>{merge(key,[],{loading:true,error:'',search:term,results:[]});void componentProductsRequest({idDeposit:deposit,search:term,limit:20},controller.signal).then(r=>{if(!controller.signal.aborted&&current.current.key===key)merge(key,r.data.data.items,{results:r.data.data.items,search:term,error:'',loading:false,wholesaleEnabled:r.data.data.wholesaleEnabled??null});}).catch(e=>{if(!controller.signal.aborted&&current.current.key===key)merge(key,[],{error:commercialFailure(e).message,loading:false});});},300);return()=>{clearTimeout(timer);controller.abort();};},[enabled,deposit,search,key,revision,merge]);
 return {wholesaleEnabled:state.key===key?state.wholesaleEnabled:null,search,setSearch,cache,results:state.key===key&&state.search===search.trim()&&search.trim().length>=2?state.results:[],loading:state.key===key&&state.loading,error:state.key===key?state.error:'',missing:state.key===key?state.missing:{},unavailable:{} as Record<number,string>,refresh:()=>{setState(old=>({...old,cache:new Map(),results:[],missing:{}}));setRevision(n=>n+1);}};
}
