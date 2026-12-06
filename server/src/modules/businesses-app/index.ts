import { Router } from "express";
import { requireAuth } from "@/middlewares/requireAuth.js";
import { requireBusinessContext } from "@/middlewares/requireBusinessContext.middleware.js";
import { requireOperationalSubscription } from "@/middlewares/requireOperationalSubscription.middleware.js";
import { requirePasswordChangeCompleted } from "@/middlewares/requirePasswordChange.middleware.js";

import commercialRoutes from "./commercial/routes/commercial.routes.js";
import authRoutes from "./auth/index.js";
import businessRoutes from "./businesses/index.js";
import businessUserRoutes from "./business-users/index.js";
import cashMovementRoutes from "./cash-movements/index.js";
import cashRegisterRoutes from "./cash-registers/index.js";
import cashSessionRoutes from "./cash-sessions/index.js";
import cashSettlementRoutes from "./cash-settlements/index.js";
import customerRoutes from "./customers/index.js";
import orderRoutes from "./orders/index.js";
import dashboardRoutes from "./dashboard/index.js";
import deliveryRoutes from "./deliveries/index.js";
import depositRoutes from "./deposits/index.js";
import paymentMethodRoutes from "./payment-methods/index.js";
import notificationRoutes from "./notifications/index.js";
import legalRoutes from "./legal/index.js";
import productCategoryRoutes from "./product-categories/index.js";
import productRoutes from "./products/index.js";
import permissionRoutes from "./permissions/index.js";
import purchaseRoutes from "./purchases/index.js";
import saleReturnRoutes from "./sale-returns/index.js";
import saleRoutes from "./sales/index.js";
import salePaymentRoutes from "./sale-payments/index.js";
import stockRoutes from "./stock/index.js";
import stockMovementRoutes from "./stock_movements/index.js";
import subscriptionRoutes from "./subscription/index.js";
import supplierRoutes from "./suppliers/index.js";
import ticketRoutes from "./tickets/index.js";

const businessesAppRoutes = Router();

businessesAppRoutes.use(function skipPlatformRoutes(req, _res, next) {
  if (req.path.startsWith("/platform")) {
    next("router");
    return;
  }

  next();
});

businessesAppRoutes.use(authRoutes);
businessesAppRoutes.use(businessRoutes);
businessesAppRoutes.use(subscriptionRoutes);
businessesAppRoutes.use(notificationRoutes);
businessesAppRoutes.use(legalRoutes);
businessesAppRoutes.use(
  requireAuth,
  requireBusinessContext,
  requirePasswordChangeCompleted,
  requireOperationalSubscription,
);
businessesAppRoutes.use(customerRoutes);
businessesAppRoutes.use(orderRoutes);
businessesAppRoutes.use(permissionRoutes);
businessesAppRoutes.use(businessUserRoutes);
businessesAppRoutes.use(dashboardRoutes);
businessesAppRoutes.use(depositRoutes);
businessesAppRoutes.use(paymentMethodRoutes);
businessesAppRoutes.use(productCategoryRoutes);
businessesAppRoutes.use(productRoutes);
businessesAppRoutes.use(purchaseRoutes);
businessesAppRoutes.use(cashRegisterRoutes);
businessesAppRoutes.use(cashSessionRoutes);
businessesAppRoutes.use(cashSettlementRoutes);
businessesAppRoutes.use(cashMovementRoutes);
businessesAppRoutes.use(commercialRoutes);
businessesAppRoutes.use(saleRoutes);
businessesAppRoutes.use(saleReturnRoutes);
businessesAppRoutes.use(salePaymentRoutes);
businessesAppRoutes.use(deliveryRoutes);
businessesAppRoutes.use(stockRoutes);
businessesAppRoutes.use(stockMovementRoutes);
businessesAppRoutes.use(supplierRoutes);
businessesAppRoutes.use(ticketRoutes);

export {
  authRoutes,
  businessRoutes,
  businessUserRoutes,
  cashMovementRoutes,
  cashRegisterRoutes,
  cashSessionRoutes,
  cashSettlementRoutes,
  customerRoutes,
  orderRoutes,
  dashboardRoutes,
  depositRoutes,
  deliveryRoutes,
  paymentMethodRoutes,
  notificationRoutes,
  legalRoutes,
  productCategoryRoutes,
  productRoutes,
  permissionRoutes,
  purchaseRoutes,
  saleRoutes,
  salePaymentRoutes,
  stockRoutes,
  stockMovementRoutes,
  subscriptionRoutes,
  supplierRoutes,
  ticketRoutes,
};

export default businessesAppRoutes;
