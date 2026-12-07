/*
  004_add_foreign_keys.sql
  Generated from server/src/db/export_db structure-only dump.
  Target defaults: ENGINE=InnoDB, CHARACTER SET utf8mb4, COLLATE utf8mb4_unicode_ci.
*/

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_add_foreign_key_if_not_exists$$
CREATE PROCEDURE sp_add_foreign_key_if_not_exists(
  IN p_constraint_name VARCHAR(128),
  IN p_sql TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.REFERENTIAL_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND CONSTRAINT_NAME = p_constraint_name
  ) THEN
    SET @ddl = p_sql;
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DELIMITER ;

CALL sp_add_foreign_key_if_not_exists('fk_role_permissions_permission', 'ALTER TABLE `role_permissions` ADD CONSTRAINT `fk_role_permissions_permission` FOREIGN KEY (`idPermission`) REFERENCES `permissions` (`idPermission`)');
CALL sp_add_foreign_key_if_not_exists('fk_business_users_business', 'ALTER TABLE `business_users` ADD CONSTRAINT `fk_business_users_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_business_users_user', 'ALTER TABLE `business_users` ADD CONSTRAINT `fk_business_users_user` FOREIGN KEY (`idUser`) REFERENCES `users` (`idUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_platform_users_users1', 'ALTER TABLE `platform_users` ADD CONSTRAINT `fk_platform_users_users1` FOREIGN KEY (`idUser`) REFERENCES `users` (`idUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_legal_document_versions_document', 'ALTER TABLE `legal_document_versions` ADD CONSTRAINT `fk_legal_document_versions_document` FOREIGN KEY (`idLegalDocument`) REFERENCES `legal_documents` (`idLegalDocument`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_legal_document_versions_platform_user', 'ALTER TABLE `legal_document_versions` ADD CONSTRAINT `fk_legal_document_versions_platform_user` FOREIGN KEY (`created_by_platform_user_id`) REFERENCES `platform_users` (`idPlatformUser`) ON DELETE SET NULL ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_legal_acceptances_version', 'ALTER TABLE `legal_acceptances` ADD CONSTRAINT `fk_legal_acceptances_version` FOREIGN KEY (`idLegalDocumentVersion`) REFERENCES `legal_document_versions` (`idLegalDocumentVersion`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_legal_acceptances_business_user', 'ALTER TABLE `legal_acceptances` ADD CONSTRAINT `fk_legal_acceptances_business_user` FOREIGN KEY (`idBusiness`, `idUser`) REFERENCES `business_users` (`idBusiness`, `idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_business_user_permissions_business', 'ALTER TABLE `business_user_permissions` ADD CONSTRAINT `fk_business_user_permissions_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_business_user_permissions_created_by', 'ALTER TABLE `business_user_permissions` ADD CONSTRAINT `fk_business_user_permissions_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`idUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_business_user_permissions_permission', 'ALTER TABLE `business_user_permissions` ADD CONSTRAINT `fk_business_user_permissions_permission` FOREIGN KEY (`idPermission`) REFERENCES `permissions` (`idPermission`)');
CALL sp_add_foreign_key_if_not_exists('fk_business_user_permissions_user', 'ALTER TABLE `business_user_permissions` ADD CONSTRAINT `fk_business_user_permissions_user` FOREIGN KEY (`idUser`) REFERENCES `users` (`idUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_business_subscriptions_businesses1', 'ALTER TABLE `business_subscriptions` ADD CONSTRAINT `fk_business_subscriptions_businesses1` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_business_subscriptions_subscription_plans1', 'ALTER TABLE `business_subscriptions` ADD CONSTRAINT `fk_business_subscriptions_subscription_plans1` FOREIGN KEY (`idSubscriptionPlan`) REFERENCES `subscription_plans` (`idSubscriptionPlan`)');
CALL sp_add_foreign_key_if_not_exists('fk_subscription_events_business_subscriptions1', 'ALTER TABLE `subscription_events` ADD CONSTRAINT `fk_subscription_events_business_subscriptions1` FOREIGN KEY (`idBusinessSubscription`) REFERENCES `business_subscriptions` (`idBusinessSubscription`)');
CALL sp_add_foreign_key_if_not_exists('fk_subscription_payments_business_subscriptions1', 'ALTER TABLE `subscription_payments` ADD CONSTRAINT `fk_subscription_payments_business_subscriptions1` FOREIGN KEY (`idBusinessSubscription`) REFERENCES `business_subscriptions` (`idBusinessSubscription`)');
CALL sp_add_foreign_key_if_not_exists('fk_platform_audit_logs_platform_user', 'ALTER TABLE `platform_audit_logs` ADD CONSTRAINT `fk_platform_audit_logs_platform_user` FOREIGN KEY (`idPlatformUser`) REFERENCES `platform_users` (`idPlatformUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_platform_audit_logs_business', 'ALTER TABLE `platform_audit_logs` ADD CONSTRAINT `fk_platform_audit_logs_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_user_sessions_users1', 'ALTER TABLE `user_sessions` ADD CONSTRAINT `fk_user_sessions_users1` FOREIGN KEY (`idUser`) REFERENCES `users` (`idUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_notifications_business', 'ALTER TABLE `notifications` ADD CONSTRAINT `fk_notifications_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_notifications_created_by_user', 'ALTER TABLE `notifications` ADD CONSTRAINT `fk_notifications_created_by_user` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`idUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_notifications_created_by_platform_user', 'ALTER TABLE `notifications` ADD CONSTRAINT `fk_notifications_created_by_platform_user` FOREIGN KEY (`created_by_platform_user_id`) REFERENCES `platform_users` (`idPlatformUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_notification_recipients_notification', 'ALTER TABLE `notification_recipients` ADD CONSTRAINT `fk_notification_recipients_notification` FOREIGN KEY (`idNotification`) REFERENCES `notifications` (`idNotification`) ON DELETE CASCADE ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_notification_recipients_user', 'ALTER TABLE `notification_recipients` ADD CONSTRAINT `fk_notification_recipients_user` FOREIGN KEY (`idUser`) REFERENCES `users` (`idUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_notification_recipients_platform_user', 'ALTER TABLE `notification_recipients` ADD CONSTRAINT `fk_notification_recipients_platform_user` FOREIGN KEY (`idPlatformUser`) REFERENCES `platform_users` (`idPlatformUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_customers_business', 'ALTER TABLE `customers` ADD CONSTRAINT `fk_customers_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_suppliers_business', 'ALTER TABLE `suppliers` ADD CONSTRAINT `fk_suppliers_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_deposits_business', 'ALTER TABLE `deposits` ADD CONSTRAINT `fk_deposits_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_payment_methods_business', 'ALTER TABLE `payment_methods` ADD CONSTRAINT `fk_payment_methods_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_cash_registers_business', 'ALTER TABLE `cash_registers` ADD CONSTRAINT `fk_cash_registers_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_sessions_business', 'ALTER TABLE `cash_sessions` ADD CONSTRAINT `fk_cash_sessions_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_sessions_register', 'ALTER TABLE `cash_sessions` ADD CONSTRAINT `fk_cash_sessions_register` FOREIGN KEY (`idBusiness`, `idCashRegister`) REFERENCES `cash_registers` (`idBusiness`, `idCashRegister`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_sessions_opened_by_user', 'ALTER TABLE `cash_sessions` ADD CONSTRAINT `fk_cash_sessions_opened_by_user` FOREIGN KEY (`opened_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_sessions_closed_by_user', 'ALTER TABLE `cash_sessions` ADD CONSTRAINT `fk_cash_sessions_closed_by_user` FOREIGN KEY (`closed_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_movements_business', 'ALTER TABLE `cash_movements` ADD CONSTRAINT `fk_cash_movements_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_movements_session', 'ALTER TABLE `cash_movements` ADD CONSTRAINT `fk_cash_movements_session` FOREIGN KEY (`idCashSession`) REFERENCES `cash_sessions` (`idCashSession`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_movements_user', 'ALTER TABLE `cash_movements` ADD CONSTRAINT `fk_cash_movements_user` FOREIGN KEY (`idUser`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_summaries_business', 'ALTER TABLE `cash_session_payment_summaries` ADD CONSTRAINT `fk_cash_summaries_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_summaries_session', 'ALTER TABLE `cash_session_payment_summaries` ADD CONSTRAINT `fk_cash_summaries_session` FOREIGN KEY (`idCashSession`) REFERENCES `cash_sessions` (`idCashSession`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_summaries_payment_method', 'ALTER TABLE `cash_session_payment_summaries` ADD CONSTRAINT `fk_cash_summaries_payment_method` FOREIGN KEY (`idPaymentMethod`) REFERENCES `payment_methods` (`idPaymentMethod`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_product_categories_business', 'ALTER TABLE `product_categories` ADD CONSTRAINT `fk_product_categories_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_products_business', 'ALTER TABLE `products` ADD CONSTRAINT `fk_products_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_products_category', 'ALTER TABLE `products` ADD CONSTRAINT `fk_products_category` FOREIGN KEY (`idBusiness`, `idProductCategory`) REFERENCES `product_categories` (`idBusiness`, `idProductCategory`)');
CALL sp_add_foreign_key_if_not_exists('fk_product_images_product', 'ALTER TABLE `product_images` ADD CONSTRAINT `fk_product_images_product` FOREIGN KEY (`idBusiness`, `idProduct`) REFERENCES `products` (`idBusiness`, `idProduct`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_stock_business', 'ALTER TABLE `stock` ADD CONSTRAINT `fk_stock_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_stock_deposit', 'ALTER TABLE `stock` ADD CONSTRAINT `fk_stock_deposit` FOREIGN KEY (`idBusiness`, `idDeposit`) REFERENCES `deposits` (`idBusiness`, `idDeposit`)');
CALL sp_add_foreign_key_if_not_exists('fk_stock_product', 'ALTER TABLE `stock` ADD CONSTRAINT `fk_stock_product` FOREIGN KEY (`idBusiness`, `idProduct`) REFERENCES `products` (`idBusiness`, `idProduct`)');
CALL sp_add_foreign_key_if_not_exists('fk_purchases_business', 'ALTER TABLE `purchases` ADD CONSTRAINT `fk_purchases_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_purchases_supplier', 'ALTER TABLE `purchases` ADD CONSTRAINT `fk_purchases_supplier` FOREIGN KEY (`idBusiness`, `idSupplier`) REFERENCES `suppliers` (`idBusiness`, `idSupplier`)');
CALL sp_add_foreign_key_if_not_exists('fk_purchases_user', 'ALTER TABLE `purchases` ADD CONSTRAINT `fk_purchases_user` FOREIGN KEY (`idUser`) REFERENCES `users` (`idUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_purchase_details_deposit', 'ALTER TABLE `purchase_details` ADD CONSTRAINT `fk_purchase_details_deposit` FOREIGN KEY (`idBusiness`, `idDeposit`) REFERENCES `deposits` (`idBusiness`, `idDeposit`)');
CALL sp_add_foreign_key_if_not_exists('fk_purchase_details_product', 'ALTER TABLE `purchase_details` ADD CONSTRAINT `fk_purchase_details_product` FOREIGN KEY (`idBusiness`, `idProduct`) REFERENCES `products` (`idBusiness`, `idProduct`)');
CALL sp_add_foreign_key_if_not_exists('fk_purchase_details_purchase', 'ALTER TABLE `purchase_details` ADD CONSTRAINT `fk_purchase_details_purchase` FOREIGN KEY (`idBusiness`, `idPurchase`) REFERENCES `purchases` (`idBusiness`, `idPurchase`)');
CALL sp_add_foreign_key_if_not_exists('fk_sales_business', 'ALTER TABLE `sales` ADD CONSTRAINT `fk_sales_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_sales_cash_session', 'ALTER TABLE `sales` ADD CONSTRAINT `fk_sales_cash_session` FOREIGN KEY (`idCashSession`) REFERENCES `cash_sessions` (`idCashSession`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sales_customer', 'ALTER TABLE `sales` ADD CONSTRAINT `fk_sales_customer` FOREIGN KEY (`idBusiness`, `idCustomer`) REFERENCES `customers` (`idBusiness`, `idCustomer`)');
CALL sp_add_foreign_key_if_not_exists('fk_sales_deposit', 'ALTER TABLE `sales` ADD CONSTRAINT `fk_sales_deposit` FOREIGN KEY (`idBusiness`, `idDeposit`) REFERENCES `deposits` (`idBusiness`, `idDeposit`)');
CALL sp_add_foreign_key_if_not_exists('fk_sales_user', 'ALTER TABLE `sales` ADD CONSTRAINT `fk_sales_user` FOREIGN KEY (`idUser`) REFERENCES `users` (`idUser`)');
CALL sp_add_foreign_key_if_not_exists('fk_sale_details_product', 'ALTER TABLE `sale_details` ADD CONSTRAINT `fk_sale_details_product` FOREIGN KEY (`idBusiness`, `idProduct`) REFERENCES `products` (`idBusiness`, `idProduct`)');
CALL sp_add_foreign_key_if_not_exists('fk_sale_details_sale', 'ALTER TABLE `sale_details` ADD CONSTRAINT `fk_sale_details_sale` FOREIGN KEY (`idBusiness`, `idSale`) REFERENCES `sales` (`idBusiness`, `idSale`)');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payments_sale', 'ALTER TABLE `sale_payments` ADD CONSTRAINT `fk_sale_payments_sale` FOREIGN KEY (`idBusiness`, `idSale`) REFERENCES `sales` (`idBusiness`, `idSale`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payments_payment_method', 'ALTER TABLE `sale_payments` ADD CONSTRAINT `fk_sale_payments_payment_method` FOREIGN KEY (`idBusiness`, `idPaymentMethod`) REFERENCES `payment_methods` (`idBusiness`, `idPaymentMethod`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payments_created_by', 'ALTER TABLE `sale_payments` ADD CONSTRAINT `fk_sale_payments_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payments_collected_by', 'ALTER TABLE `sale_payments` ADD CONSTRAINT `fk_sale_payments_collected_by` FOREIGN KEY (`collected_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payments_confirmed_by', 'ALTER TABLE `sale_payments` ADD CONSTRAINT `fk_sale_payments_confirmed_by` FOREIGN KEY (`confirmed_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payments_cancelled_by', 'ALTER TABLE `sale_payments` ADD CONSTRAINT `fk_sale_payments_cancelled_by` FOREIGN KEY (`cancelled_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payments_cash_session', 'ALTER TABLE `sale_payments` ADD CONSTRAINT `fk_sale_payments_cash_session` FOREIGN KEY (`idCashSession`) REFERENCES `cash_sessions` (`idCashSession`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payment_events_payment', 'ALTER TABLE `sale_payment_events` ADD CONSTRAINT `fk_sale_payment_events_payment` FOREIGN KEY (`idBusiness`, `idSalePayment`) REFERENCES `sale_payments` (`idBusiness`, `idSalePayment`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payment_events_created_by', 'ALTER TABLE `sale_payment_events` ADD CONSTRAINT `fk_sale_payment_events_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_deliveries_sale', 'ALTER TABLE `sale_deliveries` ADD CONSTRAINT `fk_sale_deliveries_sale` FOREIGN KEY (`idBusiness`, `idSale`) REFERENCES `sales` (`idBusiness`, `idSale`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_deliveries_assigned_to', 'ALTER TABLE `sale_deliveries` ADD CONSTRAINT `fk_sale_deliveries_assigned_to` FOREIGN KEY (`assigned_to_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_deliveries_created_by', 'ALTER TABLE `sale_deliveries` ADD CONSTRAINT `fk_sale_deliveries_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_delivery_events_delivery', 'ALTER TABLE `delivery_events` ADD CONSTRAINT `fk_delivery_events_delivery` FOREIGN KEY (`idBusiness`, `idSaleDelivery`) REFERENCES `sale_deliveries` (`idBusiness`, `idSaleDelivery`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_delivery_events_created_by', 'ALTER TABLE `delivery_events` ADD CONSTRAINT `fk_delivery_events_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_settlements_cash_session', 'ALTER TABLE `cash_settlements` ADD CONSTRAINT `fk_cash_settlements_cash_session` FOREIGN KEY (`idCashSession`) REFERENCES `cash_sessions` (`idCashSession`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_settlements_collector', 'ALTER TABLE `cash_settlements` ADD CONSTRAINT `fk_cash_settlements_collector` FOREIGN KEY (`collector_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_cash_settlements_received_by', 'ALTER TABLE `cash_settlements` ADD CONSTRAINT `fk_cash_settlements_received_by` FOREIGN KEY (`received_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_payments_cash_settlement', 'ALTER TABLE `sale_payments` ADD CONSTRAINT `fk_sale_payments_cash_settlement` FOREIGN KEY (`idBusiness`, `idCashSettlement`) REFERENCES `cash_settlements` (`idBusiness`, `idCashSettlement`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_stock_movements_business', 'ALTER TABLE `stock_movements` ADD CONSTRAINT `fk_stock_movements_business` FOREIGN KEY (`idBusiness`) REFERENCES `businesses` (`idBusiness`)');
CALL sp_add_foreign_key_if_not_exists('fk_stock_movements_deposit_from', 'ALTER TABLE `stock_movements` ADD CONSTRAINT `fk_stock_movements_deposit_from` FOREIGN KEY (`idBusiness`, `idDepositFrom`) REFERENCES `deposits` (`idBusiness`, `idDeposit`)');
CALL sp_add_foreign_key_if_not_exists('fk_stock_movements_deposit_to', 'ALTER TABLE `stock_movements` ADD CONSTRAINT `fk_stock_movements_deposit_to` FOREIGN KEY (`idBusiness`, `idDepositTo`) REFERENCES `deposits` (`idBusiness`, `idDeposit`)');
CALL sp_add_foreign_key_if_not_exists('fk_stock_movements_product', 'ALTER TABLE `stock_movements` ADD CONSTRAINT `fk_stock_movements_product` FOREIGN KEY (`idBusiness`, `idProduct`) REFERENCES `products` (`idBusiness`, `idProduct`)');
CALL sp_add_foreign_key_if_not_exists('fk_stock_movements_user', 'ALTER TABLE `stock_movements` ADD CONSTRAINT `fk_stock_movements_user` FOREIGN KEY (`idUser`) REFERENCES `users` (`idUser`)');

-- Orders Core F3
CALL sp_add_foreign_key_if_not_exists('fk_orders_business', 'ALTER TABLE orders ADD CONSTRAINT fk_orders_business FOREIGN KEY (idBusiness) REFERENCES businesses (idBusiness)');
CALL sp_add_foreign_key_if_not_exists('fk_orders_customer', 'ALTER TABLE orders ADD CONSTRAINT fk_orders_customer FOREIGN KEY (idBusiness, idCustomer) REFERENCES customers (idBusiness, idCustomer)');
CALL sp_add_foreign_key_if_not_exists('fk_orders_deposit', 'ALTER TABLE orders ADD CONSTRAINT fk_orders_deposit FOREIGN KEY (idBusiness, idDeposit) REFERENCES deposits (idBusiness, idDeposit)');
CALL sp_add_foreign_key_if_not_exists('fk_orders_payment_method', 'ALTER TABLE orders ADD CONSTRAINT fk_orders_payment_method FOREIGN KEY (idBusiness, expected_payment_method_id) REFERENCES payment_methods (idBusiness, idPaymentMethod)');
CALL sp_add_foreign_key_if_not_exists('fk_orders_creator', 'ALTER TABLE orders ADD CONSTRAINT fk_orders_creator FOREIGN KEY (idBusiness, created_by_user_id) REFERENCES business_users (idBusiness, idUser)');
CALL sp_add_foreign_key_if_not_exists('fk_orders_updater', 'ALTER TABLE orders ADD CONSTRAINT fk_orders_updater FOREIGN KEY (idBusiness, updated_by_user_id) REFERENCES business_users (idBusiness, idUser)');
CALL sp_add_foreign_key_if_not_exists('fk_order_details_order', 'ALTER TABLE order_details ADD CONSTRAINT fk_order_details_order FOREIGN KEY (idBusiness, idOrder) REFERENCES orders (idBusiness, idOrder)');
CALL sp_add_foreign_key_if_not_exists('fk_order_details_product', 'ALTER TABLE order_details ADD CONSTRAINT fk_order_details_product FOREIGN KEY (idBusiness, idProduct) REFERENCES products (idBusiness, idProduct)');
CALL sp_add_foreign_key_if_not_exists('fk_order_events_order', 'ALTER TABLE order_events ADD CONSTRAINT fk_order_events_order FOREIGN KEY (idBusiness, idOrder) REFERENCES orders (idBusiness, idOrder)');
CALL sp_add_foreign_key_if_not_exists('fk_order_events_actor', 'ALTER TABLE order_events ADD CONSTRAINT fk_order_events_actor FOREIGN KEY (idBusiness, idUser) REFERENCES business_users (idBusiness, idUser)');
-- End Orders Core F3
-- Order to Sale F5
CALL sp_add_foreign_key_if_not_exists('fk_sales_order', 'ALTER TABLE sales ADD CONSTRAINT fk_sales_order FOREIGN KEY (idBusiness, idOrder) REFERENCES orders (idBusiness, idOrder)');
-- F8 Returns / Refunds
CALL sp_add_foreign_key_if_not_exists('fk_return_sale', 'ALTER TABLE `sale_returns` ADD CONSTRAINT `fk_return_sale` FOREIGN KEY (`idBusiness`, `idSale`) REFERENCES `sales` (`idBusiness`, `idSale`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_return_actor', 'ALTER TABLE `sale_returns` ADD CONSTRAINT `fk_return_actor` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_return_items_return', 'ALTER TABLE `sale_return_items` ADD CONSTRAINT `fk_sale_return_items_return` FOREIGN KEY (`idBusiness`, `idSaleReturn`) REFERENCES `sale_returns` (`idBusiness`, `idSaleReturn`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_sale_refunds_return', 'ALTER TABLE `sale_refunds` ADD CONSTRAINT `fk_sale_refunds_return` FOREIGN KEY (`idBusiness`, `idSaleReturn`) REFERENCES `sale_returns` (`idBusiness`, `idSaleReturn`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_return_item_detail', 'ALTER TABLE `sale_return_items` ADD CONSTRAINT `fk_return_item_detail` FOREIGN KEY (`idBusiness`, `idSaleDetail`) REFERENCES `sale_details` (`idBusiness`, `idSaleDetail`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_return_item_product', 'ALTER TABLE `sale_return_items` ADD CONSTRAINT `fk_return_item_product` FOREIGN KEY (`idBusiness`, `idProduct`) REFERENCES `products` (`idBusiness`, `idProduct`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_refund_payment', 'ALTER TABLE `sale_refunds` ADD CONSTRAINT `fk_refund_payment` FOREIGN KEY (`idBusiness`, `idSalePayment`) REFERENCES `sale_payments` (`idBusiness`, `idSalePayment`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_refund_session', 'ALTER TABLE `sale_refunds` ADD CONSTRAINT `fk_refund_session` FOREIGN KEY (`idBusiness`, `idCashSession`) REFERENCES `cash_sessions` (`idBusiness`, `idCashSession`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_refund_movement', 'ALTER TABLE `sale_refunds` ADD CONSTRAINT `fk_refund_movement` FOREIGN KEY (`idBusiness`, `idCashMovement`) REFERENCES `cash_movements` (`idBusiness`, `idCashMovement`) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_refund_actor', 'ALTER TABLE `sale_refunds` ADD CONSTRAINT `fk_refund_actor` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`idUser`) ON DELETE RESTRICT ON UPDATE RESTRICT');


-- F1 commercial integrity.
CALL sp_add_foreign_key_if_not_exists('fk_bundle_business', 'ALTER TABLE product_bundles ADD CONSTRAINT fk_bundle_business FOREIGN KEY (idBusiness) REFERENCES businesses (idBusiness) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_bundle_reference_deposit', 'ALTER TABLE product_bundles ADD CONSTRAINT fk_bundle_reference_deposit FOREIGN KEY (idBusiness,id_reference_deposit) REFERENCES deposits (idBusiness,idDeposit) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_bundle_item_bundle', 'ALTER TABLE product_bundle_items ADD CONSTRAINT fk_bundle_item_bundle FOREIGN KEY (idBusiness,idBundle) REFERENCES product_bundles (idBusiness,idBundle) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_bundle_item_product', 'ALTER TABLE product_bundle_items ADD CONSTRAINT fk_bundle_item_product FOREIGN KEY (idBusiness,idProduct) REFERENCES products (idBusiness,idProduct) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_promotion_product', 'ALTER TABLE product_promotions ADD CONSTRAINT fk_promotion_product FOREIGN KEY (idBusiness,idProduct) REFERENCES products (idBusiness,idProduct) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_commercial_request_business', 'ALTER TABLE commercial_sale_requests ADD CONSTRAINT fk_commercial_request_business FOREIGN KEY (idBusiness) REFERENCES businesses (idBusiness) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_commercial_request_sale', 'ALTER TABLE commercial_sale_requests ADD CONSTRAINT fk_commercial_request_sale FOREIGN KEY (idBusiness,idSale) REFERENCES sales (idBusiness,idSale) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_commercial_line_detail', 'ALTER TABLE sale_commercial_lines ADD CONSTRAINT fk_commercial_line_detail FOREIGN KEY (idBusiness,idSaleDetail) REFERENCES sale_details (idBusiness,idSaleDetail) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_bundle_created_by_user_id', 'ALTER TABLE product_bundles ADD CONSTRAINT fk_bundle_created_by_user_id FOREIGN KEY (idBusiness,created_by_user_id) REFERENCES business_users (idBusiness,idUser) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_bundle_updated_by_user_id', 'ALTER TABLE product_bundles ADD CONSTRAINT fk_bundle_updated_by_user_id FOREIGN KEY (idBusiness,updated_by_user_id) REFERENCES business_users (idBusiness,idUser) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_promotion_created_by_user_id', 'ALTER TABLE product_promotions ADD CONSTRAINT fk_promotion_created_by_user_id FOREIGN KEY (idBusiness,created_by_user_id) REFERENCES business_users (idBusiness,idUser) ON DELETE RESTRICT ON UPDATE RESTRICT');
CALL sp_add_foreign_key_if_not_exists('fk_promotion_updated_by_user_id', 'ALTER TABLE product_promotions ADD CONSTRAINT fk_promotion_updated_by_user_id FOREIGN KEY (idBusiness,updated_by_user_id) REFERENCES business_users (idBusiness,idUser) ON DELETE RESTRICT ON UPDATE RESTRICT');
DROP PROCEDURE IF EXISTS sp_add_foreign_key_if_not_exists;
