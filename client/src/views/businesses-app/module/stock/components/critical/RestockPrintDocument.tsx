import {formatCurrency} from "@/helpers/formatCurrency";
import {amount,budgetMath,money,Decimal} from "../../../purchases/helpers/purchase-math.helper";
import { BUSINESS_TIME_ZONE } from "@/helpers/businessDate";
import type { Ref } from "react";
import { createPortal } from "react-dom";
import { restockKey, restockNumber,restockMath } from "../../helpers/restock.helpers";
import type { RestockReport } from "../../helpers/restock.helpers";
import "./restock-print.css";

export const RestockSheet=({report,loadedImages}:{report:RestockReport;loadedImages:ReadonlySet<number>|null})=>{
 const photos=report.includePhotos!==false,total=report.purchaseTotals?.total??restockMath(report.items).total,b=budgetMath(report.budget??'',total);
 return <article className="restock-sheet"><header><strong>{report.businessName}</strong><h1>{report.kind==='purchase'?'Lista de compra':'Lista de reposición'}</h1><p>{report.createdAt.toLocaleString('es-AR',{timeZone:BUSINESS_TIME_ZONE,hourCycle:'h23'})} · {report.items.length} líneas</p><p>Planificación no fiscal · Proveedor: {report.supplier||'Sin seleccionar'}</p></header>
 <table><colgroup>{(photos?[10,30,16,9,13,9,13]:[35,20,10,13,10,12]).map((width,index)=><col key={index} style={{width:`${width}%`}}/>)}</colgroup><thead><tr>{[...(photos?['Foto']:[]),'Producto / código','Depósito / unidad','Cantidad','Costo unitario','Descuento','Subtotal'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{report.items.map((p,index)=>{const detail=report.purchaseTotals?.details.find(d=>d.idProduct===p.idProduct&&d.idDeposit===p.idDeposit),cost=amount(p.costDraft??'');return <tr key={restockKey(p)}>{photos&&<td>{p.imageUrl&&(loadedImages===null||loadedImages.has(index))?<img src={p.imageUrl} alt="" loading="eager" data-stock-image={index}/>:<span className="restock-no-image">Sin imagen</span>}</td>}<td><strong>{p.productName}</strong><br/>{p.barcode||'—'}<br/>{p.categoryName||'Sin categoría'}</td><td>{p.depositName}<br/>{p.unitType}{report.kind!=='purchase'&&<small><br/>Actual: {restockNumber(p.currentStock)} · Mínimo: {restockNumber(p.stockMin)} · Faltante: {restockNumber(p.shortageQuantity)}</small>}</td><td><strong>{p.purchaseQuantity===null?'Inválida':restockNumber(p.purchaseQuantity)}</strong></td><td>{cost===null?'Sin costo':formatCurrency(cost)}</td><td>{formatCurrency(detail?.discountAmount??0)}</td><td>{cost===null||p.purchaseQuantity===null?'Sin calcular':formatCurrency(detail?.subtotal??money(new Decimal(cost).mul(p.purchaseQuantity)))}</td></tr>;})}</tbody></table>
 <footer>{report.purchaseTotals&&<><p>Bruto: {formatCurrency(report.purchaseTotals.subtotal)}</p><p>Descuento de líneas: {formatCurrency(report.purchaseTotals.itemDiscount)} · Descuento general: {formatCurrency(report.purchaseTotals.globalDiscount)}</p></>}{report.purchaseTotals?.roundingAdjustment!==undefined&&report.purchaseTotals.roundingAdjustment!==0&&<p>Ajuste de redondeo: {formatCurrency(report.purchaseTotals.roundingAdjustment)}</p>}<p><strong>Total {report.kind==='purchase'?'del borrador':'estimado'}: {formatCurrency(total)}</strong></p>{b.budget!==null&&<><p>Presupuesto autorizado: {formatCurrency(b.budget)} · {b.excess>0?'EXCESO':'Saldo'}: {formatCurrency(b.excess>0?b.excess:b.remaining??0)}</p><p>No superar el presupuesto autorizado sin consultar al responsable de compras.</p></>}<p>Observaciones: {report.observation||'—'}</p></footer></article>;
};

export const RestockPrintDocument = ({ report, loadedImages, documentRef }: {
  report: RestockReport; loadedImages: ReadonlySet<number> | null; documentRef: Ref<HTMLDivElement>;
}) => createPortal(<div className="restock-print-root" data-ready={loadedImages !== null} ref={documentRef}>
  <style media="print">{`@page { size: A4 portrait; margin: 10mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8pt Arial; } }`}</style>
  <RestockSheet report={report} loadedImages={loadedImages} />
</div>, document.body);
