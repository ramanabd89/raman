<?php
namespace App\Models;

use App\Core\HttpException;
use App\Core\Model;

/** Influencer / campaign discount codes (percent or fixed IQD). */
final class Coupon extends Model
{
    public const FIELDS = ['code', 'owner', 'type', 'value', 'max_discount', 'min_order', 'max_uses', 'once_per_customer', 'expires_at', 'active',
        'first_order_only', 'exclude_used', 'category_ids'];

    public static function norm($c): string { return preg_replace('/\s+/', '', strtoupper(tostr($c, 30))); }

    /**
     * Returns ['coupon' => row, 'discount' => IQD, 'eligible' => IQD] or throws coupon_*.
     * $subtotal is after the bundle deal. $opt: phone (canonical delivery phone), lines ([{p, price, qty}] for category / used
     * scope), lock (true inside Order::place: the coupon row is locked FOR UPDATE so parallel checkouts can't pass max_uses).
     */
    public static function evaluate($code, ?int $userId, int $subtotal, array $opt = []): array
    {
        $c = self::one('SELECT * FROM coupons WHERE code = ?' . (!empty($opt['lock']) ? ' FOR UPDATE' : ''), [self::norm($code)]);
        if (!$c || !$c['active']) throw new HttpException(400, 'coupon_invalid');
        if ($c['expires_at'] && ($t = baghdad_ts($c['expires_at'])) !== null && $t < time()) throw new HttpException(400, 'coupon_expired');
        if ($c['max_uses'] && $c['uses'] >= $c['max_uses']) throw new HttpException(400, 'coupon_used_up');
        $phone = !empty($opt['phone']) ? norm_phone($opt['phone']) : '';
        // once per customer = once per account AND once per delivery phone (a second account doesn't help)
        if ($c['once_per_customer'] && (($userId && self::one("SELECT 1 FROM orders WHERE user_id = ? AND coupon_code = ? AND status != 'cancelled'", [$userId, $c['code']]))
            || ($phone !== '' && self::one("SELECT 1 FROM orders WHERE phone = ? AND coupon_code = ? AND status != 'cancelled'", [$phone, $c['code']])))) throw new HttpException(400, 'coupon_already_used');
        if ($c['first_order_only'] && (($userId && self::one("SELECT 1 FROM orders WHERE user_id = ? AND status != 'cancelled'", [$userId]))
            || ($phone !== '' && self::one("SELECT 1 FROM orders WHERE phone = ? AND status != 'cancelled'", [$phone])))) throw new HttpException(400, 'coupon_first_order');
        // scope: only products in the chosen categories (and their sub-categories), optionally never used phones
        $eligible = $subtotal;
        $cats = array_values(array_filter(array_map('intval', parse_json($c['category_ids'] ?? '[]', []))));
        if (($cats || $c['exclude_used']) && isset($opt['lines'])) {
            $all = $cats ? array_merge($cats, array_map('intval', array_column(self::all('SELECT id FROM categories WHERE parent_id IN (' . self::marks($cats) . ')', $cats), 'id'))) : [];
            $sum = 0; $gross = 0;
            foreach ($opt['lines'] as $l) {
                $gross += $l['price'] * $l['qty'];
                if ($c['exclude_used'] && !empty($l['p']['is_used'])) continue;
                if ($all && !in_array((int)($l['p']['category_id'] ?? 0), $all, true)) continue;
                $sum += $l['price'] * $l['qty'];
            }
            $eligible = $gross > 0 ? (int)floor($subtotal * $sum / $gross) : 0; // share of the after-bundle subtotal
            if ($eligible <= 0) throw new HttpException(400, 'coupon_not_applicable');
        }
        if ($subtotal < $c['min_order']) throw new HttpException(400, 'coupon_min_order', ['detail' => $c['min_order']]);
        $d = $c['type'] === 'fixed' ? (int)$c['value'] : (int)floor(($eligible * $c['value']) / 100);
        if ($c['max_discount']) $d = min($d, (int)$c['max_discount']);
        return ['coupon' => $c, 'discount' => max(0, min($d, $eligible)), 'eligible' => $eligible];
    }

    public static function adminList(): array
    {
        $rows = self::all("SELECT c.*, COALESCE(s.orders, 0) orders, COALESCE(s.revenue, 0) revenue, COALESCE(s.discount_given, 0) discount_given FROM coupons c
            LEFT JOIN (SELECT coupon_code, SUM(status != 'cancelled') orders, SUM(CASE WHEN status = 'delivered' THEN total + wallet_used ELSE 0 END) revenue,
                SUM(CASE WHEN status != 'cancelled' THEN discount ELSE 0 END) discount_given FROM orders WHERE coupon_code IS NOT NULL GROUP BY coupon_code) s ON s.coupon_code = c.code
            ORDER BY c.id DESC");
        return array_map(function ($r) { $r = self::ints($r, ['orders', 'revenue', 'discount_given']); $r['category_ids'] = array_map('intval', parse_json($r['category_ids'] ?? '[]', [])); return $r; }, $rows);
    }

    public static function values(array $b): array
    {
        $off = fn($x) => $x === false || $x === 0;
        $v = ['code' => self::norm($b['code'] ?? ''), 'owner' => tostr($b['owner'] ?? '', 80), 'type' => ($b['type'] ?? '') === 'fixed' ? 'fixed' : 'percent', 'value' => max(0, toint($b['value'] ?? 0)),
            'max_discount' => !empty($b['max_discount']) ? max(0, toint($b['max_discount'])) : null, 'min_order' => max(0, toint($b['min_order'] ?? 0)),
            'max_uses' => !empty($b['max_uses']) ? max(1, toint($b['max_uses'])) : null, 'once_per_customer' => array_key_exists('once_per_customer', $b) && $off($b['once_per_customer']) ? 0 : 1,
            'expires_at' => !empty($b['expires_at']) ? tostr($b['expires_at'], 40) : null, 'active' => array_key_exists('active', $b) && $off($b['active']) ? 0 : 1,
            'first_order_only' => !empty($b['first_order_only']) && !$off($b['first_order_only']) ? 1 : 0, 'exclude_used' => !empty($b['exclude_used']) && !$off($b['exclude_used']) ? 1 : 0,
            'category_ids' => json_enc(array_slice(array_values(array_unique(array_filter(array_map('toint', is_array($b['category_ids'] ?? null) ? $b['category_ids'] : []), fn($x) => $x > 0))), 0, 50))];
        if ($v['expires_at'] !== null && baghdad_ts($v['expires_at']) === null) throw new HttpException(422, 'invalid_input', ['fields' => ['expires_at']]);
        if (!preg_match('/^[A-Z0-9_-]{3,30}$/', $v['code']) || !$v['value'] || ($v['type'] === 'percent' && $v['value'] > 90)) throw new HttpException(422, 'invalid_input');
        return $v;
    }
}
