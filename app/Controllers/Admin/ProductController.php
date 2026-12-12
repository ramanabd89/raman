<?php
namespace App\Controllers\Admin;

use App\Core\Controller;
use App\Core\HttpException;
use App\Core\Model;
use App\Models\AuditLog;
use App\Models\Product;
use App\Models\Setting;
use App\Models\StockMovement;
use App\Models\Variant;

final class ProductController extends Controller
{
    /** Shop sellers add products and edit their own; buying prices (cost, profit) stay with the owner. */
    private function isSeller(): bool { return $this->user()['role'] === 'seller'; }
    private function forViewer(array $p): array
    {
        $p['mine'] = (int)($p['created_by'] ?? 0) === $this->uid();
        if (!$this->isSeller()) return $p;
        unset($p['cost_price'], $p['low_margin']);
        if (!empty($p['variants'])) foreach ($p['variants'] as &$v) unset($v['cost_price'], $v['cost']);
        return $p;
    }

    public function list(): array
    {
        [$page, $limit, $offset] = \App\Core\Paginator::from($this->req->query, 50, 200);
        $q = array_merge($this->req->query, ['sort' => $this->qs('sort', 'newest'), 'limit' => $limit, 'offset' => $offset]);
        $items = array_map([$this, 'forViewer'], Product::decorateAdmin(Product::attachVariants(Product::list($q, true))));
        return \App\Core\Paginator::result($items, Product::count($q, true), $page, $limit);
    }

    public function create(): array
    {
        $v = Product::values($this->req->body);
        if ($this->isSeller()) { $v['cost_price'] = null; foreach ($v['variants'] as &$x) $x['cost_price'] = null; unset($x); }
        $id = Model::tx(function () use ($v) {
            Model::run('INSERT INTO products(' . implode(',', Product::FIELDS) . ', created_at) VALUES(' . Model::marks(Product::FIELDS) . ', UTC_TIMESTAMP())', array_map(fn($f) => $v[$f], Product::FIELDS));
            $pid = Model::lastId();
            Model::run('UPDATE products SET created_by = ? WHERE id = ?', [$this->uid(), $pid]);
            Product::saveVariants($pid, $v['variants']); Product::saveTags($pid, $v['tag_ids']); Product::saveCompat($pid, $v['compatible_models']); Product::index($pid);
            $stock = (int)Model::val('SELECT stock FROM products WHERE id = ?', [$pid]);
            if ($stock) StockMovement::record($pid, null, $stock, 'initial', null, $this->user()['name']);
            return $pid;
        });
        AuditLog::add($this->req, 'product_create', ['id' => $id, 'name' => $v['name_ku'], 'price' => $v['price']]);
        return $this->forViewer(Product::adminOne($id));
    }

    public function update(): array
    {
        $id = $this->id();
        $before = Model::one('SELECT price, stock, image, images, cost_price, created_by FROM products WHERE id = ?', [$id]);
        if (!$before) throw new HttpException(404, 'not_found');
        if ($this->isSeller() && (int)$before['created_by'] !== $this->uid()) throw new HttpException(403, 'not_your_product');
        $v = Product::values($this->req->body);
        if ($this->isSeller()) {
            // the seller never sees buying prices, so the stored ones are kept as they are
            $v['cost_price'] = $before['cost_price'];
            $costs = []; foreach (Product::variants($id) as $x) $costs[$x['id']] = $x['cost_price'];
            foreach ($v['variants'] as &$x) $x['cost_price'] = $x['id'] ? ($costs[$x['id']] ?? null) : null; unset($x);
        }
        $bv = []; foreach (Product::variants($id) as $x) $bv[$x['id']] = $x['stock'];
        Model::tx(function () use ($v, $id, $before, $bv) {
            Model::run('UPDATE products SET ' . implode(', ', array_map(fn($f) => "$f = ?", Product::FIELDS)) . ' WHERE id = ?', array_merge(array_map(fn($f) => $v[$f], Product::FIELDS), [$id]));
            Product::saveVariants($id, $v['variants']); Product::saveTags($id, $v['tag_ids']); Product::saveCompat($id, $v['compatible_models']); Product::index($id);
            $after = Product::variants($id);
            if ($after) foreach ($after as $x) StockMovement::record($id, $x['id'], $x['stock'] - ($bv[$x['id']] ?? 0), 'admin_edit', null, $this->user()['name']);
            else StockMovement::record($id, null, $v['stock'] - $before['stock'], 'admin_edit', null, $this->user()['name']);
        });
        // photos removed in this edit are deleted from disk when nothing else uses them
        foreach (array_diff(array_merge([$before['image']], parse_json($before['images'], [])), array_merge([$v['image']], parse_json($v['images'], []))) as $old) \App\Services\MediaCleanupService::deleteIfUnused($old);
        AuditLog::add($this->req, 'product_update', ['id' => $id, 'name' => $v['name_ku'], 'price' => [$before['price'], $v['price']], 'stock' => [$before['stock'], $v['stock']]]);
        return $this->forViewer(Product::adminOne($id));
    }

    public function delete(): array
    {
        $p = Model::one('SELECT name_ku, image, images FROM products WHERE id = ?', [$this->id()]);
        Model::run('DELETE FROM products WHERE id = ?', [$this->id()]);
        if ($p) foreach (array_merge([$p['image']], parse_json($p['images'], [])) as $old) \App\Services\MediaCleanupService::deleteIfUnused($old);
        AuditLog::add($this->req, 'product_delete', ['id' => $this->id(), 'name' => $p['name_ku'] ?? null]);
        return ['ok' => true];
    }

    /** % or fixed IQD change by category/brand, preview first. Dollar-linked products only take % changes. */
    public function bulkPrice(): array
    {
        $b = $this->req->body;
        $mode = ($b['mode'] ?? '') === 'amount' ? 'amount' : 'percent';
        $value = num($b['value'] ?? 0);
        if (!$value || ($mode === 'percent' && ($value <= -90 || $value > 300))) throw new HttpException(422, 'invalid_input', ['fields' => ['value']]);
        $step = max(1, toint($b['round'] ?? null, Setting::int('usd_round', 250)));
        $where = []; $p = [];
        if (!empty($b['category_id'])) { $c = toint($b['category_id']); $where[] = '(category_id = ? OR category_id IN (SELECT id FROM categories WHERE parent_id = ?))'; array_push($p, $c, $c); }
        if (!empty($b['brand'])) { $where[] = 'LOWER(brand) = LOWER(?)'; $p[] = tostr($b['brand'], 80); }
        $products = Model::all('SELECT * FROM products ' . ($where ? 'WHERE ' . implode(' AND ', $where) : ''), $p);
        $round = fn($n) => (int)max($step, round($n / $step) * $step);
        $change = fn($x) => $round($mode === 'percent' ? $x * (1 + $value / 100) : $x + $value);
        // the "old price" moves with the price (same ratio) and is dropped if it would no longer be a discount
        $oldFor = function ($old, $from, $to) use ($round) {
            if ($old === null || $old <= 0 || $from <= 0) return null;
            $n = $round($old * $to / $from);
            return $n > $to ? $n : null;
        };
        $ids = array_column($products, 'id');
        $vsBy = []; if ($ids) foreach (Model::all('SELECT * FROM product_variants WHERE product_id IN (' . Model::marks($ids) . ') ORDER BY sort, id', $ids) as $v) $vsBy[$v['product_id']][] = $v;
        $changes = [];
        foreach ($products as $pr) {
            if ($pr['usd_priced']) { if ($mode !== 'percent') continue; $changes[] = ['id' => $pr['id'], 'name' => $pr['name_ku'], 'usd' => true, 'from' => $pr['price_usd'], 'to' => round($pr['price_usd'] * (1 + $value / 100) * 100) / 100]; continue; }
            $vs = $vsBy[$pr['id']] ?? [];
            if ($vs) foreach ($vs as $v) { $to = $change($v['price']); $changes[] = ['id' => $pr['id'], 'variant_id' => $v['id'], 'name' => "{$pr['name_ku']} ({$v['label']})", 'from' => $v['price'], 'to' => $to, 'old_to' => $oldFor($v['old_price'], $v['price'], $to)]; }
            else { $to = $change($pr['price']); $changes[] = ['id' => $pr['id'], 'name' => $pr['name_ku'], 'from' => $pr['price'], 'to' => $to, 'old_to' => $oldFor($pr['old_price'], $pr['price'], $to)]; }
        }
        if (!empty($b['preview'])) return ['count' => count($changes), 'changes' => array_slice($changes, 0, 200), 'skipped_usd' => $mode === 'amount' ? count(array_filter($products, fn($x) => $x['usd_priced'])) : 0];
        Model::tx(function () use ($changes, $value) {
            foreach ($changes as $c) {
                $k = 1 + $value / 100;
                if (!empty($c['usd'])) {
                    Model::run('UPDATE products SET price_usd = ?, old_price_usd = CASE WHEN old_price_usd * ? > ? THEN ROUND(old_price_usd * ?, 2) ELSE NULL END WHERE id = ?', [$c['to'], $k, $c['to'], $k, $c['id']]);
                    Model::run('UPDATE product_variants SET old_price_usd = CASE WHEN old_price_usd > price_usd THEN ROUND(old_price_usd * ?, 2) ELSE NULL END, price_usd = ROUND(price_usd * ?, 2) WHERE product_id = ? AND price_usd IS NOT NULL', [$k, $k, $c['id']]);
                }
                elseif (!empty($c['variant_id'])) Model::run('UPDATE product_variants SET price = ?, old_price = ? WHERE id = ?', [$c['to'], $c['old_to'], $c['variant_id']]);
                else Model::run('UPDATE products SET price = ?, old_price = ? WHERE id = ?', [$c['to'], $c['old_to'], $c['id']]);
            }
            foreach (array_unique(array_column(array_filter($changes, fn($c) => !empty($c['variant_id'])), 'id')) as $id) Product::syncFromVariants((int)$id);
            if (array_filter($changes, fn($c) => !empty($c['usd']))) Product::repriceUsd();
        });
        AuditLog::add($this->req, 'bulk_price', ['mode' => $mode, 'value' => $value, 'count' => count($changes), 'category' => ($b['category_id'] ?? null) ?: null, 'brand' => ($b['brand'] ?? null) ?: null]);
        return ['ok' => true, 'count' => count($changes)];
    }

    public function presets(): array
    {
        $out = [];
        foreach (array_slice(is_array($this->in('presets')) ? $this->in('presets') : [], 0, 10) as $g) {
            $name = tostr($g['name'] ?? '', 40);
            $vals = array_slice(array_values(array_filter(array_map(fn($v) => tostr($v, 40), is_array($g['values'] ?? null) ? $g['values'] : []))), 0, 30);
            if ($name !== '' && $vals) $out[] = ['name' => $name, 'values' => $vals];
        }
        Setting::set('variant_presets', json_enc($out));
        AuditLog::add($this->req, 'variant_presets', ['groups' => array_column($out, 'name')]);
        return $out;
    }

    public function stock(): array { [$page, $limit] = \App\Core\Paginator::from($this->req->query, 100, 300); return StockMovement::list(toint($this->qs('product_id', 0)), $page, $limit); }
    public function adjust(): array
    {
        $b = $this->req->body;
        $stock = Variant::adjustStock(toint($b['product_id'] ?? 0), !empty($b['variant_id']) ? toint($b['variant_id']) : null, toint($b['delta'] ?? 0), (string)($b['reason'] ?? 'correction'), tostr($b['note'] ?? '', 200) ?: null, $this->user()['name']);
        AuditLog::add($this->req, 'stock_adjust', ['product' => toint($b['product_id'] ?? 0), 'variant' => $b['variant_id'] ?? null, 'delta' => toint($b['delta'] ?? 0), 'reason' => $b['reason'] ?? 'correction']);
        return ['ok' => true, 'stock' => $stock];
    }
}
