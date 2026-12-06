import { BUSINESS_TIME_ZONE } from "@/helpers/businessDate";
import type { Ref } from "react";
import { createPortal } from "react-dom";
import { restockKey, restockNumber } from "../../helpers/restock.helpers";
import type { RestockReport } from "../../helpers/restock.helpers";
import "./restock-print.css";

export const RestockSheet = ({ report, loadedImages }: { report: RestockReport; loadedImages: ReadonlySet<number> | null; }) => <article className="restock-sheet">
  <header>
    <strong>{report.businessName}</strong>
    <h1>Lista de reposición</h1>
    <p>{report.createdAt.toLocaleString("es-AR", { timeZone: BUSINESS_TIME_ZONE, hourCycle: "h23" })} · {report.items.length} líneas</p>
    <p>Stock de referencia al agregar cada producto. Cantidades preparadas para comprar.</p>
  </header>
  <table>
    <colgroup>{[11, 27, 22, 9, 9, 10, 12].map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
    <thead>
      <tr>{["Foto", "Producto / código", "Categoría / depósito", "Actual", "Mínimo", "Faltante", "A comprar"].map((label) => <th key={label} scope="col">{label}</th>)}</tr>
    </thead>
    <tbody>{report.items.map((item, index) => <tr key={restockKey(item)}>
      <td>{item.imageUrl && (loadedImages === null || loadedImages.has(index))
        ? <img src={item.imageUrl} alt="" loading="eager" data-stock-image={index} /> : <span className="restock-no-image">Sin imagen</span>}</td>
      <td>
        <strong>{item.productName}</strong>
        <br />{item.barcode || "—"}<br />{item.unitType}</td>
      <td>{item.categoryName || "Sin categoría"}<br />{item.depositName}</td>
      <td>{restockNumber(item.currentStock)}</td>
      <td>{restockNumber(item.stockMin)}</td>
      <td>{restockNumber(item.shortageQuantity)}</td>
      <td>
        <strong>{item.purchaseQuantity === null ? "Inválida" : restockNumber(item.purchaseQuantity)}</strong>
      </td>
    </tr>)}</tbody>
  </table>
  <footer>Observaciones: <div />
    <div />
  </footer>
</article>;

export const RestockPrintDocument = ({ report, loadedImages, documentRef }: {
  report: RestockReport; loadedImages: ReadonlySet<number> | null; documentRef: Ref<HTMLDivElement>;
}) => createPortal(<div className="restock-print-root" data-ready={loadedImages !== null} ref={documentRef}>
  <style media="print">{`@page { size: A4 portrait; margin: 10mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8pt Arial; } }`}</style>
  <RestockSheet report={report} loadedImages={loadedImages} />
</div>, document.body);
