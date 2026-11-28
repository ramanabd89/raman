<?php
namespace App\Services;

use App\Core\Model;
use App\Models\Setting;
use PDO;
use Throwable;

/**
 * SQL backups into storage/backups (never web-reachable).
 * - Tables are streamed 500 rows at a time (low memory on shared hosting); the time limit is lifted when allowed.
 * - Sessions, OTP codes, sign-in tickets, failed-attempt counters and page views are saved as structure only:
 *   backups stay small and never contain live sign-in tokens or codes.
 * - The daily backup runs from the cron URL (Admin → Settings → Cron). If cron is not set up, it runs on a staff
 *   request (never on a visitor's page view) once a day. backup_keep_days copies are kept.
 * - verify() checks a file is complete before you rely on it (restore steps: README).
 */
final class BackupService
{
    public const SCHEMA_ONLY = ['sessions', 'otp_codes', 'login_tickets', 'auth_failures', 'page_views'];
    private const CHUNK = 500;

    public static function dir(): string { return ROOT . '/storage/backups'; }

    public static function dump(string $file): string
    {
        if (!is_dir(dirname($file))) mkdir(dirname($file), 0750, true);
        if (function_exists('set_time_limit')) @set_time_limit(300);
        $pdo = Model::db();
        $tmp = $file . '.part';
        $fh = fopen($tmp, 'w');
        if (!$fh) throw new \RuntimeException('backup_write');
        fwrite($fh, '-- RamanPhone backup ' . gmdate('c') . "\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n");
        $tables = 0;
        foreach ($pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_NUM) as [$table]) {
            $create = $pdo->query("SHOW CREATE TABLE `$table`")->fetch(PDO::FETCH_NUM);
            fwrite($fh, "DROP TABLE IF EXISTS `$table`;\n{$create[1]};\n");
            $tables++;
            if (in_array($table, self::SCHEMA_ONLY, true)) { fwrite($fh, "-- (data not saved: $table)\n\n"); continue; }
            $pk = $pdo->query("SHOW KEYS FROM `$table` WHERE Key_name = 'PRIMARY'")->fetchAll(PDO::FETCH_ASSOC);
            $order = $pk ? 'ORDER BY ' . implode(', ', array_map(fn($k) => '`' . $k['Column_name'] . '`', $pk)) : '';
            for ($offset = 0; ; $offset += self::CHUNK) {
                $rows = $pdo->query("SELECT * FROM `$table` $order LIMIT " . self::CHUNK . " OFFSET $offset")->fetchAll(PDO::FETCH_ASSOC);
                if (!$rows) break;
                $cols = '`' . implode('`,`', array_keys($rows[0])) . '`';
                $vals = array_map(fn($r) => '(' . implode(',', array_map(fn($v) => $v === null ? 'NULL' : (is_int($v) || is_float($v) ? (string)$v : $pdo->quote((string)$v)), $r)) . ')', $rows);
                fwrite($fh, "INSERT INTO `$table` ($cols) VALUES\n" . implode(",\n", $vals) . ";\n");
                if (count($rows) < self::CHUNK) break;
            }
            fwrite($fh, "\n");
        }
        fwrite($fh, "SET FOREIGN_KEY_CHECKS = 1;\n-- end of backup ($tables tables)\n");
        fclose($fh);
        rename($tmp, $file); // a half-written backup never looks complete
        return $file;
    }

    /** Is this backup complete and readable? (header, footer, every table created) */
    public static function verify(string $file): array
    {
        $h = @fopen($file, 'r');
        if (!$h) return ['ok' => false, 'reason' => 'unreadable'];
        $first = (string)fgets($h); $creates = 0; $inserts = 0; $last = '';
        while (($line = fgets($h)) !== false) {
            if (strncmp($line, 'CREATE TABLE', 12) === 0) $creates++;
            elseif (strncmp($line, 'INSERT INTO', 11) === 0) $inserts++;
            if (trim($line) !== '') $last = $line;
        }
        fclose($h);
        $ok = str_starts_with($first, '-- RamanPhone backup') && preg_match('/^-- end of backup \((\d+) tables\)/', $last, $m) && (int)$m[1] === $creates;
        return ['ok' => (bool)$ok, 'tables' => $creates, 'insert_blocks' => $inserts, 'reason' => $ok ? null : 'incomplete'];
    }

    public static function daily(): ?string
    {
        $dir = self::dir();
        $file = "$dir/store-" . baghdad_today() . '.sql';
        if (is_file($file) && self::verify($file)['ok']) return null;   // today's copy exists and is complete
        if (!is_dir($dir)) mkdir($dir, 0750, true);
        $lock = fopen("$dir/.lock", 'c');
        if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return null;
        try {
            if (!is_file($file) || !self::verify($file)['ok']) self::dump($file);
            $keep = max(1, Setting::int('backup_keep_days', 14));
            $files = glob("$dir/store-*.sql") ?: []; sort($files);
            foreach (array_slice($files, 0, max(0, count($files) - $keep)) as $f) @unlink($f);
            foreach (glob("$dir/*.part") ?: [] as $f) if (filemtime($f) < time() - 3600) @unlink($f);
            return basename($file);
        } finally { flock($lock, LOCK_UN); fclose($lock); }
    }

    public static function list(): array
    {
        $out = [];
        foreach (glob(self::dir() . '/store-*.sql') ?: [] as $f) $out[] = ['name' => basename($f), 'size' => filesize($f), 'verified' => self::verify($f)['ok']];
        usort($out, fn($a, $b) => strcmp($b['name'], $a['name']));
        return $out;
    }

    public static function path(string $name): ?string
    {
        if (!preg_match('/^store-\d{4}-\d{2}-\d{2}\.sql$/', $name)) return null;
        $f = self::dir() . "/$name";
        return is_file($f) ? $f : null;
    }

    /** Daily jobs: backup, pruning old rows, cache sweep. Returns what was done. */
    public static function housekeeping(): array
    {
        $done = [];
        try { if ($b = self::daily()) $done['backup'] = $b; } catch (Throwable $e) { error_log('[RamanPhone] backup failed: ' . $e->getMessage()); $done['backup_error'] = 'failed'; }
        if (Setting::get('last_db_prune_date') !== gmdate('Y-m-d')) {
            try {
                Model::run('DELETE FROM page_views WHERE day < ?', [gmdate('Y-m-d', time() - 180 * 86400)]);
                Model::run('DELETE FROM auth_failures WHERE ts < ?', [ms() - 86400000]);
                Model::run('DELETE FROM otp_codes WHERE created_at < ?', [ms() - 86400000]);
                Model::run('DELETE FROM login_tickets WHERE expires_at < ? OR attempts >= 5', [ms()]);
                Model::run("DELETE s FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.created_at < UTC_TIMESTAMP() - INTERVAL IF(u.role = 'customer', 30, 7) DAY");
                Setting::set('last_db_prune_date', gmdate('Y-m-d'));
                $done['pruned'] = true;
            } catch (Throwable $e) { error_log('[RamanPhone] prune failed: ' . $e->getMessage()); }
        }
        $done['cache_swept'] = CacheService::prune();
        return $done;
    }

    /**
     * Called on every request: does nothing for visitors. When cron has not run for 36 hours, the first STAFF request
     * of the day runs the daily jobs instead (so a shop without cron still gets backups).
     */
    public static function fallback(?array $user): void
    {
        if (!$user || !\App\Core\Auth::isStaff($user['role'])) return;
        $last = Setting::get('last_cron_at');
        if ($last !== '' && strtotime($last . ' UTC') > time() - 36 * 3600) return;
        if (Setting::get('last_fallback_date') === gmdate('Y-m-d')) return;
        Setting::set('last_fallback_date', gmdate('Y-m-d'));
        self::housekeeping();
    }
}
