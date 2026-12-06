import { currentBusinessDate } from "@/helpers/business-time.helper.js";
import { randomBytes } from "node:crypto";

const SALE_NUMBER_PREFIX = "VTA";
const CODE_LENGTH = 6;
const SAFE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateShortCode(): string {
  const randomValues = randomBytes(CODE_LENGTH);
  let code = "";

  for (const value of randomValues) {
    code += SAFE_ALPHABET[value % SAFE_ALPHABET.length];
  }

  return code;
}

export function generateSaleNumber(now = new Date()): string {
  return `${SALE_NUMBER_PREFIX}-${currentBusinessDate(now).replaceAll("-", "")}-${generateShortCode()}`;
}
