import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/helpers/formatCurrency";
import { quoteDifference } from "../../../commercial/helpers/commercial-ux.helpers";
import type { useSales } from "../../hooks/useSales";
export const CommercialSaleReview = ({ sales, disabled, onClose, onConfirm }: {
    sales: ReturnType<typeof useSales>;
    disabled: boolean;
    onClose: () => void;
    onConfirm: () => void;
}) => {
    const q = sales.commercial.quote, change = quoteDifference(sales.commercial.previousQuote, q), needsConsent = sales.needsBelowCost || q?.warnings.includes("BELOW_COST");
    return <Dialog open onOpenChange={open => { if (!open && !disabled)
        onClose(); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Revisar y confirmar venta</DialogTitle><DialogDescription>Confirmá los precios, cantidades y pagos antes de registrar.</DialogDescription></DialogHeader>
 {!q ? <div className="grid gap-3">{sales.commercial.error ? <><p role="alert" className="text-destructive">{sales.commercial.error}</p><Button disabled={disabled} onClick={() => void sales.commercial.refresh()}>Reintentar verificación</Button></> : <p role="status">Verificando precios y stock… Esperá el resultado antes de confirmar.</p>}<Button variant="outline" disabled={disabled} onClick={onClose}>Volver al carrito</Button></div> : <>
 {change && <div role="alert" className="rounded-lg border border-amber-400 p-3 text-sm"><p className="font-semibold">Revisá los cambios de precio o disponibilidad</p><p>Total anterior (no vigente): {formatCurrency(change.before)}</p><p>Nuevo total: {formatCurrency(change.after)} · Diferencia: {formatCurrency(change.difference)}</p><p>También pueden haber cambiado los precios, componentes o stock. Revisá el carrito actualizado.</p></div>}
 <ul className="grid gap-2 text-sm">{sales.cart.map(p => { const l = q.lines.find(l => !l.commercialSnapshot.bundle && l.idProduct === p.idProduct); return <li key={`p:${p.idProduct}`} className="flex justify-between gap-3"><span>{p.name} × {p.quantity}</span><strong>{l ? formatCurrency(l.total) : "Verificando…"}</strong></li>; })}{sales.bundles.map((b, i) => { const snapshot = q.lines.find(l => l.commercialSnapshot.bundle?.groupKey === `${sales.cart.length + i}:${b.definition.idBundle}`)?.commercialSnapshot.bundle; return <li key={b.key} className="flex justify-between gap-3"><span>{snapshot?.name ?? b.definition.name} × {b.quantity}</span><strong>{snapshot ? formatCurrency(snapshot.total) : "Verificando…"}</strong></li>; })}</ul>
 <dl className="grid grid-cols-2 gap-2 border-y py-3 text-sm"><dt>Subtotal</dt><dd className="text-right">{formatCurrency(q.subtotal)}</dd><dt>Descuentos de línea</dt><dd className="text-right">{formatCurrency(q.discountTotal)}</dd>{sales.delivery.enabled && <><dt>Envío (incluido)</dt><dd className="text-right">{formatCurrency(Number(sales.deliveryFee.replace(",", ".")))}</dd></>}<dt className="font-semibold">Total a cobrar</dt><dd className="text-right text-lg font-bold">{formatCurrency(q.total)}</dd><dt>Pagos configurados</dt><dd className="text-right">{formatCurrency(sales.paymentTotals.assigned)}</dd></dl>
 {!sales.paymentTotals.isBalanced&&<p role="alert" className="text-destructive">Los pagos no coinciden con el total actualizado. Volvé al carrito para ajustarlos.</p>}
 {!q.canCommit && <p role="alert" className="text-destructive">No hay stock suficiente. Volvé al carrito para corregir las cantidades.</p>}
 {needsConsent && <label className="flex items-start gap-2 rounded-lg border border-amber-400 p-3 text-sm"><input type="checkbox" checked={sales.acceptBelowCost} disabled={disabled} onChange={e => sales.setAcceptBelowCost(e.target.checked)}/>Acepto registrar esta venta con la advertencia de bajo costo.</label>}
 <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={disabled} onClick={onClose}>Volver al carrito</Button><Button type="button" disabled={disabled || !q.canCommit || !sales.paymentTotals.isBalanced || !!needsConsent && !sales.acceptBelowCost} onClick={() => { if (sales.commercial.accept(q.signature))
            onConfirm(); }}>Confirmar y registrar venta</Button></div>
 </>}
 </DialogContent></Dialog>;
};
