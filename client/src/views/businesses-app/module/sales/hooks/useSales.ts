import { createSaleFormSchema } from "../validations/sales.validations";
import { z } from "zod";
import { useCommercialQuote } from "./useCommercialQuote";
import { commitCommercialRequest } from "../api/commercial-sales.api";
import { bundlePricingItems,commercialIntents,CommercialAttempt,commercialSaleFailure } from "../helpers/commercial-sale.helpers";
import { useAuthStore } from "../../auth/store/auth.store";
import type { BundleDefinition } from "../../commercial/types";
import type { BundleCartLine,CommercialCommit } from "../types/commercial";
import { normalizeBusinessSchedule } from "@/helpers/businessDate";
import { parseManualUnitPrice } from "../helpers/sale-price-override.helper";
import type { BusinessResponse } from "../../businesses/types";
import type { Customer } from "../../customers/types/customers.types";
import { getWholesalePricing, hasWholesalePrice, priceSaleCart, priceSaleItem, saleItemPayload, salePricingError } from "../helpers/wholesale-pricing.helpers";
import { emptyDeliveryProvider, deliveryProviderPayload } from "../../deliveries/helpers/delivery-provider.helpers";
import { useCallback, useMemo, useRef, useState } from "react";
import Decimal from "decimal.js";
import type { AxiosError } from "axios";
import { createIdempotencyKey } from "@/helpers/idempotency.helper";
import {
  createSaleRequest,
  getProductsByDepositRequest,
} from "../api/sales.api";
import type {
  ApiErrorResponse,
  CartItem,
  CreateSalePayload,
  FieldError,
  PriceType,
  SaleDeliveryInput,
  SalePaymentInput,
  ProductSelection,
  ProductWithStockResponse,
  ProductUnitType,
  SaleHeaderInput,
  SalePricingType,
} from "../types";

type SaleLifecycle = "DRAFT" | "PROCESSING" | "COMPLETED";

const initialHeader: SaleHeaderInput = {
  idCustomer: null,
  idDeposit: null,
  idCashSession: null,
  discountPercent: 0,
  observation: "",
};

const initialDelivery: SaleDeliveryInput = {
  enabled: false,
  ...emptyDeliveryProvider,
  assignedToUserId: null,
  recipientName: "",
  recipientPhone: "",
  deliveryAddress: "",
  deliveryReference: "",
  scheduledAt: "",
  observation: "",
};

const createPaymentInput = (
  status: SalePaymentInput["status"] = "CONFIRMED",
): SalePaymentInput => {
  const id =
    globalThis.crypto?.randomUUID?.() ??
    `payment-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return {
    id,
    idPaymentMethod: null,
    amount: "",
    status,
    reference: "",
    observation: "",
  };
};

const toMoney = (value: Decimal.Value): number => {
  return Number(new Decimal(value).toDecimalPlaces(2).toString());
};

const normalizeSaleQuantity = (
  quantity: number,
  product: Pick<ProductWithStockResponse | CartItem, "stockQuantity" | "unitType">,
): number => {
  if (!Number.isFinite(quantity)) return product.unitType === "UNIT" ? 1 : 0.01;

  const minQuantity = product.unitType === "UNIT" ? 1 : 0.01;
  const boundedQuantity = Math.min(
    Math.max(quantity, minQuantity),
    product.stockQuantity,
  );

  if (product.unitType === "UNIT") {
    return Math.floor(boundedQuantity);
  }

  return Number(boundedQuantity.toFixed(2));
};

const normalizeProductUnitType = (
  unitType: ProductUnitType | undefined,
): ProductUnitType => {
  return unitType ?? "UNIT";
};

const calculateItem = (item: CartItem, quantity: number, discountPercent: number, priceType: PriceType): CartItem =>
  priceSaleItem(item, quantity, discountPercent, priceType === "WHOLESALE" ? "WHOLESALE" : "RETAIL");

const mapErrorsToRecord = (errors: FieldError[]): Record<string, string> => {
  return errors.reduce<Record<string, string>>((acc, error) => {
    acc[error.field] = error.message;
    return acc;
  }, {});
};

export const useSales = ({ business, customers }: { business: BusinessResponse | null; customers: Customer[] }) => {
  const [header, setHeader] = useState<SaleHeaderInput>(initialHeader);
  const [delivery, setDelivery] = useState<SaleDeliveryInput>(initialDelivery);
  const [payments, setPayments] = useState<SalePaymentInput[]>([
    createPaymentInput(),
  ]);
  const [cartDraft, setCart] = useState<CartItem[]>([]);
  const [cartPricingType, setCartPricingType] = useState<SalePricingType>("RETAIL");
  const [unitPriceDrafts, setUnitPriceDrafts] = useState<Record<number, string>>({});
  const [products, setProducts] = useState<ProductWithStockResponse[]>([]);
  const [pricingNeedsRefresh, setPricingNeedsRefresh] = useState(false);
  const productsRequestRef = useRef(0);
  const currentSaleFingerprintRef = useRef<string | null>(null);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isOpenSuccessModal, setIsOpenSuccessModal] = useState(false);
  const [newSaleId, setNewSaleId] = useState<number | null>(null);
  const [newSaleNumber, setNewSaleNumber] = useState<string | null>(null);
  const [saleLifecycle, setSaleLifecycle] = useState<SaleLifecycle>("DRAFT");
  const submitLockRef = useRef(false);
  const currentSaleIdempotencyKeyRef = useRef<string | null>(null);

  const [commercialMode,setCommercialMode]=useState(false);
  const [bundles,setBundles]=useState<BundleCartLine[]>([]);
  const attempt=useRef<CommercialAttempt|null>(null);
  const commercialCompleted=useRef(false);
  const [unresolved,setUnresolved]=useState(false),[conflict,setConflict]=useState(false);
  const [commercialCommitting,setCommercialCommitting]=useState(false);
  const [acceptBelowCost,setAcceptBelowCost]=useState(false);
  const [needsBelowCost,setNeedsBelowCost]=useState(false);
  const auth=useAuthStore(s=>s.user);
  const scope=`${auth?.idBusiness}:${auth?.idUser}:${[...(auth?.permissions??[])].sort().join(",")}`;
  const selectedCustomer = customers.find((customer) => customer.idCustomer === header.idCustomer) ?? null;
  const pricing = useMemo(() => getWholesalePricing(business, selectedCustomer, [...cartDraft,...(commercialMode?bundlePricingItems(bundles,products):[])], header.idCustomer != null), [business, selectedCustomer, cartDraft, header.idCustomer,commercialMode,bundles,products]);
  // Manual prices belong to one pricing context. Clear them before committing
  // either transition; subsequent edits in that same context remain intact.
  if (cartPricingType !== pricing.effectivePricingType) {
    setCart(cartDraft.map((item) => ({ ...item, manualUnitPrice: null })));
    setUnitPriceDrafts({});
    setCartPricingType(pricing.effectivePricingType);
  }
  const manualPriceErrors: Record<string, string> = {};
  cartDraft.forEach((item, index) => {
    const draft = unitPriceDrafts[item.idProduct];
    const message = draft === undefined ? null : parseManualUnitPrice(draft).error;
    if (message) manualPriceErrors[`items.${index}.unitPrice`] = message;
  });
  const priceType: PriceType = pricing.effectivePricingType === "WHOLESALE" ? "WHOLESALE" : "SALE";
  const cart = useMemo(() => priceSaleCart(cartDraft, pricing.effectivePricingType), [cartDraft, pricing.effectivePricingType]);
  const pricingBlockReason = pricingNeedsRefresh ? "Actualizá y revisá la política, el cliente y los productos antes de reintentar."
    : Object.keys(manualPriceErrors).length ? "Corregí los precios de los productos antes de registrar la venta."
    : commercialMode&&bundles.some(b=>b.definition.components.some(c=>!products.some(p=>p.idProduct===c.idProduct)))?"Hay componentes sin datos disponibles en este depósito. Actualizá los productos o quitá el combo.":pricing.blockReason ?? (cart.some((item) => item.quantity > item.stockQuantity || item.stockQuantity <= 0) ? "Hay productos sin stock disponible. Revisá el carrito actualizado." : null);

  const intents=useMemo(()=>commercialIntents(cart,bundles),[cart,bundles]);
  const [deliveryFee,setDeliveryFee]=useState("0");
  const fee=Number(deliveryFee.replace(",","."));
  const feeValid=Number.isFinite(fee)&&fee>=0&&fee<=9e12&&new Decimal(fee).decimalPlaces()<=2;
  const quoteInput=useMemo(()=>commercialMode&&header.idDeposit&&intents.length&&intents.length<=100&&!pricingBlockReason&&feeValid?{idDeposit:header.idDeposit,idCustomer:header.idCustomer,pricingType:pricing.effectivePricingType,items:intents,deliveryFee:delivery.enabled?fee:0}:null,[commercialMode,header.idDeposit,header.idCustomer,pricing.effectivePricingType,intents,delivery.enabled,fee,feeValid,pricingBlockReason]);
  const commercial=useCommercialQuote(quoteInput,scope,commercialCommitting||unresolved||isOpenSuccessModal);
  const intentIdentity=JSON.stringify(quoteInput);
  const [belowCostIntent,setBelowCostIntent]=useState(intentIdentity);
  if(belowCostIntent!==intentIdentity){setBelowCostIntent(intentIdentity);setNeedsBelowCost(false);}
  const consentIdentity=intentIdentity+":"+(commercial.quote?.signature??"");
  const [consentContext,setConsentContext]=useState(consentIdentity);
  if(consentContext!==consentIdentity&&!unresolved){setConsentContext(consentIdentity);setAcceptBelowCost(false);}
  const legacyTotals = useMemo(() => {
    const subtotal = cart.reduce((acc, item) => {
      return acc.plus(item.subtotalBeforeDiscount);
    }, new Decimal(0));
    const itemDiscount = cart.reduce((acc, item) => {
      return acc.plus(item.discountAmount);
    }, new Decimal(0));
    const discountTotal = cart.reduce((sum, item) => sum.plus(saleItemPayload(item, header.discountPercent).discount), new Decimal(0));
    const globalDiscount = discountTotal.minus(itemDiscount);
    const total = Decimal.max(subtotal.minus(discountTotal), 0);

    return {
      subtotal: toMoney(subtotal),
      itemDiscount: toMoney(itemDiscount),
      globalDiscount: toMoney(globalDiscount),
      discountTotal: toMoney(discountTotal),
      total: toMoney(total),
    };
  }, [cart, header.discountPercent]);

  const totals=commercialMode?{subtotal:commercial.quote?.subtotal??0,itemDiscount:commercial.quote?.discountTotal??0,globalDiscount:0,discountTotal:commercial.quote?.discountTotal??0,total:commercial.quote?.total??0}:legacyTotals;
  const commercialBlockReason=!commercialMode?null:!feeValid?"Revisá el importe de envío.":intents.length>100?"El carrito admite hasta 100 productos y combos.":commercial.loading?"Verificando precios y stock…":commercial.error??(!commercial.quote?"Necesitamos verificar los precios y el stock antes de cobrar.":!commercial.quote.canCommit?"No hay stock suficiente. Revisá las cantidades del carrito.":!commercial.accepted?"Revisá y aceptá la cotización antes de confirmar.":(needsBelowCost||commercial.quote.warnings.includes("BELOW_COST"))&&!acceptBelowCost?"Aceptá explícitamente la advertencia de bajo costo.":null);
  const paymentTotals = useMemo(() => {
    const usesImplicitSinglePayment =
      payments.length === 1 &&
      Boolean(payments[0]?.idPaymentMethod) &&
      payments[0]?.amount.trim() === "";
    const assigned = payments.reduce((acc, payment) => {
      const amount = Number(payment.amount);
      return Number.isFinite(amount) ? acc.plus(amount) : acc;
    }, new Decimal(0));
    const effectiveAssigned = usesImplicitSinglePayment ? new Decimal(totals.total) : assigned;
    const pending = Decimal.max(new Decimal(totals.total).minus(effectiveAssigned), 0);

    return {
      total: totals.total,
      assigned: toMoney(effectiveAssigned),
      pending: toMoney(pending),
      isBalanced: effectiveAssigned
        .toDecimalPlaces(2)
        .equals(new Decimal(totals.total).toDecimalPlaces(2)),
    };
  }, [payments, totals.total]);

  const clearErrors = useCallback(() => {
    setError(null);
    setFieldErrors({});
  }, []);

  const setValidationErrors = useCallback((errors: Record<string, string>) => {
    setFieldErrors(errors);
  }, []);

  const handleApiError = useCallback((error: unknown) => {
    const axiosError = error as AxiosError<ApiErrorResponse>;
    const status = axiosError.response?.status;
    const pricingFailure = salePricingError(axiosError.response?.data?.code);
    const message = pricingFailure?.message ?? (!axiosError.response ? "No se pudo confirmar la venta. Reintentá con la misma clave."
      : status === 403 ? "No tenés permiso para realizar esta operación."
      : status === 400 ? "Revisá los datos de la venta y los errores indicados." : "No se pudo procesar la venta. Intentá nuevamente.");
    setError(message);
    if (pricingFailure?.refresh) setPricingNeedsRefresh(true);
    if (status === 400 && axiosError.response?.data?.errors?.length) {
      setFieldErrors(mapErrorsToRecord(axiosError.response.data.errors));
    }
    return { message, refreshPricing: pricingFailure?.refresh ?? false };
  }, []);

  const updateHeaderField = useCallback(
    <K extends keyof SaleHeaderInput>(field: K, value: SaleHeaderInput[K]) => {
      if(submitLockRef.current||attempt.current)return;
      setHeader((current) => ({
        ...current,
        [field]: value,
      }));

    },
    [],
  );

  const updateDeliveryField = useCallback(
    <K extends keyof SaleDeliveryInput>(field: K, value: SaleDeliveryInput[K]) => {
      if(submitLockRef.current||attempt.current)return;
    setDelivery((current) => ({
        ...current,
        [field]: value,
      }));
    },
    [],
  );

  const toggleDelivery = useCallback((enabled: boolean) => {
    if(submitLockRef.current||attempt.current)return;
    setDelivery((current) => ({
      ...current,
      enabled,
    }));
  }, []);

  const updatePaymentField = useCallback(
    <K extends keyof SalePaymentInput>(
      id: string,
      field: K,
      value: SalePaymentInput[K],
    ) => {
      if(submitLockRef.current||attempt.current)return;
      setPayments((currentPayments) =>
        currentPayments.map((payment) => {
          if (payment.id !== id) return payment;

          return {
            ...payment,
            [field]: value,
          };
        }),
      );
    },
    [],
  );

  const addPaymentRow = useCallback(() => {
    if(submitLockRef.current||attempt.current)return;
    setPayments((currentPayments) => {
      const normalizedPayments = currentPayments.map((payment, index) => {
        if (index !== 0 || payment.amount.trim()) {
          return payment;
        }

        return {
          ...payment,
          amount: totals.total > 0 ? String(totals.total) : "",
        };
      });

      return [...normalizedPayments, createPaymentInput()];
    });
  }, [totals.total]);

  const removePaymentRow = useCallback((id: string) => {
    if(submitLockRef.current||attempt.current)return;
    setPayments((currentPayments) => {
      if (currentPayments.length <= 1) return currentPayments;

      const nextPayments = currentPayments.filter((payment) => payment.id !== id);
      return nextPayments.length > 0 ? nextPayments : [createPaymentInput()];
    });
  }, []);

  const clearCart = useCallback(() => {
    productsRequestRef.current += 1;
    setCart([]);
    setUnitPriceDrafts({});
    setProducts([]);
    setLoadingProducts(false);
    setHeader((current) => ({
      ...current,
      discountPercent: 0,
    }));
  }, []);

  const resetSaleState = () => {
    if(submitLockRef.current||attempt.current)return;
    commercialCompleted.current=false;setBundles([]);setDeliveryFee("0");setAcceptBelowCost(false);setNeedsBelowCost(false);
    submitLockRef.current = false;
    currentSaleIdempotencyKeyRef.current = null;
    setSaleLifecycle("DRAFT");
    setHeader(initialHeader);
    setDelivery(initialDelivery);
    setPayments([createPaymentInput()]);
    productsRequestRef.current += 1;
    setCart([]);
    setUnitPriceDrafts({});
    setProducts([]);
    setLoadingProducts(false);
    setPricingNeedsRefresh(false);
    currentSaleFingerprintRef.current = null;
    setError(null);
    setFieldErrors({});
    setNewSaleId(null);
    setNewSaleNumber(null);
    setIsOpenSuccessModal(false);
  };

  const closeSuccessModal = () => {
    setIsOpenSuccessModal(false);
  };

  const fetchProductsByDeposit = useCallback(
    async (idDeposit: number) => {
      const request = ++productsRequestRef.current;
      try {
        setLoadingProducts(true);
        const response = await getProductsByDepositRequest(idDeposit);
        if (request !== productsRequestRef.current) return;
        const nextProducts = response.data.data ?? [];
        setProducts(nextProducts);
        setCart((current) => current.map((item) => {
          const latest = nextProducts.find((product) => product.idProduct === item.idProduct);
          return latest ? { ...item, priceSale: latest.priceSale, priceWholesale: latest.priceWholesale, stockQuantity: latest.stockQuantity, unitType: latest.unitType }
            : { ...item, priceWholesale: null, stockQuantity: 0 };
        }));
        return nextProducts;
      } catch (error) {
        if (request === productsRequestRef.current) { handleApiError(error); setProducts([]); }
      } finally {
        if (request === productsRequestRef.current) setLoadingProducts(false);
      }
    },
    [handleApiError],
  );

  const changeDeposit = async (idDeposit: number): Promise<boolean> => {
    if(submitLockRef.current||attempt.current)return false;
    if(commercialMode){setHeader(h=>({...h,idDeposit}));await fetchProductsByDeposit(idDeposit);return true;}
    if (cart.length > 0 && idDeposit !== header.idDeposit) {
      const confirmed = window.confirm(
        "Cambiar el deposito vaciara el carrito actual. Deseas continuar?",
      );

      if (!confirmed) {
        return false;
      }

      clearCart();
    }

    setHeader((current) => ({
      ...current,
      idDeposit,
    }));

    clearErrors();
    await fetchProductsByDeposit(idDeposit);

    return true;
  };

  const addToCart = (items: ProductSelection[]) => {
    if(submitLockRef.current||attempt.current)return false;
    if (pricing.requiresWholesalePrice && items.some(({ product }) => !hasWholesalePrice(product))) {
      setError("Este cliente requiere productos con precio mayorista. No se agregó ningún producto de la selección.");
      return false;
    }
    setCart((current) => {
      const nextCart = [...current];

      items.forEach(({ product, quantity }) => {
        const existingIndex = nextCart.findIndex(
          (item) => item.idProduct === product.idProduct,
        );

        if (existingIndex >= 0) {
          const currentItem = nextCart[existingIndex];
          const nextQuantity = normalizeSaleQuantity(
            currentItem.quantity + quantity,
            currentItem,
          );

          nextCart[existingIndex] = calculateItem(
            currentItem,
            nextQuantity,
            currentItem.discountPercent,
            priceType,
          );
          return;
        }

        const unitType = normalizeProductUnitType(product.unitType);
        const safeQuantity = normalizeSaleQuantity(quantity, {
          stockQuantity: product.stockQuantity,
          unitType,
        });
        const newItem: CartItem = {
          idProduct: product.idProduct,
          name: product.name,
          barcode: product.barcode,
          imageUrl: product.imageUrl,
          stockQuantity: product.stockQuantity,
          priceSale: product.priceSale,
          priceWholesale: product.priceWholesale,
          unitType,
          quantity: safeQuantity,
          unitPrice: product.priceSale,
          manualUnitPrice: null,
          discountPercent: 0,
          discountAmount: 0,
          subtotalBeforeDiscount: 0,
          total: 0,
        };

        nextCart.push(calculateItem(newItem, safeQuantity, 0, priceType));
      });

      return nextCart;
    });
    return true;
  };

  const removeFromCart = (idProduct: number) => {
    if(submitLockRef.current||attempt.current)return;
    setUnitPriceDrafts((current) => { const next = { ...current }; delete next[idProduct]; return next; });
    setCart((current) =>
      current.filter((item) => item.idProduct !== idProduct),
    );
  };

  const updateItemManualUnitPrice = (idProduct: number, input: string) => {
    if (saving || saleLifecycle !== "DRAFT"||attempt.current) return;
    setUnitPriceDrafts((current) => ({ ...current, [idProduct]: input }));
    const parsed = parseManualUnitPrice(input);
    const value = parsed.value;
    if (value === null) return;
    setCart((current) => current.map((item) => item.idProduct !== idProduct ? item : priceSaleItem({
      ...item, manualUnitPrice: !commercialMode&&new Decimal(value).eq(pricing.effectivePricingType === "WHOLESALE" ? (item.priceWholesale ?? 0) : item.priceSale) ? null : value,
    }, item.quantity, item.discountPercent, pricing.effectivePricingType)));
  };

  const finishItemPriceEdit = (idProduct: number) => {
    setUnitPriceDrafts((current) => {
      if (current[idProduct] === undefined || parseManualUnitPrice(current[idProduct]).error) return current;
      const next = { ...current }; delete next[idProduct]; return next;
    });
  };

  const resetItemManualUnitPrice = (idProduct: number) => {
    if (saving || saleLifecycle !== "DRAFT"||attempt.current) return;
    setUnitPriceDrafts((current) => { const next = { ...current }; delete next[idProduct]; return next; });
    setCart((current) => current.map((item) => item.idProduct !== idProduct ? item
      : priceSaleItem({ ...item, manualUnitPrice: null }, item.quantity, item.discountPercent, pricing.effectivePricingType)));
  };

  const updateItemQuantity = (idProduct: number, quantity: number) => {
    if(submitLockRef.current||attempt.current)return;
    setCart((current) =>
      current.map((item) => {
        if (item.idProduct !== idProduct) return item;

        const nextQuantity = normalizeSaleQuantity(quantity, item);

        return calculateItem(
          item,
          nextQuantity,
          item.discountPercent,
          priceType,
        );
      }),
    );
  };

  const updateItemDiscountPercent = (idProduct: number, value: number) => {
    if(submitLockRef.current||attempt.current)return;
    setCart((current) =>
      current.map((item) => {
        if (item.idProduct !== idProduct) return item;

        return calculateItem(
          item,
          item.quantity,
          Math.min(Math.max(value, 0), 100),
          priceType,
        );
      }),
    );
  };

  const setGlobalDiscountPercent = (value: number) => {
    if(submitLockRef.current||attempt.current)return;
    setHeader((current) => ({
      ...current,
      discountPercent: Math.min(Math.max(value, 0), 100),
    }));
  };

  const buildPayload = (cashSessionId?: number): CreateSalePayload => {
    const payloadItems = cart.map((item) => saleItemPayload(item, header.discountPercent));
    const subtotal = cart.reduce((acc, item) => {
      return acc.plus(item.subtotalBeforeDiscount);
    }, new Decimal(0));
    const discountTotal = payloadItems.reduce((acc, item) => {
      return acc.plus(item.discount);
    }, new Decimal(0));
    const total = Decimal.max(subtotal.minus(discountTotal), 0);

    const activePayments = payments
      .filter((payment) => payment.idPaymentMethod && Number(payment.amount) > 0)
      .map((payment) => ({
        idPaymentMethod: Number(payment.idPaymentMethod),
        amount: toMoney(Number(payment.amount)),
        status: delivery.enabled ? payment.status : "CONFIRMED" as const,
        reference: payment.reference.trim() || null,
        observation: payment.observation.trim() || null,
      }));
    const salePayments =
      activePayments.length > 0
        ? activePayments
        : [
            {
              idPaymentMethod: Number(payments[0]?.idPaymentMethod),
              amount: toMoney(total),
              status: delivery.enabled ? payments[0]?.status ?? "CONFIRMED" : "CONFIRMED",
              reference: null,
              observation: null,
            },
          ];

    return {
      pricingType: pricing.effectivePricingType,
      idCustomer: header.idCustomer,
      idDeposit: Number(header.idDeposit),
      idCashSession: Number(cashSessionId ?? header.idCashSession),
      subtotal: toMoney(subtotal),
      discountTotal: toMoney(discountTotal),
      total: toMoney(total),
      observation: header.observation.trim() || null,
      payments: salePayments,
      delivery: delivery.enabled
        ? {
            ...deliveryProviderPayload(delivery),
            recipientName: delivery.recipientName.trim(),
            recipientPhone: delivery.recipientPhone.trim() || null,
            deliveryAddress: delivery.deliveryAddress.trim(),
            deliveryReference: delivery.deliveryReference.trim() || null,
            scheduledAt: normalizeBusinessSchedule(delivery.scheduledAt) || null,
            observation: delivery.observation.trim() || null,
          }
        : null,
      items: payloadItems,
    };
  };

  const submitCommercial = async(cashSessionId?:number)=>{
    if(commercialCompleted.current)return {status:false,message:"La venta ya fue registrada."};
    if(submitLockRef.current||conflict)return {status:false,message:"Resolvé el intento pendiente antes de continuar."};
    submitLockRef.current=true;setSaving(true);setError(null);
    try{
      if(!attempt.current){
        if(!quoteInput||pricingBlockReason||!feeValid||Object.keys(manualPriceErrors).length)throw new Error("Contexto inválido");
        if((needsBelowCost||commercial.quote?.warnings.includes("BELOW_COST"))&&!acceptBelowCost)throw new Error("Aceptá explícitamente la advertencia de bajo costo.");
        const previous=commercial.quote;
        const latest=await commercial.refresh();
        if(!latest||!latest.canCommit||!commercial.isAccepted(previous)||latest.signature!==previous?.signature){setError("Revisá y aceptá la cotización actualizada antes de confirmar.");return {status:false,message:"Revisá los precios y stock actualizados antes de confirmar.",reviewRequired:true};}
        const meta=buildPayload(cashSessionId);
        const chosen=payments.filter(p=>p.idPaymentMethod);
        if(chosen.length!==payments.length||!chosen.length)throw new Error("Seleccioná todos los medios de pago.");
        const paid=chosen.map(p=>({idPaymentMethod:Number(p.idPaymentMethod),amount:chosen.length===1&&!p.amount.trim()?latest.total:Number(p.amount.replace(",",".")),status:delivery.enabled?p.status:"CONFIRMED" as const,reference:p.reference.trim()||null,observation:p.observation.trim()||null}));
        if(paid.some(p=>!Number.isFinite(p.amount)||p.amount<=0||new Decimal(p.amount).decimalPlaces()>2)||!paid.reduce((a,p)=>a.plus(p.amount),new Decimal(0)).eq(latest.total))throw new Error("Los pagos deben coincidir exactamente con la cotización.");
        createSaleFormSchema.parse({idDeposit:quoteInput.idDeposit,idCustomer:quoteInput.idCustomer,idCashSession:Number(cashSessionId??header.idCashSession),items:latest.lines.map(l=>({...l,unitType:products.find(p=>p.idProduct===l.idProduct)?.unitType??"UNIT",stockQuantity:latest.availability.find(a=>a.idProduct===l.idProduct)?.availableQuantity??0})),payments:paid,delivery});
        const body:CommercialCommit={...quoteInput,idCashSession:Number(cashSessionId??header.idCashSession),expectedSignature:latest.signature,expectedTotal:latest.total,acceptBelowCost,payments:paid,delivery:meta.delivery,observation:meta.observation};
        attempt.current=new CommercialAttempt(body);
      }
      setCommercialCommitting(true);
      const response=await commitCommercialRequest(attempt.current.payload(),attempt.current.key);
      const sale=response.data.data.sale;
      commercialCompleted.current=true;attempt.current=null;setUnresolved(false);setConflict(false);setNewSaleId(sale.idSale);setNewSaleNumber(sale.saleNumber);setBundles([]);clearCart();setSaleLifecycle("COMPLETED");setIsOpenSuccessModal(true);
      return {status:true,message:"Venta registrada",data:sale};
    }catch(e){
      if(e instanceof z.ZodError){const fields=Object.fromEntries(e.issues.map(i=>[i.path.join("."),i.message]));setFieldErrors(fields);setError("Revisá los campos indicados.");return {status:false,message:"Revisá los campos indicados."};}
      if(e instanceof Error&&!("response" in e)&&!attempt.current){setError(e.message);return {status:false,message:e.message};}
      const f=commercialSaleFailure(e);setError(f.message);setFieldErrors(f.fields);
      if(f.uncertain||f.code==="IDEMPOTENCY_KEY_CONFLICT"||f.code==="COMMERCIAL_RETRY_REQUIRED"){setUnresolved(true);setConflict(f.code==="IDEMPOTENCY_KEY_CONFLICT");}
      else{attempt.current=null;setUnresolved(false);if(f.code==="BELOW_COST_CONFIRMATION_REQUIRED"){setNeedsBelowCost(true);setAcceptBelowCost(false);}if(f.code==="COMMERCIAL_REQUOTE_REQUIRED"){commercial.invalidate();void commercial.refresh();}}
      return {status:false,message:f.message,refreshPricing:f.code.startsWith("WHOLESALE_"),reviewRequired:f.code==="COMMERCIAL_REQUOTE_REQUIRED"||f.code==="BELOW_COST_CONFIRMATION_REQUIRED"};
    }finally{submitLockRef.current=false;setSaving(false);setCommercialCommitting(false);}
  };
  const submitSale = async (cashSessionId?: number) => {
    if(commercialMode)return submitCommercial(cashSessionId);
    if (saleLifecycle === "COMPLETED") {
      return {
        status: false,
        completed: true,
        message: "La venta ya fue registrada. Inicia una nueva venta para continuar.",
      };
    }

    if (submitLockRef.current) {
      return {
        status: false,
        processing: true,
        message: "La venta ya se esta procesando.",
      };
    }

    if (pricingBlockReason || !paymentTotals.isBalanced || cart.length === 0) {
      const message = pricingBlockReason ?? "Revisá el carrito y el balance de pagos antes de registrar la venta.";
      setError(message);
      return { status: false, message };
    }

    submitLockRef.current = true;

    try {
      setSaleLifecycle("PROCESSING");
      setSaving(true);
      clearErrors();

      const payload = buildPayload(cashSessionId);
      const fingerprint = JSON.stringify(payload);
      if (!currentSaleIdempotencyKeyRef.current || currentSaleFingerprintRef.current !== fingerprint) {
        currentSaleIdempotencyKeyRef.current = createIdempotencyKey();
        currentSaleFingerprintRef.current = fingerprint;
      }
      const response = await createSaleRequest(
        payload,
        currentSaleIdempotencyKeyRef.current,
      );
      const createdSaleId = response.data.data?.idSale ?? null;
      const createdSaleNumber = response.data.data?.saleNumber ?? null;

      currentSaleIdempotencyKeyRef.current = null;
      setNewSaleId(createdSaleId);
      setNewSaleNumber(createdSaleNumber);
      clearCart();
      setSaleLifecycle("COMPLETED");
      setIsOpenSuccessModal(true);

      return {
        status: true,
        message: response.data.message,
        data: response.data.data,
      };
    } catch (error) {
      const failure = handleApiError(error);
      const axiosError = error as AxiosError<ApiErrorResponse>;

      if (axiosError.response && axiosError.response.status < 500 && axiosError.response.data?.code !== "SALE_CONCURRENT_CHANGE") {
        currentSaleIdempotencyKeyRef.current = null;
      }

      setSaleLifecycle("DRAFT");

      return {
        status: false,
        ...failure,
      };
    } finally {
      submitLockRef.current = false;
      setSaving(false);
    }
  };

  const acknowledgePricingRefresh = useCallback(() => setPricingNeedsRefresh(false), []);

  const switchCommercialMode=(enabled:boolean)=>{if(submitLockRef.current||attempt.current)return;setCart([]);setUnitPriceDrafts({});setHeader(h=>({...h,discountPercent:0}));setBundles([]);setCommercialMode(enabled);setAcceptBelowCost(false);setNeedsBelowCost(false);commercial.invalidate();};
  return {
    commercialMode, switchCommercialMode,bundles,commercial,commercialBlockReason,unresolved,conflict,
    acceptBelowCost,needsBelowCost,setAcceptBelowCost,deliveryFee,
    setDeliveryFee:(v:string)=>{if(!submitLockRef.current&&!attempt.current)setDeliveryFee(v);},
    addBundle:(b:BundleDefinition)=>{if(submitLockRef.current||attempt.current)return;setBundles(bs=>bs.some(x=>x.definition.idBundle===b.idBundle)?bs.map(x=>x.definition.idBundle===b.idBundle?{...x,quantity:x.quantity+1}:x):[...bs,{key:createIdempotencyKey(),definition:b,quantity:1}]);},
    updateBundle:(key:string,quantity:number)=>{if(submitLockRef.current||attempt.current)return;if(Number.isSafeInteger(quantity)&&quantity>0&&quantity<=1000000)setBundles(bs=>bs.map(b=>b.key===key?{...b,quantity}:b));},
    removeBundle:(key:string)=>{if(!submitLockRef.current&&!attempt.current)setBundles(bs=>bs.filter(b=>b.key!==key));},
    header,
    delivery,
    payments,
    cart,
    products,
    totals,
    paymentTotals,
    priceType,
    pricing,
    pricingBlockReason,
    pricingNeedsRefresh,
    acknowledgePricingRefresh,
    saleLifecycle,
    loadingProducts,
    saving,
    error,
    fieldErrors: { ...fieldErrors, ...manualPriceErrors },
    unitPriceDrafts,
    isOpenSuccessModal,
    newSaleId,
    newSaleNumber,
    isSaleCompleted: saleLifecycle === "COMPLETED",
    updateHeaderField,
    updateDeliveryField,
    toggleDelivery,
    updatePaymentField,
    addPaymentRow,
    removePaymentRow,
    changeDeposit,
    fetchProductsByDeposit,
    addToCart,
    removeFromCart,
    updateItemManualUnitPrice,
    finishItemPriceEdit,
    resetItemManualUnitPrice,
    updateItemQuantity,
    updateItemDiscountPercent,
    setGlobalDiscountPercent,
    submitSale,
    clearErrors,
    setValidationErrors,
    clearCart,
    resetSaleState,
    closeSuccessModal,
  };
};
