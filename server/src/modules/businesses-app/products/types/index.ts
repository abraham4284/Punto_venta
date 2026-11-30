import type { Request } from "express";
import type { BusinessRequestUser } from "@/types/auth.types.js";
import type { ProductRichContent } from "@/shared/product-rich-content.js";
import type { ProductSaleMode, ProductSaleModeDb } from "@/shared/product-sale-mode.js";

export type ProductUnitType = "UNIT" | "KG" | "GRAM" | "LITER" | "METER";

export interface ProductDbRow {
  idProduct: number;
  idBusiness: number;
  idProductCategory: number;
  product_category_name: string;
  barcode: string | null;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  price_cost: string | number;
  price_sale: string | number;
  price_wholesale: string | number | null;
  unit_type: ProductUnitType | null;
  sale_mode: ProductSaleModeDb | null;
  availability_note: string | null;
  stock: string | number;
  stock_min: string | number;
  is_active: number;
  created_at: Date;
  updated_at: Date | null;
}

export interface ProductDetailDbRow extends ProductDbRow {
  rich_content: unknown;
}

export interface ProductResponse {
  idProduct: number;
  idBusiness: number;
  idProductCategory: number;
  productCategoryName: string;
  barcode: string | null;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  priceCost: number;
  priceSale: number;
  priceWholesale: number | null;
  unitType: ProductUnitType;
  saleMode: ProductSaleMode;
  availabilityNote: string | null;
  stock: number;
  stockMin: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date | null;
}

export interface ProductDetailResponse extends ProductResponse {
  richContent: ProductRichContent | null;
}

export interface ProductListFilters {
  idBusiness: number;
  page: number;
  limit: number;
  search: string | null;
  idProductCategory: number | null;
  isActive: boolean | null;
}

export interface ProductListPagination {
  page: number;
  currentPage: number;
  limit: number;
  total: number;
  totalRecords: number;
  totalPages: number;
}

export interface ProductListResponse {
  items: ProductResponse[];
  pagination: ProductListPagination;
}

export interface CreateProductPayload {
  idBusiness: number;
  idProductCategory: number;
  idDeposit: number;
  initialStock: number;
  barcode?: string | null;
  name: string;
  description?: string | null;
  richContent?: ProductRichContent | null;
  imageUrl?: string | null;
  priceCost: number;
  priceSale: number;
  priceWholesale?: number | null;
  unitType: ProductUnitType;
  saleMode?: ProductSaleMode;
  availabilityNote?: string | null;
  stockMin?: number;
}

export interface UpdateProductPayload {
  idBusiness: number;
  idProduct: number;
  idProductCategory?: number;
  barcode?: string | null;
  name?: string;
  description?: string | null;
  richContent?: ProductRichContent | null;
  imageUrl?: string | null;
  priceCost?: number;
  priceSale?: number;
  priceWholesale?: number | null;
  unitType?: ProductUnitType;
  saleMode?: ProductSaleMode;
  availabilityNote?: string | null;
  stockMin?: number;
}

export interface UpdateProductPricesInput {
  idBusiness: number;
  idProduct: number;
  priceCost: number;
  priceSale: number;
  priceWholesale?: number | null;
}

export interface ToggleProductStatusPayload {
  idBusiness: number;
  idProduct: number;
  isActive: boolean;
}

export interface ProductAuthenticatedRequest extends Request {
  user: BusinessRequestUser;
}
export const PRODUCT_PRICE_LABEL_EXPORT_LIMIT = 2000;

export interface ProductPriceLabel {
  idProduct: number;
  name: string;
  barcode: string | null;
  categoryName: string;
  imageUrl: string | null;
  priceSale: number;
  priceWholesale: number | null;
  isActive: boolean;
}
