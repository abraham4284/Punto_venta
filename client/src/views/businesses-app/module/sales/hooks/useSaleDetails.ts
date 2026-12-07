import { saleCancellationError } from "../helpers/sale-cancellation.helpers";
import { useCallback, useRef, useState } from "react";
import type { AxiosError } from "axios";
import { cancelSale, getSaleByIdRequest } from "../api/sales.api";
import type { ApiErrorResponse, SaleWithDetailsResponse } from "../types";

export const useSaleDetails = () => {
  const requestSequence=useRef(0);
  const [sale, setSale] = useState<SaleWithDetailsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getSale = useCallback(async (idSale: string) => {
    const seq=++requestSequence.current;
    try {
      const saleId = Number(idSale);

      if (!Number.isInteger(saleId) || saleId <= 0) {
        setError("La venta indicada no es valida");
        return;
      }

      setLoading(true);
      setError(null);

      const response = await getSaleByIdRequest(saleId);

      if(seq!==requestSequence.current)return;
      setSale(response.data.data);
    } catch (error) {
      if(seq!==requestSequence.current)return;
      const axiosError = error as AxiosError<ApiErrorResponse>;
      setError(
        axiosError.response?.data?.message || "No se pudo cargar la venta",
      );
    } finally {
      if(seq===requestSequence.current)setLoading(false);
    }
  }, []);

  const refreshSale = useCallback(async (idSale: number) => {
    const seq=++requestSequence.current;
    try {
      setError(null);

      const response = await getSaleByIdRequest(idSale);
      if(seq!==requestSequence.current)return;
      setSale(response.data.data);
    } catch (error) {
      if(seq!==requestSequence.current)return;
      const axiosError = error as AxiosError<ApiErrorResponse>;
      setError(
        axiosError.response?.data?.message || "No se pudo actualizar la venta",
      );
    }
  }, []);

  // Honor the stored economic header for both legacy and per-line rounded v2 sales.
  const grossSubtotal=sale?.subtotal??0;

  const resetSaleDetails = useCallback(() => {
    requestSequence.current++;
    setSale(null);
    setLoading(false);
    setCanceling(false);
    setError(null);
  }, []);

  const cancelSaleAction = useCallback(async (idSale: number) => {
    try {
      setCanceling(true);
      setError(null);

      await cancelSale(idSale);

      setSale((currentSale) => {
        if (!currentSale||currentSale.idSale!==idSale) return currentSale;

        return {
          ...currentSale,
          status: "CANCELLED",
        };
      });
    } catch (error) {
      const axiosError = error as AxiosError<ApiErrorResponse>;
      setError(
        saleCancellationError(axiosError.response?.data?.message),
      );
    } finally {
      setCanceling(false);
    }
  }, []);

  return {
    sale,
    loading,
    canceling,
    error,
    getSale,
    refreshSale,
    cancelSaleAction,
    grossSubtotal,
    resetSaleDetails,
  };
};
