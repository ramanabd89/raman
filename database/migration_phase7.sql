-- RamanPhone — Phase 7 migration: the AI assistant (OpenRouter) in the admin panel.
-- ai_log keeps one row per request so the owner sees how much the assistant is used and what it costs.
CREATE TABLE IF NOT EXISTS `ai_log` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT NULL,
  `task` VARCHAR(20) NOT NULL,
  `model` VARCHAR(120) NOT NULL DEFAULT '',
  `tokens_in` INT UNSIGNED NOT NULL DEFAULT 0,
  `tokens_out` INT UNSIGNED NOT NULL DEFAULT 0,
  `cost` DECIMAL(12,6) NOT NULL DEFAULT 0,
  `ok` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ai_log_user_time` (`user_id`, `created_at`),
  KEY `idx_ai_log_time` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES ('ai_enabled', '0');
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES ('ai_model', '');
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES ('ai_daily_limit', '100');
INSERT IGNORE INTO `settings` (`key`, `value`) VALUES ('ai_staff', '1');
INSERT INTO `settings` (`key`, `value`) VALUES ('schema_version', '7') ON DUPLICATE KEY UPDATE `value` = '7';
