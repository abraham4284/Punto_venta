import {useEffect,useRef,useState} from "react";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {CommercialThumbnail} from "../../../commercial/components/CommercialThumbnail";
import {CommercialQuantity} from "../../../commercial/components/CommercialQuantity";
import {formatCurrency} from "@/helpers/formatCurrency";
import {bundleQueryKey} from "../../hooks/usePosCatalog";
import {bundleResidualCapacity} from "../../helpers/pos-pricing.helper";
import type {useSales} from "../../hooks/useSales";
export const CommercialBundleDialog=({sales,onClose,open}:{sales:ReturnType<typeof useSales>;open:boolean;onClose:()=>void})=>{
 const [search,setSearch]=useState(''),[debounced,setDebounced]=useState(''),[page,setPage]=useState(1);
 const query=sales.catalog.searchBundles,id=sales.header.idDeposit;
 const key=id?bundleQueryKey(id,search,page):'',data=sales.catalog.bundlePages.get(key),lastClick=useRef(new Map<number,number>());
 useEffect(()=>{const timer=setTimeout(()=>setDebounced(search.trim()),300);return()=>clearTimeout(timer);},[search]);
 useEffect(()=>{if(!open||!id||debounced!==search.trim()||debounced.length===1)return;void query(debounced,page);},[open,id,data,debounced,search,page,query]);
 const blocked=sales.saving||sales.unresolved,pending=sales.catalog.bundlePending===key,short=search.trim().length===1;
 const close=()=>{if(blocked)return;setSearch('');setDebounced('');setPage(1);onClose();};
 return <Dialog open={open} onOpenChange={open=>{if(!open&&!blocked)close();}}><DialogContent finalFocus={()=>document.getElementById('add-commercial-bundle')} className="flex max-h-[92vh] flex-col overflow-hidden sm:max-w-2xl"><DialogHeader><DialogTitle>Agregar combos</DialogTitle><DialogDescription>Agregá varios combos y cerrá al terminar. La disponibilidad es orientativa y comparte stock con el carrito.</DialogDescription></DialogHeader>
 <Label htmlFor="pos-bundle-search">Nombre del combo</Label><Input autoFocus id="pos-bundle-search" maxLength={150} value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>
 {pending&&data&&<p role="status">Actualizando disponibilidad…</p>}
 <div className="grid min-h-0 gap-3 overflow-y-auto">{short?<p>Escribí al menos 2 caracteres para buscar o limpiá la búsqueda para ver los disponibles.</p>:!data?(sales.catalog.bundleError?<div role="alert">{sales.catalog.bundleError}<Button onClick={()=>void query(search,page)}>Reintentar</Button></div>:<p role="status">Buscando combos…</p>):!data.items.length?<p>No hay combos para esta búsqueda.</p>:data.items.map(b=>{
  const tier=sales.bundleTier(b),price=b.prices[tier==='RETAIL'?'retail':'wholesale'],line=sales.bundles.find(l=>l.definition.idBundle===b.idBundle),quantity=line?.quantity??0,residual=bundleResidualCapacity(b,sales.cart,sales.bundles),eligible=!!sales.header.idCustomer&&!sales.pricing.blockReason&&!pending&&price.eligible;
  const change=(value:number)=>{if(blocked||!Number.isSafeInteger(value)||value<0||value>1000000)return;if(value<=quantity){if(line){if(value===0)sales.removeBundle(line.key);else sales.updateBundle(line.key,value);}return;}if(!eligible||value>quantity+residual)return;if(line)sales.updateBundle(line.key,value);else sales.addBundle(b,value);};
  return <article key={b.idBundle} className="grid gap-3 rounded-lg border p-3"><div className="flex min-w-0 gap-3"><CommercialThumbnail imageUrl={b.imageUrl} name={b.name}/><div className="min-w-0"><strong className="break-words">{b.name}</strong><p className="text-sm">{price.effectivePrice==null?'No disponible para esta condición':formatCurrency(price.effectivePrice)} · {tier==='RETAIL'?'Minorista':'Mayorista'}</p><p className="text-xs">Podés agregar {residual} más · En el carrito: {quantity}</p></div></div>
  <details className="text-sm"><summary>Ver componentes</summary><ul>{b.components.map(c=><li key={c.idProduct}>{c.product?.name??'Componente no disponible'} × {c.quantity}</li>)}</ul></details>
  <div className="flex flex-wrap items-end gap-2"><CommercialQuantity id={`pick-bundle-${b.idBundle}`} name={b.name} min={0} max={Math.min(1000000,eligible?quantity+residual:quantity)} value={quantity} disabled={blocked} onChange={change}/><Button type="button" variant="outline" disabled={blocked||pending||!eligible||residual<1||quantity>=1000000} onClick={()=>{const now=performance.now();if(now-(lastClick.current.get(b.idBundle)??-Infinity)<250)return;lastClick.current.set(b.idBundle,now);change(quantity+1);}}>Agregar a la venta</Button>{line&&<Button type="button" variant="ghost" disabled={blocked} onClick={()=>sales.removeBundle(line.key)}>Quitar del carrito</Button>}</div>
  {!sales.header.idCustomer&&<p>Seleccioná un cliente para agregar combos.</p>}
  </article>;
 })}</div>
 <nav className="flex flex-wrap justify-between gap-2" aria-label="Páginas de combos"><Button variant="outline" disabled={page<=1||blocked} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span>Página {page} de {data?.pagination.totalPages??1}</span><Button variant="outline" disabled={!data||page>=data.pagination.totalPages||blocked} onClick={()=>setPage(p=>p+1)}>Siguiente</Button></nav><Button type="button" disabled={blocked} onClick={close}>Listo</Button>
 </DialogContent></Dialog>;
};
