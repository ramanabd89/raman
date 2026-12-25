<?php
namespace App\Controllers\Admin;

use App\Core\Controller;
use App\Core\HttpException;
use App\Core\Model;
use App\Models\AuditLog;
use App\Models\Cart;
use App\Models\Order;

final class OrderController extends Controller
{
    public function list(): array
    {
        $st = in_array($this->qs('status', ''), Order::STATUSES, true) ? $this->qs('status') : null;
        $q = tostr($this->qs('q', ''), 50);
        $where = []; $p = [];
        if ($st) { $where[] = 'status = ?'; $p[] = $st; }
        if ($this->qs('day', '') === 'today') { [$from, $to] = baghdad_range(baghdad_today()); $where[] = 'created_at >= ? AND created_at < ?'; array_push($p, $from, $to); }
        if ($q !== '') {
            if (ctype_digit($q) && strlen($q) < 7) { $where[] = 'id = ?'; $p[] = (int)$q; }
            else { $where[] = '(customer_name LIKE ? OR phone LIKE ?)'; array_push($p, "%$q%", '%' . (norm_phone($q) ?: $q) . '%'); }
        }
        if (toint($this->qs('id', 0)) > 0) { $where[] = 'id = ?'; $p[] = toint($this->qs('id')); }
        [$page, $limit, $offset] = \App\Core\Paginator::from($this->req->query, 50, 200);
        $w = $where ? 'WHERE ' . implode(' AND ', $where) : '';
        $total = (int)Model::val("SELECT COUNT(*) FROM orders $w", $p);
        $rows = Model::all("SELECT * FROM orders $w ORDER BY id DESC LIMIT $limit OFFSET $offset", $p);
        return \App\Core\Paginator::result(Order::decorateAdmin($rows), $total, $page, $limit); // items etc. batch-loaded
    }

    public function update(): array
    {
        $o = Order::find($this->id());
        if (!$o) throw new HttpException(404, 'not_found');
        $status = (string)$this->in('status', '');
        $note = array_key_exists('admin_note', $this->req->body) && $this->in('admin_note') !== null ? tostr($this->in('admin_note'), 500) : null;
        // a delivered order that comes back: the staff says whether the goods are fit to sell again
        $ret = tostr($this->in('return_note', ''), 250); // why a delivered order came back: added under the existing note
        if ($ret !== '' && $status === 'cancelled') $note = trim(($note ?? (string)$o['admin_note']) . "\n" . $ret);
        $restock = !in_array($this->in('restock', true), [false, 0, '0', 'false'], true);
        Order::setStatus($o, $status, $note, $this->user()['name'], $restock);
        AuditLog::add($this->req, 'order_status', ['order' => $o['id'], 'from' => $o['status'], 'to' => $status] + ($status === 'cancelled' && !$restock ? ['restock' => false] : []));
        return Order::withItems(Order::find((int)$o['id']), true);
    }

    public function imei(): array
    {
        Order::setImei($this->id(), $this->id('item'), tostr($this->in('imei', ''), 30));
        AuditLog::add($this->req, 'order_imei', ['order' => $this->id(), 'item' => $this->id('item')]);
        return Order::withItems(Order::find($this->id()), true);
    }

    public function carts(): array { [$page, $limit] = \App\Core\Paginator::from($this->req->query, 50, 200); return Cart::abandoned($page, $limit); }
    public function reminded(): array { Model::run('UPDATE carts SET reminded_at = UTC_TIMESTAMP() WHERE user_id = ?', [$this->id('userId')]); return ['ok' => true]; }
}
