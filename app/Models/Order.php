<?php
namespace App\Models;

use App\Core\HttpException;
use App\Core\Model;
use App\Services\TelegramService;

/**
 * Orders: placing (server-side prices, row locks on products, variants and the coupon), cancelling (restock, wallet and
 * referral reversal), status changes (delivered_at, cashback on cash actually paid, referral reward). Every wallet change
 * is written to wallet_transactions. Telegram messages are sent only after the transaction has committed.
 */
final class Order extends Model
{
    public const STATUSES = ['pending', 'preparing', 'shipping', 'delivered', 'cancelled'];
    /** How a sale in the shop was paid (the cash drawer only has to match the cash ones). */
    public const POS_PAY = ['cash', 'zaincash', 'fib', 'fastpay', 'qicard', 'transfer'];
    public const SOURCES = ['tiktok', 'instagram', 'facebook', 'snapchat', 'friend', 'influencer', 'google', 'store', 'other'];

    public static function find(int $id, ?int $userId = null): ?array
    {
        return $userId ? self::one('SELECT * FROM orders WHERE id = ? AND user_id = ?', [$id, $userId]) : self::one('SELECT * FROM orders WHERE id = ?', [$id]);
    }

    public static function withItems(?array $o, bool $staff = false): ?array
    {
        if (!$o) return $o;
        $t = $o['tradein_id'] ? self::one('SELECT id, label, estimate, final_value, status, answers FROM tradeins WHERE id = ?', [$o['tradein_id']]) : null;
        if ($t) $t['answers'] = obj(parse_json($t['answers'], []));
        $o['items'] = array_map(function ($it) use ($staff) { if (!$staff) unset($it['cost']); return $it; }, self::all('SELECT * FROM order_items WHERE order_id = ?', [$o['id']]));
        $o['tradein'] = $t;
        return $o;
    }

    /**
     * Items, trade-ins, blocked flag and earlier cancellations for a whole page of orders in 4 queries (no query per order).
     * @param array[] $orders
     */
    public static function decorateAdmin(array $orders): array
    {
        if (!$orders) return [];
        $ids = array_column($orders, 'id');
        $items = []; foreach (self::all('SELECT * FROM order_items WHERE order_id IN (' . self::marks($ids) . ') ORDER BY id', $ids) as $it) $items[$it['order_id']][] = $it;
        $tids = array_values(array_filter(array_column($orders, 'tradein_id')));
        $trades = []; if ($tids) foreach (self::all('SELECT id, label, estimate, final_value, status, answers FROM tradeins WHERE id IN (' . self::marks($tids) . ')', $tids) as $t) { $t['answers'] = obj(parse_json($t['answers'], [])); $trades[$t['id']] = $t; }
        $uids = array_values(array_unique(array_filter(array_column($orders, 'user_id'))));
        $blocked = []; if ($uids) foreach (self::all('SELECT id, blocked FROM users WHERE id IN (' . self::marks($uids) . ')', $uids) as $u) $blocked[$u['id']] = (bool)$u['blocked'];
        $phones = array_values(array_unique(array_column($orders, 'phone')));
        $canc = []; foreach (self::all("SELECT phone, id FROM orders WHERE status = 'cancelled' AND phone IN (" . self::marks($phones) . ')', $phones) as $r) $canc[$r['phone']][] = (int)$r['id'];
        $confirm = Setting::int('confirm_over');
        return array_map(function ($o) use ($items, $trades, $blocked, $canc, $confirm) {
            $o['items'] = $items[$o['id']] ?? [];
            $o['tradein'] = $o['tradein_id'] ? ($trades[$o['tradein_id']] ?? null) : null;
            // "call to confirm" only matters while the order is still open (not delivered, cancelled, or a sale in the shop)
            $o['high_value'] = $confirm > 0 && in_array($o['status'], ['pending', 'preparing'], true) && ($o['channel'] ?? 'online') !== 'pos' && $o['total'] + $o['wallet_used'] >= $confirm;
            $o['customer_blocked'] = $blocked[$o['user_id']] ?? false;
            $o['phone_cancelled'] = count(array_filter($canc[$o['phone']] ?? [], fn($id) => $id !== (int)$o['id']));
            return $o;
        }, $orders);
    }
    public static function adminExtras(array $o): array { return self::decorateAdmin([$o])[0]; }

    public static function delivery(string $city, int $subtotal): int
    {
        $zones = Setting::zones();
        if ($city === '') throw new HttpException(422, 'invalid_city');
        $zone = null; foreach ($zones as $z) if ($z['name'] === $city) { $zone = $z; break; }
        if ($zones && !$zone) throw new HttpException(422, 'invalid_city');
        $free = Setting::int('free_delivery_over');
        if ($free && $subtotal >= $free) return 0;
        return $zone ? max(0, toint($zone['fee'])) : Setting::int('delivery_fee');
    }

    /**
     * Locks the products and variants of the lines (same id order everywhere: no deadlocks), checks stock,
     * takes it, and prices every line from the database. Must run inside a transaction.
     * @return array{0:int,1:array} [subtotal, lines]
     */
    private static function takeStock(array $items, int $maxQty): array
    {
        $subtotal = 0; $lines = [];
        $ids = array_values(array_unique(array_map(fn($it) => toint($it['id'] ?? 0), $items)));
        sort($ids); // same lock order in every transaction: no deadlocks between two checkouts
        $locked = [];
        foreach (self::all('SELECT * FROM products WHERE id IN (' . self::marks($ids) . ') AND active = 1 ORDER BY id FOR UPDATE', $ids) as $row) $locked[$row['id']] = $row;
        $allVariants = [];
        foreach (self::all('SELECT * FROM product_variants WHERE product_id IN (' . self::marks($ids) . ') ORDER BY product_id, sort, id FOR UPDATE', $ids) as $v) $allVariants[$v['product_id']][] = $v;
        $taken = []; // stock already used by earlier lines of this same order
        foreach ($items as $it) {
            $qty = max(1, min(toint($it['qty'] ?? 1, 1), $maxQty));
            $p = $locked[toint($it['id'] ?? 0)] ?? null;
            if (!$p) throw new HttpException(409, 'product_unavailable');
            $variants = $allVariants[$p['id']] ?? [];
            $price = $p['price']; $variant = null;
            if ($variants) {
                foreach ($variants as $v) if ($v['id'] === toint($it['variant_id'] ?? 0)) $variant = $v;
                if (!$variant) throw new HttpException(422, 'choose_variant', ['detail' => $p['name_ku']]);
                $k = 'v' . $variant['id'];
                if ($variant['stock'] - ($taken[$k] ?? 0) < $qty) throw new HttpException(409, 'out_of_stock', ['detail' => "{$p['name_ku']} ({$variant['label']})"]);
                $taken[$k] = ($taken[$k] ?? 0) + $qty;
                $price = $variant['price'];
                self::run('UPDATE product_variants SET stock = stock - ? WHERE id = ?', [$qty, $variant['id']]);
            } else {
                $k = 'p' . $p['id'];
                if ($p['stock'] - ($taken[$k] ?? 0) < $qty) throw new HttpException(409, 'out_of_stock', ['detail' => $p['name_ku']]);
                $taken[$k] = ($taken[$k] ?? 0) + $qty;
            }
            self::run('UPDATE products SET stock = stock - ?, sold = sold + ? WHERE id = ?', [$qty, $qty, $p['id']]);
            $subtotal += $price * $qty;
            $lines[] = ['p' => $p, 'qty' => $qty, 'price' => $price, 'variant' => $variant];
        }
        return [$subtotal, $lines];
    }

    /**
     * A till line that is not in the catalog. The seller gives the selling price and either the cost or the profit
     * (cost = price − profit); top-up cards and SIM cards are usually entered by their profit alone.
     */
    private static function tillLine(array $it, int $maxQty): array
    {
        $kind = in_array($it['kind'] ?? '', ['custom', 'card', 'sim'], true) ? $it['kind'] : throw new HttpException(422, 'invalid_input', ['fields' => ['kind']]);
        $price = SimSale::money($it['price'] ?? null);
        $cost = array_key_exists('cost', $it) && $it['cost'] !== '' && $it['cost'] !== null ? SimSale::money($it['cost'])
            : $price - SimSale::money($it['profit'] ?? null);
        if ($cost < 0) throw new HttpException(422, 'profit_over_price');
        $sim = $kind === 'sim' ? SimSale::clean(is_array($it['sim'] ?? null) ? $it['sim'] : []) : null;
        $name = tostr($it['name'] ?? '', 120);
        if ($name === '' && $sim) $name = "SIM {$sim['carrier']} {$sim['sim_number']}";
        if ($name === '') throw new HttpException(422, 'invalid_input', ['fields' => ['name']]);
        return ['kind' => $kind, 'name' => $name, 'price' => $price, 'cost' => $cost, 'qty' => $sim ? 1 : max(1, min(toint($it['qty'] ?? 1, 1), $maxQty)), 'sim' => $sim];
    }

    /**
     * A sale rung up in the shop by a staff member (POS): paid in cash on the spot, so it is delivered at once.
     * Catalog prices and stock come from the database; a discount over pos_max_discount_pct needs the owner or a manager.
     * Lines that are not in the catalog (a quick item, a top-up card, a SIM card) carry the seller's own price and cost.
     */
    public static function placeInStore(array $staff, array $in): array
    {
        $items = array_slice(array_values(array_filter(is_array($in['items'] ?? null) ? $in['items'] : [], 'is_array')), 0, max(1, Setting::int('max_cart_items', 50)));
        if (!$items) throw new HttpException(422, 'cart_empty');
        $maxQty = max(1, Setting::int('max_item_qty', 99));
        $catalog = array_values(array_filter($items, fn($it) => ($it['kind'] ?? 'product') === 'product'));
        $extra = array_map(fn($it) => self::tillLine($it, $maxQty), array_values(array_filter($items, fn($it) => ($it['kind'] ?? 'product') !== 'product')));
        $name = tostr($in['customer_name'] ?? '', 80) ?: __('pos.walk_in');
        $phone = ($in['phone'] ?? '') !== '' ? norm_phone($in['phone']) : '';
        if ($phone !== '' && !is_valid_phone($phone)) throw new HttpException(422, 'invalid_input', ['fields' => ['phone']]);
        $discount = max(0, toint($in['discount'] ?? 0));
        // a till page opened before payment methods existed sends none: that is a cash sale
        $pay = (string)($in['payment'] ?? 'cash');
        if (!in_array($pay, self::POS_PAY, true)) $pay = 'cash';
        $order = self::tx(function () use ($staff, $in, $catalog, $extra, $maxQty, $name, $phone, $discount, $pay) {
            [$subtotal, $lines] = $catalog ? self::takeStock($catalog, $maxQty) : [0, []];
            foreach ($extra as $x) $subtotal += $x['price'] * $x['qty'];
            SimSale::assertFree(array_values(array_filter(array_column($extra, 'sim'))));
            $capPct = in_array($staff['role'], ['admin', 'manager'], true) ? 100 : max(0, min(100, Setting::int('pos_max_discount_pct', 10)));
            if ($discount > (int)floor($subtotal * $capPct / 100)) throw new HttpException(422, 'pos_discount_too_high', ['max' => (int)floor($subtotal * $capPct / 100)]);
            $total = $subtotal - $discount;
            $customer = $phone !== '' ? self::one('SELECT id FROM users WHERE phone = ?', [$phone]) : null;
            self::run("INSERT INTO orders(user_id, customer_name, phone, city, address, note, subtotal, delivery_fee, wallet_used, total, discount, source, status, payment_method, channel, sold_by, created_at, updated_at, delivered_at)
                VALUES(?,?,?,?,?,?,?,0,0,?,?,'store','delivered',?,'pos',?,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP())",
                [$customer['id'] ?? null, $name, $phone !== '' ? $phone : '—', Setting::get('store_city') ?: __('pos.shop'), __('pos.shop'), tostr($in['note'] ?? '', 500), $subtotal, $total, $discount, $pay, $staff['id']]);
            $oid = self::lastId();
            foreach ($lines as $l) {
                $cost = $l['variant'] && $l['variant']['cost_price'] !== null ? $l['variant']['cost_price'] : $l['p']['cost_price'];
                self::run('INSERT INTO order_items(order_id, product_id, variant_id, variant_label, name, image, price, qty, cost, imei) VALUES(?,?,?,?,?,?,?,?,?,?)',
                    [$oid, $l['p']['id'], $l['variant']['id'] ?? null, $l['variant']['label'] ?? null, $l['p']['name_ku'], $l['p']['image'], $l['price'], $l['qty'], $cost, $l['p']['imei'] ?? null]);
                StockMovement::record((int)$l['p']['id'], $l['variant']['id'] ?? null, -$l['qty'], 'pos', "#$oid", $staff['name']);
            }
            foreach ($extra as $x) {
                self::run('INSERT INTO order_items(order_id, product_id, name, price, qty, cost, kind) VALUES(?,NULL,?,?,?,?,?)', [$oid, $x['name'], $x['price'], $x['qty'], $x['cost'], $x['kind']]);
                if ($x['sim']) SimSale::add($oid, self::lastId(), $x['sim'], $x['price'], $x['cost'], (int)$staff['id']);
            }
            return self::find($oid);
        });
        $full = self::withItems($order);
        TelegramService::event('tg_new_order', 'tg.pos_sale', ['id' => $full['id'], 'total' => iqd($full['total']), 'seller' => $staff['name']]);
        return $full;
    }

    /** Places the order inside a transaction; all prices, discounts and stock come from the database. */
    public static function place(array $user, array $in): array
    {
        $items = array_slice(is_array($in['items'] ?? null) ? $in['items'] : [], 0, max(1, Setting::int('max_cart_items', 50)));
        $maxQty = max(1, Setting::int('max_item_qty', 99));
        $name = tostr($in['name'] ?? '', 80) ?: $user['name'];
        $phone = norm_phone(($in['phone'] ?? '') !== '' ? $in['phone'] : $user['phone']);
        $city = tostr($in['city'] ?? '', 60);
        $address = tostr($in['address'] ?? '', 300);
        if (!$items) throw new HttpException(422, 'cart_empty');
        if (!is_valid_phone($phone)) throw new HttpException(422, 'invalid_input', ['fields' => ['phone']]);
        if ($city === '' || $address === '') throw new HttpException(422, 'invalid_input', ['fields' => $city === '' ? ['city'] : ['address']]);
        if ($user['blocked']) throw new HttpException(403, 'account_blocked');
        self::delivery($city, 0); // unknown city → 422 before anything is locked
        // pending orders are limited per account AND per delivery phone (several accounts can't hoard one used phone)
        $maxPending = Setting::int('max_pending_orders', 2);
        if ($maxPending > 0 && (int)self::val("SELECT COUNT(*) FROM orders WHERE status = 'pending' AND (user_id = ? OR phone = ?)", [$user['id'], $phone]) >= $maxPending) throw new HttpException(429, 'too_many_pending');

        $order = self::tx(function () use ($user, $in, $items, $name, $phone, $city, $address, $maxQty) {
            [$subtotal, $lines] = self::takeStock($items, $maxQty);
            $bundleOff = Product::bundleDiscount($lines);
            $net = $subtotal - $bundleOff; // coupon, delivery and trade-in all work on the bundle price
            $discount = 0; $code = null;
            if (!empty($in['coupon'])) {
                $c = Coupon::evaluate($in['coupon'], (int)$user['id'], $net, ['phone' => $phone, 'lines' => $lines, 'lock' => true]);
                $discount = $c['discount']; $code = $c['coupon']['code'];
                self::run('UPDATE coupons SET uses = uses + 1 WHERE id = ?', [$c['coupon']['id']]);
            }
            $delivery = self::delivery($city, $net - $discount);
            $tradein = null; $credit = 0;
            if (!empty($in['tradein']['model_id'])) {
                if (!Setting::on('tradein_enabled')) throw new HttpException(400, 'tradein_disabled');
                $tradein = TradeIn::quote($in['tradein']['model_id'], $in['tradein']['answers'] ?? []);
                if (!empty($tradein['error'])) throw new HttpException(422, $tradein['error']);
                $credit = min($tradein['estimate'], $net - $discount);
            }
            $wallet = (int)self::val('SELECT wallet FROM users WHERE id = ? FOR UPDATE', [$user['id']]);
            $walletUsed = !empty($in['use_wallet']) ? min($wallet, $net - $discount - $credit + $delivery) : 0;
            $total = $net - $discount - $credit + $delivery - $walletUsed;
            $source = in_array($in['source'] ?? '', self::SOURCES, true) ? $in['source'] : null;
            $utm = preg_replace('/[^\w\-.:\/ ]/', '', tostr($in['utm'] ?? '', 100)) ?: null;
            self::run('INSERT INTO orders(user_id, customer_name, phone, city, address, note, subtotal, delivery_fee, wallet_used, total, discount, coupon_code, source, utm, bundle_discount, created_at, updated_at)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())',
                [$user['id'], $name, $phone, $city, $address, tostr($in['note'] ?? '', 500), $subtotal, $delivery, $walletUsed, $total, $discount, $code, $source, $utm, $bundleOff]);
            $oid = self::lastId();
            foreach ($lines as $l) {
                $cost = $l['variant'] && $l['variant']['cost_price'] !== null ? $l['variant']['cost_price'] : $l['p']['cost_price'];
                self::run('INSERT INTO order_items(order_id, product_id, variant_id, variant_label, name, image, price, qty, cost) VALUES(?,?,?,?,?,?,?,?,?)',
                    [$oid, $l['p']['id'], $l['variant']['id'] ?? null, $l['variant']['label'] ?? null, $l['p']['name_ku'], $l['p']['image'], $l['price'], $l['qty'], $cost]);
                StockMovement::record((int)$l['p']['id'], $l['variant']['id'] ?? null, -$l['qty'], 'order', "#$oid", $name);
            }
            self::run('DELETE FROM carts WHERE user_id = ?', [$user['id']]);
            if ($tradein) {
                self::run('INSERT INTO tradeins(user_id, order_id, model_id, label, answers, estimate, created_at, updated_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())',
                    [$user['id'], $oid, $tradein['model']['id'], $tradein['label'], json_enc(obj($tradein['answers'])), $tradein['estimate']]);
                self::run('UPDATE orders SET tradein_id = ?, tradein_credit = ? WHERE id = ?', [self::lastId(), $credit, $oid]);
            }
            if ($walletUsed) Wallet::change((int)$user['id'], -$walletUsed, 'spend', $oid);
            return self::find($oid);
        });
        $full = self::withItems($order);
        TelegramService::newOrder($full); // after commit: no network call while rows were locked
        return $full;
    }

    /** $restock false: the goods came back damaged (or never came back), so the sale is undone but nothing goes back on the shelf. */
    public static function cancelEffects(array $o, ?string $userName = null, bool $restock = true): void
    {
        foreach (self::all('SELECT * FROM order_items WHERE order_id = ?', [$o['id']]) as $it) {
            if (!$restock) { if ($it['product_id']) self::run('UPDATE products SET sold = GREATEST(sold - ?, 0) WHERE id = ?', [$it['qty'], $it['product_id']]); continue; }
            if ($it['product_id']) self::run('UPDATE products SET stock = stock + ?, sold = GREATEST(sold - ?, 0) WHERE id = ?', [$it['qty'], $it['qty'], $it['product_id']]);
            if ($it['variant_id']) self::run('UPDATE product_variants SET stock = stock + ? WHERE id = ?', [$it['qty'], $it['variant_id']]);
            if ($it['product_id']) StockMovement::record((int)$it['product_id'], $it['variant_id'], (int)$it['qty'], 'cancel', "#{$o['id']}", $userName);
        }
        if ($o['cashback'] && $o['user_id']) { Wallet::change((int)$o['user_id'], -(int)$o['cashback'], 'cashback_reversal', (int)$o['id']); self::run('UPDATE orders SET cashback = 0 WHERE id = ?', [$o['id']]); }
        if ($o['wallet_used'] && $o['user_id']) Wallet::change((int)$o['user_id'], (int)$o['wallet_used'], 'refund', (int)$o['id']);
        Referral::onCancelled($o);
        if ($o['coupon_code']) self::run('UPDATE coupons SET uses = GREATEST(uses - 1, 0) WHERE code = ?', [$o['coupon_code']]);
        if ($o['tradein_id']) self::run("UPDATE tradeins SET status = 'cancelled', updated_at = UTC_TIMESTAMP() WHERE id = ?", [$o['tradein_id']]);
        if (($o['channel'] ?? '') === 'pos') self::run("UPDATE sim_sales SET status = 'cancelled' WHERE order_id = ?", [$o['id']]); // the SIM can be sold again
    }

    public static function cancelByCustomer(array $o, array $user): array
    {
        if ($o['status'] !== 'pending') throw new HttpException(409, 'cannot_cancel');
        self::tx(function () use ($o, $user) {
            $o = self::one('SELECT * FROM orders WHERE id = ? FOR UPDATE', [$o['id']]);
            if ($o['status'] !== 'pending') throw new HttpException(409, 'cannot_cancel');
            self::cancelEffects($o, $user['name']); self::run("UPDATE orders SET status = 'cancelled', updated_at = UTC_TIMESTAMP() WHERE id = ?", [$o['id']]);
        });
        TelegramService::event('tg_order_cancelled', 'tg.order_cancelled', ['id' => $o['id'], 'name' => $o['customer_name'], 'phone' => $o['phone']]);
        return self::withItems(self::find((int)$o['id']));
    }

    /** Admin status change: cashback on the amount actually paid for products, referral reward on the first delivery. */
    public static function setStatus(array $o, string $status, ?string $note, string $byName, bool $restock = true): void
    {
        if (!in_array($status, self::STATUSES, true)) throw new HttpException(422, 'invalid_status');
        if ($o['status'] === 'cancelled' && $status !== 'cancelled') throw new HttpException(409, 'order_cancelled');
        self::tx(function () use ($o, $status, $note, $byName, $restock) {
            $o = self::one('SELECT * FROM orders WHERE id = ? FOR UPDATE', [$o['id']]); // fresh row: two admins can't pay cashback twice
            if ($o['status'] === 'cancelled' && $status !== 'cancelled') throw new HttpException(409, 'order_cancelled');
            if ($status === 'cancelled' && $o['status'] !== 'cancelled') self::cancelEffects($o, $byName, $restock);
            // delivered_at is written once, the first time the order is delivered (revenue and reports use it, never updated_at)
            self::run('UPDATE orders SET status = ?, admin_note = COALESCE(?, admin_note), updated_at = UTC_TIMESTAMP(),
                delivered_at = CASE WHEN ? = \'delivered\' AND delivered_at IS NULL THEN UTC_TIMESTAMP() ELSE delivered_at END WHERE id = ?', [$status, $note, $status, $o['id']]);
            if ($status === 'delivered' && $o['status'] !== 'delivered' && $o['user_id']) {
                // cashback only on cash actually paid for products: never on wallet money or trade-in credit (no endless loop)
                $pct = min(max(num(Setting::get('cashback_percent')), 0), 50);
                if (!$o['cashback'] && $pct > 0) {
                    $cb = (int)floor(Referral::netCash($o) * $pct / 100);
                    if ($cb > 0) { Wallet::change((int)$o['user_id'], $cb, 'cashback', (int)$o['id']); self::run('UPDATE orders SET cashback = ? WHERE id = ?', [$cb, $o['id']]); }
                }
                Referral::onDelivered($o);
            }
        });
    }

    /** IMEI / serial of a sold phone (lets /warranty find the sale later). */
    public static function setImei(int $orderId, int $itemId, string $imei): void
    {
        $imei = preg_replace('/[^\dA-Za-z]/', '', $imei);
        if ($imei !== '' && (strlen($imei) < 8 || strlen($imei) > 20)) throw new HttpException(422, 'invalid_input', ['fields' => ['imei']]);
        // the same device can't be "sold" on two live orders (a cancelled order frees its IMEI)
        if ($imei !== '' && self::one("SELECT 1 FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.imei = ? AND oi.id != ? AND o.status != 'cancelled'", [$imei, $itemId]))
            throw new HttpException(409, 'imei_in_use');
        if (!self::run('UPDATE order_items SET imei = ? WHERE id = ? AND order_id = ?', [$imei ?: null, $itemId, $orderId]) && !self::one('SELECT 1 FROM order_items WHERE id = ? AND order_id = ?', [$itemId, $orderId])) throw new HttpException(404, 'not_found');
    }

    public static function stats(int $uid): array
    {
        $by = array_fill_keys(self::STATUSES, 0);
        foreach (self::all('SELECT status, COUNT(*) n FROM orders WHERE user_id = ? GROUP BY status', [$uid]) as $r) $by[$r['status']] = (int)$r['n'];
        return ['by_status' => $by,
            'total_spent' => (int)self::val("SELECT COALESCE(SUM(total + wallet_used), 0) FROM orders WHERE user_id = ? AND status = 'delivered'", [$uid]),
            'orders' => (int)self::val('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$uid]),
            'invited' => (int)self::val('SELECT COUNT(*) FROM referrals WHERE inviter_id = ?', [$uid])];
    }
}
