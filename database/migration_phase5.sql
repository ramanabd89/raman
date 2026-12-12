-- RamanPhone — Phase 5 migration: staff accounts that sell in the shop (POS).
-- orders.sold_by / channel: which staff member rang up an in-store sale; products.created_by: who added a product.
ALTER TABLE `orders`
  ADD COLUMN `sold_by` BIGINT NULL,
  ADD COLUMN `channel` VARCHAR(10) NOT NULL DEFAULT 'online';
CREATE INDEX `idx_orders_sold_by` ON `orders` (`sold_by`, `created_at`);
CREATE INDEX `idx_orders_channel` ON `orders` (`channel`, `created_at`);
ALTER TABLE `products` ADD COLUMN `created_by` BIGINT NULL;
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES ('pos_max_discount_pct', '10');
INSERT INTO `settings` (`key`, `value`) VALUES ('schema_version', '5') ON DUPLICATE KEY UPDATE `value` = '5';
