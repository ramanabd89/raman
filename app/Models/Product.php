<?php
namespace App\Models;

use App\Core\HttpException;
use App\Core\Model;
use App\Services\SearchService;

/** Products: listing/search/filters, public output, accessory compatibility, bundle deal, admin save. */
final class Product extends Model
{
    public const VARIANT_COUNT = '(SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id) AS variant_count';
    public const FIELDS = ['category_id', 'name_ku', 'name_ar', 'name_en', 'desc_ku', 'desc_ar', 'desc_en', 'brand', 'price', 'old_price', 'stock', 'image', 'images',
        'featured', 'trending', 'flash_sale', 'active', 'usd_priced', 'price_usd', 'old_price_usd', 'cost_price', 'specs', 'bundle_ids', 'attrs', 'video_url', 'slug',
        'is_used', 'condition_grade', 'battery_health', 'has_box', 'has_charger', 'used_warranty_days', 'cosmetic_notes_ku', 'cosmetic_notes_ar', 'cosmetic_notes_en', 'model_code', 'imei'];
    public const GRADES = ['A+', 'A', 'B', 'C'];
    /** Heavy fields left out of grids, search suggestions and other lists (the product page loads them). */
    private const HEAVY = ['desc_ku', 'desc_ar', 'desc_en', 'specs', 'images', 'cosmetic_notes_ku', 'cosmetic_notes_ar', 'cosmetic_notes_en', 'video_url', 'bundle_ids', 'search_text'];

    // ---------------- output ----------------
    public static function out(?array $p, bool $admin = false): ?array
    {
        if (!$p) return $p;
        $p['images'] = parse_json($p['images'] ?? '[]', []);
        $p['specs'] = parse_json($p['specs'] ?? '[]', []);
        $p['bundle_ids'] = parse_json($p['bundle_ids'] ?? '[]', []);
        $p['attrs'] = obj(parse_json($p['attrs'] ?? '{}', []));
        foreach (['featured', 'trending', 'flash_sale', 'active', 'is_used', 'has_box', 'has_charger'] as $k) $p[$k] = (bool)($p[$k] ?? 0);
        if (empty($p['is_used'])) { $p['condition_grade'] = null; $p['battery_health'] = null; $p['used_warranty_days'] = 0; }
        $p['has_variants'] = ($p['variant_count'] ?? 0) > 0;
        if (!$p['slug']) $p['slug'] = self::slugFor($p);
        if (!$admin) {
            unset($p['cost_price'], $p['search_text'], $p['bundle_ids'], $p['usd_priced'], $p['price_usd'], $p['old_price_usd'], $p['created_by']); // created_by: a staff account id
            // a used phone's full IMEI stays private (it can be cloned or reported stolen); the last 4 let a buyer match the box
            $p['imei'] = !empty($p['imei']) ? '••••' . substr((string)$p['imei'], -4) : null;
        }
        return $p;
    }
    /** List/grid output: same as out() without the heavy text fields. */
    public static function slim(array $p): array
    {
        $o = self::out($p);
        foreach (self::HEAVY as $k) unset($o[$k]);
        $o['thumb'] = \App\Services\ImageUploadService::thumb($o['image'] ?? null); // 400px grid image
        return $o;
    }
    public static function attrs(array $p): array { $a = $p['attrs'] ?? '{}'; return is_array($a) ? $a : (is_object($a) ? (array)$a : parse_json($a, [])); }
    public static function isPhone(array $p): bool { return !empty(self::attrs($p)['os']); }
    public static function slugFor(array $p): string { return slugify($p['name_en'] ?? '') ?: slugify($p['brand'] ?? ''); }
    /** "12-iphone-15-pro-max" (path part of /product/…) */
    public static function urlKey(array $p): string { $s = $p['slug'] ?: self::slugFor($p); return $p['id'] . ($s ? "-$s" : ''); }

    public static function find(int $id, bool $activeOnly = true): ?array
    {
        return self::one('SELECT p.*, ' . self::VARIANT_COUNT . ' FROM products p WHERE p.id = ?' . ($activeOnly ? ' AND p.active = 1' : ''), [$id]);
    }

    // ---------------- listing ----------------
    /** WHERE parts shared by the list and the filter facets. */
    private static function where(array $q, bool $admin, bool $withFilters): array
    {
        $w = []; $p = []; $tokens = null;
        if (!$admin) $w[] = 'p.active = 1';
        if (!empty($q['category'])) { $c = toint($q['category']); $w[] = '(p.category_id = ? OR p.category_id IN (SELECT id FROM categories WHERE parent_id = ?))'; array_push($p, $c, $c); }
        if (!empty($q['q'])) {
            $c = SearchService::clause(tostr($q['q'], 100));
            if ($c) { $w[] = "({$c['sql']})"; array_push($p, ...$c['params']); $tokens = $c['tokens']; }
        }
        if (!empty($q['flash'])) $w[] = 'p.flash_sale = 1';
        if (!empty($q['featured'])) $w[] = 'p.featured = 1';
        if (($q['used'] ?? '') === '1') $w[] = 'p.is_used = 1';
        if (($q['used'] ?? '') === '0') $w[] = 'p.is_used = 0';
        if (!empty($q['grade']) && in_array($q['grade'], self::GRADES, true)) { $w[] = 'p.condition_grade = ?'; $p[] = $q['grade']; }
        if (($q['phones'] ?? '') === '1') $w[] = "JSON_EXTRACT(p.attrs, '$.os') IS NOT NULL";
        if (!empty($q['ids'])) {
            $ids = array_slice(array_values(array_filter(array_map('toint', explode(',', (string)$q['ids'])), fn($x) => $x > 0)), 0, 60);
            $w[] = $ids ? 'p.id IN (' . self::marks($ids) . ')' : '0'; array_push($p, ...$ids);
        }
        if ($withFilters) {
            if (!empty($q['brand'])) {
                $b = array_slice(array_values(array_filter(array_map(fn($x) => mb_strtolower(tostr($x, 60)), explode(',', (string)$q['brand'])))), 0, 20);
                if ($b) { $w[] = 'LOWER(p.brand) IN (' . self::marks($b) . ')'; array_push($p, ...$b); }
            }
            if (toint($q['min_price'] ?? 0) > 0) { $w[] = 'p.price >= ?'; $p[] = toint($q['min_price']); }
            if (toint($q['max_price'] ?? 0) > 0) { $w[] = 'p.price <= ?'; $p[] = toint($q['max_price']); }
            if (toint($q['storage'] ?? 0) > 0) { $w[] = "CAST(JSON_EXTRACT(p.attrs, '$.storage') AS DECIMAL(10,2)) = ?"; $p[] = toint($q['storage']); }
            if (toint($q['ram'] ?? 0) > 0) { $w[] = "CAST(JSON_EXTRACT(p.attrs, '$.ram') AS DECIMAL(10,2)) = ?"; $p[] = toint($q['ram']); }
            if (($q['in_stock'] ?? '') === '1') $w[] = 'p.stock > 0';
        }
        return [$w ? 'WHERE ' . implode(' AND ', $w) : '', $p, $tokens];
    }

    public static function list(array $q, bool $admin = false): array
    {
        [$where, $params, $tokens] = self::where($q, $admin, true);
        $sorts = ['foryou' => 'p.featured DESC, p.trending DESC, (p.stock > 0) DESC, p.id DESC', 'popular' => 'p.sold DESC', 'cheap' => 'p.price ASC',
            'expensive' => 'p.price DESC', 'newest' => 'p.id DESC', 'rating' => 'p.rating_avg DESC, p.rating_count DESC'];
        $order = $sorts[$q['sort'] ?? ''] ?? $sorts['foryou'];
        $limit = min(max(toint($q['limit'] ?? 40, 40), 1), 200); $offset = max(toint($q['offset'] ?? 0), 0);
        $rows = self::all('SELECT p.*, ' . self::VARIANT_COUNT . " FROM products p $where ORDER BY $order LIMIT $limit OFFSET $offset", $params);
        if ($tokens && (empty($q['sort']) || $q['sort'] === 'foryou')) {
            foreach ($rows as $i => &$r) { $r['_rel'] = SearchService::relevance($r, $tokens); $r['_i'] = $i; } unset($r);
            usort($rows, fn($a, $b) => ($b['_rel'] <=> $a['_rel']) ?: ($a['_i'] <=> $b['_i']));
            foreach ($rows as &$r) unset($r['_rel'], $r['_i']); unset($r);
        }
        if (!empty($q['ids'])) { $order = array_map('toint', explode(',', (string)$q['ids'])); usort($rows, fn($a, $b) => array_search($a['id'], $order) <=> array_search($b['id'], $order)); }
        return array_map(fn($p) => $admin ? self::out($p, true) : self::slim($p), $rows);
    }

    /** How many products match (for paging). */
    public static function count(array $q, bool $admin = false): int
    {
        [$where, $params] = self::where($q, $admin, true);
        return (int)self::val("SELECT COUNT(*) FROM products p $where", $params);
    }

    /** Filter options computed in SQL over ALL matching products (category / search), not a sample. */
    public static function facets(array $q): array
    {
        $scope = ['category' => $q['category'] ?? null, 'q' => $q['q'] ?? null, 'used' => $q['used'] ?? null, 'grade' => $q['grade'] ?? null, 'phones' => $q['phones'] ?? null];
        [$where, $params] = self::where($scope, false, false);
        if (($q['in_stock'] ?? '') === '1') { $where .= ($where ? ' AND' : ' WHERE') . ' p.stock > 0'; }
        $brands = self::all("SELECT TRIM(p.brand) v, COUNT(*) n FROM products p $where" . ($where ? ' AND' : ' WHERE') . " p.brand IS NOT NULL AND TRIM(p.brand) != '' GROUP BY TRIM(p.brand) ORDER BY n DESC, v", $params);
        $attr = function (string $k) use ($where, $params) {
            $rows = self::all("SELECT CAST(JSON_EXTRACT(p.attrs, '$.$k') AS DECIMAL(10,2)) v, COUNT(*) n FROM products p $where" . ($where ? ' AND' : ' WHERE')
                . " JSON_EXTRACT(p.attrs, '$.$k') IS NOT NULL AND CAST(JSON_EXTRACT(p.attrs, '$.$k') AS DECIMAL(10,2)) > 0 GROUP BY v ORDER BY v", $params);
            return array_map(fn($r) => ['v' => (string)(int)$r['v'], 'n' => (int)$r['n']], $rows);
        };
        $mm = self::one("SELECT COALESCE(MIN(p.price), 0) mn, COALESCE(MAX(p.price), 0) mx, COUNT(*) total FROM products p $where", $params);
        $grades = ($q['used'] ?? '') === '1' ? array_map(fn($r) => ['v' => $r['v'], 'n' => (int)$r['n']], self::all("SELECT p.condition_grade v, COUNT(*) n FROM products p $where" . ($where ? ' AND' : ' WHERE') . " p.condition_grade IS NOT NULL GROUP BY p.condition_grade ORDER BY FIELD(p.condition_grade, 'A+', 'A', 'B', 'C')", $params)) : [];
        return ['brands' => array_map(fn($r) => ['v' => (string)$r['v'], 'n' => (int)$r['n']], $brands), 'storages' => $attr('storage'), 'rams' => $attr('ram'), 'grades' => $grades,
            'min' => (int)$mm['mn'], 'max' => (int)$mm['mx'], 'total' => (int)$mm['total']];
    }

    public static function related(array $p): array
    {
        if (!$p['category_id']) return [];
        return array_map([self::class, 'slim'], self::all('SELECT p.*, ' . self::VARIANT_COUNT . ' FROM products p WHERE p.active = 1 AND p.category_id = ? AND p.id != ? ORDER BY p.is_used = ? DESC, p.sold DESC LIMIT 8', [$p['category_id'], $p['id'], (int)($p['is_used'] ?? 0)]));
    }

    // ---------------- variants / tags ----------------
    public static function variants(int $pid): array { return self::all('SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort, id', [$pid]); }
    public static function publicVariant(array $v): array { unset($v['cost_price'], $v['price_usd'], $v['old_price_usd']); return $v; }
    public static function tags(int $pid): array { return self::all('SELECT t.id, t.name_ku, t.name_ar, t.name_en, t.color FROM tags t JOIN product_tags pt ON pt.tag_id = t.id WHERE pt.product_id = ? ORDER BY t.id', [$pid]); }
    public static function attachVariants(array $list): array
    {
        $ids = array_values(array_map(fn($p) => $p['id'], array_filter($list, fn($p) => !empty($p['has_variants']))));
        if (!$ids) return $list;
        $rows = self::all('SELECT * FROM product_variants WHERE product_id IN (' . self::marks($ids) . ') ORDER BY sort, id', $ids);
        foreach ($list as &$p) if (!empty($p['has_variants'])) $p['variants'] = array_values(array_filter($rows, fn($v) => $v['product_id'] === $p['id']));
        return $list;
    }
    /** products.price/stock = cheapest variant / total variant stock, so sorting and listing stay simple */
    public static function syncFromVariants(int $pid): void
    {
        $vs = self::variants($pid);
        if (!$vs) return;
        // the card shows the cheapest variant (in-stock ones first); its old price only when it is a real discount
        $pick = array_values(array_filter($vs, fn($v) => $v['stock'] > 0)) ?: $vs;
        $c = $pick[0]; foreach ($pick as $v) if ($v['price'] < $c['price']) $c = $v;
        $old = $c['old_price'] !== null && $c['old_price'] > $c['price'] ? $c['old_price'] : null;
        self::run('UPDATE products SET price = ?, old_price = ?, stock = ? WHERE id = ?', [$c['price'], $old, array_sum(array_column($vs, 'stock')), $pid]);
    }

    // ---------------- search index + slugs ----------------
    public static function index(int $id): void { SearchService::indexProduct($id); }
    public static function rebuildIndex(): void
    {
        foreach (self::all('SELECT id FROM products') as $r) self::index((int)$r['id']);
        foreach (self::all('SELECT id, name_en FROM categories') as $c) self::run('UPDATE categories SET slug = ? WHERE id = ?', [slugify($c['name_en']) ?: null, $c['id']]);
    }

    // ---------------- USD helper for the owner (selling prices are always stored and shown in IQD) ----------------
    public static function toIqd($usd): ?int
    {
        $rate = num(Setting::get('usd_rate')); $step = max(1, Setting::int('usd_round', 250));
        return $usd ? (int)(round(($usd * $rate) / $step) * $step) : null;
    }
    public static function repriceUsd(): int
    {
        if (!(num(Setting::get('usd_rate')) > 0)) return 0;
        $ps = self::all('SELECT id, price_usd, old_price_usd FROM products WHERE usd_priced = 1');
        foreach ($ps as $p) {
            self::run('UPDATE products SET price = ?, old_price = ? WHERE id = ?', [self::toIqd($p['price_usd']) ?: 0, self::toIqd($p['old_price_usd']), $p['id']]);
            foreach (self::all('SELECT id, price_usd, old_price_usd FROM product_variants WHERE product_id = ?', [$p['id']]) as $v)
                self::run('UPDATE product_variants SET price = ?, old_price = ? WHERE id = ?', [self::toIqd($v['price_usd']) ?: 0, self::toIqd($v['old_price_usd']), $v['id']]);
            self::syncFromVariants((int)$p['id']);
        }
        if ($ps) \App\Services\CacheService::forget('catalog', 'sitemap'); // whoever called it, the shop shows the new prices
        return count($ps);
    }

    // ---------------- accessory compatibility ----------------
    private const FAMILIES = ['iphone', 'galaxy', 'redmi', 'poco', 'xiaomi', 'pixel', 'honor', 'infinix', 'tecno', 'huawei', 'oppo', 'realme', 'vivo', 'nothing'];
    /** family → brand shown to customers */
    public const FAMILY_BRAND = ['iphone' => 'Apple', 'galaxy' => 'Samsung', 'redmi' => 'Xiaomi', 'poco' => 'Xiaomi', 'xiaomi' => 'Xiaomi', 'pixel' => 'Google',
        'honor' => 'Honor', 'infinix' => 'Infinix', 'tecno' => 'Tecno', 'huawei' => 'Huawei', 'oppo' => 'Oppo', 'realme' => 'Realme', 'vivo' => 'Vivo', 'nothing' => 'Nothing'];
    /** brand typed without the family word ("Samsung S24 Ultra") → the family word */
    private const BRAND_FAMILY = ['apple' => 'iphone', 'samsung' => 'galaxy', 'google' => 'pixel'];
    private const MODIFIERS = ['pro', 'max', 'plus', 'ultra', 'mini', 'lite', 'fe', 'edge', 'e', 'air', 'fold', 'flip'];
    /** iPhones named with letters instead of a number */
    private const IPHONE_WORDS = ['x', 'xs', 'xr', 'se'];

    /** iPhone 5 … 14, X, XS, XR and SE charge over Lightning; iPhone 15 and later (and every other phone) over USB-C. */
    public static function usesLightning(?array $sig): bool
    {
        if (!$sig || $sig['family'] !== 'iphone') return false;
        if (in_array($sig['model'], self::IPHONE_WORDS, true)) return true;
        $n = (int)$sig['model'];
        return $n >= 5 && $n <= 14;
    }
    /** family + model number + modifiers from a name: "iPhone 16 Pro Max" → iphone / 16 / max+pro */
    public static function modelSig(string $text): ?array
    {
        $t = ' ' . SearchService::normalize($text) . ' ';
        $t = str_replace([' برو ', ' ماكس ', ' ايفون '], [' pro ', ' max ', ' iphone '], $t);
        $t = preg_replace('/ (جالكسي|كالاكسي|كالكسي) /u', ' galaxy ', $t);
        $w = array_values(array_filter(explode(' ', $t), fn($x) => $x !== ''));
        $fi = -1; foreach ($w as $i => $x) if (in_array($x, self::FAMILIES, true)) { $fi = $i; break; }
        if ($fi < 0) return null;
        $rest = array_slice($w, $fi + 1, 5);
        if ($w[$fi] === 'iphone' && isset($rest[0]) && in_array($rest[0], self::IPHONE_WORDS, true)) {   // iPhone X / XS Max / XR / SE
            $mods = array_values(array_filter(array_slice($rest, 1), fn($x) => in_array($x, self::MODIFIERS, true)));
            sort($mods);
            return ['family' => 'iphone', 'model' => $rest[0], 'mods' => implode('+', $mods)];
        }
        $ni = -1; foreach ($rest as $i => $x) if (preg_match('/^\d{1,3}$/', $x)) { $ni = $i; break; }
        $series = $ni > 0 && (preg_match('/^[a-z]$/', $rest[$ni - 1]) || $rest[$ni - 1] === 'note') ? $rest[$ni - 1] : '';
        // modifiers may come after the number (16 Pro Max) or before it (Z Fold 6); the series letter is not one
        $mods = [];
        foreach ($rest as $i => $x) if (in_array($x, self::MODIFIERS, true) && !($series !== '' && $i === $ni - 1)) $mods[] = $x;
        $mods = array_values(array_unique($mods));
        sort($mods);
        return ['family' => $w[$fi], 'model' => $series . ($ni >= 0 ? $rest[$ni] : ''), 'mods' => implode('+', $mods)];
    }
    /** "Samsung" + "S24 Ultra" → "galaxy|s24|ultra" (the same key whatever the spelling or language); falls back to the normalized text. */
    public static function modelKey(string $brand, string $model): string
    {
        $text = trim($brand . ' ' . $model);
        $sig = self::modelSig($text);
        if (!$sig) { $fam = self::BRAND_FAMILY[mb_strtolower(trim($brand))] ?? null; if ($fam) $sig = self::modelSig("$fam $model"); }
        if ($sig && $sig['model'] !== '') return mb_substr("{$sig['family']}|{$sig['model']}|{$sig['mods']}", 0, 120);
        return mb_substr(SearchService::normalize($text), 0, 120);
    }
    /** Model name of a phone product without storage/colour: "iPhone 15 Pro Max 256GB Black" → "iPhone 15 Pro Max" */
    public static function phoneModelName(array $p): string
    {
        $n = (string)($p['name_en'] ?: $p['name_ku']);
        $n = preg_replace('/\b\d+\s*(GB|TB)\b.*$/i', '', $n);
        $n = preg_replace('/\s*[\(\[].*$/', '', $n);
        return trim(preg_replace('/\s+/', ' ', $n));
    }

    // ---------------- explicit accessory compatibility ----------------
    public static function compat(int $pid): array { return array_column(self::all('SELECT label FROM product_compatibility WHERE product_id = ? ORDER BY label', [$pid]), 'label'); }
    public static function saveCompat(int $pid, array $labels): void
    {
        self::run('DELETE FROM product_compatibility WHERE product_id = ?', [$pid]);
        foreach ($labels as $l) {
            [$brand, $model] = self::splitBrand($l);
            self::run('INSERT IGNORE INTO product_compatibility(product_id, model_key, label) VALUES(?,?,?)', [$pid, self::modelKey($brand, $model), $l]);
        }
    }
    /** "Samsung Galaxy S24 Ultra" → ["Samsung", "Galaxy S24 Ultra"]; "iPhone 15" → ["Apple", "iPhone 15"] */
    public static function splitBrand(string $label): array
    {
        $sig = self::modelSig($label);
        $first = mb_strtolower(strtok($label, ' ') ?: '');
        foreach (self::FAMILY_BRAND as $fam => $brand) if ($first === mb_strtolower($brand) && $first !== $fam) return [$brand, trim(mb_substr($label, mb_strlen($first)))];
        return [$sig ? self::FAMILY_BRAND[$sig['family']] : '', $label];
    }

    private static function names(array $x): string { return implode(' ', array_filter([$x['name_en'] ?? '', $x['name_ar'] ?? '', $x['name_ku'] ?? ''])); }
    /** No iPhone case on a Galaxy, no Lightning cable on a USB-C iPhone. */
    public static function fits(array $phone, array $acc): bool
    {
        $ps = self::modelSig(self::names($phone));
        if (!$ps) return true;
        $as = self::modelSig(self::names($acc));
        if ($as && ($as['family'] !== $ps['family'] || ($as['model'] !== '' && $as['model'] !== $ps['model']) || $as['mods'] !== $ps['mods'])) return false;
        if (preg_match('/lightning|لايتنينغ|لايتننغ/iu', self::names($acc)) && !self::usesLightning($ps)) return false;
        return true;
    }

    /** Bundle deal: fitting accessories bought with a phone get bundle_discount_percent off (one per phone). */
    public static function bundleDiscount(array $lines): int
    {
        $pct = min(max(num(Setting::get('bundle_discount_percent')), 0), 50);
        if (!$pct) return 0;
        $phones = array_values(array_filter($lines, fn($l) => self::isPhone($l['p'])));
        $n = array_sum(array_column($phones, 'qty'));
        if (!$n) return 0;
        $off = 0;
        foreach ($lines as $l) {
            if (self::isPhone($l['p'])) continue;
            foreach ($phones as $ph) if (self::fits($ph['p'], $l['p'])) { $off += (int)floor(($l['price'] * min($l['qty'], $n) * $pct) / 100); break; }
        }
        return $off;
    }

    /** "Frequently bought together": the admin's picks, else co-purchases, else popular accessories — all fitting the phone. */
    public static function boughtTogether(array $p): array
    {
        return \App\Services\CacheService::remember('catalog', 'bought:' . $p['id'], 300, fn() => self::boughtTogetherLive($p));
    }
    private static function boughtTogetherLive(array $p): array
    {
        $isPhone = self::isPhone($p);
        $fits = fn($x) => !$isPhone || self::fits($p, $x);
        $pick = fn(array $ids) => $ids ? self::all('SELECT p.*, ' . self::VARIANT_COUNT . ' FROM products p WHERE p.active = 1 AND p.stock > 0 AND p.id IN (' . self::marks($ids) . ')', $ids) : [];
        $has = fn($list, $x) => in_array($x['id'], array_column($list, 'id'), true);
        $list = array_values(array_filter($pick(array_slice(array_values(array_filter(array_map('toint', parse_json($p['bundle_ids'] ?? '[]', [])))), 0, 4)), $fits));
        if (count($list) < 3) {
            $co = array_column(self::all('SELECT oi2.product_id id, COUNT(*) n FROM order_items oi1 JOIN order_items oi2 ON oi2.order_id = oi1.order_id AND oi2.product_id != oi1.product_id WHERE oi1.product_id = ? GROUP BY oi2.product_id ORDER BY n DESC LIMIT 6', [$p['id']]), 'id');
            foreach ($pick(array_values(array_filter($co))) as $x) if ($fits($x) && !$has($list, $x)) $list[] = $x;
        }
        if (count($list) < 3) {
            // the product's own category and its sibling categories are skipped (computed once, no correlated subquery)
            $skip = [];
            if (!empty($p['category_id'])) {
                $parent = self::val('SELECT parent_id FROM categories WHERE id = ?', [$p['category_id']]);
                $skip = array_map('intval', array_column($parent ? self::all('SELECT id FROM categories WHERE parent_id = ? OR id = ?', [$parent, $p['category_id']]) : self::all('SELECT id FROM categories WHERE id = ? OR parent_id IS NULL AND id = ?', [$p['category_id'], $p['category_id']]), 'id'));
            }
            $more = self::all('SELECT p.*, ' . self::VARIANT_COUNT . ' FROM products p WHERE p.active = 1 AND p.stock > 0 AND p.id != ? AND p.price < ?'
                . ($skip ? ' AND (p.category_id IS NULL OR p.category_id NOT IN (' . self::marks($skip) . '))' : '') . ' ORDER BY p.sold DESC LIMIT 30',
                array_merge([$p['id'], max($p['price'] * 0.5, Setting::int('bundle_fallback_max_price', 50000))], $skip));
            foreach ($more as $x) if ($fits($x) && !($isPhone && self::isPhone($x)) && !$has($list, $x)) $list[] = $x;
        }
        $list = array_values(array_filter($list, fn($x) => $x['id'] !== $p['id']));
        return array_map([self::class, 'slim'], array_slice($list, 0, 4));
    }

    /** Real numbers only: people viewing in the last 15 minutes, units sold in the last 30 days. */
    public static function proof(int $id): array
    {
        return \App\Services\CacheService::remember('catalog', "proof:$id", 60, fn() => self::proofLive($id));
    }
    private static function proofLive(int $id): array
    {
        return ['viewers' => (int)self::val('SELECT COUNT(DISTINCT visitor) FROM page_views WHERE product_id = ? AND created_at > ?', [$id, ms() - 900000]),
            'sold30' => (int)self::val("SELECT COALESCE(SUM(oi.qty), 0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = ? AND o.status != 'cancelled' AND o.created_at >= UTC_TIMESTAMP() - INTERVAL 30 DAY", [$id])];
    }

    // ---------------- admin save ----------------
    private static function cleanAttrs($a): array
    {
        if (!is_array($a) || !in_array($a['os'] ?? null, ['ios', 'android'], true)) return [];
        $n = fn($x, $max) => max(0, min(num($x), $max));
        $o = ['os' => $a['os'], 'tier' => in_array($a['tier'] ?? '', ['flagship', 'upper', 'mid', 'entry'], true) ? $a['tier'] : 'mid',
            'ram' => $n($a['ram'] ?? 0, 32), 'storage' => $n($a['storage'] ?? 0, 2048), 'battery' => $n($a['battery'] ?? 0, 10000), 'camera' => $n($a['camera'] ?? 0, 300),
            'screen' => $n($a['screen'] ?? 0, 10), 'charging' => $n($a['charging'] ?? 0, 300), 'g5' => !empty($a['g5'])];
        foreach (['ram', 'storage', 'battery', 'camera', 'screen', 'charging'] as $k) if (floor($o[$k]) == $o[$k]) $o[$k] = (int)$o[$k];
        return $o;
    }

    public static function values(array $b): array
    {
        $off = fn($x) => $x === false || $x === 0 || $x === '0';
        $v = [
            'category_id' => !empty($b['category_id']) ? toint($b['category_id']) : null,
            'name_ku' => tostr($b['name_ku'] ?? '', 200), 'name_ar' => tostr($b['name_ar'] ?? '', 200), 'name_en' => tostr($b['name_en'] ?? '', 200),
            'desc_ku' => tostr($b['desc_ku'] ?? '', 5000), 'desc_ar' => tostr($b['desc_ar'] ?? '', 5000), 'desc_en' => tostr($b['desc_en'] ?? '', 5000),
            'brand' => tostr($b['brand'] ?? '', 80),
            'price' => max(0, toint($b['price'] ?? 0)), 'old_price' => !empty($b['old_price']) ? max(0, toint($b['old_price'])) : null,
            'stock' => max(0, toint($b['stock'] ?? 0)),
            'image' => media_url($b['image'] ?? '') ?? throw new HttpException(422, 'invalid_input', ['fields' => ['image']]),
            'images' => json_enc(array_slice(array_values(array_filter(array_map(fn($x) => media_url($x) ?? throw new HttpException(422, 'invalid_input', ['fields' => ['images']]), is_array($b['images'] ?? null) ? $b['images'] : []))), 0, 10)),
            'featured' => !empty($b['featured']) ? 1 : 0, 'trending' => !empty($b['trending']) ? 1 : 0, 'flash_sale' => !empty($b['flash_sale']) ? 1 : 0,
            'active' => array_key_exists('active', $b) && $off($b['active']) ? 0 : 1,
            'cost_price' => isset($b['cost_price']) && $b['cost_price'] !== '' ? max(0, toint($b['cost_price'])) : null,
            'specs' => json_enc(array_values(array_filter(array_map(fn($x) => ['k' => tostr($x['k'] ?? '', 60), 'v' => tostr($x['v'] ?? '', 200)], array_slice(is_array($b['specs'] ?? null) ? $b['specs'] : [], 0, 30)), fn($x) => $x['k'] !== '' && $x['v'] !== ''))),
            'bundle_ids' => json_enc(array_slice(array_values(array_filter(array_map('toint', is_array($b['bundle_ids'] ?? null) ? $b['bundle_ids'] : []), fn($x) => $x > 0)), 0, 4)),
            'attrs' => json_enc(obj(self::cleanAttrs($b['attrs'] ?? null))),
            'video_url' => preg_match('#^(https://[^\s"\'<>]+|/uploads/[\w.-]+)$#', tostr($b['video_url'] ?? '', 500)) ? tostr($b['video_url'], 500) : null,
        ];
        $used = !empty($b['is_used']) && !$off($b['is_used']);
        $v['is_used'] = $used ? 1 : 0;
        $v['condition_grade'] = $used && in_array($b['condition_grade'] ?? '', self::GRADES, true) ? $b['condition_grade'] : null;
        $v['battery_health'] = $used && isset($b['battery_health']) && $b['battery_health'] !== '' ? max(1, min(100, toint($b['battery_health']))) : null;
        $v['has_box'] = $used && !empty($b['has_box']) && !$off($b['has_box']) ? 1 : 0;
        $v['has_charger'] = $used && !empty($b['has_charger']) && !$off($b['has_charger']) ? 1 : 0;
        $v['used_warranty_days'] = $used ? max(0, min(730, toint($b['used_warranty_days'] ?? 0))) : 0;
        foreach (['ku', 'ar', 'en'] as $l) $v["cosmetic_notes_$l"] = $used ? (tostr($b["cosmetic_notes_$l"] ?? '', 1000) ?: null) : null;
        if ($used && !$v['condition_grade']) throw new HttpException(422, 'invalid_input', ['fields' => ['condition_grade']]);
        $v['imei'] = $used && !empty($b['imei']) ? (preg_replace('/[^\dA-Za-z]/', '', tostr($b['imei'], 32)) ?: null) : null;
        $code = strtoupper(preg_replace('/[^A-Za-z0-9\- \/]/', '', tostr($b['model_code'] ?? '', 60)));
        $v['model_code'] = trim($code) !== '' ? trim($code) : null;
        $v['compatible_models'] = [];
        foreach (array_slice(is_array($b['compatible_models'] ?? null) ? $b['compatible_models'] : [], 0, 60) as $m) {
            $m = trim(preg_replace('/\s+/u', ' ', tostr($m, 120)));
            if ($m !== '' && !in_array(mb_strtolower($m), array_map('mb_strtolower', $v['compatible_models']), true)) $v['compatible_models'][] = $m;
        }
        $v['slug'] = slugify($v['name_en']) ?: (slugify($v['brand']) ?: null);
        $v['tag_ids'] = array_slice(array_values(array_filter(array_map('toint', is_array($b['tag_ids'] ?? null) ? $b['tag_ids'] : []), fn($x) => $x > 0)), 0, 10);
        $usd = fn($x) => max(0, round(num($x) * 100) / 100);
        $v['usd_priced'] = !empty($b['usd_priced']) ? 1 : 0;
        if ($v['usd_priced'] && !(num(Setting::get('usd_rate')) > 0)) throw new HttpException(422, 'usd_rate_missing');
        if ($v['usd_priced']) {
            $v['price_usd'] = $usd($b['price'] ?? 0) ?: null; $v['old_price_usd'] = $usd($b['old_price'] ?? 0) ?: null;
            $v['price'] = self::toIqd($v['price_usd']) ?: 0; $v['old_price'] = self::toIqd($v['old_price_usd']);
        } else { $v['price_usd'] = null; $v['old_price_usd'] = null; }
        $v['variants'] = [];
        foreach (array_slice(is_array($b['variants'] ?? null) ? $b['variants'] : [], 0, 60) as $i => $x) {
            $pu = $v['usd_priced'] ? ($usd($x['price'] ?? 0) ?: null) : null;
            $opu = $v['usd_priced'] ? ($usd($x['old_price'] ?? 0) ?: null) : null;
            if (!is_array($x)) throw new HttpException(422, 'invalid_input', ['fields' => ['variants']]);
            $row = ['id' => !empty($x['id']) ? toint($x['id']) : null, 'label' => tostr($x['label'] ?? '', 80), 'sku' => tostr($x['sku'] ?? '', 60) ?: null,
                'price' => $v['usd_priced'] ? (self::toIqd($pu) ?: 0) : max(0, toint($x['price'] ?? 0)),
                'old_price' => $v['usd_priced'] ? self::toIqd($opu) : (!empty($x['old_price']) ? max(0, toint($x['old_price'])) : null),
                'price_usd' => $pu, 'old_price_usd' => $opu, 'stock' => max(0, toint($x['stock'] ?? 0)), 'sort' => $i,
                'cost_price' => isset($x['cost_price']) && $x['cost_price'] !== '' ? max(0, toint($x['cost_price'])) : null];
            // a row with only a label or only a price is a mistake: say so instead of silently dropping it
            if ($row['label'] === '' && !$row['price'] && $row['stock'] === 0) continue; // fully empty row
            if ($row['label'] === '' || $row['price'] <= 0) throw new HttpException(422, 'invalid_input', ['fields' => ['variants'], 'row' => $i + 1]);
            if ($row['old_price'] !== null && $row['old_price'] <= $row['price']) { $row['old_price'] = null; $row['old_price_usd'] = null; }
            $v['variants'][] = $row;
        }
        $all = [$v['price_usd'], $v['old_price_usd']]; foreach ($v['variants'] as $x) array_push($all, $x['price_usd'], $x['old_price_usd']);
        if ($v['usd_priced'] && max(array_map(fn($x) => (float)($x ?? 0), $all)) > 50000) throw new HttpException(422, 'usd_price_too_high');
        if ($v['variants']) { $v['price'] = min(array_column($v['variants'], 'price')); $v['stock'] = array_sum(array_column($v['variants'], 'stock')); }
        // an "old price" that is not higher than the price would show a 0% / negative discount: drop it
        if ($v['old_price'] !== null && $v['old_price'] <= $v['price']) { $v['old_price'] = null; $v['old_price_usd'] = null; }
        if ($v['name_ku'] === '' || !$v['price']) throw new HttpException(422, 'invalid_input', ['fields' => $v['name_ku'] === '' ? ['name_ku'] : ['price']]);
        return $v;
    }

    public static function saveVariants(int $pid, array $vs): void
    {
        $keep = array_values(array_filter(array_column($vs, 'id')));
        self::run('DELETE FROM product_variants WHERE product_id = ?' . ($keep ? ' AND id NOT IN (' . self::marks($keep) . ')' : ''), array_merge([$pid], $keep));
        foreach ($vs as $x) {
            $exists = $x['id'] && self::one('SELECT 1 FROM product_variants WHERE id = ? AND product_id = ?', [$x['id'], $pid]);
            if ($exists) self::run('UPDATE product_variants SET label=?, sku=?, price=?, old_price=?, price_usd=?, old_price_usd=?, stock=?, sort=?, cost_price=? WHERE id=?',
                [$x['label'], $x['sku'], $x['price'], $x['old_price'], $x['price_usd'], $x['old_price_usd'], $x['stock'], $x['sort'], $x['cost_price'], $x['id']]);
            else self::run('INSERT INTO product_variants(product_id, label, sku, price, old_price, price_usd, old_price_usd, stock, sort, cost_price) VALUES(?,?,?,?,?,?,?,?,?,?)',
                [$pid, $x['label'], $x['sku'], $x['price'], $x['old_price'], $x['price_usd'], $x['old_price_usd'], $x['stock'], $x['sort'], $x['cost_price']]);
        }
        self::syncFromVariants($pid);
    }
    public static function saveTags(int $pid, array $ids): void
    {
        self::run('DELETE FROM product_tags WHERE product_id = ?', [$pid]);
        foreach ($ids as $t) if (self::one('SELECT 1 FROM tags WHERE id = ?', [$t])) self::run('INSERT IGNORE INTO product_tags(product_id, tag_id) VALUES(?,?)', [$pid, $t]);
    }

    public static function decorateAdmin(array $list): array
    {
        $min = Setting::int('min_profit');
        $ids = array_column($list, 'id');
        $tags = []; $compat = [];
        if ($ids) {   // two queries for the whole page instead of two per product
            foreach (self::all('SELECT product_id, tag_id FROM product_tags WHERE product_id IN (' . self::marks($ids) . ')', $ids) as $r) $tags[$r['product_id']][] = (int)$r['tag_id'];
            foreach (self::all('SELECT product_id, label FROM product_compatibility WHERE product_id IN (' . self::marks($ids) . ') ORDER BY label', $ids) as $r) $compat[$r['product_id']][] = $r['label'];
        }
        foreach ($list as &$p) {
            $p['tag_ids'] = $tags[$p['id']] ?? [];
            $p['compatible_models'] = $compat[$p['id']] ?? [];
            $pairs = !empty($p['variants']) ? array_map(fn($v) => [$v['price'], $v['cost_price'] ?? $p['cost_price']], $p['variants']) : [[$p['price'], $p['cost_price']]];
            $p['low_margin'] = false; foreach ($pairs as [$pr, $c]) if ($c !== null && $pr - $c < $min) $p['low_margin'] = true;
        }
        return $list;
    }
    public static function adminOne(int $id): array { return self::decorateAdmin(self::attachVariants([self::out(self::find($id, false), true)]))[0]; }
}
