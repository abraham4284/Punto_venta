import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useForm } from "@/hooks/useForm";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import {
  productCreateFormSchema,
  productUpdateFormSchema,
} from "../../validations/products.validations";
import type {
  FieldError,
  ProductFormValues,
  ProductResponse,
  ProductSaleMode,
  ProductUnitType,
} from "../../types/products.types";
import {
  PRODUCT_SALE_MODE_OPTIONS,
  PRODUCT_SALE_MODES,
  PRODUCT_UNIT_TYPE_OPTIONS,
  PRODUCT_UNIT_TYPES,
} from "../../types/products.types";
import type { ProductCategoryResponse } from "../../../product-categories/types/productCategories.types";
import type { DepositResponse } from "../../../deposits/types/deposits.types";

import { ProductPriceCalculator } from "../pricing/ProductPriceCalculator";
import { normalizeMoneyOnBlur } from "../../helpers/product-pricing.helper";

type SubmitResult = {
  status: boolean;
  message: string;
  errors?: FieldError[];
};

type Props = {
  isOpen: boolean;
  dataEdit: ProductResponse | null;
  categories: ProductCategoryResponse[];
  deposits: DepositResponse[];
  loadingCategories: boolean;
  backendErrors: FieldError[];
  onClose: () => void;
  onSubmit: (values: ProductFormValues) => Promise<SubmitResult>;
};

const initialForm: ProductFormValues = {
  idProductCategory: "",
  idDeposit: "",
  barcode: "",
  name: "",
  description: "",
  imageUrl: "",
  priceCost: "",
  priceSale: "",
  priceWholesale: "",
  unitType: "UNIT",
  saleMode: "stock",
  availabilityNote: "",
  stock: "0",
  stockMin: "0",
};

const isProductUnitType = (
  value: string | null | undefined,
): value is ProductUnitType => {
  return PRODUCT_UNIT_TYPES.some((unitType) => unitType === value);
};

const getUnitOption = (unitType: ProductUnitType) => {
  return PRODUCT_UNIT_TYPE_OPTIONS.find((option) => option.value === unitType);
};

const isProductSaleMode = (
  value: string | null | undefined,
): value is ProductSaleMode => {
  return PRODUCT_SALE_MODES.some((saleMode) => saleMode === value);
};

const getSaleModeOption = (saleMode: ProductSaleMode) => {
  return PRODUCT_SALE_MODE_OPTIONS.find((option) => option.value === saleMode);
};

const mapErrorsToRecord = (errors: FieldError[]): Record<string, string> => {
  return errors.reduce<Record<string, string>>((acc, error) => {
    const field = error.field === "initialStock" ? "stock" : error.field;
    acc[field] = error.message;
    return acc;
  }, {});
};

export const ProductModalForm = ({
  isOpen,
  dataEdit,
  categories,
  deposits,
  backendErrors,
  onClose,
  onSubmit,
}: Props) => {
  const { formSate, onInputChange, setFormSate, onResetForm } =
    useForm<ProductFormValues>(initialForm);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const categoryValue = formSate.idProductCategory ?? "";
  const depositValue = formSate.idDeposit ?? "";
  const selectedCategory = categories.find(
    (category) => String(category.idProductCategory) === categoryValue,
  );
  const selectedCategoryLabel = selectedCategory?.name?.trim() || undefined;
  const selectedDeposit = deposits.find(
    (deposit) => String(deposit.idDeposit) === depositValue,
  );
  const selectedDepositLabel = selectedDeposit?.name?.trim() || undefined;
  const selectedUnitType = getUnitOption(formSate.unitType);
  const selectedSaleMode = getSaleModeOption(formSate.saleMode);
  const stockStep = formSate.unitType === "UNIT" ? "1" : "0.01";

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (dataEdit) {
        setFormSate({
          idProductCategory: String(dataEdit.idProductCategory),
          idDeposit: "",
          barcode: dataEdit.barcode ?? "",
          name: dataEdit.name,
          description: dataEdit.description ?? "",
          imageUrl: dataEdit.imageUrl ?? "",
          priceCost: String(dataEdit.priceCost),
          priceSale: String(dataEdit.priceSale),
          priceWholesale:
            dataEdit.priceWholesale === null ||
            dataEdit.priceWholesale === undefined
              ? ""
              : String(dataEdit.priceWholesale),
          unitType: dataEdit.unitType ?? "UNIT",
          saleMode: dataEdit.saleMode ?? "stock",
          availabilityNote: dataEdit.availabilityNote ?? "",
          stock: String(dataEdit.stock),
          stockMin: String(dataEdit.stockMin),
        });
      } else {
        setFormSate(initialForm);
      }

      setErrors({});
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [dataEdit, isOpen, setFormSate]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (backendErrors.length > 0) {
        setErrors(mapErrorsToRecord(backendErrors));
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [backendErrors]);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setErrors({});
      onClose();
    }
  };

  const clearFieldError = (field: keyof ProductFormValues) => {
    if (!errors[field]) return;

    setErrors((currentErrors) => {
      const nextErrors = { ...currentErrors };
      delete nextErrors[field];
      return nextErrors;
    });
  };

  const handleInputChange = (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    onInputChange(event);
    clearFieldError(event.target.name as keyof ProductFormValues);
  };

  const handleSelectChange = (
    field: keyof ProductFormValues,
    value: string | null,
  ) => {
    setFormSate({ ...formSate, [field]: value ?? "" });
    clearFieldError(field);
  };

  const handleUnitTypeChange = (value: string | null) => {
    if (!isProductUnitType(value)) {
      return;
    }

    setFormSate({ ...formSate, unitType: value });
    clearFieldError("unitType");
  };

  const handleSaleModeChange = (value: string | null) => {
    if (!isProductSaleMode(value)) {
      return;
    }

    setFormSate({ ...formSate, saleMode: value });
    clearFieldError("saleMode");
  };

  const handleBarcodeKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;

    event.preventDefault();
    event.stopPropagation();
    nameInputRef.current?.focus();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = dataEdit
      ? productUpdateFormSchema.safeParse(formSate)
      : productCreateFormSchema.safeParse(formSate);

    if (!validation.success) {
      const fieldErrors = validation.error.issues.reduce<
        Record<string, string>
      >((acc, issue) => {
        const field = issue.path[0];

        if (typeof field === "string" && !acc[field]) {
          acc[field] = issue.message;
        }

        return acc;
      }, {});

      setErrors(fieldErrors);
      return;
    }

    try {
      setSaving(true);
      setErrors({});

      const result = await onSubmit(formSate);

      if (!result.status) {
        setErrors(result.errors ? mapErrorsToRecord(result.errors) : { form: result.message });
        return;
      }

      onResetForm();
      onClose();
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl lg:max-w-5xl">
        <DialogHeader className="shrink-0 px-4 pb-4 pt-5 sm:px-6">
          <DialogTitle>{dataEdit ? "Editar producto" : "Nuevo producto"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 space-y-5 overflow-y-auto px-4 pb-6 sm:px-6">
            <section className="min-w-0 space-y-4" aria-labelledby="product-data-title">
              <h3 id="product-data-title" className="text-sm font-semibold">Datos del producto</h3>
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="product-category">
                    Categoría <span className="text-red-500">*</span>
                  </Label>
                  <Select
                    value={categoryValue}
                    onValueChange={(value) =>
                      handleSelectChange("idProductCategory", value)
                    }
                  >
                    <SelectTrigger id="product-category" className="w-full">
                      <SelectValue placeholder="Seleccione una opcion">
                        {selectedCategoryLabel ?? "Seleccione una opcion"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {categories.length > 0 ? (
                        <SelectGroup>
                          {categories.map((el) => (
                            <SelectItem
                              key={el.idProductCategory}
                              value={String(el.idProductCategory)}
                            >
                              {el.name?.trim() || "Sin nombre"}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      ) : (
                        <SelectGroup>
                          <SelectLabel>Sin datos</SelectLabel>
                        </SelectGroup>
                      )}
                    </SelectContent>
                  </Select>

                  {errors.idProductCategory && (
                    <p className="text-sm text-destructive">
                      {errors.idProductCategory}
                    </p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="barcode">Código de barras</Label>
                  <Input
                    id="barcode"
                    name="barcode"
                    value={formSate.barcode}
                    onChange={handleInputChange}
                    onKeyDown={handleBarcodeKeyDown}
                    placeholder="Ej: 7791234567890"
                  />
                  {errors.barcode && (
                    <p className="text-sm text-destructive">{errors.barcode}</p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="name">Nombre</Label>
                  <Input
                    id="name"
                    name="name"
                    ref={nameInputRef}
                    value={formSate.name}
                    onChange={handleInputChange}
                    placeholder="Ej: Coca Cola 500ml"
                  />
                  {errors.name && (
                    <p className="text-sm text-destructive">{errors.name}</p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="imageUrl">URL de imagen</Label>
                  <Input
                    id="imageUrl"
                    name="imageUrl"
                    value={formSate.imageUrl}
                    onChange={handleInputChange}
                    placeholder="https://..."
                  />
                  {errors.imageUrl && (
                    <p className="text-sm text-destructive">{errors.imageUrl}</p>
                  )}
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="description">Descripción</Label>
                <Textarea
                  id="description"
                  name="description"
                  value={formSate.description}
                  onChange={handleInputChange}
                  placeholder="Descripción del producto..."
                />
                {errors.description && (
                  <p className="text-sm text-destructive">{errors.description}</p>
                )}
              </div>
              <div className="grid gap-1 rounded-md bg-muted/20 p-3">
                <Label htmlFor="slug" className="text-xs text-muted-foreground">Slug público</Label>
                <Input
                  id="slug"
                  value={
                    dataEdit?.slug ??
                    "Se generará automáticamente al crear el producto."
                  }
                  readOnly
                  disabled
                  className="h-8 bg-muted/40 text-xs text-muted-foreground"
                />
                <p className="text-xs text-muted-foreground">
                  La URL pública se genera automáticamente y no cambia al renombrar
                  el producto.
                </p>
              </div>
            </section>
            <section className="min-w-0 space-y-4 border-t pt-4" aria-labelledby="product-prices-title">
              <h3 id="product-prices-title" className="text-sm font-semibold">Precios</h3>
              <div className="grid gap-2">
                <Label htmlFor="priceCost">Precio costo</Label>
                <Input
                  id="priceCost"
                  name="priceCost"
                  type="text"
                  inputMode="decimal"
                  value={formSate.priceCost}
                  onChange={handleInputChange}
                  placeholder="0.00"
                  disabled={saving}
                  aria-invalid={Boolean(errors.priceCost)}
                  aria-describedby={errors.priceCost ? "priceCost-error" : undefined}
                  onBlur={() => setFormSate((current) => ({ ...current, priceCost: normalizeMoneyOnBlur(current.priceCost) }))}
                />
                {errors.priceCost && (
                  <p id="priceCost-error" role="alert" className="text-sm text-destructive">{errors.priceCost}</p>
                )}
              </div>
              {isOpen && <ProductPriceCalculator key={dataEdit?.idProduct ?? "new"} priceCost={formSate.priceCost} disabled={saving}
                onApply={(prices) => {
                  setFormSate((current) => ({ ...current, ...prices }));
                  setErrors((current) => { const next = { ...current }; delete next.priceSale; delete next.priceWholesale; return next; });
                }} />}
              <div className="min-w-0 space-y-3 border-t pt-4" role="group" aria-labelledby="product-final-prices-title">
                <h4 id="product-final-prices-title" className="text-sm font-semibold">Precios finales</h4>
                <div className="grid min-w-0 gap-4 md:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="priceSale">Precio venta</Label>
                    <Input
                      id="priceSale"
                      name="priceSale"
                      type="text"
                      inputMode="decimal"
                      value={formSate.priceSale}
                      onChange={handleInputChange}
                      placeholder="0.00"
                      disabled={saving}
                      aria-invalid={Boolean(errors.priceSale)}
                      aria-describedby={errors.priceSale ? "priceSale-error" : undefined}
                      onBlur={() => setFormSate((current) => ({ ...current, priceSale: normalizeMoneyOnBlur(current.priceSale) }))}
                    />
                    {errors.priceSale && (
                      <p id="priceSale-error" role="alert" className="text-sm text-destructive">{errors.priceSale}</p>
                    )}
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="priceWholesale">Precio mayorista</Label>
                    <Input
                      id="priceWholesale"
                      name="priceWholesale"
                      type="text"
                      inputMode="decimal"
                      value={formSate.priceWholesale}
                      onChange={handleInputChange}
                      placeholder="Opcional"
                      disabled={saving}
                      aria-invalid={Boolean(errors.priceWholesale)}
                      aria-describedby={errors.priceWholesale ? "priceWholesale-error" : undefined}
                      onBlur={() => setFormSate((current) => ({ ...current, priceWholesale: normalizeMoneyOnBlur(current.priceWholesale) }))}
                    />
                    {errors.priceWholesale && (
                      <p id="priceWholesale-error" role="alert" className="text-sm text-destructive">
                        {errors.priceWholesale}
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">Podés modificar estos precios manualmente antes de guardar.</p>
              </div>
            </section>
            <section className="min-w-0 space-y-4 border-t pt-4" aria-labelledby="product-inventory-title">
              <h3 id="product-inventory-title" className="text-sm font-semibold">Inventario y modalidad</h3>
              <div className="grid min-w-0 items-start gap-4 md:grid-cols-3">
                <div className="grid gap-2">
                  <Label htmlFor="unitType">
                    Tipo de unidad <span className="text-red-500">*</span>
                  </Label>
                  <Select
                    value={formSate.unitType}
                    onValueChange={handleUnitTypeChange}
                  >
                    <SelectTrigger id="unitType" className="w-full">
                      <SelectValue placeholder="Seleccione una unidad">
                        {selectedUnitType?.label ?? "Seleccione una unidad"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {PRODUCT_UNIT_TYPE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {errors.unitType && (
                    <p className="text-sm text-destructive">{errors.unitType}</p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="saleMode">
                    Modalidad de venta <span className="text-red-500">*</span>
                  </Label>
                  <Select
                    value={formSate.saleMode}
                    onValueChange={handleSaleModeChange}
                  >
                    <SelectTrigger id="saleMode" className="w-full">
                      <SelectValue placeholder="Seleccione una modalidad">
                        {selectedSaleMode?.label ?? "Seleccione una modalidad"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {PRODUCT_SALE_MODE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {selectedSaleMode?.description ??
                      "Define cómo se comunica la disponibilidad en el catálogo."}
                  </p>
                  {errors.saleMode && (
                    <p className="text-sm text-destructive">{errors.saleMode}</p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="stockMin">Stock mínimo</Label>
                  <Input
                    id="stockMin"
                    name="stockMin"
                    type="number"
                    min="0"
                    step={stockStep}
                    value={formSate.stockMin}
                    onChange={handleInputChange}
                    placeholder={formSate.unitType === "UNIT" ? "0" : "0.00"}
                  />
                  {errors.stockMin && (
                    <p className="text-sm text-destructive">{errors.stockMin}</p>
                  )}
                </div>
              </div>
              {!dataEdit && <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="product-deposit">
                    Depósito <span className="text-red-500">*</span>
                  </Label>
                  <Select
                    value={depositValue}
                    onValueChange={(value) =>
                      handleSelectChange("idDeposit", value)
                    }
                  >
                    <SelectTrigger id="product-deposit" className="w-full">
                      <SelectValue placeholder="Seleccione una opcion">
                        {selectedDepositLabel ?? "Seleccione una opcion"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {deposits.length > 0 ? (
                        <SelectGroup>
                          {deposits.map((el) => (
                            <SelectItem
                              key={el.idDeposit}
                              value={String(el.idDeposit)}
                            >
                              {el.name?.trim() || "Sin nombre"}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      ) : (
                        <SelectGroup>
                          <SelectLabel>Sin datos</SelectLabel>
                        </SelectGroup>
                      )}
                    </SelectContent>
                  </Select>

                  {errors.idDeposit && (
                    <p className="text-sm text-destructive">
                      {errors.idDeposit}
                    </p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="stock">Stock inicial</Label>
                  <Input
                    id="stock"
                    name="stock"
                    type="number"
                    min="0"
                    step={stockStep}
                    value={formSate.stock}
                    onChange={handleInputChange}
                    placeholder={
                      formSate.unitType === "UNIT" ? "0" : "0.00"
                    }
                  />
                  {errors.stock && (
                    <p className="text-sm text-destructive">{errors.stock}</p>
                  )}
                </div>
              </div>}
              <div className="grid gap-2">
                <Label htmlFor="availabilityNote">
                  Mensaje de disponibilidad
                </Label>
                <Textarea
                  id="availabilityNote"
                  name="availabilityNote"
                  value={formSate.availabilityNote}
                  onChange={handleInputChange}
                  placeholder="Entrega estimada entre 7 y 10 días."
                />
                <p className="text-xs text-muted-foreground">
                  Opcional. Se mostrará en el catálogo cuando necesites aclarar
                  condiciones de entrega o disponibilidad.
                </p>
                {errors.availabilityNote && (
                  <p className="text-sm text-destructive">
                    {errors.availabilityNote}
                  </p>
                )}
              </div>
            </section>
            {errors.form && <p role="alert" className="text-sm text-destructive">{errors.form}</p>}
          </div>
          <footer className="sticky bottom-0 z-10 flex shrink-0 justify-end gap-2 border-t bg-background px-4 py-3 sm:px-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setErrors({});
                onClose();
              }}
            >
              Cancelar
            </Button>

            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar producto"}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
};
