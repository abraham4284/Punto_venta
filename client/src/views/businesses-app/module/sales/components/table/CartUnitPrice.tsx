import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CartItem, SalePricingType } from "../../types";
import { formatSaleMoney } from "../../helpers/createSale.helpers";

type Props = {
  item: CartItem;
  pricingType: SalePricingType;
  draft?: string;
  error?: string;
  disabled?: boolean;
  onChange: (idProduct: number, input: string) => void;
  onBlur: (idProduct: number) => void;
  onReset: (idProduct: number) => void;
};

export const CartUnitPrice = ({ item, pricingType, draft, error, disabled, onChange, onBlur, onReset }: Props) => {
  const id = useId();
  const wholesale = pricingType === "WHOLESALE";
  const referencePrice = wholesale ? item.priceWholesale : item.priceSale;
  const referenceAvailable = referencePrice != null && Number.isFinite(referencePrice) && (wholesale ? referencePrice > 0 : referencePrice >= 0);
  return <div className="grid min-w-0 gap-1 text-sm font-normal">
    <label htmlFor={id} className="text-xs text-muted-foreground">Precio unitario</label>
    <Input id={id} type="text" inputMode="decimal" value={draft ?? String(item.unitPrice)}
      aria-label={`Precio unitario de ${item.name}`} aria-invalid={Boolean(error)}
      aria-describedby={`${id}-list${error ? ` ${id}-error` : ""}`} disabled={disabled || (wholesale && !referenceAvailable)}
      onChange={(event) => onChange(item.idProduct, event.target.value)}
      onBlur={() => onBlur(item.idProduct)}
      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }}
      className="min-h-10 w-full md:w-36" />
    <p id={`${id}-list`} className="text-xs text-muted-foreground">{wholesale ? "Lista mayorista:" : "Lista:"} {referenceAvailable ? formatSaleMoney(referencePrice!) : "No disponible"}</p>
    {item.manualUnitPrice != null && <span className="text-xs font-medium">Precio manual</span>}
    {(item.manualUnitPrice != null || error) && <Button type="button" variant="ghost" size="sm"
      className="min-h-9 w-fit px-2 text-xs" disabled={disabled}
      aria-label={`Restablecer precio de ${item.name}`} onClick={() => onReset(item.idProduct)}>Restablecer</Button>}
    {error && <p id={`${id}-error`} role="alert" className="max-w-60 whitespace-normal text-xs text-destructive">{error}</p>}
  </div>;
};
