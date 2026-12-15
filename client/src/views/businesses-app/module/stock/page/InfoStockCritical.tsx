import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast, Toaster } from "react-hot-toast";
import { Meta } from "@/components/Meta";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCan } from "@/views/businesses-app/hooks/useCan";
import { useAuthStore } from "../../auth/store/auth.store";
import { useDeposits } from "../../deposits/hooks/useDeposits";
import { AddToPurchaseModal } from "../../purchases/components/modal/AddToPurchaseModal";
import { PurchaseCartSheet } from "../../purchases/components/sheet/PurchaseCartSheet";
import { usePurchaseCartStore } from "../../purchases/store/purchaseCart.store";
import type { ProductResponse } from "../../products/types/products.types";
import { CriticalMetrics, CriticalStockTable } from "../components";
import { RestockCartSheet } from "../components/critical/RestockCartSheet";
import { RestockFilter } from "../components/critical/RestockFilter";
import { useRestockReport } from "../hooks/useRestockReport";
import { useStockCategoryOptions } from "../hooks/useStockCategoryOptions";
import { useRestockCartStore } from "../store/restockCart.store";
import { restockKey } from "../helpers/restock.helpers";
import { exportToExcel, getInitialPurchaseQuantity, mapCriticalItemToProduct, mapCriticalItemToCartItem } from "../helpers/restock-excel.helper";
import type { CriticalStockReportResponse } from "../types/stock.types";

export const InfoStockCritical = () => {
  const navigate = useNavigate();
  const canCreatePurchase = useCan("purchases.create");
  const user = useAuthStore((state) => state.user);
  const businessName = user?.businessName ?? "Cajora";
  const { deposits, getDeposits, resetDeposits } = useDeposits();
  const report = useRestockReport(user?.idBusiness);
  const categories = useStockCategoryOptions(Boolean(user));
  const restock = useRestockCartStore();
  const items = restock.idBusiness === user?.idBusiness && restock.idUser === user?.idUser ? restock.items : [];
  const purchase = usePurchaseCartStore();
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [purchaseCartOpen, setPurchaseCartOpen] = useState(false);
  const [purchaseProduct, setPurchaseProduct] = useState<ProductResponse | null>(null);
  const [purchaseDepositId, setPurchaseDepositId] = useState<number | null>(null);
  const [purchaseQuantity, setPurchaseQuantity] = useState<number | null>(null);
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  useEffect(() => {
    void getDeposits();
    return () => resetDeposits();
  }, [getDeposits, resetDeposits]);
  const ensureSession = restock.ensureSession;
  useEffect(() => {
    if (user) ensureSession(user.idBusiness, user.idUser);
  }, [user, ensureSession]);
  const selectedRows = useMemo(() => report.data.filter((row) => selectedKeys.includes(restockKey(row))), [report.data, selectedKeys]);
  const addRestock = (rows: CriticalStockReportResponse[]) => {
    if (!user) return;
    const added = restock.add(user.idBusiness, user.idUser, rows);
    toast.success(`${added} agregados a reposición · ${rows.length - added} ya estaban en el carrito`);
    setSelectedKeys([]);
  };
  const openPurchase = (row: CriticalStockReportResponse) => {
    setPurchaseProduct(mapCriticalItemToProduct(row)); setPurchaseDepositId(row.idDeposit);
    setPurchaseQuantity(getInitialPurchaseQuantity(row)); setPurchaseModalOpen(true);
  };
  const addSelectedToPurchase = () => {
    if (selectedRows.some((row) => row.priceCost <= 0)) { toast.error("Hay productos seleccionados sin costo cargado."); return; }
    selectedRows.forEach((row) => purchase.addItem(mapCriticalItemToCartItem(row)));
    toast.success(`${selectedRows.length} productos agregados al carrito de compra`); setSelectedKeys([]);
  };
  return <>
    <Meta title="Reposición de inventario" />
    <main className="min-w-0 space-y-6 p-3 md:p-6">
      <section className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reposición de inventario</h1>
          <p className="text-muted-foreground">Identificá faltantes y acumulá una lista de reposición entre búsquedas.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button onClick={() => setCartOpen(true)}>Carrito de reposición ({items.length})</Button>
          {canCreatePurchase && <Button variant="outline" onClick={() => setPurchaseCartOpen(true)}>Carrito de compra ({purchase.cart.length})</Button>}
        </div>
      </section>
      <CriticalMetrics metrics={report.metrics} />
      <Card>
        <CardContent>
          <RestockFilter
            filters={report.filters}
            deposits={deposits}
            categories={categories}
            loading={report.loading}
            onApply={(filters) => { setSelectedKeys([]); report.apply(filters); }} />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="min-w-0 space-y-4">
          {report.error && <p role="alert" className="text-sm text-destructive">{report.error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!report.data.length || report.loading} onClick={() => exportToExcel(report.data, "todos")}>Excel - todos los resultados</Button>
            <Button
              variant="outline"
              disabled={!selectedRows.length || report.loading}
              onClick={() => exportToExcel(selectedRows, "seleccion")}>Excel - selección</Button>
          </div>
          {!!selectedRows.length && <section className="grid gap-3 rounded-lg border bg-muted/40 p-3 lg:flex lg:items-center lg:justify-between">
            <p className="text-sm font-medium">{selectedRows.length} registros seleccionados</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button onClick={() => addRestock(selectedRows)}>Agregar selección a reposición</Button>
              {canCreatePurchase && <Button variant="outline" onClick={addSelectedToPurchase}>Agregar a compra</Button>}</div>
          </section>}
          <CriticalStockTable
            data={report.data}
            loading={report.loading}
            canCreatePurchase={canCreatePurchase}
            selectedKeys={selectedKeys}

            restockKeys={items.map(restockKey)}
            onAddToRestock={(row) => addRestock([row])}

            onToggleRow={(row) => { const key = restockKey(row); setSelectedKeys((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key]); }}

            onToggleAll={() => { const keys = report.data.map(restockKey); setSelectedKeys(keys.every((key) => selectedKeys.includes(key)) ? [] : keys); }}

            onAddToPurchase={openPurchase} />
        </CardContent>
      </Card>
      <RestockCartSheet
        referenceRows={report.data}
        key={`${user?.idBusiness}-${user?.idUser}`}
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={items}
        businessName={businessName} />
      <AddToPurchaseModal
        isOpen={purchaseModalOpen}
        product={purchaseProduct}
        deposits={deposits}
        defaultDepositId={purchaseDepositId}
        defaultQuantity={purchaseQuantity}

        onClose={() => setPurchaseModalOpen(false)}
        onConfirm={(item) => { purchase.addItem(item); toast.success("Producto agregado al carrito de compra"); }} />
      <PurchaseCartSheet
        isOpen={purchaseCartOpen}
        cart={purchase.cart}
        canContinue={canCreatePurchase}
        onClose={() => setPurchaseCartOpen(false)}

        onContinue={() => { setPurchaseCartOpen(false); navigate("/admin/purchases"); }}
        onRemove={purchase.removeItem} />
    </main>
    <Toaster position="top-right" reverseOrder={false} />
  </>;
};
