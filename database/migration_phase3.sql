-- RamanPhone — Phase 3 migration (production hardening). Run once on top of Phase 2.
-- Applied automatically on the first request after the update (App\Core\Migrator, which also adds the variant
-- foreign keys, normalizes every phone number to 07XXXXXXXXX and creates the cron key).
-- Manual use:  mysql -u USER -p DBNAME < database/migration_phase3.sql

-- orders: immutable delivery time (revenue, cashback), indexed phone/status/dates, referral state
ALTER TABLE `orders`
  ADD COLUMN `delivered_at` DATETIME NULL,
  MODIFY `phone` VARCHAR(32) NOT NULL;
UPDATE `orders` SET `delivered_at` = `updated_at` WHERE `status` = 'delivered' AND `delivered_at` IS NULL;
CREATE INDEX `idx_orders_delivered` ON `orders` (`delivered_at`);
CREATE INDEX `idx_orders_created` ON `orders` (`created_at`);
CREATE INDEX `idx_orders_status` ON `orders` (`status`, `created_at`);
CREATE INDEX `idx_orders_phone` ON `orders` (`phone`);

-- coupons: scope and margin controls
ALTER TABLE `coupons`
  ADD COLUMN `first_order_only` TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN `exclude_used` TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN `category_ids` TEXT NULL;

-- users: TOTP replay protection, sign-up network (referral fraud checks)
ALTER TABLE `users`
  ADD COLUMN `totp_last_step` BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN `signup_ip` VARCHAR(64) NULL;

-- sessions: device list + "log out all devices"
ALTER TABLE `sessions`
  ADD COLUMN `user_agent` VARCHAR(255) NULL,
  ADD COLUMN `ip` VARCHAR(64) NULL,
  ADD COLUMN `last_seen_at` DATETIME NULL;
CREATE INDEX `idx_sessions_user` ON `sessions` (`user_id`);

-- repairs: unread staff reply flag, indexed phone
ALTER TABLE `repairs`
  ADD COLUMN `unread_reply` TINYINT(1) NOT NULL DEFAULT 0,
  MODIFY `phone` VARCHAR(32) NOT NULL;
CREATE INDEX `idx_repairs_phone` ON `repairs` (`phone`);
CREATE INDEX `idx_repairs_appt` ON `repairs` (`appointment`(16));

-- used phones listed from a trade-in keep the device IMEI
ALTER TABLE `products` ADD COLUMN `imei` VARCHAR(32) NULL;

-- wallet ledger: every credit/debit (cashback, referral, spend, refunds)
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

-- referrals: one row per invited customer (pending → credited / cancelled / suppressed)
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
INSERT IGNORE INTO `referrals` (`inviter_id`, `invitee_id`, `status`, `created_at`)
  SELECT u.`referred_by`, u.`id`, IF(u.`referral_paid` = 1, 'credited', 'pending'), u.`created_at` FROM `users` u WHERE u.`referred_by` IS NOT NULL;

-- stock ledger listing
CREATE INDEX `idx_stock_mov_created` ON `stock_movements` (`created_at`);
CREATE INDEX `idx_admin_log_created` ON `admin_log` (`created_at`);

-- every business rule editable in Admin → Settings (existing values are kept)
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES
  ('referral_enabled', '1'), ('referral_reward_type', 'fixed'), ('referral_invitee_bonus', '0'), ('referral_min_order', '0'), ('referral_block_same_network', '1'),
  ('backup_keep_days', '14'), ('tradein_round_step', '5000'), ('tradein_max_deduction', '80'), ('tradein_resale_markup_pct', '20'),
  ('used_default_warranty_days', '30'), ('max_cart_items', '50'), ('max_item_qty', '99'), ('bundle_fallback_max_price', '50000'),
  ('search_synonyms', '[]'), ('used_enabled', '1'), ('accessories_enabled', '1'), ('max_addresses', '15'), ('repair_booking_days', '30'),
  ('repair_pickup_radius_km', '0'), ('rl_otp_ip', '30'), ('rl_otp_phone', '8'), ('rl_auth_fail', '30'), ('rl_suggest_min', '60'), ('rl_warranty', '30'),
  ('cache_max_files', '500');
INSERT IGNORE INTO `settings` (`key`, `value`) SELECT 'referral_reward_value', `value` FROM `settings` WHERE `key` = 'referral_reward';
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES ('referral_reward_value', '5000');

INSERT INTO `settings` (`key`, `value`) VALUES ('schema_version', '3') ON DUPLICATE KEY UPDATE `value` = '3';
