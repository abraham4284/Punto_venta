import { CommercialBundleDialog } from "../components/create/CommercialBundleDialog";
import { CommercialSaleReview } from "../components/create/CommercialSaleReview";
import { saleHistoryPath } from "../../commercial/helpers/commercial-ux.helpers";
import { CommercialPOSPanel } from "../components/create/CommercialPOSPanel";
import { useAuthStore } from "../../auth/store/auth.store";
import { usePendingCommercialSale } from "../hooks/usePendingCommercialSale";
import { useBusinesses } from "../../businesses/hooks/useBusinesses";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { toast, Toaster } from "react-hot-toast";
import { Meta } from "@/components/Meta";
import { ViewLoadingState } from "@/components/loading/ViewLoadingState";
import { ViewProcessingOverlay } from "@/components/loading/ViewProcessingOverlay";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCan } from "@/views/businesses-app/hooks/useCan";
import type { Customer } from "../../customers/types/customers.types";
import { useCustomers } from "../../customers/hooks/useCustomers";
import type { DepositResponse } from "../../deposits/types/deposits.types";
import { useDeposits } from "../../deposits/hooks/useDeposits";
import { usePaymentMethods } from "../../payment-methods/hooks/usePaymentMethods";
import { getDeliveryUsersForSaleRequest } from "../api/sales.api";
import {
  POSHotkeysLegend,
  ProductEntrySection,
  SaleCartSection,
  SaleCheckoutPanel,
  SaleContextSection,
  SaleDeliverySection,
  SalePaymentsSection,
  SearchProductModal,
  SaleSuccessModal,
} from "../components";
import { getFieldError, mapZodErrors } from "../helpers/createSale.helpers";
import { useSaleCashSession, useSales, useSalesHotkeys } from "../hooks";
import type { DeliveryUserOption } from "../types";
import { createSaleFormSchema } from "../validations/sales.validations";

const CreateSaleContent = () => {
  const navigate = useNavigate();
  const canViewCash = useCan("cash.view");
  const canViewSales=useCan("sales.view"),canBundles=useCan("bundles.view");
  const [isBundleOpen,setBundleOpen]=useState(false),[isReviewOpen,setReviewOpen]=useState(false);
  const { business, getBusiness, loading: businessLoading } = useBusinesses();
  const [pricingRefreshFailed, setPricingRefreshFailed] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [barcodeSearch, setBarcodeSearch] = useState("");
  const [deliveryUsers, setDeliveryUsers] = useState<DeliveryUserOption[]>([]);
  const [deliveryUsersLoading, setDeliveryUsersLoading] = useState(false);
  const [initialDataLoaded, setInitialDataLoaded] = useState(false);
  const [initialViewResolved, setInitialViewResolved] = useState(false);
  const defaultDepositWasSelected = useRef(false);
  const checkoutLockRef = useRef(false);
  const [checkingCheckout, setCheckingCheckout] = useState(false);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);

  const {
    customers,
    getCustomers,
    resetCustomers,
    loading: customersLoading,
  } = useCustomers();
  const {
    deposits,
    getDeposits,
    resetDeposits,
    loading: depositsLoading,
  } = useDeposits();
  const {
    activePaymentMethods,
    getPaymentMethods,
    loading: paymentMethodsLoading,
  } = usePaymentMethods();
  const {
    currentSession,
    loading: cashLoading,
    error: cashError,
    refreshCurrentSession,
  } = useSaleCashSession();
  const sales=useSales({ business, customers });
  const {
    commercialMode,commercialBlockReason,unresolved,conflict,bundles,
    header,
    delivery,
    payments,
    cart,
    products,
    totals,
    paymentTotals,
    priceType,
    isSaleCompleted,
    loadingProducts,
    saving,
    error,
    fieldErrors,
    isOpenSuccessModal,
    newSaleId,
    newSaleNumber,
    pricing,
    pricingBlockReason,
    pricingNeedsRefresh,
    acknowledgePricingRefresh,
    fetchProductsByDeposit,
    updateHeaderField,
    updateDeliveryField,
    toggleDelivery,
    updatePaymentField,
    addPaymentRow,
    removePaymentRow,
    changeDeposit,
    addToCart,
    removeFromCart,
    unitPriceDrafts, updateItemManualUnitPrice, finishItemPriceEdit, resetItemManualUnitPrice,
    updateItemQuantity,
    updateItemDiscountPercent,
    setGlobalDiscountPercent,
    submitSale,
    setValidationErrors,
    resetSaleState,
  } = sales;

  const previousTier=useRef(pricing.effectivePricingType);
  useEffect(()=>{if(previousTier.current!==pricing.effectivePricingType){previousTier.current=pricing.effectivePricingType;if(commercialMode)toast("Cambió la condición de precios. Se restablecieron los precios manuales; revisá la nueva cotización.");}},[pricing.effectivePricingType,commercialMode]);
  const activeDeposits = useMemo(() => {
    return deposits.filter((deposit) => deposit.isActive);
  }, [deposits]);

  const activeCustomers = useMemo(() => {
    return customers.filter((customer) => customer.isActive);
  }, [customers]);

  const selectedCustomer = useMemo(() => {
    if (!header.idCustomer) return null;

    return (
      customers.find((customer) => customer.idCustomer === header.idCustomer) ??
      null
    );
  }, [customers, header.idCustomer]);

  const hasSelectedPaymentMethod = useMemo(() => {
    return payments.some((payment) => Boolean(payment.idPaymentMethod));
  }, [payments]);

  usePendingCommercialSale(unresolved||(commercialMode&&saving));
  const canReviewQuote=!!sales.commercial.quote?.canCommit&&!sales.commercial.loading&&!sales.commercial.error;
  const disabledReason = useMemo(() => {
    if(commercialMode&&unresolved)return conflict?"Revisá el historial para resolver el conflicto de clave.":null;
    if(commercialMode&&commercialBlockReason&&!(canReviewQuote&&!sales.commercial.accepted))return commercialBlockReason;
    if (isSaleCompleted) return "La venta ya fue registrada.";
    if (pricingRefreshFailed) return "Actualizá los datos de precios antes de continuar.";
    if (pricingBlockReason) return pricingBlockReason;
    if (!currentSession || currentSession.status !== "OPEN") {
      return "Debes abrir una caja antes de registrar una venta.";
    }
    if (!header.idDeposit) return "Selecciona un depósito.";
    if (cart.length === 0&&(!commercialMode||!bundles.length)) return "Agrega al menos un producto o combo.";
    if (!hasSelectedPaymentMethod) return "Selecciona un método de pago.";
    if (!paymentTotals.isBalanced) {
      return "La suma de pagos debe coincidir con el total.";
    }

    return null;
  }, [
    canReviewQuote,sales.commercial.accepted,commercialMode,commercialBlockReason,unresolved,conflict,bundles.length,
    cart.length,
    currentSession,
    hasSelectedPaymentMethod,
    header.idDeposit,
    isSaleCompleted,
    paymentTotals.isBalanced,
    pricingBlockReason,
    pricingRefreshFailed,
  ]);

  const submitDisabled = saving || checkingCheckout || Boolean(disabledReason);
  const isPreparingSaleView =
    !initialViewResolved &&
    (!initialDataLoaded ||
      businessLoading ||
      customersLoading ||
      depositsLoading ||
      paymentMethodsLoading ||
      deliveryUsersLoading ||
      cashLoading);

  useEffect(() => {
    let isMounted = true;

    const fetchDeliveryUsers = async () => {
      setDeliveryUsersLoading(true);

      try {
        const response = await getDeliveryUsersForSaleRequest();

        if (isMounted) {
          setDeliveryUsers(response.data.data ?? []);
        }
      } catch {
        if (isMounted) {
          setDeliveryUsers([]);
        }
      } finally {
        if (isMounted) {
          setDeliveryUsersLoading(false);
        }
      }
    };

    void Promise.allSettled([
      getBusiness(),
      getCustomers(),
      getDeposits(),
      getPaymentMethods(true),
      fetchDeliveryUsers(),
    ]).finally(() => {
      if (isMounted) {
        setInitialDataLoaded(true);
      }
    });

    return () => {
      isMounted = false;
      resetCustomers();
      resetDeposits();
    };
  }, [
    getBusiness,
    getCustomers,
    getDeposits,
    getPaymentMethods,
    resetCustomers,
    resetDeposits,
  ]);

  useEffect(() => {
    if (isPreparingSaleView || initialViewResolved) return;

    const timeoutId = window.setTimeout(() => {
      setInitialViewResolved(true);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [initialViewResolved, isPreparingSaleView]);

  useEffect(() => {
    const nextCashSessionId = currentSession?.idCashSession ?? null;

    if (header.idCashSession !== nextCashSessionId) {
      updateHeaderField("idCashSession", nextCashSessionId);
    }
  }, [currentSession?.idCashSession, header.idCashSession, updateHeaderField]);

  useEffect(() => {
    if (payments[0]?.idPaymentMethod || activePaymentMethods.length === 0) {
      return;
    }

    const defaultPaymentMethod = activePaymentMethods.find((paymentMethod) => {
      return paymentMethod.isDefault;
    });
    const selectedPaymentMethod = defaultPaymentMethod ?? activePaymentMethods[0];

    updatePaymentField(
      payments[0].id,
      "idPaymentMethod",
      selectedPaymentMethod.idPaymentMethod,
    );
  }, [activePaymentMethods, payments, updatePaymentField]);

  useEffect(() => {
    if (!delivery.enabled || !selectedCustomer) return;

    if (!delivery.recipientName.trim()) {
      updateDeliveryField("recipientName", selectedCustomer.fullName);
    }

    if (!delivery.recipientPhone.trim() && selectedCustomer.phone) {
      updateDeliveryField("recipientPhone", selectedCustomer.phone);
    }

    if (!delivery.deliveryAddress.trim() && selectedCustomer.address) {
      updateDeliveryField("deliveryAddress", selectedCustomer.address);
    }
  }, [
    delivery.deliveryAddress,
    delivery.enabled,
    delivery.recipientName,
    delivery.recipientPhone,
    selectedCustomer,
    updateDeliveryField,
  ]);

  useEffect(() => {
    if (
      defaultDepositWasSelected.current ||
      header.idDeposit
    ) {
      return;
    }

    const defaultDeposit = deposits.find((deposit) => {
      return deposit.isActive && deposit.isDefault;
    });

    if (!defaultDeposit) return;

    const timeoutId = window.setTimeout(() => {
      defaultDepositWasSelected.current = true;
      void changeDeposit(defaultDeposit.idDeposit);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [changeDeposit, deposits, header.idDeposit]);

  useEffect(() => {
    if (!header.idDeposit || !currentSession) return;

    const timeoutId = window.setTimeout(() => {
      barcodeInputRef.current?.focus();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [currentSession, header.idDeposit]);

  const handleCustomerSelect = (customer: Customer) => {
    updateHeaderField("idCustomer", customer.idCustomer);
  };

  const handleDepositSelect = useCallback(
    async (deposit: DepositResponse) => {
      const changed = await changeDeposit(deposit.idDeposit);

      if (!changed) return;
    },
    [changeDeposit],
  );

  const handleDeliveryToggle = useCallback(
    (enabled: boolean) => {
      if (!enabled && payments.some((payment) => payment.status === "PENDING")) {
        toast.error(
          "No podés quitar la entrega mientras existan pagos pendientes. Cambialos a Confirmado o mantené la entrega.",
          { id: "delivery-payment-status" },
        );
        return;
      }

      toggleDelivery(enabled);
    },
    [payments, toggleDelivery],
  );

  const resetSale = () => {
    setIsCustomerModalOpen(false);
    setBarcodeSearch("");
    defaultDepositWasSelected.current = false;
    resetSaleState();
  };

  const handleViewSaleDetails = (idSale: number) => {
    resetSale();
    navigate(`/admin/sales/${idSale}`);
  };

  const handleBarcodeSubmit = useCallback(() => {
    if (unresolved||saving||checkingCheckout)return;
    if (isSaleCompleted) {
      toast("La venta ya fue registrada. Inicia una nueva venta para continuar.", {
        id: "sale-completed-warning",
      });
      return;
    }

    const barcode = barcodeSearch.trim();

    if (!barcode) return;

    if (!header.idDeposit) {
      toast.error("Selecciona un depósito para escanear productos");
      return;
    }

    if (!currentSession) {
      toast.error("Debes abrir una caja antes de registrar una venta");
      return;
    }

    if (loadingProducts) {
      toast.error("Espera a que se carguen los productos del depósito");
      return;
    }

    const product = products.find((item) => {
      return item.isActive && item.barcode?.trim() === barcode;
    });

    if (!product || product.stockQuantity <= 0) {
      toast.error(
        "Este producto no existe o no está disponible en este depósito",
      );
      setBarcodeSearch("");
      return;
    }

    if (
      pricing.requiresWholesalePrice &&
      (product.priceWholesale === null || product.priceWholesale <= 0)
    ) {
      toast.error("Este producto no tiene precio mayorista cargado");
      setBarcodeSearch("");
      return;
    }

    const existingItem = cart.find((item) => {
      return item.idProduct === product.idProduct;
    });
    const currentQuantity = existingItem?.quantity ?? 0;

    if (currentQuantity + 1 > product.stockQuantity) {
      toast.error("No hay stock suficiente para sumar otra unidad");
      setBarcodeSearch("");
      return;
    }

    if (!addToCart([{ product, quantity: 1 }])) return;
    toast.success(`${product.name} agregado al carrito`);
    setBarcodeSearch("");
  }, [
    unresolved,saving,checkingCheckout,
    addToCart,
    barcodeSearch,
    cart,
    currentSession,
    header.idDeposit,
    isSaleCompleted,
    loadingProducts,
    pricing.requiresWholesalePrice,
    products,
  ]);

  const handleOpenProductSearch = useCallback(() => {
    if (unresolved||saving||checkingCheckout)return;
    if (isSaleCompleted) {
      toast("La venta ya fue registrada. Inicia una nueva venta para continuar.", {
        id: "sale-completed-warning",
      });
      return;
    }

    if (!header.idDeposit) {
      toast.error("Selecciona un depósito para buscar productos");
      return;
    }

    if (!currentSession) {
      toast.error("Debes abrir una caja antes de registrar una venta");
      return;
    }

    setIsProductModalOpen(true);
  }, [currentSession, header.idDeposit, isSaleCompleted,unresolved,saving,checkingCheckout]);

  const refreshPricingContext = useCallback(async () => {
    const results = await Promise.allSettled([getBusiness(), getCustomers(), header.idDeposit ? fetchProductsByDeposit(header.idDeposit) : Promise.resolve([])]);
    const success = results.every((result) => result.status === "fulfilled")
      && results[0].status === "fulfilled" && Boolean(results[0].value)
      && results[2].status === "fulfilled" && results[2].value !== undefined;
    setPricingRefreshFailed(!success);
    if (success) acknowledgePricingRefresh();
    return success;
  }, [getBusiness, getCustomers, header.idDeposit, fetchProductsByDeposit, acknowledgePricingRefresh]);

  const handleSubmit = useCallback(async () => {
    if(commercialMode){
      if(checkoutLockRef.current||isSaleCompleted)return;
      if(!unresolved){const q=sales.commercial.quote;if(!q||!q.canCommit||!paymentTotals.isBalanced||pricingBlockReason||pricingRefreshFailed){toast.error(disabledReason??"Verificá precios, stock y pagos antes de confirmar.");return;}if(!sales.commercial.isAccepted(q)){setReviewOpen(true);return;}}
      checkoutLockRef.current=true;setCheckingCheckout(true);
      try{const session=unresolved?currentSession:await refreshCurrentSession();if(!unresolved&&(!session||session.status!=="OPEN")){toast.error("Debes abrir una caja antes de registrar la venta.");return;}
        const result=await submitSale(session?.idCashSession);if(!result.status){toast.error(result.message);if("refreshPricing" in result&&result.refreshPricing)await refreshPricingContext();if("reviewRequired" in result&&result.reviewRequired)setReviewOpen(true);}else {void getCustomers();}
      }finally{checkoutLockRef.current=false;setCheckingCheckout(false);}return;
    }
    if (isSaleCompleted) {
      toast("La venta ya fue registrada. Inicia una nueva venta para continuar.", {
        id: "sale-completed-warning",
      });
      return;
    }

    if (pricingBlockReason || pricingRefreshFailed) {
      toast.error(pricingBlockReason ?? "Actualizá los datos de precios antes de continuar.");
      return;
    }
    if (checkoutLockRef.current) return;
    checkoutLockRef.current = true;
    setCheckingCheckout(true);
    try {
      const latestSession = await refreshCurrentSession();

      if (!latestSession || latestSession.status !== "OPEN") {
        updateHeaderField("idCashSession", null);
        toast.error("Debes abrir una caja antes de registrar una venta.");
        return;
      }

      updateHeaderField("idCashSession", latestSession.idCashSession);

      createSaleFormSchema.parse({
        idCustomer: header.idCustomer ? header.idCustomer : null,
        idDeposit: header.idDeposit,
        idCashSession: latestSession.idCashSession,
        items: cart.map((item) => ({
          idProduct: item.idProduct,
          quantity: item.quantity,
          unitType: item.unitType,
          stockQuantity: item.stockQuantity,
          unitPrice: item.unitPrice,
          discount: item.discountAmount,
          total: item.total,
        })),
        payments: payments
          .filter((payment) => payment.idPaymentMethod)
          .map((payment) => ({
            idPaymentMethod: Number(payment.idPaymentMethod),
            amount:
              payments.length === 1 && !payment.amount.trim()
                ? totals.total
                : Number(payment.amount),
            status: payment.status,
          })),
        delivery: {
          ...delivery,
          enabled: delivery.enabled,
          recipientName: delivery.recipientName,
          deliveryAddress: delivery.deliveryAddress,
          deliveryReference: delivery.deliveryReference,
        },
      });

      if (!paymentTotals.isBalanced) {
        setValidationErrors({
          payments: "La suma de los pagos debe coincidir con el total de la venta",
        });
        return;
      }

      const result = await submitSale(latestSession.idCashSession);
      if (!result.status) {
        toast.error(result.message);
        if ("refreshPricing" in result && result.refreshPricing) {
          const refreshed = await refreshPricingContext();
          toast(refreshed ? "Se actualizaron política, cliente y productos. Revisá el carrito y los pagos antes de confirmar." : "No se pudieron actualizar los datos. Reintentá la carga antes de confirmar.");
        }
      } else if ("data" in result && result.data?.pricingType === "WHOLESALE") {
        try { await getCustomers(); }
        catch { setPricingRefreshFailed(true); toast.error("La venta se registró. Actualizá Clientes antes de iniciar otra venta."); }
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        setValidationErrors(mapZodErrors(error));
      }
    } finally {
      checkoutLockRef.current = false;
      setCheckingCheckout(false);
    }
  }, [
    commercialMode,unresolved,currentSession,sales.commercial,disabledReason,
    cart,
    delivery,
    header.idCustomer,
    header.idDeposit,
    isSaleCompleted,
    paymentTotals.isBalanced,
    payments,
    refreshCurrentSession,
    setValidationErrors,
    submitSale,
    totals.total,
    pricingBlockReason,
    pricingRefreshFailed,
    refreshPricingContext,
    getCustomers,
    updateHeaderField,
  ]);

  useSalesHotkeys({
    onOpenSearch: handleOpenProductSearch,
    onFinalizeSale: () => {
      void handleSubmit();
    },
    isCartEmpty: cart.length === 0&&(!commercialMode||!bundles.length),
    isLoading: saving || checkingCheckout,
    isBlocked: isOpenSuccessModal || isSaleCompleted || unresolved || isBundleOpen || isReviewOpen,
    blockedMessage:isBundleOpen||isReviewOpen?"Cerrá el diálogo actual para continuar con la venta.":undefined,
  });

  return (
    <>
      <Meta title="Nueva Venta" />
      <main className="relative min-h-full space-y-6 bg-background p-2 md:p-6">
        <section className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Nueva venta</h1>
            <p className="text-muted-foreground">
              Punto de venta rápido para escáner, carrito, pagos y entrega.
            </p>
          </div>
          <POSHotkeysLegend />
        </section>

        {isPreparingSaleView ? (
          <ViewLoadingState
            message="Preparando punto de venta..."
            description="Cargando caja, depósitos y configuración."
          />
        ) : (
          <>
            {(saving || checkingCheckout) && (
              <ViewProcessingOverlay
                message="Procesando venta..."
                description="Registrando la operación y actualizando el stock."
              />
            )}

            {!cashLoading && !currentSession && (
              <Card className="border-amber-200 bg-amber-50">
                <CardContent className="flex flex-col justify-between gap-3 p-4 md:flex-row md:items-center">
                  <div>
                    <p className="font-semibold text-amber-950">
                      Debes abrir una caja antes de registrar una venta.
                    </p>
                    <p className="text-sm text-amber-900/80">
                      El sistema exige que toda venta pertenezca a una sesión
                      de caja abierta.
                    </p>
                    {cashError && (
                      <p className="mt-1 text-sm text-amber-900">
                        {cashError}
                      </p>
                    )}
                  </div>
                  {canViewCash && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => navigate("/admin/cash")}
                    >
                      Ir a caja
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}

            {(!business || pricingNeedsRefresh || pricingRefreshFailed || (commercialMode&&sales.commercial.error)) && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 p-3 text-sm">
              <p>No se pudo validar la configuración de precios. Actualizá los datos antes de registrar la venta.</p>
              <Button type="button" variant="outline" disabled={businessLoading || customersLoading || loadingProducts || saving} onClick={() => { void refreshPricingContext(); }}>Actualizar datos de precios</Button>
            </div>}
            <fieldset disabled={saving||checkingCheckout||unresolved} className="min-w-0 space-y-4">
            <div className="grid gap-2"><span className="text-sm font-medium">Modalidad de venta</span><div className="flex flex-wrap gap-2">{[false,true].map(mode=><label key={String(mode)} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-3 text-sm ${commercialMode===mode?"border-primary bg-primary/5 font-semibold":"bg-card"}`}><input type="radio" name="sale-mode" id={mode?"commercial-pos-mode":"usual-pos-mode"} checked={commercialMode===mode} onChange={()=>{if((cart.length||bundles.length)&&!window.confirm("Cambiar modalidad reiniciará el carrito y sus descuentos. Se conservarán cliente, pagos y entrega para revisión. ¿Continuar?"))return;sales.switchCommercialMode(mode);}}/>{mode?"Combos y promociones":"Venta habitual"}</label>)}</div><small className="text-muted-foreground">{commercialMode?"Agregá productos y combos. Las ofertas vigentes se aplican automáticamente.":"Venta con los precios y descuentos habituales."}</small></div>
            <SaleContextSection
              cashSession={currentSession}
              selectedCustomer={selectedCustomer}
              selectedDepositId={header.idDeposit}
              isCustomerModalOpen={isCustomerModalOpen}
              customers={activeCustomers}
              deposits={activeDeposits}
              depositError={getFieldError(fieldErrors, "idDeposit")}
              onOpenCustomerModal={() => setIsCustomerModalOpen(true)}
              onCloseCustomerModal={() => setIsCustomerModalOpen(false)}
              onCustomerClear={() => {
                updateHeaderField("idCustomer", null);
              }}
              onCustomerSelect={handleCustomerSelect}
              onDepositSelect={(deposit) => {
                void handleDepositSelect(deposit);
              }}
            />

            <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
              <section className="min-w-0 space-y-5">
                <ProductEntrySection
                  additionalAction={commercialMode?(canBundles?<Button id="add-commercial-bundle" type="button" variant="outline" disabled={!header.idDeposit||loadingProducts||saving||checkingCheckout||unresolved||isSaleCompleted} onClick={()=>setBundleOpen(true)}>Agregar combo</Button>:<span className="self-center text-xs text-muted-foreground">Pedí acceso a combos al administrador.</span>):undefined}
                  barcode={barcodeSearch}
                  pricingType={pricing.effectivePricingType}
                  pricing={pricing}
                  business={business}
                  customer={selectedCustomer}
                  disabled={
                    !header.idDeposit || !currentSession || isSaleCompleted
                  }
                  loadingProducts={loadingProducts}
                  inputRef={barcodeInputRef}
                  onBarcodeChange={setBarcodeSearch}
                  onBarcodeSubmit={handleBarcodeSubmit}
                  onOpenProductSearch={handleOpenProductSearch}
                />

                {commercialMode?<CommercialPOSPanel sales={sales} disabled={saving||checkingCheckout||unresolved||isSaleCompleted}/>:<SaleCartSection
                  pricingType={pricing.effectivePricingType} unitPriceDrafts={unitPriceDrafts}
                  disabled={saving || checkingCheckout || isSaleCompleted}
                  onUnitPriceChange={updateItemManualUnitPrice} onUnitPriceBlur={finishItemPriceEdit} onUnitPriceReset={resetItemManualUnitPrice}
                  items={cart}
                  errors={fieldErrors}
                  subtotal={totals.subtotal}
                  discountPercent={header.discountPercent}
                  discountTotal={totals.discountTotal}
                  onQuantityChange={updateItemQuantity}
                  onDiscountPercentChange={updateItemDiscountPercent}
                  onRemove={removeFromCart}
                  onGlobalDiscountPercentChange={setGlobalDiscountPercent}
                />}
              </section>

              <section className="min-w-0 space-y-4">
                <SaleCheckoutPanel
                  commercial={commercialMode?{status:sales.commercial.error?"No se pudieron verificar los precios y stock":sales.commercial.quote?"Precios y stock verificados":sales.commercial.loading?"Verificando precios y stock…":"Agregá productos o revisá los datos para verificar el total",pending:!sales.commercial.quote,previousTotal:sales.commercial.lastVerified?.total??null,deliveryFee:delivery.enabled?Number(sales.deliveryFee.replace(",",".")):0,accepted:sales.commercial.accepted,onRefresh:()=>void sales.commercial.refresh()}:undefined}
                  totals={totals}
                  paymentTotals={paymentTotals}
                  observation={header.observation}
                  error={error}
                  saving={saving}
                  disabled={submitDisabled}
                  disabledReason={disabledReason}
                  isSaleCompleted={isSaleCompleted}
                  onObservationChange={(value) =>
                    updateHeaderField("observation", value)
                  }
                  onSubmit={() => {
                    void handleSubmit();
                  }}
                  onReset={resetSale}
                />

                {commercialMode&&!sales.commercial.quote?<p role="status" className="rounded-lg border p-3 text-sm">Pagos conservados. Esperá la verificación del total para revisarlos.</p>:<SalePaymentsSection
                  payments={payments}
                  paymentMethods={activePaymentMethods}
                  paymentMethodsLoading={paymentMethodsLoading}
                  totals={paymentTotals}
                  hasDelivery={delivery.enabled}
                  disabled={isSaleCompleted || saving || checkingCheckout}
                  errors={fieldErrors}
                  onAddPayment={addPaymentRow}
                  onRemovePayment={removePaymentRow}
                  onPaymentChange={updatePaymentField}
                />}

                <SaleDeliverySection
                  delivery={delivery}
                  deliveryUsers={deliveryUsers}
                  loadingUsers={deliveryUsersLoading}
                  disabled={isSaleCompleted || saving || checkingCheckout}
                  errors={fieldErrors}
                  onToggle={handleDeliveryToggle}
                  onDeliveryChange={updateDeliveryField}
                />
              </section>
            </div>

            </fieldset>
            {unresolved&&<div role="alert" className="grid gap-3 rounded-lg border border-amber-500 p-4"><p>Resultado pendiente de resolución. No modifiques ni abandones esta venta. No hay recuperación después de cerrar la pestaña; la misma clave y cuerpo se conservan en memoria.</p><Button disabled={saving||checkingCheckout||conflict} onClick={()=>void handleSubmit()}>Reintentar exactamente la operación pendiente</Button>{canViewSales?<Button type="button" variant="outline" onClick={()=>window.open(saleHistoryPath,"_blank","noopener,noreferrer")}>Revisar historial en otra pestaña</Button>:<p>Consultá al encargado para revisar el historial antes de iniciar otra venta.</p>}</div>}
            {isBundleOpen&&commercialMode&&canBundles&&<CommercialBundleDialog sales={sales} onClose={()=>setBundleOpen(false)}/>}
            {isReviewOpen&&commercialMode&&!unresolved&&<CommercialSaleReview sales={sales} disabled={saving||checkingCheckout} onClose={()=>setReviewOpen(false)} onConfirm={()=>{setReviewOpen(false);void handleSubmit();}}/>}
            <SearchProductModal
              isOpen={isProductModalOpen}
              products={products}
              priceType={priceType}
              requireWholesalePrice={pricing.requiresWholesalePrice}
              loading={loadingProducts}
              onClose={() => setIsProductModalOpen(false)}
              onConfirm={(items) => {
                if (!addToCart(items)) return;
                if (items.length === 1) {
                  toast.success(`${items[0].product.name} agregado al carrito`);
                } else if (items.length > 1) {
                  toast.success(`${items.length} productos agregados al carrito`);
                }
                setIsProductModalOpen(false);
              }}
            />
            <SaleSuccessModal
              isOpen={isOpenSuccessModal}
              idSale={newSaleId}
              saleNumber={newSaleNumber}
              onResetForm={resetSale}
              onViewDetails={handleViewSaleDetails}
            />
          </>
        )}
        <Toaster position="top-right" reverseOrder={false} />
      </main>
    </>
  );
};

export const CreateSalePage=()=>{const user=useAuthStore(s=>s.user);return <CreateSaleContent key={`${user?.idBusiness}:${user?.idUser}:${user?.role}:${[...(user?.permissions??[])].sort().join(",")}`}/>;};
