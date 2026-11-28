<?php
// Small global helpers used everywhere (views, models, controllers).

use App\Core\Lang;
use App\Core\Url;

/** Translate a key from lang/{ku,ar,en}.php, e.g. __('seo.home_title', ['store' => 'RamanPhone']). */
function __(string $key, array $params = [], ?string $lang = null): string { return Lang::get($key, $params, $lang); }
/** Escape for HTML text and attributes. */
function e($s): string { return htmlspecialchars((string)($s ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
/** Site URL for a path relative to the install folder: url('product/12') → https://shop.iq/sub/product/12 */
function url(string $path = ''): string { return Url::to($path); }
/** Path (no domain) for a path relative to the install folder: path('css/style.css') → /sub/css/style.css */
function path(string $p = ''): string { return Url::base() . ltrim($p, '/'); }
/** Static file URL with a version from its modification time: browsers keep it for a year and fetch the new one after an update. */
function asset(string $p): string { $f = ROOT . '/' . ltrim($p, '/'); return path($p) . (is_file($f) ? '?v=' . base_convert((string)filemtime($f), 10, 36) : ''); }
/** "Used · A+ · 🔋 94%" for a used product, '' otherwise */
function used_badge(array $p): string
{
    if (empty($p['is_used'])) return '';
    return implode(' · ', array_filter([__('used.badge'), !empty($p['condition_grade']) ? __('used.grade') . ' ' . $p['condition_grade'] : '', !empty($p['battery_health']) ? '🔋 ' . (int)$p['battery_health'] . '%' : '']));
}

function toint($v, int $d = 0): int {
    if (is_int($v)) return $v;
    if (is_float($v)) return is_finite($v) ? (int)$v : $d;
    if (is_bool($v) || $v === null || is_array($v)) return $d;
    return preg_match('/^\s*([+-]?\d+)/', (string)$v, $m) ? (int)$m[1] : $d;
}
function num($v): float { return is_numeric($v) ? (float)$v : 0.0; }
function tostr($v, int $max = 500): string {
    if ($v === null || is_array($v)) return '';
    if (is_bool($v)) $v = $v ? 'true' : 'false';
    return mb_substr(trim((string)$v), 0, $max);
}
function parse_json($v, $d) { if ($v === null || $v === '') return $d; $x = json_decode((string)$v, true); return $x ?? $d; }
/** {} instead of [] when a JSON object is empty. */
function obj($a) { return is_array($a) && !$a ? new stdClass() : $a; }
function rand_hex(int $bytes): string { return bin2hex(random_bytes($bytes)); }
function now_utc(): string { return gmdate('Y-m-d H:i:s'); }
function ms(): int { return (int)floor(microtime(true) * 1000); }
/** Iraqi dinar, whole numbers: 1250000 → "1,250,000" */
function iqd($n): string { return number_format((float)$n, 0, '.', ','); }
/**
 * One canonical form for Iraqi mobiles on every write and lookup: 07XXXXXXXXX
 * (+964 7…, 00964 7…, 964 7…, 7… and Arabic/Kurdish digits all become 07…). Other numbers keep their digits (and a leading +).
 */
function norm_phone($p): string {
    $s = strtr(tostr($p, 30), ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
        '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9']);
    $d = preg_replace('/\D/', '', $s);
    if (preg_match('/^(?:00)?964(7\d{9})$/', $d, $m) || preg_match('/^(7\d{9})$/', $d, $m)) return '0' . $m[1];
    if (preg_match('/^07\d{9}$/', $d)) return $d;
    return str_starts_with(ltrim($s), '+') ? '+' . $d : $d;
}
/** Image URL a product/banner/category may use: '' , /uploads/… (our files) or https://… — never javascript:/data:. Returns null when not allowed. */
function media_url($u): ?string {
    $u = trim(tostr($u, 500));
    if ($u === '') return '';
    if (preg_match('#^/uploads/[\w.\-]+$#', $u) || preg_match('#^/img/[\w.\-]+$#', $u)) return $u;
    if (preg_match('#^https://[^\s"\'<>`\\\\]+$#i', $u) && filter_var($u, FILTER_VALIDATE_URL)) return $u;
    return null;
}
/** Link a banner may open: '' , an in-store path (/…, not //host) or https://… */
function link_url($u): ?string {
    $u = trim(tostr($u, 500));
    if ($u === '') return '';
    if (preg_match('#^/(?!/)[^\s"\'<>`\\\\]*$#', $u)) return $u;
    if (preg_match('#^https://[^\s"\'<>`\\\\]+$#i', $u) && filter_var($u, FILTER_VALIDATE_URL)) return $u;
    return null;
}
/**
 * A date/time typed in Iraq → Unix time. "2026-12-31" means the END of that day in Baghdad (23:59:59 +03:00);
 * a time without zone is Baghdad time; ISO strings with a zone (…Z, +03:00) keep their zone.
 */
function baghdad_ts(?string $s): ?int {
    $s = trim((string)$s);
    if ($s === '') return null;
    try {
        $tz = new DateTimeZone('Asia/Baghdad');
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $s)) return (new DateTimeImmutable("$s 23:59:59", $tz))->getTimestamp();
        return (new DateTimeImmutable($s, $tz))->getTimestamp();
    } catch (Throwable) { return null; }
}
/** [start, end) of a Baghdad calendar day (or month) as UTC 'Y-m-d H:i:s' strings for indexed range queries. */
function baghdad_range(string $from, ?string $to = null): array {
    $tz = new DateTimeZone('Asia/Baghdad'); $utc = new DateTimeZone('UTC');
    $a = new DateTimeImmutable("$from 00:00:00", $tz);
    $b = (new DateTimeImmutable(($to ?? $from) . ' 00:00:00', $tz))->modify('+1 day');
    return [$a->setTimezone($utc)->format('Y-m-d H:i:s'), $b->setTimezone($utc)->format('Y-m-d H:i:s')];
}
function baghdad_today(): string { return (new DateTimeImmutable('now', new DateTimeZone('Asia/Baghdad')))->format('Y-m-d'); }
/** Iraqi mobile in canonical form */
function is_valid_phone(string $p): bool { return (bool)preg_match('/^07\d{9}$/', $p); }
function json_enc($v): string { return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); }
/** URL slug from a product / category name (Latin letters and digits; Arabic/Kurdish names fall back to the id only). */
function slugify(?string $s): string {
    $s = strtolower(trim((string)$s));
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    return trim(substr($s, 0, 80), '-');
}
