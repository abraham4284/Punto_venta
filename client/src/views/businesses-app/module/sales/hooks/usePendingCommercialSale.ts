import { useEffect } from "react";
import { toast } from "react-hot-toast";
/** Guard BrowserRouter history writes and browser departure while an attempt is unresolved. */
export const usePendingCommercialSale = (locked: boolean) => {
    useEffect(() => {
        if (!locked)
            return;
        const warn = () => { toast.error("Resolvé la venta pendiente antes de navegar.", { id: "pending-commercial-sale" }); };
        const originalPush = history.pushState, originalReplace = history.replaceState, originalGo = history.go;
        history.pushState = warn;
        history.replaceState = warn;
        history.go = warn;
        const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
        const click = (event: MouseEvent) => { if ((event.target as Element)?.closest?.("a[href]")) {
            event.preventDefault();
            event.stopImmediatePropagation();
            warn();
        } };
        const currentUrl = location.href, currentState = history.state;
        const pop = (event: PopStateEvent) => { event.stopImmediatePropagation(); originalPush.call(history, currentState, "", currentUrl); warn(); };
        window.addEventListener("beforeunload", unload);
        window.addEventListener("popstate", pop, true);
        document.addEventListener("click", click, true);
        return () => { history.pushState = originalPush; history.replaceState = originalReplace; history.go = originalGo; window.removeEventListener("beforeunload", unload); window.removeEventListener("popstate", pop, true); document.removeEventListener("click", click, true); };
    }, [locked]);
};
