<?php
namespace App\Controllers\Admin;

use App\Core\Controller;
use App\Core\Model;
use App\Core\Paginator;
use App\Models\AuditLog;
use App\Models\Order;
use App\Models\Product;
use App\Services\ImageUploadService;

/**
 * Selling in the shop (POS): find products, ring up a sale, list sales.
 * Sellers see only their own sales; the owner and managers see everyone's and can filter by seller.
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
        $rows = Model::all("SELECT o.*, u.name seller_name FROM orders o LEFT JOIN users u ON u.id = o.sold_by WHERE " . str_replace(['channel', 'created_at', 'sold_by'], ['o.channel', 'o.created_at', 'o.sold_by'], $w) . " ORDER BY o.id DESC LIMIT $limit OFFSET $offset", $p);
        $items = array_map(function ($o) { $o = Order::withItems($o); foreach ($o['items'] as &$it) unset($it['cost']); return $o; }, $rows);
        $sellers = $this->canSeeAll() ? Model::all("SELECT id, name FROM users WHERE role IN ('admin','manager','orders','seller') ORDER BY name") : [];
        return Paginator::result($items, (int)$sum['n'], $page, $limit) + ['from' => $from, 'to' => $to, 'sum' => $sum, 'sellers' => $sellers, 'all' => $this->canSeeAll()];
    }
}
