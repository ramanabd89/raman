<?php
namespace App\Core;

use App\Models\Setting;

/**
 * Attempt counting.
 * - Database buckets (auth_failures) for security events, 15-minute window. Key prefixes:
 *   "ip:…" / "net:…" (/24 subnet, shared by a carrier NAT, so 4× softer) / "phone:…" / "fail:…" / "otpreq:…" / "coupon:…" …
 *   Limits come from Admin → Settings (rl_*), with safe defaults.
 * - File buckets (storage/cache, no database) for high-volume reads: live search, analytics, warranty lookups.
 */
final class RateLimiter
{
    public const WINDOW_MS = 15 * 60 * 1000;
    private const DEFAULTS = ['ip' => 30, 'net' => 120, 'phone' => 8, 'fail' => 30, 'failnet' => 120, 'otpreq' => 10, 'otpnet' => 40,
        'coupon' => 15, 'revup' => 12, 'otpiq_test' => 5, 'ticket' => 6, 'addr' => 20];
    /** which setting overrides which bucket ("net" buckets are 4× their single-address bucket) */
    private const SETTING = ['ip' => 'rl_otp_ip', 'phone' => 'rl_otp_phone', 'fail' => 'rl_auth_fail', 'otpreq' => 'rl_otp_ip'];

    public static function limit(string $bucket): int
    {
        $def = self::DEFAULTS[$bucket] ?? 30;
        $base = ['net' => 'ip', 'failnet' => 'fail', 'otpnet' => 'otpreq'][$bucket] ?? null;
        if ($base) { $k = self::SETTING[$base] ?? null; $v = $k ? Setting::int($k, 0) : 0; return $v > 0 ? $v * 4 : $def; }
        $k = self::SETTING[$bucket] ?? null;
        $v = $k ? Setting::int($k, 0) : 0;
        return $v > 0 ? $v : $def;
    }

    public static function failures(string $key): int
    {
        return (int)Model::val('SELECT COUNT(*) FROM auth_failures WHERE `key` = ? AND ts > ?', [$key, ms() - self::WINDOW_MS]);
    }
    public static function check(array $keys): void
    {
        foreach ($keys as $k) if (self::failures($k) >= self::limit(explode(':', $k)[0])) throw new HttpException(429, 'too_many_attempts');
    }
    public static function hit(array $keys): void
    {
        foreach ($keys as $k) Model::run('INSERT INTO auth_failures(`key`, ts) VALUES(?, ?)', [$k, ms()]);
    }
    /** check + count in one go (every call counts) */
    public static function throttle(array $keys): void { self::check($keys); self::hit($keys); }
    public static function clear(string $key): void { Model::run('DELETE FROM auth_failures WHERE `key` = ?', [$key]); }
    public static function prune(): void { Model::run('DELETE FROM auth_failures WHERE ts < ?', [ms() - 86400000]); }

    /** Failure keys for one visitor (+ phone): address, /24 network, phone. */
    public static function failKeys(Request $req, string $phone = ''): array
    {
        $k = ["fail:{$req->ip}", 'failnet:' . $req->subnetKey()];
        if ($phone !== '') $k[] = "phone:$phone";
        return $k;
    }

    /**
     * Cheap fixed-window counter in a small file (no database write). Returns false when $limit is reached.
     * The file is {"e":<window end>,"n":<count>} so CacheService::prune() removes it once expired.
     */
    public static function allow(string $key, int $limit, int $windowSec): bool
    {
        $dir = ROOT . '/storage/cache';
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) return true;
        $f = $dir . '/rl__' . sha1($key) . '.json';
        $h = @fopen($f, 'c+');
        if (!$h) return true;                 // never block visitors because the disk is read-only
        try {
            if (!flock($h, LOCK_EX)) return true;
            $d = json_decode((string)stream_get_contents($h), true);
            $now = time();
            if (!is_array($d) || ($d['e'] ?? 0) < $now) $d = ['e' => $now + $windowSec, 'n' => 0];
            if ($d['n'] >= $limit) return false;
            $d['n']++;
            ftruncate($h, 0); rewind($h); fwrite($h, json_encode($d));
            return true;
        } finally { flock($h, LOCK_UN); fclose($h); }
    }
    /** allow() or 429 */
    public static function gate(string $key, int $limit, int $windowSec): void
    {
        if (!self::allow($key, $limit, $windowSec)) throw new HttpException(429, 'too_many_attempts');
    }
}
