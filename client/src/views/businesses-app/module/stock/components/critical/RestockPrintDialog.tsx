import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { RestockItem, RestockReport } from "../../helpers/restock.helpers";
import { prepareInventoryImages } from "../../helpers/stock-inventory.helper";
import { RestockPrintDocument } from "./RestockPrintDocument";

export const RestockPrintDialog = ({ items, businessName }: { items: RestockItem[]; businessName: string; }) => {
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState<RestockReport | null>(null);
  const [loaded, setLoaded] = useState<Set<number> | null>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  const valid = items.length > 0 && items.every((item) => item.purchaseQuantity !== null);
  useEffect(() => {
    if (!report || !documentRef.current) return;
    const controller = new AbortController();
    void prepareInventoryImages(Array.from(documentRef.current.querySelectorAll<HTMLImageElement>("img[data-stock-image]")), controller.signal)
      .then((ready) => { if (!controller.signal.aborted) setLoaded(ready); });
    return () => controller.abort();
  }, [report]);
  return <Dialog
    open={open}
    onOpenChange={(next) => {
      setOpen(next); setLoaded(null);
      setReport(next && valid ? { items: items.map((item) => ({ ...item })), businessName, createdAt: new Date() } : null);
    }}>
    <DialogTrigger render={<Button type="button" disabled={!valid} />}>Imprimir carrito de reposición</DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Lista de reposición</DialogTitle>
        <DialogDescription>Incluye todas las líneas del carrito con sus cantidades editadas.</DialogDescription>
      </DialogHeader>
      <p role="status">{loaded === null ? "Preparando imágenes…" : `${report?.items.length} líneas listas. Las fotos no disponibles se reemplazan por “Sin imagen”.`}</p>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cerrar</DialogClose>
        <Button disabled={!report || loaded === null} onClick={() => window.print()}>Imprimir / Guardar PDF</Button>
      </DialogFooter>
    </DialogContent>{open && report && <RestockPrintDocument report={report} loadedImages={loaded} documentRef={documentRef} />}
  </Dialog>;
};
