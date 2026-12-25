<?php
namespace App\Core;

use App\Config\Database;
use App\Models\Product;
use App\Models\Setting;
use App\Services\CacheService;
use PDOException;
use Throwable;

/**
 * Brings an older database up to date on the first request after an update (shared hosting has no shell).
 * Each step is a .sql file in database/ plus an optional PHP step; parts that already exist (column, index, table,
 * missing thing to drop) are skipped, so a half-applied or hand-applied migration is safe to run again.
 * One request at a time: MySQL GET_LOCK (works even when the disk is read-only). Failures are logged and re-thrown.
 */
final class Migrator
{
    public const VERSION = 8;
    private const STEPS = [2 => 'migration_phase2.sql', 3 => 'migration_phase3.sql', 4 => 'migration_phase4.sql', 5 => 'migration_phase5.sql', 6 => 'migration_phase6.sql', 7 => 'migration_phase7.sql', 8 => 'migration_phase8.sql'];
    // duplicate column · duplicate key name · table exists · can't drop (missing) · FK already exists/missing
    private const ALREADY_DONE = [1060, 1061, 1050, 1091, 1826, 1022];

    public static function upToDate(): bool { return Setting::int('schema_version', 1) >= self::VERSION; }

    public static function run(): void
    {
        if (self::upToDate()) return;
        $pdo = Database::pdo();
        if ((int)$pdo->query("SELECT GET_LOCK('rp_migrate', 5)")->fetchColumn() !== 1) return; // another request is migrating
        try {
            Setting::values(true);
            $from = Setting::int('schema_version', 1);
            foreach (self::STEPS as $v => $file) {
                if ($v <= $from) continue;
                foreach (SqlRunner::split((string)file_get_contents(ROOT . '/database/' . $file)) as $i => $stmt) {
                    try { $pdo->exec($stmt); }
                    catch (PDOException $e) {
                        $code = (int)($e->errorInfo[1] ?? 0);
                        if (in_array($code, self::ALREADY_DONE, true)) continue;
                        error_log("[RamanPhone] migration $file statement #" . ($i + 1) . " failed ($code): " . $e->getMessage());
                        throw $e;
                    }
                }
                self::phpStep($v);
                Setting::set('schema_version', (string)$v);
            }
            Product::rebuildIndex();
            CacheService::clear();
            error_log('[RamanPhone] database upgraded to schema ' . self::VERSION);
        } catch (Throwable $e) {
            error_log('[RamanPhone] database upgrade stopped: ' . $e->getMessage());
            throw $e;
        } finally {
            $pdo->query("SELECT RELEASE_LOCK('rp_migrate')");
        }
    }

    /** Data fixes that need PHP (canonical phone numbers). */
    private static function phpStep(int $v): void
    {
        if ($v !== 3) return;
        // variant links: dangling ids → NULL, then ON DELETE SET NULL foreign keys (the label stays on the row)
        foreach ([['order_items', 'fk_order_items_variant_id'], ['stock_movements', 'fk_stock_mov_variant_id']] as [$t, $fk]) {
            Model::run("UPDATE `$t` SET variant_id = NULL WHERE variant_id IS NOT NULL AND variant_id NOT IN (SELECT id FROM product_variants)");
            $has = Model::one('SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?', [$t, $fk]);
            if (!$has) Model::db()->exec("ALTER TABLE `$t` ADD CONSTRAINT `$fk` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`) ON DELETE SET NULL");
        }
        if (Setting::get('cron_secret_key') === '') Setting::set('cron_secret_key', rand_hex(16));
        foreach (['orders', 'repairs', 'otp_codes'] as $t) {
            foreach (Model::all("SELECT DISTINCT phone FROM `$t` WHERE phone IS NOT NULL") as $r) {
                $n = norm_phone($r['phone']);
                if ($n !== $r['phone']) Model::run("UPDATE `$t` SET phone = ? WHERE phone = ?", [$n, $r['phone']]);
            }
        }
        foreach (Model::all('SELECT id, phone FROM users') as $u) {
            $n = norm_phone($u['phone']);
            if ($n === $u['phone']) continue;
            if (Model::one('SELECT 1 FROM users WHERE phone = ? AND id != ?', [$n, $u['id']])) { error_log("[RamanPhone] user #{$u['id']}: phone $n already used by another account, left unchanged"); continue; }
            Model::run('UPDATE users SET phone = ? WHERE id = ?', [$n, $u['id']]);
        }
    }
}
