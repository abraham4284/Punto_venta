import { z } from "zod";
import { scheduledInstant, businessFilterInstant } from "@/helpers/business-time.helper.js";
export const scheduledInstantSchema = z.preprocess(function normalize(value) {
  if (value === null || value === undefined) return value;
  try { return scheduledInstant(value); } catch { return new Date(NaN); }
}, z.date());
export function businessFilterDateSchema(end = false) {
  return z.preprocess(function normalize(value) {
    try { return businessFilterInstant(value, end); } catch { return new Date(NaN); }
  }, z.date().nullable());
}
