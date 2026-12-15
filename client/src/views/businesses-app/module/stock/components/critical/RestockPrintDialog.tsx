import {BUSINESS_TIME_ZONE} from "@/helpers/businessDate";
import {useEffect,useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {Dialog,DialogClose,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {toast} from "react-hot-toast";
import {prepareInventoryImages} from "../../helpers/stock-inventory.helper";
import {restockMath,type RestockItem,type RestockReport} from "../../helpers/restock.helpers";
import {useRestockCartStore} from "../../store/restockCart.store";
import {usePurchaseCartStore} from "../../../purchases/store/purchaseCart.store";
import {approveBudget} from "../../../purchases/helpers/budget-approval.helper";
import {RestockPrintDocument} from "./RestockPrintDocument";
export const PlanningPrintDialog=({makeReport,disabled=false,label='Imprimir / Guardar PDF'}:{makeReport:()=>RestockReport|null;disabled?:boolean;label?:string})=>{
 const [report,setReport]=useState<RestockReport|null>(null),[loaded,setLoaded]=useState<Set<number>|null>(null),[photos,setPhotos]=useState(true);const ref=useRef<HTMLDivElement>(null);
 const snapshot=()=>{try{const value=makeReport();if(!value)return;setLoaded(null);setReport({...structuredClone(value),includePhotos:photos});}catch(e){toast.error(e instanceof Error?e.message:'Revisá los datos.');}};
 useEffect(()=>{if(!report)return;const c=new AbortController();if(report.includePhotos===false){queueMicrotask(()=>{if(!c.signal.aborted)setLoaded(new Set());});return()=>c.abort();}const images=Array.from(ref.current?.querySelectorAll<HTMLImageElement>('img[data-stock-image]')??[]);void prepareInventoryImages(images,c.signal).then(s=>{if(!c.signal.aborted)setLoaded(s);});return()=>c.abort();},[report]);
 return <><label className="flex gap-2 text-sm"><input type="checkbox" checked={photos} disabled={disabled||!!report} onChange={e=>setPhotos(e.target.checked)}/>Incluir fotografías</label><Button type="button" disabled={disabled} onClick={snapshot}>{label}</Button><Dialog open={!!report} onOpenChange={open=>{if(!open)setReport(null);}}><DialogContent><DialogHeader><DialogTitle>Lista de planificación</DialogTitle><DialogDescription>Snapshot inmutable al abrir. A4 vertical, documento no fiscal. No registra una compra.</DialogDescription></DialogHeader><p>{report?.items.length} líneas · {report?.createdAt.toLocaleString('es-AR',{timeZone:BUSINESS_TIME_ZONE,hourCycle:'h23'})} · {loaded===null?'Preparando imágenes…':'Lista preparada'}</p><p>Para cambiar los datos, cerrá y generá una lista nueva.</p><DialogFooter><DialogClose render={<Button variant="outline"/>}>Cerrar</DialogClose><Button type="button" disabled={!report||loaded===null||disabled} onClick={()=>window.print()}>Imprimir / Guardar PDF</Button></DialogFooter></DialogContent></Dialog>{report&&<RestockPrintDocument report={report} loadedImages={loaded} documentRef={ref}/>}</>;
};
export const RestockPrintDialog=({items,businessName}:{items:RestockItem[];businessName:string})=>{const store=useRestockCartStore(),purchase=usePurchaseCartStore(),math=restockMath(items);return <PlanningPrintDialog disabled={!math.valid||!store.authorized||store.conflict||!!purchase.attempt} makeReport={()=>{if(!approveBudget(store.budgetDraft,math.total))return null;return {items:structuredClone(items),budget:store.budgetDraft,businessName,createdAt:new Date(),kind:'restock'};}}/>;};
