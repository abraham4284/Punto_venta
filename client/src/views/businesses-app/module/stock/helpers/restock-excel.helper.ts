import Decimal from "decimal.js";
import type { CriticalStockAlertStatus, CriticalStockReportResponse } from "../types/stock.types";
import type { ProductResponse } from "../../products/types/products.types";
import type { PurchaseCartItem } from "../../purchases/types";

const formatNumber = (value: number) => {
  return new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
};

const escapeHtml = (value: string | number | null | undefined) => {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
};

const getShortageQuantity = (item: CriticalStockReportResponse) => {
  return Math.max(item.stockMin - item.quantity, 0);
};

export const getInitialPurchaseQuantity = (item: CriticalStockReportResponse) => {
  const shortage = getShortageQuantity(item);
  return shortage > 0 ? shortage : 1;
};

const getStatusLabel = (status: CriticalStockAlertStatus) => {
  const labels: Record<CriticalStockAlertStatus, string> = {
    CRITICAL_ZERO: "Sin stock",
    CRITICAL_LOW: "Bajo minimo",
    CRITICAL_EQUAL: "En el minimo",
  };

  return labels[status];
};

const roundMoney = (value: Decimal) => {
  return Number(value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toString());
};

export const mapCriticalItemToProduct = (
  item: CriticalStockReportResponse,
): ProductResponse => {
  return {
    idProduct: item.idProduct,
    idDeposit: item.idDeposit,
    idBusiness: item.idBusiness,
    idProductCategory: item.idProductCategory ?? 0,
    categoryName: item.categoryName,
    productCategoryName: item.categoryName,
    barcode: item.barcode,
    name: item.productName,
    slug: "",
    description: null,
    imageUrl: item.imageUrl,
    priceCost: item.priceCost,
    priceSale: item.priceCost,
    priceWholesale: null,
    unitType: item.unitType,
    saleMode: "stock",
    availabilityNote: null,
    stock: item.quantity,
    stockMin: item.stockMin,
    isActive: true,
    createdAt: new Date(),
    updatedAt: null,
  };
};

export const mapCriticalItemToCartItem = (
  item: CriticalStockReportResponse,
): PurchaseCartItem => {
  const quantity = getInitialPurchaseQuantity(item);
  const subtotal = roundMoney(new Decimal(quantity).mul(item.priceCost));

  return {
    unitType:item.unitType,
    idProduct: item.idProduct,
    productName: item.productName,
    barcode: item.barcode,
    imageUrl: item.imageUrl,
    idDeposit: item.idDeposit,
    depositName: item.depositName,
    quantity,
    unitPrice: item.priceCost,
    discountAmount: 0,
    subtotal,
  };
};

const downloadBlob = (content: string, fileName: string, type: string) => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.click();

  URL.revokeObjectURL(url);
};

const buildExcelRows = (data: CriticalStockReportResponse[]) => {
  return data
    .map((item) => {
      return `
        <tr>
          <td>${escapeHtml(item.productName)}</td>
          <td>${escapeHtml(item.barcode || "Sin codigo")}</td>
          <td>${escapeHtml(item.depositName)}</td>
          <td>${formatNumber(item.quantity)}</td>
          <td>${formatNumber(item.stockMin)}</td>
          <td>${formatNumber(getShortageQuantity(item))}</td>
          <td>${escapeHtml(getStatusLabel(item.alertStatus))}</td>
        </tr>
      `;
    })
    .join("");
};

export const exportToExcel = (
  data: CriticalStockReportResponse[],
  fileSuffix: string,
) => {
  const rows = buildExcelRows(data);
  const content = `
    <html>
      <head><meta charset="utf-8" /></head>
      <body>
        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Codigo de barras</th>
              <th>Deposito</th>
              <th>Stock actual</th>
              <th>Stock minimo</th>
              <th>Faltante minimo</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </body>
    </html>
  `;

  downloadBlob(
    content,
    `reposicion-inventario-${fileSuffix}.xls`,
    "application/vnd.ms-excel;charset=utf-8",
  );
};

