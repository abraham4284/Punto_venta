import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DepositResponse } from "../../../deposits/types/deposits.types";
import type { CriticalStockReportFilters, CriticalStockAlertStatus } from "../../types/stock.types";
import type { useStockCategoryOptions } from "../../hooks/useStockCategoryOptions";
import { StockCategoryPicker } from "../card/StockCategoryPicker";

export const RestockFilter = ({ filters, deposits, categories, loading, onApply }: {
  filters: CriticalStockReportFilters; deposits: DepositResponse[];
  categories: ReturnType<typeof useStockCategoryOptions>; loading: boolean;
  onApply: (filters: CriticalStockReportFilters) => void;
}) => {
  const [draft, setDraft] = useState({
    search: filters.search ?? "", idDeposit: String(filters.idDeposit ?? "ALL"),
    alertStatus: (filters.alertStatus ?? "ALL") as "ALL" | CriticalStockAlertStatus, categoryIds: filters.categoryIds ?? [],
    minQuantity: String(filters.minQuantity ?? ""), maxQuantity: String(filters.maxQuantity ?? "")
  });
  const [error, setError] = useState("");
  return <form
    className="grid min-w-0 gap-4"
    onSubmit={(event) => {
      event.preventDefault();
      const min = draft.minQuantity === "" ? null : Number(draft.minQuantity);
      const max = draft.maxQuantity === "" ? null : Number(draft.maxQuantity);
      if ([min, max].some((value) => value !== null && (!Number.isFinite(value) || value < 0)) || (min !== null && max !== null && min > max)) {
        setError("Revisá el rango: mínimo y máximo deben ser positivos o cero y mínimo no puede superar máximo."); return;
      }
      setError(""); onApply({
        search: draft.search.trim(), categoryIds: draft.categoryIds,
        idDeposit: draft.idDeposit === "ALL" ? null : Number(draft.idDeposit),
        alertStatus: draft.alertStatus === "ALL" ? null : draft.alertStatus as CriticalStockAlertStatus, minQuantity: min, maxQuantity: max
      });
    }}>
    <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <div className="grid min-w-0 gap-2">
        <Label htmlFor="restock-search">Producto / código</Label>
        <Input
          id="restock-search"
          maxLength={160}
          placeholder="Buscar por nombre o código…"
          value={draft.search}
          onChange={(e) => setDraft({ ...draft, search: e.target.value })} />
      </div>
      <StockCategoryPicker
        value={draft.categoryIds}
        onChange={(categoryIds) => setDraft({ ...draft, categoryIds })}
        categories={categories} />
      <div className="grid min-w-0 gap-2">
        <Label id="restock-deposit-label">Depósito</Label>
        <Select value={draft.idDeposit} onValueChange={(value) => setDraft({ ...draft, idDeposit: String(value) })}>
          <SelectTrigger aria-labelledby="restock-deposit-label" className="w-full min-w-0">
            <SelectValue>{draft.idDeposit === "ALL" ? "Todos los depósitos" : deposits.find((d) => String(d.idDeposit) === draft.idDeposit)?.name ?? "Depósito seleccionado"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Todos los depósitos</SelectItem>{deposits.filter((d) => d.isActive).map((d) => <SelectItem key={d.idDeposit} value={String(d.idDeposit)}>{d.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="grid min-w-0 gap-2">
        <Label id="restock-status-label">Estado crítico</Label>
        <Select
          value={draft.alertStatus}
          onValueChange={(value) => setDraft({ ...draft, alertStatus: (value ?? "ALL") as "ALL" | CriticalStockAlertStatus })}>
          <SelectTrigger aria-labelledby="restock-status-label" className="w-full min-w-0">
            <SelectValue>{{ ALL: "Todos los estados", CRITICAL_ZERO: "Sin stock", CRITICAL_LOW: "Bajo mínimo", CRITICAL_EQUAL: "En el mínimo" }[draft.alertStatus]}</SelectValue>
          </SelectTrigger>
          <SelectContent>{[["ALL", "Todos los estados"], ["CRITICAL_ZERO", "Sin stock"], ["CRITICAL_LOW", "Bajo mínimo"], ["CRITICAL_EQUAL", "En el mínimo"]].map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {(["minQuantity", "maxQuantity"] as const).map((field) => <div className="grid min-w-0 gap-2" key={field}>
        <Label htmlFor={`restock-${field}`}>{field === "minQuantity" ? "Cantidad mínima" : "Cantidad máxima"}</Label>
        <Input
          id={`restock-${field}`}
          type="number"
          step="any"
          min="0"
          value={draft[field]}
          onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
          placeholder="Sin límite adicional" />
      </div>)}
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={loading}>Aplicar filtros</Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setDraft({ search: "", categoryIds: [], idDeposit: "ALL", alertStatus: "ALL", minQuantity: "", maxQuantity: "" }); setError(""); onApply({});
        }}>Limpiar filtros</Button>
    </div>
    <p className="text-xs text-muted-foreground">Solo productos activos con stock actual menor o igual al mínimo en depósitos activos. Los filtros no modifican el carrito.</p>
  </form>;
};
