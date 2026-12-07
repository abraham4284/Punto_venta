import {CommercialDualFigures} from "./CommercialDualFigures";
import { formatCurrency } from "@/helpers/formatCurrency";
import type { CommercialPreview } from "../types";
import { formatBusinessDate } from "@/helpers/businessDate";
import { formatCommercialPercentage,stateLabels } from "../helpers/commercial.helpers";
const warningLabels:Record<string,string>={BELOW_COST:"Precio por debajo del costo",ZERO_MARGIN:"Sin ganancia bruta",RETAIL_BELOW_WHOLESALE:"El minorista efectivo es menor que el mayorista",AUTO_RETAIL_ABOVE_WHOLESALE:"El combo conserva suma minorista, mayor que la suma mayorista"};
export const CommercialFigures = ({preview}:{preview:CommercialPreview}) => <div className="grid gap-3 rounded-lg border bg-muted/30 p-4">
 <p className="text-sm font-medium">Preview del servidor · {stateLabels[preview.state]}</p><p className="text-xs text-muted-foreground">Consultado {formatBusinessDate(preview.asOf)}</p>
 {preview.prices&&<CommercialDualFigures prices={preview.prices} commercialSavings={preview.commercialSavings??null} canCost/>}
 {preview.prices&&preview.stockAvailable!=null&&<p>Capacidad en este depósito: {preview.stockAvailable} combos</p>}
 {preview.invalidReason&&<p role="alert" className="text-sm text-destructive">La oferta no es aplicable al maestro actual ({preview.invalidReason}).</p>}
 {!preview.prices&&<dl className="grid gap-3 sm:grid-cols-2"><div><dt>Precio efectivo previsto</dt><dd className="font-semibold">{preview.effectivePrice==null?"No disponible":formatCurrency(preview.effectivePrice)}</dd></div><div><dt>Costo estimado de catálogo</dt><dd>{formatCurrency(preview.cost)}</dd></div><div><dt>Ganancia bruta</dt><dd>{formatCurrency(preview.grossProfit)}</dd></div><div><dt>Margen / recargo</dt><dd>{formatCommercialPercentage(preview.marginPercentage)} / {formatCommercialPercentage(preview.markupPercentage)}</dd></div>{preview.stockAvailable!=null&&<div><dt>Capacidad en este depósito</dt><dd>{preview.stockAvailable} combos</dd></div>}</dl>}
 <p className="text-xs text-muted-foreground">Estimación de catálogo; no es ganancia neta ni stock reservado. Para borradores se evalúa la regla prevista, sin activarla.</p>
 {preview.warnings.map(w=><p key={w} role="status" className="text-sm text-amber-700 dark:text-amber-400">{warningLabels[w]??w}</p>)}
 </div>;
