import { formatCurrency } from "@/helpers/formatCurrency";
import { groupCommercialHistory, historicalFinance, commercialOrigins } from "../../helpers/commercial-sale.helpers";
import type { CommercialCostLine } from "../../types/commercial";
import type { SaleWithDetailsResponse } from "../../types";
export const CommercialHistorySummary = ({ sale, costs, error, costError, canCost }: {
    sale: SaleWithDetailsResponse;
    costs?: CommercialCostLine[];
    error?: string;
    costError?: string;
    canCost: boolean;
}) => {
    const grouped = groupCommercialHistory(sale.items, sale.commercialDetails ?? []), finance = canCost && costs ? historicalFinance(sale.items, costs) : null;
    return <section className="grid min-w-0 gap-3 rounded-lg border bg-background p-4" aria-label="Información comercial histórica"><h2 className="font-semibold">Condiciones comerciales de la venta</h2>
 {error || grouped.error ? <p role="alert">{error ?? grouped.error}</p> : !sale.commercialDetails ? <p role="status">Cargando información comercial…</p> : grouped.groups.map(g => <article key={g.key} className="grid gap-2 border-b pb-3"><p className="break-words"><strong>{g.name}</strong> · {commercialOrigins[g.origin]} · {g.quantity} × {formatCurrency(g.unitPrice)} = {formatCurrency(g.total)}</p>{g.origin === "BUNDLE" ? <details><summary>Componentes y cantidades físicas originales</summary><ul>{g.items.map(p => <li key={p.idSaleDetail}>{p.productName} · {p.quantity} × {formatCurrency(p.unitPrice)} · Neto {formatCurrency(p.total)} · Detalle #{p.idSaleDetail}</li>)}</ul></details> : null}</article>)}
 {canCost && <div className="rounded-lg bg-muted/30 p-3"><p className="font-medium">Operación original · costo y ganancia bruta estimada</p><p className="text-sm">Mercadería neta menos costo histórico, sin envío. No representa rentabilidad neta después de devoluciones o anulación.</p>{costError ? <p role="alert">{costError}</p> : !costs ? <p>Cargando costos históricos…</p> : finance ? <p>Costo {formatCurrency(finance.cost)} · Ganancia bruta {formatCurrency(finance.profit)}</p> : <p>No disponible: cobertura histórica de costos incompleta.</p>}</div>}
 </section>;
};
