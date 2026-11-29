import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import type { RestockItem } from "../../helpers/restock.helpers";
import { restockKey, restockNumber } from "../../helpers/restock.helpers";
import { useRestockCartStore } from "../../store/restockCart.store";
import { RestockPrintDialog } from "./RestockPrintDialog";

import { RestockPhoto } from "./RestockPhoto";

export const RestockCartSheet = ({ open, onClose, items, businessName }: {
  open: boolean; onClose: () => void; items: RestockItem[]; businessName: string;
}) => {
  const edit = useRestockCartStore((state) => state.edit);
  const remove = useRestockCartStore((state) => state.remove);
  const clear = useRestockCartStore((state) => state.clear);
  return <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
    <SheetContent className="w-full min-w-0 sm:max-w-xl">
      <SheetHeader>
        <SheetTitle>Carrito de reposición ({items.length})</SheetTitle>
        <SheetDescription>Lista de preparación de esta sesión. No modifica stock ni genera una compra.</SheetDescription>
      </SheetHeader>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4">
        {!items.length && <p className="text-sm text-muted-foreground">El carrito está vacío. Agregá productos desde los resultados.</p>}
        {items.map((item) => {
          const key = restockKey(item); return <article key={key} className="space-y-3 rounded-lg border p-3">
            <div className="flex gap-3">
              <RestockPhoto imageUrl={item.imageUrl} />
              <div className="min-w-0 flex-1 break-words">
                <p className="font-semibold">{item.productName}</p>
                <p className="text-xs text-muted-foreground">{item.categoryName || "Sin categoría"} · {item.depositName}</p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Eliminar ${item.productName} en ${item.depositName}`}
                onClick={() => remove(key)}>
                <Trash2 className="size-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Actual: {restockNumber(item.currentStock)} · Mínimo: {restockNumber(item.stockMin)} · Faltante: {restockNumber(item.shortageQuantity)}</p>
            <label className="grid gap-2 text-sm">Cantidad a comprar ({item.unitType})<Input
              aria-label={`Cantidad a comprar de ${item.productName} en ${item.depositName}`}
              inputMode={item.unitType === "UNIT" ? "numeric" : "decimal"}
              value={item.quantityDraft}
              aria-invalid={item.purchaseQuantity === null}
              aria-describedby={item.purchaseQuantity === null ? `restock-error-${key}` : undefined}
              onChange={(e) => edit(key, e.target.value)} />
            </label>
            {item.purchaseQuantity === null && <p id={`restock-error-${key}`} role="alert" className="text-xs text-destructive">Ingresá una cantidad mayor a cero{item.unitType === "UNIT" ? " y entera" : " con hasta 3 decimales"}.</p>}
          </article>;
        })}
      </div>
      <SheetFooter className="shrink-0">
        <RestockPrintDialog items={items} businessName={businessName} />
        {items.some((item) => item.purchaseQuantity === null) && <p role="status" className="text-sm text-destructive">Corregí las cantidades para imprimir.</p>}
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="outline" disabled={!items.length} />}>Vaciar carrito</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Vaciar el carrito de reposición?</AlertDialogTitle>
              <AlertDialogDescription>Se eliminarán todas las líneas y sus cantidades preparadas.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={clear}>Vaciar carrito</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetFooter>
    </SheetContent>
  </Sheet>;
};
