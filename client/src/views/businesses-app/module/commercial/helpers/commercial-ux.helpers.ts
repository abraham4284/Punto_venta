import Decimal from "decimal.js";
import { windowState } from "./commercial.helpers";
import type { CommercialWindow } from "../types";
import type { CommercialQuote } from "../../sales/types/commercial";
export const requiresCommercialConfirmation = (draft: Pick<CommercialWindow, "enabled" | "published">, original?: Pick<CommercialWindow, "enabled" | "published"> | null) => draft.enabled !== (original?.enabled ?? false) || draft.published !== (original?.published ?? false);
export const publicationLabel = (definition: CommercialWindow) => !definition.published ? "No publicar" : windowState(definition) === "ACTIVE" ? "Web habilitada · sujeta a disponibilidad" : !definition.enabled ? "Web configurada · venta deshabilitada" : windowState(definition) === "SCHEDULED" ? "Web configurada · programada" : "Web configurada · vencida";
export const saleHistoryPath = "/admin/sales/history";
export const quoteDifference = (previous: CommercialQuote | null | undefined, next: CommercialQuote | null | undefined) => {
    if (!previous || !next || previous.signature === next.signature)
        return null;
    return { before: previous.total, after: next.total, difference: new Decimal(next.total).minus(previous.total).toDecimalPlaces(2).toNumber(), changedTotal: !new Decimal(next.total).eq(previous.total) };
};
export const operationalOrigin = (origin?: string) => origin === "PROMOTION" ? "Oferta" : origin === "MANUAL" ? "Precio personalizado" : origin === "BUNDLE" ? "Combo" : "Precio habitual";
