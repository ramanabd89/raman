-- RamanPhone — Phase 4 migration: immutable delivered_at on repairs for accurate P&L reporting.
ALTER TABLE `repairs` ADD COLUMN `delivered_at` DATETIME NULL;
UPDATE `repairs` SET `delivered_at` = `updated_at` WHERE `status` = 'delivered' AND `delivered_at` IS NULL;
CREATE INDEX `idx_repairs_delivered` ON `repairs` (`delivered_at`);
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES ('repair_sms_notify', '0');
