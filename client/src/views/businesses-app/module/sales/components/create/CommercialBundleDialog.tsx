import {useEffect,useState} from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CommercialThumbnail } from "../../../commercial/components/CommercialThumbnail";
import { formatCurrency } from "@/helpers/formatCurrency";
import type { useSales } from "../../hooks/useSales";
export const CommercialBundleDialog=({sales,onClose}:{sales:ReturnType<typeof useSales>;onClose:()=>void})=>{
 const [search,setSearch]=useState(""),[loading,setLoading]=useState(false),[page,setPage]=useState(1);
 const query=sales.catalog.searchBundles;
 useEffect(()=>{const timer=setTimeout(()=>{setLoading(true);void query(search,page).finally(()=>setLoading(false));},180);return()=>clearTimeout(timer);},[search,page,query]);
 const data=sales.catalog.bundlePage;
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent finalFocus={()=>document.getElementById("add-commercial-bundle")} className="flex max-h-[92vh] flex-col overflow-hidden sm:max-w-2xl"><DialogHeader><DialogTitle>Agregar combo</DialogTitle><DialogDescription>Precios vigentes precargados para la compra propuesta. Stock compartido con productos sueltos.</DialogDescription></DialogHeader>
 <Label htmlFor="pos-bundle-search">Nombre del combo</Label><Input autoFocus id="pos-bundle-search" value={search} maxLength={150} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>
 <div className="grid min-h-0 gap-3 overflow-y-auto">{loading?<p role="status">Buscando combos…</p>:sales.catalog.bundleError?<div role="alert">{sales.catalog.bundleError}<Button onClick={()=>void query(search,page)}>Reintentar</Button></div>:data?.items.map(b=>{const tier=sales.bundleTier(b),price=b.prices[tier==='RETAIL'?'retail':'wholesale'];return <article key={b.idBundle} className="grid gap-2 rounded-lg border p-3"><div className="flex gap-3"><CommercialThumbnail imageUrl={b.imageUrl} name={b.name}/><div><strong>{b.name}</strong><p className="text-sm">{price.effectivePrice==null?"No disponible para esta condición":formatCurrency(price.effectivePrice)} · {tier==='RETAIL'?'Minorista':'Mayorista'}</p><p className="text-xs">Disponibles: {b.capacity} conjuntos</p></div></div><details className="text-sm"><summary>Ver componentes</summary><ul>{b.components.map(c=><li key={c.idProduct}>{c.product?.name??"Componente no disponible"} × {c.quantity}</li>)}</ul></details><Button type="button" variant="outline" disabled={!sales.header.idCustomer||!price.eligible||b.capacity<1||sales.saving||sales.unresolved} onClick={()=>{if(sales.addBundle(b))onClose();}}>Agregar a la venta</Button></article>;})}</div>
 <nav className="flex justify-between gap-2" aria-label="Páginas de combos"><Button variant="outline" disabled={page<=1||loading} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span>Página {page} de {data?.pagination.totalPages??1}</span><Button variant="outline" disabled={page>=(data?.pagination.totalPages??1)||loading} onClick={()=>setPage(p=>p+1)}>Siguiente</Button></nav>
 </DialogContent></Dialog>;
};
