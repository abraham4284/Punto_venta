import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/helpers/formatCurrency";
import { calculateMarkupPrice, parseMarkupDecimal, toMoneyString } from "../../helpers/product-pricing.helper";

type Props = {
  priceCost: string;
  disabled?: boolean;
  onApply: (prices: { priceSale: string; priceWholesale: string }) => void;
};

export const ProductPriceCalculator = ({ priceCost, disabled = false, onApply }: Props) => {
  const id = useId();
  const [retailMarkup, setRetailMarkup] = useState("");
  const [wholesaleMarkup, setWholesaleMarkup] = useState("");
  const [touched, setTouched] = useState({ retail: false, wholesale: false });
  const retail = calculateMarkupPrice(priceCost, retailMarkup);
  const wholesale = calculateMarkupPrice(priceCost, wholesaleMarkup);
  const canApply = retail !== null && wholesale !== null && !disabled;
  return (
    <section className="min-w-0 space-y-3 rounded-lg border bg-muted/30 p-3" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="font-semibold">Calcular precios desde el costo</h3>
      <p className="text-sm text-muted-foreground">Opcional. Indicá el recargo que querés aplicar y Cajora calculará precios sugeridos. Luego podés modificarlos manualmente.</p>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {([
          { key: "retail", label: "Recargo minorista sobre costo (%)", value: retailMarkup, set: setRetailMarkup },
          { key: "wholesale", label: "Recargo mayorista sobre costo (%)", value: wholesaleMarkup, set: setWholesaleMarkup },
        ] as const).map((field) => {
          const error = touched[field.key] && parseMarkupDecimal(field.value) === null;
          return <div className="grid min-w-0 gap-2" key={field.key}>
            <Label htmlFor={`${id}-${field.key}`}>{field.label}</Label>
            <Input id={`${id}-${field.key}`} type="text" inputMode="decimal" value={field.value} disabled={disabled}
              aria-invalid={error} aria-describedby={`${id}-${field.key}-help`}
              onFocus={() => setTouched((current) => ({ ...current, [field.key]: false }))}
              onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
              onChange={(event) => field.set(event.target.value)} onBlur={() => setTouched((current) => ({ ...current, [field.key]: true }))} placeholder="Ej. 30,5" />
            <p id={`${id}-${field.key}-help`} className={`text-xs ${error ? "text-destructive" : "text-muted-foreground"}`}>
              {error ? "Ingresá un recargo entre 0 y 10000, con hasta dos decimales." : "De 0 a 10000. Coma o punto decimal."}
            </p>
          </div>;
        })}
      </div>
      <div className="grid gap-2 text-sm sm:grid-cols-2" aria-live="polite">
        <p>Precio de venta sugerido<br /><strong>{retail === null ? "—" : formatCurrency(retail.toNumber())}</strong></p>
        <p>Precio mayorista sugerido<br /><strong>{wholesale === null ? "—" : formatCurrency(wholesale.toNumber())}</strong></p>
      </div>
      <p className="text-xs text-muted-foreground">Recargo sobre costo. Para aplicar, ingresá un costo mayor a cero y ambos recargos válidos. No se guardan porcentajes.</p>
      <div className="flex justify-end">
        <Button type="button" disabled={!canApply} onClick={() => {
          if (retail !== null && wholesale !== null) onApply({ priceSale: toMoneyString(retail), priceWholesale: toMoneyString(wholesale) });
        }}>Aplicar precios</Button>
      </div>
    </section>
  );
};
