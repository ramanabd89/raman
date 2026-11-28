<?php
namespace App\Services;

use App\Core\Model;

/**
 * Removes uploaded files nothing points to any more (old product photos, replaced banners…), so shared-hosting disk
 * and inode quotas don't fill up. A file counts as used when its name appears in products, banners, categories,
 * reviews, repairs, order lines or settings. Its "-sm" thumbnail and "-og" preview go with it.
 * Files younger than 24 hours are never touched (they may belong to a form that is still being filled in).
 */
final class MediaCleanupService
{
    private const KEEP = ['.htaccess', 'index.html'];

    private static function dir(): string { return ROOT . '/uploads'; }

    /** base name of a stored file: "/uploads/ab12-sm.webp" → "ab12" */
    private static function base(string $name): string { return preg_replace('/(-sm|-og)?\.[a-z0-9]+$/i', '', basename($name)); }

    /** every upload base name referenced anywhere */
    private static function referenced(): array
    {
        $refs = [];
        $scan = function (?string $text) use (&$refs) {
            if (!$text || strpos($text, '/uploads/') === false) return;
            if (preg_match_all('#/uploads/([\w.\-]+)#', $text, $m)) foreach ($m[1] as $f) $refs[self::base($f)] = true;
        };
        $queries = ['SELECT image, images, video_url FROM products', 'SELECT image FROM banners', 'SELECT image FROM categories', 'SELECT photos FROM reviews',
            'SELECT photos FROM repairs', 'SELECT DISTINCT image FROM order_items', 'SELECT value FROM settings', 'SELECT avatar FROM users WHERE avatar IS NOT NULL'];
        foreach ($queries as $sql) foreach (Model::all($sql) as $row) foreach ($row as $v) $scan(is_string($v) ? $v : null);
        return $refs;
    }

    /** @return array{files: string[], bytes: int, scanned: int} */
    public static function scan(): array
    {
        $refs = self::referenced();
        $orphans = []; $bytes = 0; $n = 0;
        foreach (glob(self::dir() . '/*') ?: [] as $f) {
            if (!is_file($f) || in_array(basename($f), self::KEEP, true) || str_ends_with($f, '.svg')) continue; // demo .svg images ship with the store
            $n++;
            if (isset($refs[self::base($f)]) || filemtime($f) > time() - 86400) continue;
            $orphans[] = basename($f); $bytes += (int)filesize($f);
        }
        sort($orphans);
        return ['files' => $orphans, 'bytes' => $bytes, 'scanned' => $n];
    }

    public static function purge(): array
    {
        $s = self::scan(); $deleted = 0;
        foreach ($s['files'] as $name) if (@unlink(self::dir() . '/' . $name)) $deleted++;
        return ['deleted' => $deleted, 'bytes' => $s['bytes']];
    }

    /** After an edit/delete: remove this upload (and its thumbnail/preview) if nothing uses it any more. */
    public static function deleteIfUnused(?string $url): bool
    {
        if (!$url || !preg_match('#^/uploads/([a-f0-9]{24})(-sm|-og)?\.(webp|jpg)$#', $url, $m)) return false;
        $refs = self::referenced();
        if (isset($refs[$m[1]])) return false;
        $done = false;
        foreach (["{$m[1]}.webp", "{$m[1]}.jpg", "{$m[1]}-sm.webp", "{$m[1]}-sm.jpg", "{$m[1]}-og.jpg"] as $f) if (is_file(self::dir() . "/$f") && @unlink(self::dir() . "/$f")) $done = true;
        return $done;
    }
}
