-- RamanPhone — MySQL 8 / MariaDB 10.3+ schema (utf8mb4). Run by install.php.
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `name` TEXT NOT NULL,
  `phone` VARCHAR(191) NOT NULL,
  `password_hash` TEXT NOT NULL,
  `role` VARCHAR(191) NOT NULL DEFAULT 'customer',
  `wallet` BIGINT NOT NULL DEFAULT 0,
  `referral_code` VARCHAR(191),
  `referred_by` BIGINT,
  `referral_paid` BIGINT NOT NULL DEFAULT 0,
  `avatar` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `blocked` BIGINT NOT NULL DEFAULT 0,
  `block_reason` TEXT,
  `totp_secret` TEXT,
  `totp_enabled` BIGINT NOT NULL DEFAULT 0,
  `admin_note` TEXT,
  `totp_last_step` BIGINT NOT NULL DEFAULT 0,
  `signup_ip` VARCHAR(64) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_referral_code` (`referral_code`),
  UNIQUE KEY `uq_users_phone` (`phone`),
  CONSTRAINT `fk_users_referred_by` FOREIGN KEY (`referred_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
  `token` VARCHAR(191),
  `user_id` BIGINT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `user_agent` VARCHAR(255) NULL,
  `ip` VARCHAR(64) NULL,
  `last_seen_at` DATETIME NULL,
  PRIMARY KEY (`token`),
  KEY `idx_sessions_user` (`user_id`),
  CONSTRAINT `fk_sessions_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `addresses` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT NOT NULL,
  `city` TEXT NOT NULL,
  `area` TEXT,
  `details` TEXT NOT NULL,
  `is_default` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_addresses_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `categories` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `parent_id` BIGINT,
  `name_ku` TEXT NOT NULL,
  `name_ar` TEXT,
  `name_en` TEXT,
  `image` TEXT,
  `sort` BIGINT NOT NULL DEFAULT 0,
  `slug` VARCHAR(191),
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_categories_parent_id` FOREIGN KEY (`parent_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `products` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `category_id` BIGINT,
  `name_ku` TEXT NOT NULL,
  `name_ar` TEXT,
  `name_en` TEXT,
  `desc_ku` TEXT,
  `desc_ar` TEXT,
  `desc_en` TEXT,
  `brand` TEXT,
  `price` BIGINT NOT NULL,
  `old_price` BIGINT,
  `stock` BIGINT NOT NULL DEFAULT 0,
  `image` TEXT,
  `images` TEXT NOT NULL DEFAULT ('[]'),
  `featured` BIGINT NOT NULL DEFAULT 0,
  `trending` BIGINT NOT NULL DEFAULT 0,
  `flash_sale` BIGINT NOT NULL DEFAULT 0,
  `sold` BIGINT NOT NULL DEFAULT 0,
  `active` BIGINT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `usd_priced` BIGINT NOT NULL DEFAULT 0,
  `price_usd` DOUBLE,
  `old_price_usd` DOUBLE,
  `search_text` TEXT,
  `cost_price` BIGINT,
  `specs` TEXT NOT NULL DEFAULT ('[]'),
  `bundle_ids` TEXT NOT NULL DEFAULT ('[]'),
  `attrs` TEXT NOT NULL DEFAULT ('{}'),
  `rating_avg` DOUBLE NOT NULL DEFAULT 0,
  `rating_count` BIGINT NOT NULL DEFAULT 0,
  `video_url` TEXT,
  `slug` VARCHAR(191),
  `is_used` TINYINT(1) NOT NULL DEFAULT 0,
  `condition_grade` ENUM('A+','A','B','C') NULL,
  `battery_health` TINYINT UNSIGNED NULL,
  `has_box` TINYINT(1) NOT NULL DEFAULT 0,
  `has_charger` TINYINT(1) NOT NULL DEFAULT 0,
  `used_warranty_days` INT UNSIGNED NOT NULL DEFAULT 0,
  `cosmetic_notes_ku` TEXT NULL,
  `cosmetic_notes_ar` TEXT NULL,
  `cosmetic_notes_en` TEXT NULL,
  `model_code` VARCHAR(60) NULL,
  `imei` VARCHAR(32) NULL,
  `created_by` BIGINT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_products_cat` (`category_id`),
  KEY `idx_products_used` (`is_used`, `active`),
  KEY `idx_products_model_code` (`model_code`),
  CONSTRAINT `fk_products_category_id` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `banners` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `tag_ku` TEXT,
  `tag_ar` TEXT,
  `tag_en` TEXT,
  `title_ku` TEXT,
  `title_ar` TEXT,
  `title_en` TEXT,
  `subtitle_ku` TEXT,
  `subtitle_ar` TEXT,
  `subtitle_en` TEXT,
  `image` TEXT,
  `link` TEXT,
  `sort` BIGINT NOT NULL DEFAULT 0,
  `active` BIGINT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT,
  `customer_name` TEXT NOT NULL,
  `phone` VARCHAR(32) NOT NULL,
  `city` TEXT NOT NULL,
  `address` TEXT NOT NULL,
  `note` TEXT,
  `subtotal` BIGINT NOT NULL,
  `delivery_fee` BIGINT NOT NULL,
  `wallet_used` BIGINT NOT NULL DEFAULT 0,
  `total` BIGINT NOT NULL,
  `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
  `payment_method` VARCHAR(191) NOT NULL DEFAULT 'cod',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `admin_note` TEXT,
  `source` VARCHAR(191),
  `utm` TEXT,
  `coupon_code` TEXT,
  `discount` BIGINT NOT NULL DEFAULT 0,
  `cashback` BIGINT NOT NULL DEFAULT 0,
  `tradein_id` BIGINT,
  `tradein_credit` BIGINT NOT NULL DEFAULT 0,
  `bundle_discount` BIGINT NOT NULL DEFAULT 0,
  `delivered_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  `sold_by` BIGINT NULL,
  `channel` VARCHAR(10) NOT NULL DEFAULT 'online',
  KEY `idx_orders_user` (`user_id`),
  KEY `idx_orders_sold_by` (`sold_by`, `created_at`),
  KEY `idx_orders_channel` (`channel`, `created_at`),
  KEY `idx_orders_delivered` (`delivered_at`),
  KEY `idx_orders_created` (`created_at`),
  KEY `idx_orders_status` (`status`, `created_at`),
  KEY `idx_orders_phone` (`phone`),
  CONSTRAINT `fk_orders_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `order_items` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT NOT NULL,
  `product_id` BIGINT,
  `name` TEXT NOT NULL,
  `image` TEXT,
  `price` BIGINT NOT NULL,
  `qty` BIGINT NOT NULL,
  `variant_id` BIGINT,
  `variant_label` TEXT,
  `imei` VARCHAR(32),
  `cost` BIGINT,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_order_items_product_id` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL,
  KEY `idx_order_items_variant` (`variant_id`),
  CONSTRAINT `fk_order_items_order_id` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `key` VARCHAR(191),
  `value` TEXT,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reviews` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `product_id` BIGINT NOT NULL,
  `user_id` BIGINT,
  `rating` BIGINT NOT NULL,
  `comment` TEXT,
  `photos` TEXT NOT NULL DEFAULT ('[]'),
  `name` TEXT,
  `city` TEXT,
  `verified` BIGINT NOT NULL DEFAULT 0,
  `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
  `reply` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_reviews_user_product` (`product_id`, `user_id`),
  KEY `idx_reviews_product` (`product_id`, `status`),
  CONSTRAINT `fk_reviews_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_reviews_product_id` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_services` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `key` VARCHAR(191) NOT NULL,
  `name_ku` TEXT NOT NULL,
  `name_ar` TEXT,
  `name_en` TEXT,
  `needs_diagnosis` BIGINT NOT NULL DEFAULT 0,
  `sort` BIGINT NOT NULL DEFAULT 0,
  `active` BIGINT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_repair_services_key` (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_prices` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `service_id` BIGINT NOT NULL,
  `brand` VARCHAR(191) NOT NULL,
  `model` VARCHAR(191) NOT NULL,
  `price_original` BIGINT,
  `price_copy` BIGINT,
  `duration_min` BIGINT NOT NULL DEFAULT 60,
  `warranty_original` BIGINT NOT NULL DEFAULT 90,
  `warranty_copy` BIGINT NOT NULL DEFAULT 30,
  `active` BIGINT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_repair_prices` (`brand`, `model`),
  CONSTRAINT `fk_repair_prices_service_id` FOREIGN KEY (`service_id`) REFERENCES `repair_services` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repairs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(191) NOT NULL,
  `user_id` BIGINT,
  `customer_name` TEXT NOT NULL,
  `phone` VARCHAR(32) NOT NULL,
  `brand` TEXT NOT NULL,
  `model` TEXT NOT NULL,
  `service_id` BIGINT,
  `service_label` TEXT NOT NULL,
  `quality` VARCHAR(191) NOT NULL,
  `quoted_price` BIGINT NOT NULL DEFAULT 0,
  `extra_price` BIGINT NOT NULL DEFAULT 0,
  `extra_note` TEXT,
  `extra_status` VARCHAR(191),
  `approved_extra` BIGINT NOT NULL DEFAULT 0,
  `pickup_fee` BIGINT NOT NULL DEFAULT 0,
  `final_price` BIGINT,
  `parts_cost` BIGINT,
  `warranty_days` BIGINT NOT NULL DEFAULT 0,
  `warranty_until` TEXT,
  `method` VARCHAR(191) NOT NULL DEFAULT 'walkin',
  `appointment` TEXT,
  `city` TEXT,
  `address` TEXT,
  `imei` TEXT,
  `problem` TEXT,
  `technician` TEXT,
  `photos` TEXT NOT NULL DEFAULT ('[]'),
  `old_part_returned` BIGINT NOT NULL DEFAULT 0,
  `status` VARCHAR(191) NOT NULL DEFAULT 'booked',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `delivered_at` DATETIME NULL,
  `lat` DOUBLE,
  `lng` DOUBLE,
  `loc_accuracy` BIGINT,
  `pickup_note` TEXT,
  `unread_reply` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_repairs_phone` (`phone`),
  KEY `idx_repairs_appt` (`appointment`(16)),
  KEY `idx_repairs_delivered` (`delivered_at`),
  UNIQUE KEY `uq_repairs_code` (`code`),
  KEY `idx_repairs_user` (`user_id`),
  CONSTRAINT `fk_repairs_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_events` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `repair_id` BIGINT NOT NULL,
  `status` VARCHAR(191) NOT NULL,
  `note` TEXT,
  `by_name` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_repair_events_repair_id` FOREIGN KEY (`repair_id`) REFERENCES `repairs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tradein_models` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `brand` TEXT NOT NULL,
  `model` TEXT NOT NULL,
  `storage_gb` BIGINT NOT NULL,
  `base_price` BIGINT NOT NULL,
  `active` BIGINT NOT NULL DEFAULT 1,
  `sort` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tradeins` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT,
  `order_id` BIGINT,
  `model_id` BIGINT,
  `label` TEXT NOT NULL,
  `answers` TEXT NOT NULL,
  `estimate` BIGINT NOT NULL,
  `final_value` BIGINT,
  `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
  `imei` TEXT,
  `note` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `listed_product_id` BIGINT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_tradeins_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_variants` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `product_id` BIGINT NOT NULL,
  `label` TEXT NOT NULL,
  `sku` VARCHAR(64),
  `price` BIGINT NOT NULL,
  `old_price` BIGINT,
  `stock` BIGINT NOT NULL DEFAULT 0,
  `sort` BIGINT NOT NULL DEFAULT 0,
  `price_usd` DOUBLE,
  `old_price_usd` DOUBLE,
  `cost_price` BIGINT,
  PRIMARY KEY (`id`),
  KEY `idx_variants_product` (`product_id`),
  CONSTRAINT `fk_product_variants_product_id` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `auth_failures` (
  `key` VARCHAR(191) NOT NULL,
  `ts` BIGINT NOT NULL,
  KEY `idx_auth_failures` (`key`, `ts`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `login_tickets` (
  `ticket` VARCHAR(191),
  `user_id` BIGINT NOT NULL,
  `attempts` BIGINT NOT NULL DEFAULT 0,
  `expires_at` BIGINT NOT NULL,
  PRIMARY KEY (`ticket`),
  CONSTRAINT `fk_login_tickets_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `coupons` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(191) NOT NULL,
  `owner` TEXT,
  `type` VARCHAR(191) NOT NULL DEFAULT 'percent',
  `value` BIGINT NOT NULL,
  `max_discount` BIGINT,
  `min_order` BIGINT NOT NULL DEFAULT 0,
  `max_uses` BIGINT,
  `uses` BIGINT NOT NULL DEFAULT 0,
  `once_per_customer` BIGINT NOT NULL DEFAULT 1,
  `expires_at` TEXT,
  `active` BIGINT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `first_order_only` TINYINT(1) NOT NULL DEFAULT 0,
  `exclude_used` TINYINT(1) NOT NULL DEFAULT 0,
  `category_ids` TEXT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_coupons_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_log` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT,
  `user_name` TEXT,
  `action` TEXT NOT NULL,
  `details` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `carts` (
  `user_id` BIGINT,
  `items` TEXT NOT NULL,
  `value` BIGINT NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reminded_at` DATETIME,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_carts_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expenses` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `date` TEXT NOT NULL,
  `category` VARCHAR(191) NOT NULL,
  `amount` BIGINT NOT NULL,
  `note` TEXT,
  `created_by` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_movements` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `product_id` BIGINT,
  `variant_id` BIGINT,
  `product_name` TEXT,
  `variant_label` TEXT,
  `delta` BIGINT NOT NULL,
  `stock_after` BIGINT,
  `reason` VARCHAR(191) NOT NULL,
  `ref` TEXT,
  `user_name` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_stock_mov_product` (`product_id`),
  KEY `idx_stock_mov_created` (`created_at`),
  KEY `idx_stock_mov_variant` (`variant_id`),
  CONSTRAINT `fk_stock_mov_variant_id` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `page_views` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `day` VARCHAR(191) NOT NULL,
  `visitor` TEXT NOT NULL,
  `path` TEXT,
  `product_id` BIGINT,
  `src` TEXT,
  `created_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_page_views_product` (`product_id`, `created_at`),
  KEY `idx_page_views_day` (`day`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `faqs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `q_ku` TEXT NOT NULL,
  `q_ar` TEXT,
  `q_en` TEXT,
  `a_ku` TEXT NOT NULL,
  `a_ar` TEXT,
  `a_en` TEXT,
  `sort` BIGINT NOT NULL DEFAULT 0,
  `active` BIGINT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tags` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `name_ku` TEXT NOT NULL,
  `name_ar` TEXT,
  `name_en` TEXT,
  `color` VARCHAR(191) NOT NULL DEFAULT '#8B5CF6',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_tags` (
  `product_id` BIGINT NOT NULL,
  `tag_id` BIGINT NOT NULL,
  PRIMARY KEY (`product_id`, `tag_id`),
  CONSTRAINT `fk_product_tags_tag_id` FOREIGN KEY (`tag_id`) REFERENCES `tags` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_product_tags_product_id` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_comments` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `repair_id` BIGINT NOT NULL,
  `author` VARCHAR(191) NOT NULL,
  `name` TEXT,
  `body` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_repair_comments` (`repair_id`, `id`),
  CONSTRAINT `fk_repair_comments_repair_id` FOREIGN KEY (`repair_id`) REFERENCES `repairs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `otp_codes` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `phone` VARCHAR(191) NOT NULL,
  `purpose` VARCHAR(191) NOT NULL,
  `code_hash` TEXT NOT NULL,
  `salt` TEXT NOT NULL,
  `attempts` BIGINT NOT NULL DEFAULT 0,
  `used` BIGINT NOT NULL DEFAULT 0,
  `ip` TEXT,
  `expires_at` BIGINT NOT NULL,
  `created_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_otp_phone` (`phone`, `purpose`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wishlists` (
  `user_id` BIGINT NOT NULL,
  `product_id` BIGINT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`, `product_id`),
  UNIQUE KEY `uq_wishlists_user_product` (`user_id`, `product_id`),
  KEY `idx_wishlists_product` (`product_id`),
  CONSTRAINT `fk_wishlists_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wishlists_product_id` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_compatibility` (
  `product_id` BIGINT NOT NULL,
  `model_key` VARCHAR(120) NOT NULL,
  `label` VARCHAR(120) NOT NULL,
  PRIMARY KEY (`product_id`, `model_key`),
  KEY `idx_compat_model` (`model_key`),
  CONSTRAINT `fk_compat_product_id` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX `idx_order_items_imei` ON `order_items` (`imei`);
CREATE INDEX `idx_products_slug` ON `products` (`slug`);

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS `wallet_transactions` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT NOT NULL,
  `amount` BIGINT NOT NULL,
  `type` VARCHAR(30) NOT NULL,
  `order_id` BIGINT NULL,
  `note` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_wallet_tx_user` (`user_id`, `id`),
  KEY `idx_wallet_tx_order` (`order_id`),
  CONSTRAINT `fk_wallet_tx_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `referrals` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `inviter_id` BIGINT NOT NULL,
  `invitee_id` BIGINT NOT NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
  `order_id` BIGINT NULL,
  `reward` BIGINT NOT NULL DEFAULT 0,
  `invitee_bonus` BIGINT NOT NULL DEFAULT 0,
  `reason` VARCHAR(60) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_referrals_invitee` (`invitee_id`),
  KEY `idx_referrals_inviter` (`inviter_id`, `status`),
  CONSTRAINT `fk_referrals_inviter` FOREIGN KEY (`inviter_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_referrals_invitee` FOREIGN KEY (`invitee_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX `idx_admin_log_created` ON `admin_log` (`created_at`);
ALTER TABLE `order_items` ADD CONSTRAINT `fk_order_items_variant_id` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`) ON DELETE SET NULL;
