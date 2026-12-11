import {directExpectation} from "../helpers/direct-expectation";
import { createSaleFormSchema } from "../validations/sales.validations";
import { z } from "zod";
import { useExplicitPosQuote } from "./useExplicitPosQuote";
import {usePosCatalog} from "./usePosCatalog";
import {productResidualStock,projectPos} from "../helpers/pos-pricing.helper";
import { commitCommercialRequest } from "../api/commercial-sales.api";
import { bundlePricingItems,CommercialAttempt,commercialSaleFailure } from "../helpers/commercial-sale.helpers";
import { useAuthStore } from "../../auth/store/auth.store";
import type { BundleCartLine,CommercialCommit,CommercialQuote,PosBundle,PosProduct } from "../types/commercial";
import { normalizeBusinessSchedule } from "@/helpers/businessDate";
import { parseManualUnitPrice } from "../helpers/sale-price-override.helper";
import type { BusinessResponse } from "../../businesses/types";
import type { Customer } from "../../customers/types/customers.types";
import { getWholesalePricing, hasWholesalePrice, priceSaleItem, } from "../helpers/wholesale-pricing.helpers";
import { emptyDeliveryProvider, deliveryProviderPayload } from "../../deliveries/helpers/delivery-provider.helpers";
import { useCallback, useMemo, useRef, useState } from "react";
import DecimalJs from "decimal.js";
const Decimal=DecimalJs.clone({precision:60,rounding:DecimalJs.ROUND_HALF_UP});
import { createIdempotencyKey } from "@/helpers/idempotency.helper";
import type {
  CartItem,
  PriceType,
  SaleDeliveryInput,
  SalePaymentInput,
  ProductSelection,
  SaleSelectableProduct,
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

const toMoney = (value: DecimalJs.Value): number => {
  return Number(new Decimal(value).toDecimalPlaces(2).toString());
};

const normalizeSaleQuantity = (
  quantity: number,
  product: Pick<SaleSelectableProduct | CartItem, "stockQuantity" | "unitType">,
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

export const useSales = ({ business, customers }: { business: BusinessResponse | null; customers: Customer[] }) => {
  const [header, setHeader] = useState<SaleHeaderInput>(initialHeader);
  const [delivery, setDelivery] = useState<SaleDeliveryInput>(initialDelivery);
  const [payments, setPayments] = useState<SalePaymentInput[]>([
    createPaymentInput(),
  ]);
  const [draftEpoch,setDraftEpoch]=useState(0);
  const [cartDraft, setCart] = useState<CartItem[]>([]);
  const [cartPricingType, setCartPricingType] = useState<SalePricingType>("RETAIL");
  const [unitPriceDrafts, setUnitPriceDrafts] = useState<Record<number, string>>({});

  const [pricingNeedsRefresh, setPricingNeedsRefresh] = useState(false);



  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftErrors,setDraftErrors]=useState<Record<string,string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isOpenSuccessModal, setIsOpenSuccessModal] = useState(false);
  const [newSaleId, setNewSaleId] = useState<number | null>(null);
  const [newSaleNumber, setNewSaleNumber] = useState<string | null>(null);
  const [saleLifecycle, setSaleLifecycle] = useState<SaleLifecycle>("DRAFT");
  const submitLockRef = useRef(false);


  const [bundleDraft,setBundles]=useState<BundleCartLine[]>([]);
  const attempt=useRef<CommercialAttempt|null>(null);
  const commercialCompleted=useRef(false);
  const [unresolved,setUnresolved]=useState(false),[conflict,setConflict]=useState(false);
  const [,setCommercialCommitting]=useState(false);
  const [acceptBelowCost,setAcceptBelowCost]=useState(false);
  const [needsBelowCost,setNeedsBelowCost]=useState(false);
  const auth=useAuthStore(s=>s.user);
  const scope=`${auth?.idBusiness}:${auth?.idUser}:${[...(auth?.permissions??[])].sort().join(",")}`;
  const selectedIds=useMemo(()=>[...new Set([...cartDraft.map(p=>p.idProduct),...bundleDraft.flatMap(b=>b.definition.components.map(c=>c.idProduct))])],[cartDraft,bundleDraft]);
  const selectedBundleIds=useMemo(()=>bundleDraft.map(b=>b.definition.idBundle),[bundleDraft]);
  const catalog=usePosCatalog(header.idDeposit,selectedIds,selectedBundleIds,auth?.role==="OWNER"||!!auth?.permissions.includes("bundles.view"),saving||unresolved||isOpenSuccessModal,scope);
  const products=catalog.products,loadingProducts=catalog.loading;
  const bundles=useMemo(()=>bundleDraft.map(b=>({...b,definition:catalog.bundleCache.find(d=>d.idBundle===b.definition.idBundle)??b.definition})),[bundleDraft,catalog.bundleCache]);
  const selectedCustomer = customers.find((customer) => customer.idCustomer === header.idCustomer) ?? null;
  const pricing = useMemo(() => getWholesalePricing(business, selectedCustomer, [...cartDraft.map(p=>({...p,priceWholesale:products.find(d=>d.idProduct===p.idProduct)?.priceWholesale??null})),...bundlePricingItems(bundles,products)], header.idCustomer != null), [business, selectedCustomer, cartDraft, header.idCustomer,bundles,products]);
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
  const cart=cartDraft;
  const pricingBlockReason = pricingNeedsRefresh ? "Actualizá y revisá la política, el cliente y los productos antes de reintentar."
    : Object.keys(draftErrors).length ? "Corregí los porcentajes antes de registrar la venta."
    : Object.keys(manualPriceErrors).length ? "Corregí los precios de los productos antes de registrar la venta."
    : bundles.some(b=>b.definition.components.some(c=>!products.some(p=>p.idProduct===c.idProduct)))?"Hay componentes sin datos disponibles en este depósito. Actualizá los productos o quitá el combo.":pricing.blockReason ?? (cart.some((item) => item.quantity > item.stockQuantity || item.stockQuantity <= 0) ? "Hay productos sin stock disponible. Revisá el carrito actualizado." : null);

  const intents=useMemo(()=>[...cart.map(p=>({kind:"PRODUCT" as const,id:p.idProduct,quantity:p.quantity,mode:p.manualUnitPrice==null?"AUTO" as const:"MANUAL" as const,...(p.manualUnitPrice==null?{}:{manualUnitPrice:p.manualUnitPrice}),lineDiscountPercent:p.discountPercent})),...bundles.map(b=>({kind:"BUNDLE" as const,id:b.definition.idBundle,quantity:b.quantity,mode:"AUTO" as const,lineDiscountPercent:0}))],[cart,bundles]);
  const [deliveryFee,setDeliveryFee]=useState("0");
  const fee=Number(deliveryFee.replace(",","."));
  const feeValid=Number.isFinite(fee)&&fee>=0&&fee<=9e12&&new Decimal(fee).decimalPlaces()<=2;
  const quoteInput=useMemo(()=>header.idDeposit&&intents.length&&intents.length<=100&&!pricingBlockReason&&feeValid?{pricingVersion:2 as const,globalDiscountPercent:header.discountPercent,idDeposit:header.idDeposit,idCustomer:header.idCustomer,pricingType:pricing.effectivePricingType,items:intents,deliveryFee:delivery.enabled?fee:0}:null,[header.discountPercent,header.idDeposit,header.idCustomer,pricing.effectivePricingType,intents,delivery.enabled,fee,feeValid,pricingBlockReason]);
  const projection=useMemo(()=>{try{return {quote:projectPos(cart,bundles,products,pricing.effectivePricingType,header.discountPercent,delivery.enabled&&feeValid?fee:0),error:null};}catch(e){return {quote:null,error:e instanceof Error?e.message:"Actualizá los precios."};}},[cart,bundles,products,pricing.effectivePricingType,header.discountPercent,delivery.enabled,feeValid,fee]);
  const commercial=useExplicitPosQuote(quoteInput,scope,projection.quote);
  const empty=!cart.length&&!bundles.length;

  const intentIdentity=JSON.stringify(quoteInput);
  const [belowCostIntent,setBelowCostIntent]=useState(intentIdentity);
  if(belowCostIntent!==intentIdentity){setBelowCostIntent(intentIdentity);setNeedsBelowCost(false);}
  const consentIdentity=intentIdentity+":"+(commercial.quote?.signature??"");
  const [consentContext,setConsentContext]=useState(consentIdentity);
  if(consentContext!==consentIdentity&&!unresolved){setConsentContext(consentIdentity);setAcceptBelowCost(false);}
  const q=commercial.quote;
  const totals={subtotal:empty?0:q?.subtotal??0,itemDiscount:empty?0:q?.breakdown?.reduce((a,l)=>a.plus(l.lineDiscountAmount),new Decimal(0)).toNumber()??0,globalDiscount:empty?0:q?.breakdown?.reduce((a,l)=>a.plus(l.globalDiscountAmount),new Decimal(0)).toNumber()??0,discountTotal:empty?0:q?.discountTotal??0,total:empty?0:q?.total??0};
  const commercialBlockReason=empty?null:!header.idCustomer&&bundles.length?"Seleccioná un cliente para vender combos o quitalos del carrito.":!feeValid?"Revisá el importe de envío.":intents.length>100?"El carrito admite hasta 100 productos y combos.":projection.error??(!q?.canCommit?"Revisá precios y stock del carrito.":q.total<=0?"El total debe ser mayor a cero para registrar la venta.":null);
  const paymentTotals = useMemo(() => {
    const usesImplicitSinglePayment =
      payments.length === 1 &&
      Boolean(payments[0]?.idPaymentMethod) &&
      payments[0]?.amount.trim() === "";
    const assigned = payments.reduce((acc, payment) => {
      const amount = payment.amount.replace(",", ".");
      return /^\d+(?:\.\d{1,2})?$/.test(amount) && new Decimal(amount).isFinite() ? acc.plus(amount) : acc;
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

  const invalidateProducts=catalog.invalidateProducts;
  const clearCart = useCallback(() => {
    if(submitLockRef.current||attempt.current)return;
    setDraftEpoch(v=>v+1);invalidateProducts();
    setCart([]);setBundles([]);setUnitPriceDrafts({});setDeliveryFee("0");setAcceptBelowCost(false);setNeedsBelowCost(false);
    setHeader(h=>({...h,discountPercent:0}));setPayments(p=>p.map(row=>({...row,amount:"",reference:"",observation:""})));setError(null);setFieldErrors({});setDraftErrors({});
  }, [invalidateProducts]);
  const resetSaleState = () => {
    if(submitLockRef.current||attempt.current)return;
    setDraftEpoch(v=>v+1);invalidateProducts();
    commercialCompleted.current=false;setBundles([]);setDeliveryFee("0");setAcceptBelowCost(false);setNeedsBelowCost(false);
    submitLockRef.current = false;
    setSaleLifecycle("DRAFT");
    setHeader(initialHeader);
    setDelivery(initialDelivery);
    setPayments([createPaymentInput()]);
    setCart([]);
    setUnitPriceDrafts({});
    setPricingNeedsRefresh(false);
    setError(null);
    setFieldErrors({});setDraftErrors({});
    setNewSaleId(null);
    setNewSaleNumber(null);
    setIsOpenSuccessModal(false);
  };

  const closeSuccessModal = () => {
    setIsOpenSuccessModal(false);
  };

  const fetchProductsByDeposit=catalog.load;
  const changeDeposit=async(idDeposit:number):Promise<boolean>=>{
    if(submitLockRef.current||attempt.current)return false;
    setHeader(h=>({...h,idDeposit}));clearErrors();await fetchProductsByDeposit(idDeposit);return true;
  };

  const addToCart = (items: ProductSelection[]) => {
    if(submitLockRef.current||attempt.current)return false;
    if (pricing.requiresWholesalePrice && items.some(({ product }) => !hasWholesalePrice(product))) {
      setError("Este cliente requiere productos con precio mayorista. No se agregó ningún producto de la selección.");
      return false;
    }
    if(items.some(({product,quantity})=>!Number.isFinite(quantity)||quantity<=0||new Decimal(quantity).gt(productResidualStock(product,cart,bundles))||new Decimal(cart.find(p=>p.idProduct===product.idProduct)?.quantity??0).plus(quantity).gt(1000000))){
      setError("No hay stock residual suficiente o la cantidad supera el límite. No se agregó la selección.");return false;
    }
    catalog.rememberProducts(items.flatMap(({product})=>"prices" in product?[product as PosProduct]:[]));
    setCart((current) => {
      const nextCart = [...current];

      items.forEach(({ product, quantity }) => {
        const existingIndex = nextCart.findIndex(
          (item) => item.idProduct === product.idProduct,
        );

        if (existingIndex >= 0) {
          const currentItem = {...nextCart[existingIndex],stockQuantity:product.stockQuantity,priceSale:product.priceSale,priceWholesale:product.priceWholesale};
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

  const addScannedProduct=(product:PosProduct):string|null=>{
    if(submitLockRef.current||attempt.current||commercialCompleted.current)return "La venta está bloqueada; no se agregó la lectura.";
    if(!product.isActive||product.saleMode!=='STOCK'||product.idDeposit!==header.idDeposit)return "Producto no disponible en este depósito.";
    if(product.stockQuantity<=0)return "Producto encontrado, sin stock en el depósito.";
    if(pricing.requiresWholesalePrice&&!hasWholesalePrice(product))return "Este producto no tiene precio mayorista cargado.";
    const demand=new Decimal(cart.find(p=>p.idProduct===product.idProduct)?.quantity??0).plus(bundles.reduce((sum,b)=>sum.plus(new Decimal(b.definition.components.find(c=>c.idProduct===product.idProduct)?.quantity??0).mul(b.quantity)),new Decimal(0)));
    if(demand.plus(1).gt(product.stockQuantity))return "No hay stock residual suficiente para sumar otra unidad (incluye combos).";
    if(!cart.some(p=>p.idProduct===product.idProduct)&&cart.length+bundles.length>=100)return "La venta admite hasta 100 líneas.";
    return addToCart([{product,quantity:1}])?null:"No se pudo agregar la lectura; revisá la venta.";
  };

  const removeFromCart = (idProduct: number) => {
    if(submitLockRef.current||attempt.current)return;
    if(cart.length===1&&cart[0].idProduct===idProduct&&!bundles.length){clearCart();return;}
    setDraftErrors(old=>{const next={...old};delete next[`discount.${idProduct}`];return next;});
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
      ...item, manualUnitPrice: value,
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

  const checkoutMeta=()=>({observation:header.observation.trim()||null,delivery:delivery.enabled?{
    ...deliveryProviderPayload(delivery),recipientName:delivery.recipientName.trim(),recipientPhone:delivery.recipientPhone.trim()||null,
    deliveryAddress:delivery.deliveryAddress.trim(),deliveryReference:delivery.deliveryReference.trim()||null,
    scheduledAt:normalizeBusinessSchedule(delivery.scheduledAt)||null,observation:delivery.observation.trim()||null,
  }:null});

  const submitCommercial = async(cashSessionId?:number)=>{
    if(commercialCompleted.current)return {status:false,message:"La venta ya fue registrada."};
    if(submitLockRef.current||conflict)return {status:false,message:"Resolvé el intento pendiente antes de continuar."};
    submitLockRef.current=true;setSaving(true);setError(null);
    try{
      if(!attempt.current){
        if(!quoteInput||pricingBlockReason||!feeValid||Object.keys(manualPriceErrors).length)throw new Error("Contexto inválido");
        if((needsBelowCost||commercial.quote?.warnings.includes("BELOW_COST"))&&!acceptBelowCost)throw new Error("Aceptá explícitamente la advertencia de bajo costo.");
        const latest:CommercialQuote|null=commercial.quote;
        if(!latest||!commercial.isAccepted(latest)){return {status:false,message:"Revisá la venta y los pagos antes de confirmar.",reviewRequired:true};}
        if(!latest)throw new Error("No se pudo validar la venta.");
        if(latest.pricingType!==pricing.effectivePricingType){setPricingNeedsRefresh(true);commercial.invalidate();return {status:false,message:"Cambió la condición comercial. Actualizá política, cliente y precios antes de confirmar.",refreshPricing:true};}
        const meta=checkoutMeta();
        const chosen=payments.filter(p=>p.idPaymentMethod);
        if(chosen.length!==payments.length||!chosen.length)throw new Error("Seleccioná todos los medios de pago.");
        const paid=chosen.map(p=>({idPaymentMethod:Number(p.idPaymentMethod),amount:chosen.length===1&&!p.amount.trim()?latest.total:Number(p.amount.replace(",",".")),status:delivery.enabled?p.status:"CONFIRMED" as const,reference:p.reference.trim()||null,observation:p.observation.trim()||null}));
        if(paid.some(p=>!Number.isFinite(p.amount)||p.amount<=0||new Decimal(p.amount).decimalPlaces()>2)||!paid.reduce((a,p)=>a.plus(p.amount),new Decimal(0)).eq(latest.total))throw new Error("Los pagos deben coincidir exactamente con la cotización.");
        createSaleFormSchema.parse({idDeposit:quoteInput.idDeposit,idCustomer:quoteInput.idCustomer,idCashSession:Number(cashSessionId??header.idCashSession),items:latest.lines.map(l=>({...l,unitType:products.find(p=>p.idProduct===l.idProduct)?.unitType??"UNIT",stockQuantity:latest.availability.find(a=>a.idProduct===l.idProduct)?.availableQuantity??0})),payments:paid,delivery});
        const body:CommercialCommit={...quoteInput,pricingVersion:3,idCashSession:Number(cashSessionId??header.idCashSession),expectedEconomy:directExpectation(latest,quoteInput.deliveryFee),expectedTotal:latest.total,acceptBelowCost,payments:paid,delivery:meta.delivery,observation:meta.observation};
        attempt.current=new CommercialAttempt(body);
      }
      setCommercialCommitting(true);
      const response=await commitCommercialRequest(attempt.current.payload(),attempt.current.key);
      const sale=response.data.data.sale;
      commercialCompleted.current=true;attempt.current=null;submitLockRef.current=false;setUnresolved(false);setConflict(false);setNewSaleId(sale.idSale);setNewSaleNumber(sale.saleNumber);setBundles([]);clearCart();setSaleLifecycle("COMPLETED");setIsOpenSuccessModal(true);
      return {status:true,message:"Venta registrada",data:sale};
    }catch(e){
      if(e instanceof z.ZodError){const fields=Object.fromEntries(e.issues.map(i=>[i.path.join("."),i.message]));setFieldErrors(fields);setError("Revisá los campos indicados.");return {status:false,message:"Revisá los campos indicados."};}
      if(e instanceof Error&&!("response" in e)&&!attempt.current){setError(e.message);return {status:false,message:e.message};}
      const f=commercialSaleFailure(e);setError(f.message);setFieldErrors(f.fields);
      if(f.uncertain||f.code==="IDEMPOTENCY_KEY_CONFLICT"||f.code==="COMMERCIAL_RETRY_REQUIRED"){setUnresolved(true);setConflict(f.code==="IDEMPOTENCY_KEY_CONFLICT");}
      else{attempt.current=null;setUnresolved(false);if(f.code==="BELOW_COST_CONFIRMATION_REQUIRED"){setNeedsBelowCost(true);setAcceptBelowCost(false);}if(f.code==="COMMERCIAL_REQUOTE_REQUIRED"||f.code==="COMMERCIAL_EXPECTATION_CHANGED"||f.code==="BELOW_COST_CONFIRMATION_REQUIRED"){commercial.invalidate();await commercial.refresh();}}
      return {status:false,message:f.message,refreshCash:f.code==="OPEN_CASH_SESSION_REQUIRED",refreshPricing:f.code.startsWith("WHOLESALE_"),reviewRequired:f.code==="COMMERCIAL_REQUOTE_REQUIRED"||f.code==="COMMERCIAL_EXPECTATION_CHANGED"||f.code==="BELOW_COST_CONFIRMATION_REQUIRED"};
    }finally{submitLockRef.current=false;setSaving(false);setCommercialCommitting(false);}
  };
  const submitSale=submitCommercial;

  const acknowledgePricingRefresh = useCallback(() => setPricingNeedsRefresh(false), []);

  return {
    catalog,
    setDraftError:(key:string,invalid:boolean)=>setDraftErrors(old=>{const next={...old};if(invalid)next[key]="Porcentaje inválido";else delete next[key];return next;}),bundles,commercial,commercialBlockReason,unresolved,conflict,
    acceptBelowCost,needsBelowCost,setAcceptBelowCost,deliveryFee,
    setDeliveryFee:(v:string)=>{if(!submitLockRef.current&&!attempt.current)setDeliveryFee(v);},
    addBundle:(b:PosBundle,quantity=1)=>{if(submitLockRef.current||attempt.current||!header.idCustomer||!Number.isSafeInteger(quantity)||quantity<1||quantity>1000000)return false;
      const candidate=bundles.some(x=>x.definition.idBundle===b.idBundle)?bundles.map(x=>x.definition.idBundle===b.idBundle?{...x,quantity:x.quantity+quantity}:x):[...bundles,{key:createIdempotencyKey(),definition:b,quantity}];
      const components=b.components.flatMap(c=>c.product?[c.product]:[]);
      const next=getWholesalePricing(business,selectedCustomer,[...cart,...bundlePricingItems(candidate,[...components,...products.filter(p=>!components.some(c=>c.idProduct===p.idProduct))])],true);
      if(!b.prices[next.effectivePricingType==="RETAIL"?"retail":"wholesale"].eligible){setError("El combo requiere una compra que califique como mayorista.");return false;}catalog.rememberProducts(components);setBundles(candidate);return true;},
    bundleTier:(b:PosBundle)=>getWholesalePricing(business,selectedCustomer,[...cart,...bundlePricingItems([...bundles,{key:"candidate",definition:b,quantity:1}],[...b.components.flatMap(c=>c.product?[c.product]:[]),...products])],!!header.idCustomer).effectivePricingType,
    updateBundle:(key:string,quantity:number)=>{if(submitLockRef.current||attempt.current)return;if(Number.isSafeInteger(quantity)&&quantity>0&&quantity<=1000000)setBundles(bs=>bs.map(b=>b.key===key?{...b,quantity}:b));},
    removeBundle:(key:string)=>{if(submitLockRef.current||attempt.current)return;if(bundles.length===1&&bundles[0].key===key&&!cart.length){clearCart();return;}setBundles(bs=>bs.filter(b=>b.key!==key));},
    header,
    delivery,
    payments,
    draftEpoch,addScannedProduct,remainingStock:(product:Pick<PosProduct,"idProduct"|"stockQuantity">)=>productResidualStock(product,cart,bundles),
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
    fieldErrors: { ...fieldErrors, ...manualPriceErrors, ...draftErrors },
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
