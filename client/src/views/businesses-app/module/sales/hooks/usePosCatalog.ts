import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {posBundlesRequest,posProductsRequest} from "../api/commercial-sales.api";
import {commercialFailure} from "../../commercial/helpers/commercial.helpers";
import type {PosProduct,PosBundle,PosPage} from "../types/commercial";
export function usePosCatalog(deposit:number|null,selected:number[],selectedBundles:number[],canBundles:boolean,paused:boolean){
 const current=useRef({deposit,selected,selectedBundles,paused});useLayoutEffect(()=>{current.current={deposit,selected,selectedBundles,paused};},[deposit,selected,selectedBundles,paused]);
 const [products,setProducts]=useState<PosProduct[]>([]),[bundlePage,setBundlePage]=useState<PosPage<PosBundle>|null>(null),[productPage,setProductPage]=useState<PosPage<PosProduct>|null>(null);
 const [bundleCache,setBundleCache]=useState<PosBundle[]>([]);
 const [loading,setLoading]=useState(false),[bundleError,setBundleError]=useState<string|null>(null),[productError,setProductError]=useState<string|null>(null);
 const productSearch=useRef(0),bundleSearch=useRef(0);
 const generation=useRef(0),requests=useRef(new Set<AbortController>()),scope=useRef<number|null>(null);
 const merge=useCallback((incoming:PosProduct[])=>setProducts(old=>{const map=new Map(old.map(p=>[p.idProduct,p]));for(const p of incoming)map.set(p.idProduct,p);const keep=new Set(current.current.selected),fresh=new Set(incoming.map(p=>p.idProduct));const rank=(id:number)=>keep.has(id)?2:fresh.has(id)?1:0;return [...map.values()].sort((a,b)=>rank(b.idProduct)-rank(a.idProduct)).slice(0,600);}),[]);
 const request=useCallback(()=>{const c=new AbortController();requests.current.add(c);return c;},[]);
 const searchProducts=useCallback(async(search='',page=1,id=current.current.deposit)=>{if(!id||current.current.paused)return;const seq=generation.current,searchSeq=++productSearch.current,c=request();try{const r=await posProductsRequest({idDeposit:id,search,page,limit:100},c.signal);if(seq!==generation.current||searchSeq!==productSearch.current||c.signal.aborted)return;merge(r.data.data.items);setProductPage(r.data.data);setProductError(null);return r.data.data.items;}catch(e){if(!c.signal.aborted)setProductError(commercialFailure(e).message);}finally{requests.current.delete(c);}},[merge,request]);
 const searchBundles=useCallback(async(search='',page=1,id=current.current.deposit)=>{if(!id||!canBundles||current.current.paused)return;const seq=generation.current,searchSeq=++bundleSearch.current,c=request();try{const r=await posBundlesRequest({idDeposit:id,search,page,limit:50},c.signal);if(seq!==generation.current||searchSeq!==bundleSearch.current||c.signal.aborted)return;setBundlePage(r.data.data);setBundleCache(old=>[...r.data.data.items,...old.filter(b=>!r.data.data.items.some(n=>n.idBundle===b.idBundle))].slice(0,150));merge(r.data.data.items.flatMap(b=>b.components.flatMap(c=>c.product?[c.product]:[])));setBundleError(null);return r.data.data.items;}catch(e){if(!c.signal.aborted)setBundleError(commercialFailure(e).message);}finally{requests.current.delete(c);}},[canBundles,merge,request]);
 const load=useCallback(async(id:number)=>{if(current.current.paused)return;const seq=++generation.current;for(const c of requests.current)c.abort();if(scope.current!==id){scope.current=id;setProducts([]);setBundlePage(null);setBundleCache([]);setProductPage(null);}setLoading(true);try{
  const selectedIds=current.current.selected;
  const result=await searchProducts('',1,id);if(seq!==generation.current)return undefined;
  if(selectedIds.length){const c=request();try{const r=await posProductsRequest({idDeposit:id,ids:[...new Set(selectedIds)].slice(0,100).join(','),limit:100},c.signal);if(seq===generation.current){const found=new Set(r.data.data.items.map(p=>p.idProduct));setProducts(old=>old.filter(p=>!selectedIds.includes(p.idProduct)||found.has(p.idProduct)));merge(r.data.data.items);}}finally{requests.current.delete(c);}}
  await searchBundles('',1,id);
  if(canBundles&&current.current.selectedBundles.length){const ids=current.current.selectedBundles,c=request();try{const r=await posBundlesRequest({idDeposit:id,ids:ids.join(','),limit:100},c.signal);if(seq===generation.current){setBundleCache(old=>[...old.filter(b=>!ids.includes(b.idBundle)),...ids.map(id=>r.data.data.items.find(b=>b.idBundle===id)??({...old.find(b=>b.idBundle===id)!,enabled:false}))]);merge(r.data.data.items.flatMap(b=>b.components.flatMap(c=>c.product?[c.product]:[])));}}finally{requests.current.delete(c);}}
  return result;
 }catch(e){if(seq===generation.current)setProductError(commercialFailure(e).message);return undefined;}finally{if(seq===generation.current)setLoading(false);}},[searchProducts,searchBundles,merge,request,canBundles]);
 // Server asOf determines the delay; the browser clock never decides offer validity.
 const boundary=products.map(p=>p.nextPriceChangeAt&&({at:p.nextPriceChangeAt,asOf:p.asOf})).filter((p):p is {at:string;asOf:string}=>!!p).sort((a,b)=>a.at.localeCompare(b.at))[0]??(bundlePage?.nextPriceChangeAt?{at:bundlePage.nextPriceChangeAt,asOf:bundlePage.asOf}:null);
 const delay=boundary?Date.parse(boundary.at)-Date.parse(boundary.asOf):null;
 useEffect(()=>{if(delay==null||paused)return;const timer=setTimeout(()=>{if(current.current.deposit)void load(current.current.deposit);},Math.min(2147483647,Math.max(1,delay+30)));return()=>clearTimeout(timer);},[delay,load,paused]);
 useEffect(()=>()=>{for(const c of requests.current)c.abort();},[]);
 return {rememberProducts:merge,products,productPage,bundlePage,bundleCache,loading,bundleError,productError,load,searchProducts,searchBundles};
}
