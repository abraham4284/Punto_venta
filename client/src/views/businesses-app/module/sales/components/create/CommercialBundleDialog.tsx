import { useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCommercialDefinitions } from "../../../commercial/hooks/useCommercialDefinitions";
import { windowState } from "../../../commercial/helpers/commercial.helpers";
import { CommercialThumbnail } from "../../../commercial/components/CommercialThumbnail";
import { formatCurrency } from "@/helpers/formatCurrency";
import type { useSales } from "../../hooks/useSales";
export const CommercialBundleDialog = ({ sales, onClose }: {
    sales: ReturnType<typeof useSales>;
    onClose: () => void;
}) => {
    const list = useCommercialDefinitions("bundles"), picked = useRef(false), refresh = list.refresh;
    const disabled = sales.saving || sales.unresolved || sales.loadingProducts;
    useEffect(() => { const next = list.items.flatMap(d => [d.startsAt, d.endsAt]).filter((s): s is string => !!s).map(Date.parse).filter(n => n > Date.now()).sort((a, b) => a - b)[0]; if (!next)
        return; const timer = setTimeout(refresh, Math.min(2147483647, Math.max(1, next - Date.now() + 20))); return () => clearTimeout(timer); }, [list.items, refresh]);
    useEffect(() => { const focus = () => refresh(); window.addEventListener("focus", focus); return () => window.removeEventListener("focus", focus); }, [refresh]);
    const available = list.items.filter(d => "idBundle" in d && windowState(d) === "ACTIVE");
    return <Dialog open onOpenChange={open => { if (!open)
        onClose(); }}><DialogContent finalFocus={() => document.getElementById("add-commercial-bundle")} className="flex max-h-[92vh] flex-col overflow-hidden sm:max-w-2xl"><DialogHeader><DialogTitle>Agregar combo</DialogTitle><DialogDescription>Elegí un combo para esta venta. El precio y stock se verifican al agregarlo.</DialogDescription></DialogHeader>
 <Label htmlFor="pos-bundle-search">Nombre del combo</Label><Input autoFocus id="pos-bundle-search" value={list.search} maxLength={150} onChange={e => list.setSearch(e.target.value)} placeholder="Buscar combo…"/>
 <div className="grid min-h-0 gap-3 overflow-y-auto">{list.loading ? <p role="status">Buscando combos…</p> : list.error ? <div role="alert"><p>{list.error}</p><Button onClick={refresh}>Reintentar búsqueda</Button></div> : <>{!available.length && <p>No hay combos disponibles en esta página.</p>}{available.map(d => "idBundle" in d ? <Button type="button" key={d.idBundle} variant="outline" disabled={disabled} className="h-auto min-w-0 justify-start gap-3 p-3 whitespace-normal text-left" onClick={() => { if (picked.current)
        return; picked.current = true; sales.addBundle(d); onClose(); }}><CommercialThumbnail imageUrl={d.imageUrl} name={d.name}/><span className="grid min-w-0 flex-1 gap-1"><strong className="break-words">{d.name}</strong><small>{d.components.length} componentes · {d.components.reduce((n, c) => n + c.quantity, 0)} unidades por combo</small><small>{d.mode === "FIXED_PRICE" && d.fixedPrice != null ? `Precio orientativo ${formatCurrency(d.fixedPrice)}` : "Precio vigente: se verifica al agregar"}</small><span className="text-xs font-medium">Agregar a la venta</span></span></Button> : null)}</>}</div>
 <p className="text-xs text-muted-foreground">Se muestran los combos vigentes de esta página. Podés seguir buscando en otras páginas.</p><nav className="flex flex-wrap items-center justify-between gap-2" aria-label="Páginas de combos"><Button variant="outline" disabled={list.page <= 1 || list.loading} onClick={() => list.setPage(n => n - 1)}>Anterior</Button><span className="text-sm">Página {list.page} de {list.pages || 1}</span><Button variant="outline" disabled={list.page >= list.pages || list.loading} onClick={() => list.setPage(n => n + 1)}>Siguiente</Button></nav>
 </DialogContent></Dialog>;
};
