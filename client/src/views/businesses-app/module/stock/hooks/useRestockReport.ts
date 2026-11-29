import { useEffect, useMemo, useState } from "react";
import { getCriticalStockReportRequest } from "../api/stock.api";
import type { CriticalStockReportFilters, CriticalStockReportResponse } from "../types/stock.types";

export const useRestockReport = (idBusiness: number | undefined) => {
  const [filters, setFilters] = useState<CriticalStockReportFilters>({});
  const [data, setData] = useState<CriticalStockReportResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!idBusiness) return;
    const controller = new AbortController();
    void getCriticalStockReportRequest(filters, controller.signal).then(({ data: response }) => {
      if (!controller.signal.aborted) setData(response.data ?? []);
    }).catch(() => {
      if (!controller.signal.aborted) { setData([]); setError("No se pudo cargar el reporte. Volvé a aplicar los filtros para reintentar."); }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, idBusiness]);
  const scopedData = useMemo(() => data.filter((row) => row.idBusiness === idBusiness), [data, idBusiness]);
  const metrics = useMemo(() => ({
    totalRestockItems: scopedData.length,
    zeroStock: scopedData.filter((row) => row.alertStatus === "CRITICAL_ZERO").length,
    lowStock: scopedData.filter((row) => row.alertStatus === "CRITICAL_LOW").length,
    equalStock: scopedData.filter((row) => row.alertStatus === "CRITICAL_EQUAL").length
  }), [scopedData]);
  return {
    filters, data: scopedData, loading, error, metrics, apply: (next: CriticalStockReportFilters) => {
      setLoading(true); setError(""); setData([]); setFilters({ ...next });
    }
  };
};
