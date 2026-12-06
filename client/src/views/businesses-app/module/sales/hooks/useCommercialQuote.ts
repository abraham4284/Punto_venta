import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { quoteCommercialRequest } from "../api/commercial-sales.api";
import { commercialSaleFailure } from "../helpers/commercial-sale.helpers";
import type { CommercialQuoteInput, CommercialQuote } from "../types/commercial";
export const useCommercialQuote = (input: CommercialQuoteInput | null, scope: string, paused: boolean) => {
    const key = input ? `${scope}:${JSON.stringify(input)}` : "";
    const current = useRef({ key, input, paused });
    useLayoutEffect(() => { current.current = { key, input, paused }; }, [key, input, paused]);
    const controller = useRef<AbortController | null>(null), sequence = useRef(0);
    const [state, setState] = useState<{
        key: string;
        quote?: CommercialQuote;
        error?: string;
        pending: boolean;
    }>({ key: "", pending: false });
    const [accepted, setAccepted] = useState("");
    const refresh = useCallback(async () => { const snapshot = current.current; if (!snapshot.input || snapshot.paused)
        return null; controller.current?.abort(); const abort = new AbortController(); controller.current = abort; const seq = ++sequence.current; setState(s => ({ ...s, key: snapshot.key, pending: true, error: undefined })); try {
        const r = await quoteCommercialRequest(snapshot.input, abort.signal);
        if (abort.signal.aborted || seq !== sequence.current || snapshot.key !== current.current.key)
            return null;
        setState({ key: snapshot.key, quote: r.data.data, pending: false });
        return r.data.data;
    }
    catch (e) {
        if (!abort.signal.aborted && seq === sequence.current && snapshot.key === current.current.key)
            setState({ key: snapshot.key, pending: false, error: commercialSaleFailure(e).message });
        return null;
    } }, []);
    useEffect(() => { controller.current?.abort(); const timer = setTimeout(() => { if (key && !paused)
        void refresh(); }, 250); return () => { clearTimeout(timer); controller.current?.abort(); }; }, [key, paused, refresh]);
    useEffect(() => { const focus = () => { void refresh(); }; window.addEventListener("focus", focus); return () => window.removeEventListener("focus", focus); }, [refresh]);
    const quote = state.key === key && !state.pending ? state.quote ?? null : null;
    // One timer at the next real commercial boundary, never polling each second.
    useEffect(() => { if (!quote || paused)
        return; const boundaries = quote.lines.flatMap(l => [l.commercialSnapshot.promotion?.endsAt, l.commercialSnapshot.promotion?.startsAt, l.commercialSnapshot.bundle?.endsAt, l.commercialSnapshot.bundle?.startsAt]).filter((v): v is string => !!v).map(Date.parse).filter(n => n > Date.parse(quote.asOf)); if (!boundaries.length)
        return; const delay = Math.min(...boundaries) - Date.parse(quote.asOf); const timer = setTimeout(() => void refresh(), Math.min(2147483647, Math.max(1, delay + 20))); return () => clearTimeout(timer); }, [quote, paused, refresh]);
    const acceptance = quote ? `${key}:${quote.signature}` : "";
    return { quote, error: state.key === key ? state.error ?? null : null, loading: !!key && (state.key !== key || state.pending), refresh, accepted: !!quote && acceptance === accepted, accept: () => { if (quote)
            setAccepted(acceptance); }, invalidate: () => setAccepted("") };
};
