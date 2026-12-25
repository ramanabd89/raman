<?php
namespace App\Controllers\Admin;

use App\Core\Controller;
use App\Core\Model;
use App\Core\Paginator;
use App\Models\AuditLog;
use App\Models\Order;
use App\Models\Product;
use App\Models\Setting;
use App\Models\SimSale;
use App\Services\ImageUploadService;

/**
 * Selling in the shop (POS): find products, ring up a sale (catalog products, quick items, top-up cards, SIM cards),
 * list sales and the SIM card register. Sellers see only their own sales; the owner and managers see everyone's,
 * can filter by seller and see the profit.
 */
final class PosController extends Controller
{
    private function canSeeAll(): bool { return in_array($this->user()['role'], ['admin', 'manager'], true); }

    /** Products to sell: in stock, with their options and prices. No cost prices here. */
    public function products(): array
    {
        $q = tostr($this->qs('q', ''), 80);
        $list = Product::attachVariants(Product::list(['q' => $q, 'in_stock' => '1', 'limit' => 30, 'sort' => $q !== '' ? 'foryou' : 'popular']));
        return array_map(fn($p) => ['id' => $p['id'], 'name_ku' => $p['name_ku'], 'name_ar' => $p['name_ar'], 'name_en' => $p['name_en'], 'brand' => $p['brand'],
            'model_code' => $p['model_code'] ?? null, 'price' => $p['price'], 'stock' => $p['stock'], 'image' => $p['thumb'] ?? ImageUploadService::thumb($p['image']),
            'is_used' => $p['is_used'] ?? false, 'variants' => array_map(fn($v) => ['id' => $v['id'], 'label' => $v['label'], 'price' => $v['price'], 'stock' => $v['stock']], $p['variants'] ?? [])], $list);
    }

    public function sale(): array
    {
        $o = Order::placeInStore($this->user(), $this->req->body);
        AuditLog::add($this->req, 'pos_sale', ['order' => $o['id'], 'total' => $o['total'], 'discount' => $o['discount']]);
        foreach ($o['items'] as &$it) unset($it['cost']); unset($it);
        return $o;
    }

    /** Shop sales, newest first, with totals for the chosen days (Baghdad dates). */
    public function sales(): array
    {
        $from = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$this->qs('from', '')) ? (string)$this->qs('from') : baghdad_today();
        $to = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$this->qs('to', '')) ? (string)$this->qs('to') : $from;
        if ($from > $to) [$from, $to] = [$to, $from];
        [$a, $b] = baghdad_range($from, $to);
        $w = "channel = 'pos' AND created_at >= ? AND created_at < ?"; $p = [$a, $b];
        $seller = $this->canSeeAll() ? toint($this->qs('seller', 0)) : $this->uid();
        if ($seller > 0) { $w .= ' AND sold_by = ?'; $p[] = $seller; }
        [$page, $limit, $offset] = Paginator::from($this->req->query, 50, 200);
        $sum = Model::ints(Model::one("SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total END), 0) total, COALESCE(SUM(CASE WHEN status != 'cancelled' THEN discount END), 0) discount FROM orders WHERE $w", $p), ['n', 'total', 'discount']);
        if ($this->canSeeAll()) {
            $c = Model::ints(Model::one("SELECT COALESCE(SUM(oi.cost * oi.qty), 0) cost, COALESCE(SUM(CASE WHEN oi.cost IS NULL THEN 1 END), 0) missing FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status != 'cancelled' AND "
                . str_replace(['channel', 'created_at', 'sold_by'], ['o.channel', 'o.created_at', 'o.sold_by'], $w), $p), ['cost', 'missing']);
            $sum['profit'] = $sum['total'] - $c['cost']; $sum['missing_cost'] = $c['missing'];
        }
        // what each payment method brought in: the cash in the drawer must match the "cash" line
        $sum['by_pay'] = array_map(fn($r) => ['method' => $r['method'], 'n' => (int)$r['n'], 'total' => (int)$r['total']],
            Model::all("SELECT payment_method method, COUNT(*) n, COALESCE(SUM(total), 0) total FROM orders WHERE status != 'cancelled' AND $w GROUP BY payment_method ORDER BY total DESC", $p));
        $rows = Model::all("SELECT o.*, u.name seller_name FROM orders o LEFT JOIN users u ON u.id = o.sold_by WHERE " . str_replace(['channel', 'created_at', 'sold_by'], ['o.channel', 'o.created_at', 'o.sold_by'], $w) . " ORDER BY o.id DESC LIMIT $limit OFFSET $offset", $p);
        $all = $this->canSeeAll();
        $items = array_map(function ($o) use ($all) { $o = Order::withItems($o, true); foreach ($o['items'] as &$it) if (!$all && $it['kind'] === 'product') unset($it['cost']); return $o; }, $rows);
        $sellers = $this->canSeeAll() ? Model::all("SELECT id, name FROM users WHERE role IN ('admin','manager','orders','seller') ORDER BY name") : [];
        return Paginator::result($items, (int)$sum['n'], $page, $limit) + ['from' => $from, 'to' => $to, 'sum' => $sum, 'sellers' => $sellers, 'all' => $this->canSeeAll()];
    }

    /** What the till offers besides the catalog: carriers, card values, and quick items sold before (one tap to sell again). */
    public function config(): array
    {
        $recent = [];
        foreach (Model::all("SELECT oi.name, oi.price, oi.cost FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.channel = 'pos' AND oi.kind = 'custom' AND o.status != 'cancelled' ORDER BY oi.id DESC LIMIT 300") as $r) {
            if (count($recent) >= 40 || isset($recent[$r['name']])) continue;
            $recent[$r['name']] = ['name' => $r['name'], 'price' => (int)$r['price'], 'cost' => $r['cost'] === null ? null : (int)$r['cost']];
        }
        return ['carriers' => SimSale::carriers(), 'card_values' => SimSale::cardValues(), 'recent' => array_values($recent), 'can_edit' => $this->canSeeAll()];
    }

    /** The owner or a manager edits the carrier list and the card values. */
    public function saveConfig(): array
    {
        if (!$this->canSeeAll()) $this->fail(403, 'forbidden');
        $carriers = array_values(array_unique(array_filter(array_map(fn($x) => tostr(str_replace([',', "\n", "\r"], ' ', (string)(is_scalar($x) ? $x : '')), 40), (array)$this->in('carriers', [])), fn($x) => $x !== '')));
        $values = array_values(array_unique(array_filter(array_map(fn($x) => toint(preg_replace('/\D/', '', strtr(is_scalar($x) ? (string)$x : '', ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9']))), (array)$this->in('card_values', [])), fn($x) => $x > 0 && $x <= 1000000000)));
        if (!$carriers) $this->fail(422, 'invalid_input', ['fields' => ['carriers']]);
        Setting::set('sim_carriers', implode("\n", array_slice($carriers, 0, 30)));
        Setting::set('card_values', implode(',', array_slice($values, 0, 20)));
        AuditLog::add($this->req, 'pos_config', ['carriers' => count($carriers), 'card_values' => $values]);
        return $this->config();
    }

    /** The SIM card register (search by number, serial, buyer phone/name or ID number across all dates). */
    public function sims(): array
    {
        $from = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$this->qs('from', '')) ? (string)$this->qs('from') : baghdad_today();
        $to = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$this->qs('to', '')) ? (string)$this->qs('to') : $from;
        if ($from > $to) [$from, $to] = [$to, $from];
        $seller = $this->canSeeAll() ? toint($this->qs('seller', 0)) : $this->uid();
        [$page, $limit, $offset] = Paginator::from($this->req->query, 50, 500);
        [$rows, $sum, $byCarrier] = SimSale::search(['q' => $this->qs('q', ''), 'from' => $from, 'to' => $to, 'carrier' => tostr($this->qs('carrier', ''), 40),
            'seller' => $seller, 'registered' => (string)$this->qs('registered', ''), 'region' => (string)$this->qs('region', '')], $limit, $offset);
        $sellers = $this->canSeeAll() ? Model::all("SELECT id, name FROM users WHERE role IN ('admin','manager','orders','seller') ORDER BY name") : [];
        return Paginator::result($rows, (int)$sum['n'], $page, $limit) + ['from' => $from, 'to' => $to, 'sum' => $sum, 'by_carrier' => $byCarrier,
            'carriers' => SimSale::carriers(), 'sellers' => $sellers, 'all' => $this->canSeeAll()];
    }

    /** Complete a SIM's details after the sale (ID registration done, buyer's name or ID, a note). */
    public function simUpdate(): array
    {
        $row = SimSale::update($this->id(), $this->req->body, $this->canSeeAll() ? null : $this->uid());
        AuditLog::add($this->req, 'sim_update', ['sim' => $row['id'], 'fields' => array_keys($this->req->body)]);
        return $row;
    }
}
