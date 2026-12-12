-- RamanPhone — Phase 6 migration: shop sales of things that are not in the catalog, and a SIM card register.
-- order_items.kind: product (catalog) · custom (typed in at the till) · card (top-up card) · sim (SIM card, details in sim_sales).
ALTER TABLE `order_items` ADD COLUMN `kind` VARCHAR(10) NOT NULL DEFAULT 'product';
CREATE TABLE IF NOT EXISTS `sim_sales` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT NOT NULL,
  `order_item_id` BIGINT NULL,
  `carrier` VARCHAR(40) NOT NULL,
  `sim_number` VARCHAR(20) NOT NULL,
  `serial` VARCHAR(30) NOT NULL,
  `buyer_name` VARCHAR(80) NULL,
  `buyer_phone` VARCHAR(20) NOT NULL,
  `id_type` VARCHAR(12) NULL,
  `id_number` VARCHAR(40) NULL,
  `line_type` VARCHAR(12) NOT NULL DEFAULT 'prepaid',
  `package` VARCHAR(80) NULL,
  `credit` BIGINT NOT NULL DEFAULT 0,
  `price` BIGINT NOT NULL,
  `cost` BIGINT NOT NULL DEFAULT 0,
  `vip` TINYINT NOT NULL DEFAULT 0,
  `registered` TINYINT NOT NULL DEFAULT 0,
  `note` VARCHAR(300) NULL,
  `sold_by` BIGINT NULL,
  `status` VARCHAR(12) NOT NULL DEFAULT 'sold',
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sim_created` (`created_at`),
  KEY `idx_sim_carrier` (`carrier`, `created_at`),
  KEY `idx_sim_number` (`sim_number`),
  KEY `idx_sim_serial` (`serial`),
  KEY `idx_sim_buyer` (`buyer_phone`),
  KEY `idx_sim_order` (`order_id`),
  CONSTRAINT `fk_sim_sales_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES ('sim_carriers', 'آسياسيل\nزين العراق\nكورك تيليكوم\nنوروز\nفاست لينك\nكوران نت\nويجو\nتيشك نت');
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES ('card_values', '5000,10000,15000,25000,50000');
INSERT INTO `settings` (`key`, `value`) VALUES ('schema_version', '6') ON DUPLICATE KEY UPDATE `value` = '6';
