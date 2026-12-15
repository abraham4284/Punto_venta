import {purchaseMath} from "../helpers/purchase-math.helper";
import {useRestockCartStore} from "../../stock/store/restockCart.store";
import { useCallback, useMemo, useRef, useState } from "react";
import type { AxiosError } from "axios";
import { toast } from "react-hot-toast";
import { createIdempotencyKey } from "@/helpers/idempotency.helper";
import {
  cancelPurchaseApi,
  createPurchaseApi,
  getPurchaseByIdApi,
  getPurchasesApi,
} from "../api/purchases.api";
import { usePurchaseCartStore } from "../store/purchaseCart.store";
import type {
  ApiErrorResponse,
  CreatePurchasePayload,
  FieldError,
  PaginatedPurchasesResponse,
  PurchaseFilters,
  PurchaseResponse,
  PurchaseWithDetailsResponse,
} from "../types";

const initialFilters: PurchaseFilters = {
  page: 1,
  limit: 10,
  purchaseNumber: "",
  idSupplier: null,
  idDeposit: null,
  status: null,
  startDate: "",
  endDate: "",
};

const initialPaginatedData: PaginatedPurchasesResponse = {
  purchases: [],
  pagination: {
    totalRecords: 0,
    currentPage: 1,
    totalPages: 1,
    limit: 10,
  },
  metrics: {
    total: 0,
    completed: 0,
    completedPercentage: 0,
    cancelled: 0,
    cancelledPercentage: 0,
    completedTotal: 0,
  },
};

const getApiErrors = (error: unknown, fallback: string) => {
  const axiosError = error as AxiosError<ApiErrorResponse>;

  return {
    message: axiosError.response?.data?.message || fallback,
    errors: axiosError.response?.data?.errors ?? [],
  };
};

export const usePurchases = () => {
  const cart = usePurchaseCartStore((state) => state.cart);
  const addToCart = usePurchaseCartStore((state) => state.addItem);
  const removeFromCart = usePurchaseCartStore((state) => state.removeItem);
  const updateCartItem = usePurchaseCartStore((state) => state.updateItem);
  const clearCart = usePurchaseCartStore((state) => state.clearCart);
  const [filters, setFilters] = useState<PurchaseFilters>(initialFilters);
  const [data, setData] =
    useState<PaginatedPurchasesResponse>(initialPaginatedData);
  const [selectedPurchase, setSelectedPurchase] =
    useState<PurchaseWithDetailsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cancelingId, setCancelingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([]);
  const submitLockRef = useRef(false);
  const currentPurchaseIdempotencyKeyRef = useRef<string | null>(null);

  const globalDiscount=usePurchaseCartStore(s=>s.globalDiscount);
  const totals=useMemo(()=>purchaseMath(cart,globalDiscount),[cart,globalDiscount]);
  const fetchPurchases = useCallback(async (nextFilters?: PurchaseFilters) => {
    try {
      const requestFilters = nextFilters ?? initialFilters;
      setLoading(true);
      setError(null);
      const response = await getPurchasesApi(requestFilters);
      const responseData = response.data.data;
      setData(responseData);
      setFilters(requestFilters);

      if (responseData.purchases.length === 0) {
        toast.error("No se encontraron compras con los criterios seleccionados");
      }
    } catch (error) {
      const result = getApiErrors(error, "No se pudieron cargar las compras");
      setError(result.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const changePage = (page: number) => {
    const safePage = Math.min(Math.max(page, 1), data.pagination.totalPages);
    void fetchPurchases({ ...filters, page: safePage });
  };

  const fetchPurchaseById = useCallback(async (idPurchase: number) => {
    try {
      setLoading(true);
      setError(null);
      const response = await getPurchaseByIdApi(idPurchase);
      setSelectedPurchase(response.data.data);
    } catch (error) {
      const result = getApiErrors(error, "No se pudo cargar la compra");
      setError(result.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const submitPurchase = async (
    payload: CreatePurchasePayload,
  ): Promise<{ status: boolean; message: string; errors?: FieldError[]; processing?: boolean }> => {
    if (submitLockRef.current) {
      return {
        status: false,
        processing: true,
        message: "La compra ya se esta procesando.",
      };
    }

    const submitScope=usePurchaseCartStore.getState();
    submitLockRef.current = true;
    currentPurchaseIdempotencyKeyRef.current =
      currentPurchaseIdempotencyKeyRef.current ?? createIdempotencyKey();

    try {
      setSaving(true);
      setFieldErrors([]);
      setError(null);
      const store=usePurchaseCartStore.getState();
      if(!navigator.locks)throw Error('Este navegador no permite el bloqueo de registro entre pestañas. Usá un navegador compatible.');
      const outcome=await navigator.locks.request(`cajora-purchase-submit:${store.idBusiness}:${store.idUser}`,async()=>{const active=usePurchaseCartStore.getState();if(active.idBusiness!==store.idBusiness||active.idUser!==store.idUser)throw Error('Cambió la sesión.');const attempt=active.begin(payload);return {response:await createPurchaseApi(attempt.payload,attempt.key),key:attempt.key};});
      const active=usePurchaseCartStore.getState();if(active.idBusiness!==store.idBusiness||active.idUser!==store.idUser||active.attempt?.key!==outcome.key)return {status:false,message:'La respuesta corresponde a otra sesión. Revisá el historial del negocio original.'};
      const response=outcome.response;
      currentPurchaseIdempotencyKeyRef.current=null;
      const receipt=usePurchaseCartStore.getState().complete();
      if(receipt)useRestockCartStore.getState().consume(receipt.planId,receipt.lines);

      return {
        status: true,
        message: response.data.message,
      };
    } catch (error) {
      const result = getApiErrors(error, "No se pudo registrar la compra");
      const axiosError = error as AxiosError<ApiErrorResponse>;

      const status=axiosError.response?.status;
      const active=usePurchaseCartStore.getState();
      if(active.authorized&&active.idBusiness===submitScope.idBusiness&&active.idUser===submitScope.idUser&&active.attempt){try{if(status&&status<500&&status!==408&&status!==429&&status!==409){currentPurchaseIdempotencyKeyRef.current=null;active.reject();}else active.uncertain();}catch{/* Preserve the frozen attempt if storage revision changed. */}}

      setError(result.message);
      setFieldErrors(result.errors);

      return {
        status: false,
        message: result.message,
        errors: result.errors,
      };
    } finally {
      submitLockRef.current = false;
      setSaving(false);
    }
  };

  const cancelPurchase = async (idPurchase: number) => {
    try {
      setCancelingId(idPurchase);
      setError(null);
      const response = await cancelPurchaseApi(idPurchase);
      const updated = response.data.data;

      setData((current) => ({
        ...current,
        purchases: current.purchases.map((purchase) =>
          purchase.idPurchase === idPurchase
            ? ({ ...purchase, status: "CANCELLED" } as PurchaseResponse)
            : purchase,
        ),
      }));
      setSelectedPurchase((current) =>
        current?.idPurchase === idPurchase ? updated : current,
      );
    } catch (error) {
      const result = getApiErrors(error, "No se pudo anular la compra");
      setError(result.message);
      toast.error(result.message);
    } finally {
      setCancelingId(null);
    }
  };

  const resetPurchases = useCallback(() => {
    submitLockRef.current = false;
    currentPurchaseIdempotencyKeyRef.current = null;
    setFilters(initialFilters);
    setData(initialPaginatedData);
    setSelectedPurchase(null);
    setLoading(false);
    setSaving(false);
    setCancelingId(null);
    setError(null);
    setFieldErrors([]);
  }, []);

  return {
    cart,
    totals,
    purchases: data.purchases,
    pagination: data.pagination,
    metrics: data.metrics,
    filters,
    selectedPurchase,
    loading,
    saving,
    cancelingId,
    error,
    fieldErrors,
    setFilters,
    addToCart,
    removeFromCart,
    updateCartItem,
    clearCart,
    fetchPurchases,
    changePage,
    fetchPurchaseById,
    submitPurchase,
    cancelPurchase,
    resetPurchases,
  };
};
