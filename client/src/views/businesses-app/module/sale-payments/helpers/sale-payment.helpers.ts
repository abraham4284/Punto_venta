import { BUSINESS_TIME_ZONE } from "@/helpers/businessDate";
import { Decimal } from "decimal.js";
import type { PaymentMethodResponse } from "../../payment-methods/types";
import type {
  CollectPaymentMethodResponse,
  JsonValue,
  SalePaymentEventType,
  SalePaymentResponse,
  SalePaymentStatus,
} from "../types";

export type SalePaymentContext = "sale-detail" | "delivery-detail";

export type SalePaymentPermissions = {
  canCreate: boolean;
  canUpdate: boolean;
  canCancel: boolean;
  canCollect: boolean;
  canConfirm: boolean;
};

export const salePaymentStatusLabels: Record<SalePaymentStatus, string> = {
  PENDING: "Pendiente",
  COLLECTED: "Cobrado por cadete",
  CONFIRMED: "Confirmado",
  CANCELLED: "Anulado",
};

export const salePaymentStatusDescriptions: Record<SalePaymentStatus, string> = {
  PENDING: "Importe pendiente de cobro o confirmación.",
  COLLECTED: "Pendiente de rendición.",
  CONFIRMED: "Reconocido por el negocio.",
  CANCELLED: "Pago anulado, se conserva para auditoría.",
};

export const salePaymentStatusClassNames: Record<SalePaymentStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  COLLECTED: "border-violet-200 bg-violet-50 text-violet-700",
  CONFIRMED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  CANCELLED: "border-slate-200 bg-slate-100 text-slate-600",
};

export const salePaymentEventLabels: Record<SalePaymentEventType, string> = {
  PAYMENT_CREATED: "Pago creado",
  PAYMENT_UPDATED: "Pago actualizado",
  PAYMENT_METHOD_CHANGED: "Método de pago cambiado",
  PAYMENT_COLLECTED: "Cobrado por cadete",
  PAYMENT_CONFIRMED: "Pago confirmado",
  PAYMENT_CANCELLED: "Pago anulado",
  PAYMENT_SETTLED: "Pago rendido",
  PAYMENT_MIGRATED: "Pago migrado",
};

export const formatPaymentMoney = (value: number): string => {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
  }).format(value);
};

export const formatPaymentDate = (value: string | null): string => {
  if (!value) return "Sin fecha";

  return new Intl.DateTimeFormat("es-AR", { timeZone: BUSINESS_TIME_ZONE, hourCycle: "h23",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
};

export const getSalePaymentStatusLabel = (
  status: SalePaymentStatus | null,
): string => {
  if (!status) return "Sin estado";
  return salePaymentStatusLabels[status] ?? status;
};

export const getSalePaymentEventLabel = (
  eventType: SalePaymentEventType | string,
): string => {
  return salePaymentEventLabels[eventType as SalePaymentEventType] ?? "Evento de pago";
};

export const getSalePaymentMetadataLines = (metadata: JsonValue | null): string[] => {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return [];
  }

  const lines: string[] = [];

  if ("idCashSettlement" in metadata && metadata.idCashSettlement) {
    lines.push("Rendición registrada");
  }

  if ("cashRegisterName" in metadata && metadata.cashRegisterName) {
    lines.push(`Caja: ${String(metadata.cashRegisterName)}`);
  }

  if ("paymentMethodName" in metadata && metadata.paymentMethodName) {
    lines.push(`Método: ${String(metadata.paymentMethodName)}`);
  }

  if ("previousPaymentMethodName" in metadata && metadata.previousPaymentMethodName) {
    lines.push(`Método anterior: ${String(metadata.previousPaymentMethodName)}`);
  }

  if ("newPaymentMethodName" in metadata && metadata.newPaymentMethodName) {
    lines.push(`Método nuevo: ${String(metadata.newPaymentMethodName)}`);
  }

  if ("reason" in metadata && metadata.reason) {
    lines.push(`Motivo: ${String(metadata.reason)}`);
  }

  if ("observation" in metadata && metadata.observation) {
    lines.push(`Obs: ${String(metadata.observation)}`);
  }

  return lines;
};

export const getActivePaymentsTotal = (
  payments: SalePaymentResponse[],
  excludedPaymentId?: number,
): Decimal => {
  return payments.reduce((total, payment) => {
    if (payment.idSalePayment === excludedPaymentId) return total;
    if (payment.status === "CANCELLED") return total;

    return total.plus(payment.amount);
  }, new Decimal(0));
};

export const getRemainingBalance = (
  saleTotal: number,
  payments: SalePaymentResponse[],
  excludedPaymentId?: number,
): number => {
  const remaining = new Decimal(saleTotal).minus(
    getActivePaymentsTotal(payments, excludedPaymentId),
  );

  return Number(Decimal.max(remaining, new Decimal(0)).toDecimalPlaces(2));
};

export const isOverPayment = (
  amount: number,
  saleTotal: number,
  payments: SalePaymentResponse[],
  excludedPaymentId?: number,
): boolean => {
  const nextTotal = getActivePaymentsTotal(payments, excludedPaymentId).plus(amount);

  return nextTotal.greaterThan(new Decimal(saleTotal));
};

export const getCashPaymentMethods = (
  paymentMethods: Array<PaymentMethodResponse | CollectPaymentMethodResponse>,
): Array<PaymentMethodResponse | CollectPaymentMethodResponse> => {
  return paymentMethods.filter((paymentMethod) => {
    const isActive =
      "isActive" in paymentMethod ? paymentMethod.isActive : true;

    return isActive && (paymentMethod.affectsCash || paymentMethod.code === "CASH");
  });
};

export const getPaymentMethodLabel = (
  paymentMethod:
    | PaymentMethodResponse
    | CollectPaymentMethodResponse
    | undefined,
): string => {
  if (!paymentMethod) return "Seleccioná un método";

  return paymentMethod.affectsCash
    ? `${paymentMethod.name} · Efectivo`
    : paymentMethod.name;
};

export const getSalePaymentErrorMessage = (
  message: string | undefined,
  fallback: string,
): string => {
  const messages: Record<string, string> = {
    THIRD_PARTY_PENDING_CASH_PAYMENT_NOT_ALLOWED: "Una entrega tercerizada en camino no admite efectivo pendiente. Revisá el medio o confirmá el pago desde el negocio.",
    DELIVERY_CASH_PAYMENT_REQUIRES_COLLECTION:
      "Este efectivo debe registrarlo el cadete y luego rendirse en caja.",
    DELIVERY_COLLECTION_REQUIRES_CASH_METHOD:
      "El cobro del cadete debe registrarse con un método que afecte efectivo.",
    DELIVERY_PAYMENT_FORBIDDEN:
      "Solo el cadete asignado puede registrar este cobro.",
    DELIVERY_MUST_BE_OUT_FOR_DELIVERY:
      "La entrega debe estar en camino o ya entregada para recuperar el cobro.",
    ONLY_PENDING_PAYMENT_CAN_BE_COLLECTED:
      "Solo se pueden cobrar pagos pendientes.",
    COLLECTED_PAYMENT_REQUIRES_CASH_SETTLEMENT:
      "Este pago ya fue cobrado por el cadete y debe rendirse en caja.",
  };

  if (!message) return fallback;

  return messages[message] ?? message;
};
