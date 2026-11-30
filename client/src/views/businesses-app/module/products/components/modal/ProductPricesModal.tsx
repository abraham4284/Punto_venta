import { useEffect, useMemo, useState, type FormEvent } from "react";
import { DollarSign } from "lucide-react";
import { toast, Toaster } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useForm } from "@/hooks/useForm";
import type {
  FieldError,
  ProductPricesFormValues,
  ProductResponse,
  UpdateProductPricesPayload,
} from "../../types/products.types";

import { ProductPriceCalculator } from "../pricing/ProductPriceCalculator";
import { getProductPriceErrors, normalizeMoneyOnBlur, parseProductPricePayload } from "../../helpers/product-pricing.helper";
import type { ProductPriceField } from "../../helpers/product-pricing.helper";

type SubmitResult = {
  status: boolean;
  message: string;
  errors?: FieldError[];
};

type Props = {
  isOpen: boolean;
  product: ProductResponse | null;
  onClose: () => void;
  onSubmit: (
    idProduct: number,
    payload: UpdateProductPricesPayload,
  ) => Promise<SubmitResult>;
};

const initialForm: ProductPricesFormValues = {
  priceCost: "",
  priceSale: "",
  priceWholesale: "",
};

const mapErrorsToRecord = (errors: FieldError[]): Record<string, string> => {
  return errors.reduce<Record<string, string>>((acc, error) => {
    acc[error.field] = error.message;
    return acc;
  }, {});
};

export const ProductPricesModal = ({
  isOpen,
  product,
  onClose,
  onSubmit,
}: Props) => {
  const { formSate, onInputChange, setFormSate } =
    useForm<ProductPricesFormValues>(initialForm);
  const [saving, setSaving] = useState(false);
  const [focusedPrice, setFocusedPrice] = useState<ProductPriceField | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [initializedProductId, setInitializedProductId] = useState<
    number | null
  >(null);
  const formIsReady =
    !isOpen || !product || initializedProductId === product.idProduct;

  const liveErrors = useMemo(() => getProductPriceErrors(formSate, true), [formSate]);

  const visibleErrors = isOpen && formIsReady
    ? {
        ...Object.fromEntries(Object.entries(liveErrors).filter(([field]) => field !== focusedPrice)),
        ...errors,
      }
    : {};

  const canSubmit =
    Boolean(product) &&
    formIsReady &&
    Object.keys(liveErrors).length === 0 &&
    !saving;

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (!product || !isOpen) {
        setFormSate(initialForm);
        setErrors({});
        setInitializedProductId(null);
        return;
      }

      setInitializedProductId(null);
      setFormSate({
        priceCost: String(product.priceCost),
        priceSale: String(product.priceSale),
        priceWholesale:
          product.priceWholesale === null ||
          product.priceWholesale === undefined
            ? ""
            : String(product.priceWholesale),
      });
      setErrors({});
      setInitializedProductId(product.idProduct);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [isOpen, product, setFormSate]);

  const handleOpenChange = (open: boolean) => {
    if (open) return;

    setErrors({});
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!product || Object.keys(liveErrors).length > 0) {
      setErrors(liveErrors);
      return;
    }

    try {
      setSaving(true);
      setErrors({});

      const { payload, errors: priceErrors } = parseProductPricePayload(formSate, true);
      if (!payload) { setErrors(priceErrors); return; }

      const result = await onSubmit(product.idProduct, payload);

      if (!result.status) {
        if (result.errors) {
          setErrors(mapErrorsToRecord(result.errors));
        }
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-emerald-600" />
              Ajustar precios
            </DialogTitle>
          </DialogHeader>

          <form className="grid gap-4" onSubmit={handleSubmit}>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Producto seleccionado
              </p>
              <div className="flex min-w-0 items-center gap-3 pt-2">
                <img
                  src={product?.imageUrl ?? "/images/no-image.png"}
                  alt={product?.name ?? "Sin producto seleccionado"}
                  className="h-14 w-14 rounded-md border object-cover"
                />
                <p className="mt-1 text-base font-semibold">
                  {product?.name ?? "Sin producto seleccionado"}
                </p>
              </div>
            </div>

            {!formIsReady ? (
              <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
                <Spinner className="h-4 w-4" />
                Cargando precios del producto...
              </div>
            ) : (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="quickPriceCost">Precio de Costo ($)</Label>
                  <Input
                    id="quickPriceCost"
                    name="priceCost"
                    type="text"
                    inputMode="decimal"
                    value={formSate.priceCost}
                    disabled={saving}
                    aria-invalid={Boolean(visibleErrors.priceCost)}
                    onChange={(event) => {
                      onInputChange(event);
                      setErrors((currentErrors) => {
                        const nextErrors = { ...currentErrors };
                        delete nextErrors.priceCost;
                        return nextErrors;
                      });
                    }}
                    aria-describedby={visibleErrors.priceCost ? "quick-priceCost-error" : undefined}
                    onFocus={() => setFocusedPrice("priceCost")}
                    onBlur={() => {
                      setFocusedPrice(null);
                      setFormSate((current) => ({ ...current, priceCost: normalizeMoneyOnBlur(current.priceCost) }));
                    }}
                  />
                  {visibleErrors.priceCost && (
                    <p id="quick-priceCost-error" role="alert" className="text-sm text-destructive">
                      {visibleErrors.priceCost}
                    </p>
                  )}
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="quickPriceSale">Precio de Venta ($)</Label>
                  <Input
                    id="quickPriceSale"
                    name="priceSale"
                    type="text"
                    inputMode="decimal"
                    value={formSate.priceSale}
                    disabled={saving}
                    aria-invalid={Boolean(visibleErrors.priceSale)}
                    onChange={(event) => {
                      onInputChange(event);
                      setErrors((currentErrors) => {
                        const nextErrors = { ...currentErrors };
                        delete nextErrors.priceSale;
                        return nextErrors;
                      });
                    }}
                    aria-describedby={visibleErrors.priceSale ? "quick-priceSale-error" : undefined}
                    onFocus={() => setFocusedPrice("priceSale")}
                    onBlur={() => {
                      setFocusedPrice(null);
                      setFormSate((current) => ({ ...current, priceSale: normalizeMoneyOnBlur(current.priceSale) }));
                    }}
                  />
                  {visibleErrors.priceSale && (
                    <p id="quick-priceSale-error" role="alert" className="text-sm text-destructive">
                      {visibleErrors.priceSale}
                    </p>
                  )}
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="quickPriceWholesale">
                    Precio Mayorista ($)
                  </Label>
                  <Input
                    id="quickPriceWholesale"
                    name="priceWholesale"
                    type="text"
                    inputMode="decimal"
                    value={formSate.priceWholesale}
                    disabled={saving}
                    aria-invalid={Boolean(visibleErrors.priceWholesale)}
                    placeholder="Opcional"
                    onChange={(event) => {
                      onInputChange(event);
                      setErrors((currentErrors) => {
                        const nextErrors = { ...currentErrors };
                        delete nextErrors.priceWholesale;
                        return nextErrors;
                      });
                    }}
                    aria-describedby={visibleErrors.priceWholesale ? "quick-priceWholesale-error" : undefined}
                    onFocus={() => setFocusedPrice("priceWholesale")}
                    onBlur={() => {
                      setFocusedPrice(null);
                      setFormSate((current) => ({ ...current, priceWholesale: normalizeMoneyOnBlur(current.priceWholesale) }));
                    }}
                  />
                  {visibleErrors.priceWholesale && (
                    <p id="quick-priceWholesale-error" role="alert" className="text-sm text-destructive">
                      {visibleErrors.priceWholesale}
                    </p>
                  )}
                </div>
                {isOpen && <ProductPriceCalculator key={product?.idProduct} priceCost={formSate.priceCost} disabled={saving}
                  onApply={(prices) => {
                    setFormSate((current) => ({ ...current, ...prices }));
                    setErrors((current) => { const next = { ...current }; delete next.priceSale; delete next.priceWholesale; return next; });
                  }} />}
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => handleOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!canSubmit}>
                {saving && <Spinner className="mr-2 h-4 w-4" />}
                Guardar precios
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Toaster position="top-right" reverseOrder={false} />
    </>
  );
};
