import { Route, Routes } from "react-router-dom";
import { AdminLayout } from "@/components/layout/AdminLayout";
import {
  CommercialAdminPage,
  BusinessessRoutes,
  BusinessSubscriptionRoutes,
  BusinessUsersRoutes,
  CashRoutes,
  CashSettlementsRoutes,
  CategoriesRoutes,
  ClientsRoutes,
  DashboardRoutes,
  DepositsRoutes,
  DeliveriesRoutes,
  LegalRoutes,
  NotificationsRoutes,
  PaymentMethodsRoutes,
  ProductsRoutes,
  PurchasesRoutes,
  SalesRoutes,
  OrdersRoutes,
  StockRoutes,
  SuppliersRoutes,
} from "@/views/businesses-app/module";
import { ProfilePage } from "@/views/businesses-app/module/auth/page/ProfilePage";
import { PermissionRoute } from "@/views/businesses-app/components/PermissionRoute";

export const AdminRoutes = () => {
  return (
    <AdminLayout>
      <Routes>
        <Route path="/bundles" element={<PermissionRoute permissions={["bundles.view"]}><CommercialAdminPage kind="bundles"/></PermissionRoute>}/>
        <Route path="/product-promotions" element={<PermissionRoute permissions={["product_promotions.view"]}><CommercialAdminPage kind="product-promotions"/></PermissionRoute>}/>
        <Route
          path="/dashboard/*"
          element={
            <PermissionRoute permissions={["dashboard.view"]}>
              <DashboardRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/clients/*"
          element={
            <PermissionRoute permissions={["customers.view"]}>
              <ClientsRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/categories-product/*"
          element={
            <PermissionRoute permissions={["categories.view"]}>
              <CategoriesRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/products/*"
          element={
            <PermissionRoute permissions={["products.view"]}>
              <ProductsRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/deposits/*"
          element={
            <PermissionRoute permissions={["deposits.view"]}>
              <DepositsRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/payment-methods/*"
          element={
            <PermissionRoute permissions={["payment_methods.view"]}>
              <PaymentMethodsRoutes />
            </PermissionRoute>
          }
        />
        <Route path="/notifications/*" element={<NotificationsRoutes />} />
        <Route path="/orders/*" element={<PermissionRoute permissions={["orders.view", "orders.create"]}><OrdersRoutes /></PermissionRoute>} />
        <Route path="/legal/*" element={<LegalRoutes />} />
        <Route
          path="/stock/*"
          element={
            <PermissionRoute
              permissions={["stock.view", "stock.view_movements", "stock.view_critical"]}
            >
              <StockRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/cash/*"
          element={
            <PermissionRoute
              permissions={[
                "cash_sessions.view",
                "cash_sessions.view_history",
                "cash_registers.view",
              ]}
            >
              <CashRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/cash-settlements/*"
          element={
            <PermissionRoute permissions={["cash_settlements.view"]}>
              <CashSettlementsRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/sales/*"
          element={
            <PermissionRoute permissions={["sales.view", "sales.create"]}>
              <SalesRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/deliveries/*"
          element={
            <PermissionRoute permissions={["deliveries.view", "sale_payments.collect"]}>
              <DeliveriesRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/purchases/*"
          element={
            <PermissionRoute permissions={["purchases.view", "purchases.create"]}>
              <PurchasesRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/suppliers/*"
          element={
            <PermissionRoute permissions={["suppliers.view"]}>
              <SuppliersRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/businesses/*"
          element={
            <PermissionRoute permissions={["business.view"]}>
              <BusinessessRoutes />
            </PermissionRoute>
          }
        />
        <Route
          path="/subscription/*"
          element={
            <PermissionRoute permissions={["subscription.view"]}>
              <BusinessSubscriptionRoutes />
            </PermissionRoute>
          }
        />
        <Route path="/users/*" element={<BusinessUsersRoutes />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Routes>
    </AdminLayout>
  );
};
