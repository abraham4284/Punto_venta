import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DefinitionDraft } from "../types";
type Props={draft:DefinitionDraft;onChange:(patch:Partial<DefinitionDraft>)=>void;disabled:boolean};
export const CommercialWindowFields = ({draft,onChange,disabled}:Props) => <fieldset disabled={disabled} className="grid min-w-0 gap-4 rounded-lg border p-4">
 <legend className="px-2 text-sm font-medium">Vigencia · hora de Tucumán</legend>
 <p className="text-sm text-muted-foreground">Inicio incluido y fin excluido. Podés dejar ambos vacíos, solo inicio o solo fin.</p>
 <div className="grid gap-4 md:grid-cols-2">
 <div className="grid gap-2"><Label htmlFor="commercial-start">Inicio (opcional)</Label><Input id="commercial-start" type="datetime-local" step="1" value={draft.startLocal} onChange={e=>onChange({startLocal:e.target.value})}/></div>
 <div className="grid gap-2"><Label htmlFor="commercial-end">Fin exclusivo (opcional)</Label><Input id="commercial-end" type="datetime-local" step="1" disabled={!!draft.inclusiveDay} value={draft.endLocal} onChange={e=>onChange({endLocal:e.target.value,showCountdown:e.target.value?draft.showCountdown:false})}/></div>
 </div>
 <div className="grid gap-2"><Label htmlFor="commercial-inclusive">O usar último día incluido</Label><Input id="commercial-inclusive" type="date" value={draft.inclusiveDay} onChange={e=>onChange({inclusiveDay:e.target.value,endLocal:e.target.value?"":draft.endLocal,showCountdown:e.target.value||draft.endLocal?draft.showCountdown:false})}/><small className="text-muted-foreground">Se guarda la medianoche siguiente en UTC. Al quitar el fin se desmarca la cuenta regresiva.</small></div>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.showCountdown} disabled={!draft.endLocal&&!draft.inclusiveDay} onChange={e=>onChange({showCountdown:e.target.checked})}/> Mostrar cuenta regresiva hasta la fecha final real</label>
 <div className="flex flex-wrap gap-4 text-sm">
 <label className="flex items-center gap-2"><input type="checkbox" checked={draft.enabled} onChange={e=>onChange({enabled:e.target.checked})}/> Habilitada para uso administrativo</label>
 <label className="flex items-center gap-2"><input type="checkbox" checked={draft.published} disabled={!draft.published} onChange={()=>onChange({published:false})}/> Publicada en web</label>
 </div>
 <p className="text-xs text-muted-foreground">Habilitar permite vender dentro de Cajora. Publicar en web es independiente y permanece retenido hasta validar el catálogo. Las altas comienzan deshabilitadas; podés despublicar una definición existente.</p>
 </fieldset>;
