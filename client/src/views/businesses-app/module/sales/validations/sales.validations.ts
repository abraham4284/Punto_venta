import { businessLocalInputToIso } from "@/helpers/businessDate";
import { emptyDeliveryProvider, deliveryProviderPayload, deliveryProviderSchema } from "../../deliveries/helpers/delivery-provider.helpers";
import Decimal from "decimal.js";
import { z } from "zod";

const productUnitTypeSchema = z.enum(["UNIT", "KG", "GRAM", "LITER", "METER"]);

export const saleDetailSchema = z
  .object({
    idProduct: z.number().int().positive("El producto es obligatorio"),
    quantity: z.number().positive("La cantidad debe ser mayor a cero"),
    unitType: productUnitTypeSchema,
    stockQuantity: z.number().min(0, "El stock disponible no puede ser negativo"),
    unitPrice: z.number().positive("El precio debe ser mayor a cero")
      .refine((value) => new Decimal(value).decimalPlaces() <= 2, "El precio admite hasta 2 decimales"),
    discount: z.number().min(0, "El descuento no puede ser negativo"),
    total: z.number().min(0, "El subtotal no puede ser negativo"),
  })
  .refine((item) => item.quantity <= item.stockQuantity, {
    path: ["quantity"],
    message: "La cantidad no puede superar el stock disponible",
  })
  .refine((item) => item.unitType !== "UNIT" || Number.isInteger(item.quantity), {
    path: ["quantity"],
    message: "Los productos por unidad solo permiten cantidades enteras",
  });

export const createSaleFormSchema = z
  .object({
    idCustomer: z
      .number()
      .int("Selecciona un cliente valido")
      .optional()
      .nullable(),
    idDeposit: z
      .number({ error: "Selecciona un deposito" })
      .int("Selecciona un deposito valido")
      .positive("Selecciona un deposito"),
    idCashSession: z
      .number({ error: "Debes abrir una caja antes de registrar una venta" })
      .int("La sesion de caja no es valida")
      .positive("Debes abrir una caja antes de registrar una venta"),
    items: z
      .array(saleDetailSchema)
      .min(1, "Agrega al menos un producto al carrito"),
    payments: z
      .array(
        z.object({
          idPaymentMethod: z.number().int().positive("Selecciona un metodo de pago valido"),
          amount: z.number().positive("El importe debe ser mayor a cero"),
          status: z.enum(["PENDING", "CONFIRMED"], {
            message: "El estado del pago no es valido",
          }),
        }),
      )
      .min(1, "Agrega al menos un pago"),
    delivery: z
      .object({
        enabled: z.boolean(),
        providerType: z.enum(["", "INTERNAL", "THIRD_PARTY"]).default(""), assignedToUserId: z.number().nullable().optional(),
        externalProviderName: z.string().optional(), externalReference: z.string().optional(), externalContactName: z.string().optional(), externalContactPhone: z.string().optional(), externalCost: z.string().optional(),
        scheduledAt: z.string().optional().refine((value) => { if (!value) return true; try { businessLocalInputToIso(value); return true; } catch { return false; } }, "La fecha de entrega no es válida"),
        recipientName: z.string().trim(),
        deliveryAddress: z.string().trim(),
        deliveryReference: z.string().trim().optional(),
      })
      .superRefine((delivery, ctx) => {
        if (!delivery.enabled) return;
        const provider = deliveryProviderSchema.safeParse(deliveryProviderPayload({ ...emptyDeliveryProvider, ...delivery, assignedToUserId: delivery.assignedToUserId ?? null }));
        if (!provider.success) provider.error.issues.forEach((issue) => ctx.addIssue({ code: "custom", path: issue.path, message: issue.message }));

        if (delivery.recipientName.length < 2) {
          ctx.addIssue({
            code: "custom",
            path: ["recipientName"],
            message: "Ingresa el nombre del destinatario",
          });
        }

        if (delivery.deliveryAddress.length < 5) {
          ctx.addIssue({
            code: "custom",
            path: ["deliveryAddress"],
            message: "Ingresa una direccion de entrega valida",
          });
        }
      })
      .optional(),
  })
  .superRefine((sale, ctx) => {
    const hasDelivery = sale.delivery?.enabled ?? false;
    const hasPendingPayment = sale.payments.some((payment) => {
      return payment.status === "PENDING";
    });

    if (!hasDelivery && hasPendingPayment) {
      ctx.addIssue({
        code: "custom",
        path: ["payments"],
        message: "Una venta sin entrega no puede tener pagos pendientes",
      });
    }
  });
