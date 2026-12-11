import {matchingProducts,productResultKey,normalizeProductSearch} from "../../helpers/product-search.helper";
import type {PosPage,PosProduct} from "../../types/commercial";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  PriceType,
  ProductUnitType,
  ProductSelection,
  SaleSelectableProduct,
} from "../../types";
import { PRODUCT_UNIT_TYPE_OPTIONS } from "../../types";

type Props = {
  remainingStock?:(product:SaleSelectableProduct)=>number;
  isOpen: boolean;
  products: SaleSelectableProduct[];
  priceType: PriceType;
  requireWholesalePrice?: boolean;
  loading: boolean;
  onSearch?: (search:string,page?:number)=>unknown;
  searchResults?:Map<string,{data?:PosPage<PosProduct>;pending:boolean;error:string|null;expires:number}>;
  onCancelSearch?:()=>void;
  onClose: () => void;
  onConfirm: (items: ProductSelection[]) => void|boolean;
};

const MIN_SEARCH_LENGTH = 2;
const MAX_VISIBLE_PRODUCTS = 30;

const formatMoney = (value: number): string => {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
  }).format(value);
};

const cannotUseWholesale = (product: SaleSelectableProduct, required: boolean): boolean =>
  required && (product.priceWholesale == null || !Number.isFinite(product.priceWholesale) || product.priceWholesale <= 0);

const getUnitOption = (unitType: ProductUnitType) => {
  return PRODUCT_UNIT_TYPE_OPTIONS.find((option) => {
    return option.value === unitType;
  });
};

const getQuantityStep = (unitType: ProductUnitType): number => {
  return unitType === "UNIT" ? 1 : 0.01;
};

const normalizeQuantity = (
  value: number,
  product: SaleSelectableProduct,
): number => {
  if (!Number.isFinite(value)) return 0;

  const boundedQuantity = Math.min(Math.max(value, 0), product.stockQuantity);

  if (product.unitType === "UNIT") {
    return Math.floor(boundedQuantity);
  }

  return Number(boundedQuantity.toFixed(2));
};

const getDefaultQuantity = (product: SaleSelectableProduct): number => {
  if (product.stockQuantity <= 0) return 0;

  return product.unitType === "UNIT" ? 1 : Math.min(1, product.stockQuantity);
};

export const ProductSelectionModal = ({
  isOpen,remainingStock,
  products,
  priceType,
  requireWholesalePrice = false,
  loading,
  onSearch,searchResults,onCancelSearch,
  onClose,
  onConfirm,
}: Props) => {
  const dialogRef=useRef<HTMLElement|null>(null);
  const pendingSubmit=useRef<object|null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [clock,setClock]=useState(()=>performance.now());
  const [search, setSearch] = useState("");
  const [page,setPage]=useState(1);
  const [submitted,setSubmitted]=useState("");
  const [pickedProducts,setPickedProducts]=useState<Record<number,SaleSelectableProduct>>({});
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [selectedIndex, setSelectedIndex] = useState(0);

  const result=searchResults?.get(productResultKey(submitted,page));
  useEffect(()=>{if(!result)return;const timer=setTimeout(()=>setClock(performance.now()),Math.min(2147483647,Math.max(0,result.expires-performance.now())+1));return()=>clearTimeout(timer);},[result]);
  const useful=normalizeProductSearch(search).length>=MIN_SEARCH_LENGTH;
  const currentSearch=useful&&normalizeProductSearch(search)===normalizeProductSearch(submitted);
  const fresh=currentSearch&&result?.data&&result.expires>clock?result.data:undefined;
  // Production uses the authoritative server page. Local-only consumers retain their explicit list.
  const filteredProducts=useMemo(()=>onSearch?(fresh?.items??[]):useful?matchingProducts(products,search).slice(0,MAX_VISIBLE_PRODUCTS):[],[onSearch,fresh,useful,products,search]);
  const hasEnoughSearch=useful;
  const pending=currentSearch&&!!result?.pending;
  const searchPage=fresh?.pagination;
  const submitSearch=(nextPage=1)=>{
    if(!useful||pendingSubmit.current)return;
    const token={};pendingSubmit.current=token;
    onCancelSearch?.();setSubmitted(search);setPage(nextPage);setSelectedIndex(0);
    void Promise.resolve(onSearch?.(search,nextPage)).finally(()=>{if(pendingSubmit.current===token)pendingSubmit.current=null;});
  };
  useEffect(()=>()=>onCancelSearch?.(),[isOpen,onCancelSearch]);

  useEffect(() => {
    if (!isOpen) return;

    const previous=document.activeElement as HTMLElement|null;
    const timeoutId = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);

    return () => {window.clearTimeout(timeoutId);previous?.focus();};
  }, [isOpen]);

  const updateQuantity = (product: SaleSelectableProduct, value: number) => {
    const nextQuantity = normalizeQuantity(value, {...product,stockQuantity:remainingStock?.(product)??product.stockQuantity});
    setPickedProducts(old=>({...old,[product.idProduct]:product}));

    setQuantities((current) => ({
      ...current,
      [product.idProduct]: nextQuantity,
    }));
  };

  const resetModalState = useCallback(() => {
    pendingSubmit.current=null;
    setSearch("");setSubmitted("");
    setPage(1);onCancelSearch?.();
    setQuantities({});setPickedProducts({});
  }, [onCancelSearch]);

  const handleClose = useCallback(() => {
    resetModalState();
    onClose();
  }, [onClose, resetModalState]);

  const selectedItems = useMemo(() => {
    return Object.values(pickedProducts)
      .map((product) => ({
        product,
        quantity: quantities[product.idProduct] ?? 0,
      }))
      .filter((item) => item.quantity > 0);
  }, [pickedProducts, quantities]);

  const handleConfirm = useCallback(() => {
    if (selectedItems.length === 0 || selectedItems.some(({ product }) => cannotUseWholesale(product, requireWholesalePrice))) return;
    if(onConfirm(selectedItems)===false)return;
    resetModalState();
  }, [onConfirm, resetModalState, selectedItems, requireWholesalePrice]);

  const handleQuickAdd = useCallback(
    (product: SaleSelectableProduct) => {
      const withoutWholesale = cannotUseWholesale(product, requireWholesalePrice);
      const stockQuantity=remainingStock?.(product)??product.stockQuantity;
      const disabled = stockQuantity <= 0 || withoutWholesale;

      if (disabled) return false;

      const quantity = getDefaultQuantity({...product,stockQuantity});

      if (quantity <= 0) return false;

      if(onConfirm([{ product, quantity }])===false)return false;
      resetModalState();return true;
    },
    [onConfirm, requireWholesalePrice, resetModalState,remainingStock],
  );

  const selectedCount = selectedItems.length;

  useEffect(() => {
    if (!isOpen) return;

    const handleModalKeyDown = (event: KeyboardEvent) => {
      if(event.isComposing)return;
      if(event.key==='Escape'){event.preventDefault();handleClose();return;}
      const target=event.target as HTMLElement;
      if(target.closest('input,button,textarea,select'))return;
      if(!target.closest('[data-product-row]'))return;
      if(event.key==='ArrowDown'||event.key==='ArrowUp'){
        event.preventDefault();const index=Math.max(0,Math.min(filteredProducts.length-1,selectedIndex+(event.key==='ArrowDown'?1:-1)));setSelectedIndex(index);
        document.querySelectorAll<HTMLElement>('[data-product-row]')[index]?.focus();
      }
      if(event.key==='Enter'&&!event.repeat){event.preventDefault();const product=filteredProducts[selectedIndex];if(product&&handleQuickAdd(product))handleClose();}
    };

    document.addEventListener("keydown", handleModalKeyDown);

    return () => document.removeEventListener("keydown", handleModalKeyDown);
  }, [
    filteredProducts,
    handleClose,
    handleConfirm,
    handleQuickAdd,
    isOpen,
    products,
    search,
    selectedIndex,
    selectedItems.length,
  ]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4"
      role="presentation"
      onMouseDown={handleClose}
    >
      <section
        ref={dialogRef}
        onKeyDown={event=>{if(event.key!=="Tab")return;const nodes=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),[tabindex="0"]')??[]);const first=nodes[0],last=nodes.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}}
        aria-modal="true"
        role="dialog"
        aria-labelledby="product-selection-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col gap-4 overflow-hidden [@media(max-height:400px)]:gap-2 [@media(max-height:400px)]:p-2 [@media(max-height:280px)]:overflow-y-auto rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3">
          <h2
            id="product-selection-title"
            className="font-heading text-base leading-none font-medium"
          >
            Selecciona productos
          </h2>
          <Button type="button" variant="ghost" size="sm" onClick={handleClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form className="flex shrink-0 items-center gap-2" onSubmit={event=>{event.preventDefault();submitSearch();}}><div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="pos-product-search"
            aria-label="Buscar productos por nombre o código" type="search" enterKeyHint="search" maxLength={150}
            onKeyDown={event=>{if(event.key==="Enter"&&(event.nativeEvent.isComposing||event.repeat))event.preventDefault();}}
            ref={inputRef}
            value={search}
            onChange={(event) => {
              pendingSubmit.current=null;onCancelSearch?.();setPage(1);setSearch(event.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Buscar por nombre o codigo..."
            className="pl-9"
            autoFocus
          />
        </div><Button type="submit" disabled={!useful||pending}>Buscar</Button></form>

        <div data-product-results className="min-h-0 flex-1 overflow-y-auto pr-2 [@media(max-height:280px)]:min-h-24 [@media(max-height:280px)]:shrink-0 [@media(max-height:280px)]:overflow-visible">
          {loading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Cargando productos...
            </div>
          ) : !hasEnoughSearch ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Escribi al menos {MIN_SEARCH_LENGTH} caracteres para buscar
              productos.
            </div>
          ) : onSearch&&(!currentSearch||!result) ? (<p role="status">Presioná Buscar para consultar productos.</p>) : onSearch&&result?.data&&!fresh&&!pending ? (<p role="status">La búsqueda venció. Presioná Buscar para actualizar precios y disponibilidad.</p>) : filteredProducts.length === 0 && pending ? (<p role="status">Buscando productos…</p>) : filteredProducts.length === 0 && result?.error ? (<div role="alert">{result.error}<Button type="button" onClick={()=>submitSearch(page)}>Reintentar</Button></div>) : filteredProducts.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No se encontraron productos disponibles para esta busqueda.
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                {onSearch?"Resultados de la búsqueda enviada.":"Resultados de la lista disponible."} Afina la
                busqueda si no ves el producto.
              </p>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product, index) => {
                const quantity = quantities[product.idProduct] ?? 0;
                const withoutWholesale = cannotUseWholesale(product, requireWholesalePrice);
                const hasWholesalePrice = product.priceWholesale != null && Number.isFinite(product.priceWholesale) && product.priceWholesale > 0;
                const stockQuantity=remainingStock?.(product)??product.stockQuantity;
                const disabled = stockQuantity <= 0 || withoutWholesale;
                const unitOption = getUnitOption(product.unitType);
                const quantityStep = getQuantityStep(product.unitType);
                const isSelected = index === selectedIndex;

                return (
                  <article
                    key={product.idProduct}
                    data-product-row tabIndex={disabled?-1:0} aria-label={product.name}
                    onFocus={()=>setSelectedIndex(index)}
                    className={`overflow-hidden rounded-lg border bg-card shadow-sm transition ${
                      isSelected ? "border-primary ring-2 ring-primary/20" : ""
                    } ${
                      disabled ? "opacity-50" : ""
                    }`}
                    onMouseEnter={() => setSelectedIndex(index)}
                  >
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        className="h-36 w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-36 w-full items-center justify-center bg-muted text-sm text-muted-foreground">
                        Sin imagen
                      </div>
                    )}

                    <div className="grid gap-3 p-3">
                      <div>
                        <h3 className="line-clamp-2 font-semibold">
                          {product.name}
                        </h3>
                        <dl className="mt-2 grid gap-1 text-sm">
                          <div className="flex flex-wrap justify-between gap-x-2">
                            <dt className="text-muted-foreground">Minorista</dt>
                            <dd className="font-medium tabular-nums">{formatMoney(product.priceSale)}</dd>
                          </div>
                          <div className="flex flex-wrap justify-between gap-x-2">
                            <dt className="text-muted-foreground">Mayorista</dt>
                            <dd className="font-medium tabular-nums">{hasWholesalePrice ? formatMoney(product.priceWholesale!) : "Sin definir"}</dd>
                          </div>
                        </dl>
                        {withoutWholesale ? <p className="mt-2 text-sm text-destructive">Sin precio mayorista</p> : (
                          <Badge variant="secondary" className="mt-2">
                            {priceType === "WHOLESALE" && hasWholesalePrice ? "Mayorista aplicado" : "Minorista aplicado"}
                          </Badge>
                        )}
                      </div>

                      <Badge variant="secondary" className="w-fit">
                        Stock disponible en deposito: {stockQuantity}{" "}
                        {unitOption?.shortLabel ?? "u."}
                      </Badge>

                      <Badge variant="outline" className="w-fit">
                        Venta por {unitOption?.label.toLowerCase() ?? "unidad"}
                      </Badge>

                      <div className="grid grid-cols-[36px_1fr_36px] gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Restar ${product.name}`}
                          disabled={disabled || quantity <= 0}
                          onClick={() =>
                            updateQuantity(product, quantity - quantityStep)
                          }
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <Input
                          type="number"
                          aria-label={`Cantidad de ${product.name}`}
                          min="0"
                          max={stockQuantity}
                          step={quantityStep}
                          disabled={disabled}
                          value={quantity}
                          onChange={(event) =>
                            updateQuantity(product, Number(event.target.value))
                          }
                          className="text-center"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Sumar ${product.name}`}
                          disabled={disabled || quantity >= stockQuantity}
                          onClick={() =>
                            updateQuantity(product, quantity + quantityStep)
                          }
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
              </div>
            </div>
          )}
        </div>

        {result?.error&&filteredProducts.length>0&&<div role="alert">{result.error}<Button type="button" onClick={()=>submitSearch(page)}>Reintentar búsqueda</Button></div>}
        {onSearch&&currentSearch&&searchPage&&searchPage.totalPages>1&&<nav className="flex shrink-0 justify-between gap-2 p-3"><Button type="button" variant="outline" disabled={searchPage.page<=1} onClick={()=>submitSearch(searchPage.page-1)}>Anterior</Button><span>Página {searchPage.page} de {searchPage.totalPages}</span><Button type="button" variant="outline" disabled={searchPage.page>=searchPage.totalPages} onClick={()=>submitSearch(searchPage.page+1)}>Siguiente</Button></nav>}
        <div className="sticky bottom-0 z-10 flex shrink-0 justify-end gap-2 border-t bg-popover pt-3">
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={selectedCount === 0 || selectedItems.some(({ product }) => cannotUseWholesale(product, requireWholesalePrice))}
            onClick={handleConfirm}
          >
            Agregar al carrito
          </Button>
        </div>
      </section>
    </div>
  );
};
