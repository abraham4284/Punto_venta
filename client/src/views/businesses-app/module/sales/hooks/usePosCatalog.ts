import {posFreshUntil} from "../helpers/scan-queue.helper";
import {normalizeProductSearch,productResultKey} from "../helpers/product-search.helper";
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {posBarcodeRequest,posBundlesRequest,posProductsRequest} from "../api/commercial-sales.api";
import {commercialFailure} from "../../commercial/helpers/commercial.helpers";
import type {PosProduct,PosBundle,PosPage} from "../types/commercial";
export const bundleQueryKey=(id:number,search:string,page:number)=>`${id}:${search.trim()}:${page}`;
export function usePosCatalog(deposit:number|null,selected:number[],selectedBundles:number[],canBundles:boolean,paused:boolean,sessionScope=""){
 const current=useRef({deposit,selected,selectedBundles,paused});useLayoutEffect(()=>{current.current={deposit,selected,selectedBundles,paused};},[deposit,selected,selectedBundles,paused]);
 const [products,setProducts]=useState<PosProduct[]>([]),[bundlePage,setBundlePage]=useState<PosPage<PosBundle>|null>(null),[productPage,setProductPage]=useState<PosPage<PosProduct>|null>(null);
 const [bundlePending,setBundlePending]=useState<string|null>(null);
 const [bundlePages,setBundlePages]=useState(new Map<string,PosPage<PosBundle>>());
 const bundleQueries=useRef(new Map<string,{data?:PosPage<PosBundle>;expires:number;promise?:Promise<PosBundle[]|undefined>;controller?:AbortController}>());
 const activeBundleQuery=useRef<{key:string;controller:AbortController}|null>(null);
 const [bundleCache,setBundleCache]=useState<PosBundle[]>([]);
 const [loading,setLoading]=useState(false),[bundleError,setBundleError]=useState<string|null>(null),[productError,setProductError]=useState<string|null>(null);
 type ProductResult={data?:PosPage<PosProduct>;pending:boolean;error:string|null;expires:number};
 const [productResults,setProductResults]=useState(new Map<string,ProductResult>());
 const productQueries=useRef(new Map<string,ProductResult&{controller?:AbortController;promise?:Promise<PosProduct[]|undefined>}>());
 const activeProductQuery=useRef<AbortController|null>(null),productSearch=useRef(0),bundleSearch=useRef(0);
 const cancelProductSearch=useCallback(()=>{++productSearch.current;activeProductQuery.current?.abort();activeProductQuery.current=null;setProductResults(old=>new Map([...old].map(([k,v])=>[k,{...v,pending:false}])));},[]);

 const generation=useRef(0),requests=useRef(new Set<AbortController>()),scope=useRef<number|null>(null);
 const requestStarts=useRef(new WeakMap<AbortController,number>());
 const entityFreshness=useRef(new Map<number,{product:PosProduct;expires:number}>());
 const entityEpoch=useRef(0);
 const barcodeQueries=useRef(new Map<string,{promise?:Promise<PosProduct|null|undefined>;controller:AbortController}>());
 const merge=useCallback((incoming:PosProduct[],verified=true,started=performance.now())=>{if(verified)for(const product of incoming)entityFreshness.current.set(product.idProduct,{product,expires:posFreshUntil(product,started)});setProducts(old=>{const map=new Map(old.map(p=>[p.idProduct,p]));for(const p of incoming)map.set(p.idProduct,p);const keep=new Set(current.current.selected),fresh=new Set(incoming.map(p=>p.idProduct));const rank=(id:number)=>keep.has(id)?2:fresh.has(id)?1:0;return [...map.values()].sort((a,b)=>rank(b.idProduct)-rank(a.idProduct)).slice(0,600);});if(entityFreshness.current.size>600){const keep=new Set(current.current.selected);for(const id of entityFreshness.current.keys()){if(entityFreshness.current.size<=600)break;if(!keep.has(id))entityFreshness.current.delete(id);}}},[]);
 const request=useCallback(()=>{const c=new AbortController();requestStarts.current.set(c,performance.now());requests.current.add(c);return c;},[]);
 const searchProducts=useCallback(async(search='',page=1,id=current.current.deposit)=>{
  if(!id||current.current.paused||normalizeProductSearch(search).length<2)return;const value=normalizeProductSearch(search),key=productResultKey(value,page),cached=productQueries.current.get(key);
  if(cached?.data&&cached.expires>performance.now()){setProductResults(old=>new Map(old).set(key,cached));return cached.data.items;}
  if(cached?.promise&&cached.pending&&!cached.controller?.signal.aborted)return cached.promise;
  activeProductQuery.current?.abort();const seq=generation.current,searchSeq=++productSearch.current,c=request();activeProductQuery.current=c;
  const entry:ProductResult&{controller?:AbortController;promise?:Promise<PosProduct[]|undefined>}={pending:true,error:null,expires:0,controller:c};setProductResults(old=>{const next=new Map(old).set(key,entry);while(next.size>24)next.delete(next.keys().next().value!);return next;});
  entry.promise=(async()=>{try{const r=await posProductsRequest({idDeposit:id,search:value,page,limit:30},c.signal);if(seq!==generation.current||searchSeq!==productSearch.current||c.signal.aborted)return;entry.data=r.data.data;entry.expires=posFreshUntil(entry.data,requestStarts.current.get(c));merge(entry.data.items,true,requestStarts.current.get(c));setProductPage(entry.data);setProductError(null);return entry.data.items;
   }catch(e){if(seq===generation.current&&searchSeq===productSearch.current&&!c.signal.aborted){entry.error=commercialFailure(e).message;setProductError(entry.error);}}
   finally{entry.pending=false;entry.promise=undefined;requests.current.delete(c);if(seq===generation.current&&searchSeq===productSearch.current&&!c.signal.aborted)setProductResults(old=>{const next=new Map(old).set(key,{...entry});while(next.size>24)next.delete(next.keys().next().value!);return next;});}
  })();productQueries.current.set(key,entry);while(productQueries.current.size>24)productQueries.current.delete(productQueries.current.keys().next().value!);return entry.promise;
 },[merge,request]);
 // Scanner transport is separate from discovery requests and never publishes a modal page.
 const lookupBarcode=useCallback(async(barcode:string,signal?:AbortSignal)=>{
  const id=current.current.deposit;if(!id||current.current.paused||signal?.aborted)return;
  const value=barcode.trim();if(!value||value.length>100)throw new Error('Ingresá un código de hasta 100 caracteres.');
  for(const {product,expires}of entityFreshness.current.values())if(expires>performance.now()&&product.idDeposit===id&&product.isActive&&product.saleMode==='STOCK'&&product.barcode?.trim()===value)return product;
  const epoch=entityEpoch.current,key=`${generation.current}:${epoch}:${id}:${value}`,cached=barcodeQueries.current.get(key);if(cached?.promise&&!cached.controller.signal.aborted)return cached.promise;
  const seq=generation.current,c=request(),abort=()=>c.abort();signal?.addEventListener('abort',abort,{once:true});
  const entry:{promise?:Promise<PosProduct|null|undefined>;controller:AbortController}={controller:c};
  entry.promise=(async()=>{try{
   const r=await posBarcodeRequest({idDeposit:id,barcode:value},c.signal);if(seq!==generation.current||epoch!==entityEpoch.current||c.signal.aborted)return;
   const data=r.data.data;
   if(data.found===false&&data.product===null)return null;
   if(data.found!==true||!data.product||data.product.barcode?.trim()!==value||data.product.idDeposit!==id||!data.product.isActive||data.product.saleMode!=='STOCK')throw new Error('La respuesta del código no es compatible. Actualizá la API antes de usar el escáner.');
   merge([data.product],true,requestStarts.current.get(c));return data.product;
  }catch(error){if(seq!==generation.current||epoch!==entityEpoch.current||c.signal.aborted)return;throw error;}finally{requests.current.delete(c);signal?.removeEventListener('abort',abort);if(barcodeQueries.current.get(key)===entry)barcodeQueries.current.delete(key);}})();barcodeQueries.current.set(key,entry);return entry.promise;
 },[merge,request]);
 const invalidateProducts=useCallback(()=>{entityEpoch.current++;entityFreshness.current.clear();barcodeQueries.current.clear();productQueries.current.clear();cancelProductSearch();setProductResults(new Map());},[cancelProductSearch]);
 const rememberProducts=useCallback((incoming:PosProduct[])=>merge(incoming,false),[merge]);
 const searchBundles=useCallback(async(search='',page=1,id=current.current.deposit)=>{
  if(!id||!canBundles||current.current.paused||search.trim().length===1)return;
  const key=bundleQueryKey(id,search,page),cached=bundleQueries.current.get(key);
  if(activeBundleQuery.current&&activeBundleQuery.current.key!==key){activeBundleQuery.current.controller.abort();activeBundleQuery.current=null;}
  if(cached?.data&&cached.expires>performance.now()){++bundleSearch.current;setBundlePending(null);setBundlePage(cached.data);setBundleError(null);return cached.data.items;}
  if(cached?.promise)return cached.promise;
  setBundlePending(key);setBundleError(null);const seq=generation.current,searchSeq=++bundleSearch.current,c=request();activeBundleQuery.current={key,controller:c};
  const entry:{data?:PosPage<PosBundle>;expires:number;promise?:Promise<PosBundle[]|undefined>;controller?:AbortController}={expires:0,controller:c};
  entry.promise=(async()=>{try{
    const r=await posBundlesRequest({idDeposit:id,search:search.trim(),page,limit:50},c.signal);
    if(seq!==generation.current||searchSeq!==bundleSearch.current||c.signal.aborted)return;
    const data=r.data.data;entry.data=data;entry.expires=performance.now()+Math.max(0,Math.min(30000,data.nextPriceChangeAt?Date.parse(data.nextPriceChangeAt)-Date.parse(data.asOf):30000));
    setBundlePage(data);setBundlePages(old=>{const next=new Map(old);next.set(key,data);while(next.size>24)next.delete(next.keys().next().value!);return next;});
    setBundleCache(old=>[...data.items,...old.filter(b=>!data.items.some(n=>n.idBundle===b.idBundle))].slice(0,150));merge(data.items.flatMap(b=>b.components.flatMap(c=>c.product?[c.product]:[])),true,requestStarts.current.get(c));setBundleError(null);return data.items;
  }catch(e){if(!c.signal.aborted&&seq===generation.current&&searchSeq===bundleSearch.current)setBundleError(commercialFailure(e).message);return undefined;}finally{entry.promise=undefined;requests.current.delete(c);if(seq===generation.current&&searchSeq===bundleSearch.current)setBundlePending(null);if(!entry.data&&bundleQueries.current.get(key)===entry)bundleQueries.current.delete(key);}})();
  bundleQueries.current.set(key,entry);while(bundleQueries.current.size>24){const oldest=bundleQueries.current.keys().next().value!;bundleQueries.current.get(oldest)?.controller?.abort();bundleQueries.current.delete(oldest);}
  return entry.promise;
 },[canBundles,merge,request]);
 const load=useCallback(async(id:number)=>{if(current.current.paused)return;const seq=++generation.current;for(const c of requests.current)c.abort();entityFreshness.current.clear();barcodeQueries.current.clear();productQueries.current.clear();setProductResults(new Map());cancelProductSearch();bundleQueries.current.clear();setBundlePages(new Map());activeBundleQuery.current=null;if(scope.current!==id){scope.current=id;setProducts([]);setBundlePage(null);setBundleCache([]);setProductPage(null);}setProducts(old=>old.filter(p=>current.current.selected.includes(p.idProduct)));setLoading(true);try{
  const selectedIds=current.current.selected;
  await searchBundles('',1,id);const result:PosProduct[]=[];if(seq!==generation.current)return undefined;
  if(selectedIds.length){const c=request();try{const r=await posProductsRequest({idDeposit:id,ids:[...new Set(selectedIds)].slice(0,100).join(','),limit:100},c.signal);if(seq===generation.current){const found=new Set(r.data.data.items.map(p=>p.idProduct));setProducts(old=>old.filter(p=>!selectedIds.includes(p.idProduct)||found.has(p.idProduct)));merge(r.data.data.items,true,requestStarts.current.get(c));}}finally{requests.current.delete(c);}}
  if(canBundles&&current.current.selectedBundles.length){const ids=current.current.selectedBundles,c=request();try{const r=await posBundlesRequest({idDeposit:id,ids:ids.join(','),limit:100},c.signal);if(seq===generation.current){setBundleCache(old=>[...old.filter(b=>!ids.includes(b.idBundle)),...ids.map(id=>r.data.data.items.find(b=>b.idBundle===id)??({...old.find(b=>b.idBundle===id)!,enabled:false}))]);merge(r.data.data.items.flatMap(b=>b.components.flatMap(c=>c.product?[c.product]:[])),true,requestStarts.current.get(c));}}finally{requests.current.delete(c);}}
  return result;
 }catch(e){if(seq===generation.current)setProductError(commercialFailure(e).message);return undefined;}finally{if(seq===generation.current)setLoading(false);}},[searchBundles,merge,request,canBundles,cancelProductSearch]);
 useLayoutEffect(()=>{generation.current++;for(const c of requests.current)c.abort();entityFreshness.current.clear();barcodeQueries.current.clear();productQueries.current.clear();bundleQueries.current.clear();const seq=generation.current;queueMicrotask(()=>{if(seq!==generation.current)return;setProductResults(new Map());setBundlePages(new Map());setProducts([]);setBundleCache([]);setProductPage(null);setBundlePage(null);});scope.current=null;},[sessionScope]);
 // Server asOf determines the delay; the browser clock never decides offer validity.
 const boundary=products.map(p=>p.nextPriceChangeAt&&({at:p.nextPriceChangeAt,asOf:p.asOf})).filter((p):p is {at:string;asOf:string}=>!!p).sort((a,b)=>a.at.localeCompare(b.at))[0]??(bundlePage?.nextPriceChangeAt?{at:bundlePage.nextPriceChangeAt,asOf:bundlePage.asOf}:null);
 const delay=boundary?Date.parse(boundary.at)-Date.parse(boundary.asOf):null;
 useEffect(()=>{if(delay==null||paused)return;const timer=setTimeout(()=>{if(current.current.deposit)void load(current.current.deposit);},Math.min(2147483647,Math.max(1,delay+30)));return()=>clearTimeout(timer);},[delay,load,paused]);
 useEffect(()=>()=>{for(const c of requests.current)c.abort();},[]);
 return {lookupBarcode,invalidateProducts,productResults,cancelProductSearch,contextKey:`${sessionScope}:${deposit}`,bundlePending,bundlePages,rememberProducts,products,productPage,bundlePage,bundleCache,loading,bundleError,productError,load,searchProducts,searchBundles};
}
