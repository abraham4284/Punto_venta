import { useEffect, useState } from "react";
import { commercialCostsRequest, commercialDetailsRequest } from "../api/commercial-sales.api";
import { useAuthStore } from "../../auth/store/auth.store";
import type { CommercialCostLine, CommercialHistoryLine } from "../types/commercial";
type State = {
    key: string;
    details?: CommercialHistoryLine[];
    costs?: CommercialCostLine[];
    error?: string;
    costError?: string;
};
export const useCommercialHistory = (id: number | undefined, canView: boolean, canCost: boolean) => {
    const user = useAuthStore(s => s.user), scope = `${user?.idBusiness}:${user?.idUser}:${user?.role}:${[...(user?.permissions ?? [])].sort().join(",")}`;
    const key = `${scope}:${id}:${canView}:${canCost}`;
    const [state, setState] = useState<State>({ key: "" });
    useEffect(() => {
        if (!id || !canView || !user)
            return;
        const controller = new AbortController();
        const patch = (v: Partial<State>) => { if (!controller.signal.aborted)
            setState(s => ({ ...s.key === key ? s : { key }, ...v })); };
        void commercialDetailsRequest(id, controller.signal).then(r => patch({ details: r.data.data })).catch(() => patch({ error: "No se pudo cargar la agrupación comercial. Se muestran los detalles físicos originales." }));
        if (canCost)
            void commercialCostsRequest(id, controller.signal).then(r => patch({ costs: r.data.data })).catch(() => patch({ costError: "No se pudieron cargar los costos históricos." }));
        return () => controller.abort();
    }, [id, canView, canCost, key, user]);
    return state.key === key ? state : { key };
};
