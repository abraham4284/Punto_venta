import { currentBusinessDate } from "@/helpers/business-time.helper.js";
import { randomBytes } from "node:crypto";

const SAFE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateShortCode(): string {
  const randomValues = randomBytes(6);
  let code = "";

  for (const value of randomValues) {
    code += SAFE_ALPHABET[value % SAFE_ALPHABET.length];
  }

  return code;
}

export function generatePurchaseNumber(now = new Date()): string {
  return `CMP-${currentBusinessDate(now).replaceAll("-", "")}-${generateShortCode()}`;
}
