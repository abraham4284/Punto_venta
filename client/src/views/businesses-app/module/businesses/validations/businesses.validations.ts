import Decimal from "decimal.js";
import { z } from "zod";
import { BUSINESS_TYPE_VALUES } from "../types";

const emptyStringToNull = z.literal("").transform(() => null);

export const businessFormSchema = z
  .object({
    wholesaleEnabled: z.boolean(),
    wholesaleQualificationType: z.enum(["AMOUNT", "QUANTITY"]),
    wholesaleMinimumQuantity: z.string().trim(),
    wholesaleMinimumAmount: z.string().trim(),
    name: z
      .string()
      .trim()
      .min(3, "El nombre debe tener al menos 3 caracteres")
      .max(160, "El nombre no puede superar los 160 caracteres"),

    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "El slug debe tener al menos 3 caracteres")
      .max(180, "El slug no puede superar los 180 caracteres")
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "El slug solo puede contener letras minusculas, numeros y guiones",
      ),

    logoUrl: z
      .string()
      .trim()
      .url("La URL del logo no es valida")
      .max(500, "La URL del logo no puede superar los 500 caracteres")
      .nullable()
      .or(emptyStringToNull),

    businessType: z.enum(BUSINESS_TYPE_VALUES, {
      error: "El tipo de negocio seleccionado no es valido",
    }),
  })
  .strict()
  .superRefine((data, ctx) => {
    const text = data.wholesaleMinimumAmount;
    const amountRequired = data.wholesaleEnabled && data.wholesaleQualificationType === "AMOUNT";
    if ((amountRequired || text !== "") && (!/^\d+(?:\.\d{1,2})?$/.test(text) || !new Decimal(text).gt(0) || new Decimal(text).gt("999999999999.99"))) {
      ctx.addIssue({ code: "custom", path: ["wholesaleMinimumAmount"], message: "Ingresá un mínimo mayor a cero, hasta 999999999999.99 y con máximo dos decimales." });
    }
    const quantity = data.wholesaleMinimumQuantity;
    const quantityRequired = data.wholesaleEnabled && data.wholesaleQualificationType === "QUANTITY";
    if ((quantityRequired || quantity !== "") && (!/^[1-9]\d*$/.test(quantity) || !Number.isSafeInteger(Number(quantity)) || Number(quantity) > 2147483647)) {
      ctx.addIssue({ code: "custom", path: ["wholesaleMinimumQuantity"], message: "Ingresá una cantidad entera entre 1 y 2147483647." });
    }
  })
  .transform((data) => ({ ...data,
    wholesaleMinimumAmount: data.wholesaleMinimumAmount === "" ? null : new Decimal(data.wholesaleMinimumAmount).toNumber(),
    wholesaleMinimumQuantity: data.wholesaleMinimumQuantity === "" ? null : Number(data.wholesaleMinimumQuantity),
  }));
