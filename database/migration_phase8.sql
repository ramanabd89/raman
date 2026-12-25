-- RamanPhone — Phase 8 migration: which offer a SIM was sold on.
-- krd = Kurdistan (2 months unlimited) · iq = Iraq (1 month) · NULL = not chosen.
ALTER TABLE `sim_sales` ADD COLUMN `region` VARCHAR(10) NULL AFTER `line_type`;
INSERT INTO `settings` (`key`, `value`) VALUES ('schema_version', '8') ON DUPLICATE KEY UPDATE `value` = '8';
