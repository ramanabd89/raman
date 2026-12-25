<?php
namespace App\Controllers\Admin;

use App\Core\Controller;
use App\Core\Model;
use App\Models\AuditLog;
use App\Models\Order;
use App\Models\Setting;
use App\Services\ImageUploadService;
use App\Services\TelegramService;

final class DashboardController extends Controller
{
    /**
     * Dashboard. "Today" is the Baghdad calendar day (UTC range, indexed). Money figures, traffic sources and security
     * warnings are only for the owner and managers.
     */
    public function stats(): array
    {
        $v = fn($sql, $p = []) => (int)Model::val($sql, $p);
        $u = $this->user();
        $today = baghdad_today();
        [$from, $to] = baghdad_range($today);
        $finance = in_array($u['role'], ['admin', 'manager'], true);
        $out = [
            'orders' => $v("SELECT COUNT(*) FROM orders WHERE status != 'cancelled'"), // cancelled orders are not real orders
            'cancelled' => $v("SELECT COUNT(*) FROM orders WHERE status = 'cancelled'"),
            'pending' => $v("SELECT COUNT(*) FROM orders WHERE status = 'pending'"),
            'today' => $v('SELECT COUNT(*) FROM orders WHERE created_at >= ? AND created_at < ?', [$from, $to]),
            'customers' => $v("SELECT COUNT(*) FROM users WHERE role = 'customer'"),
            'products' => $v('SELECT COUNT(*) FROM products'),
            // a product with options (a cover per phone model) is low when one of its options is low, not when the sum is
            'low_stock' => Model::all('SELECT * FROM (
                    SELECT p.id, p.name_ku, NULL AS label, p.stock FROM products p
                     WHERE p.active = 1 AND p.stock <= ? AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id)
                    UNION ALL
                    SELECT p.id, p.name_ku, v.label, v.stock FROM product_variants v JOIN products p ON p.id = v.product_id
                     WHERE p.active = 1 AND v.stock <= ?
                ) x ORDER BY stock, name_ku LIMIT 15', [Setting::int('low_stock_threshold', 3), Setting::int('low_stock_threshold', 3)]),
            // best sellers of the last 30 days (sold units on orders that were not cancelled), not since the shop opened
            'top' => Model::all("SELECT oi.product_id id, COALESCE(MAX(p.name_ku), MAX(oi.name)) name_ku, SUM(oi.qty) sold FROM order_items oi JOIN orders o ON o.id = oi.order_id
                LEFT JOIN products p ON p.id = oi.product_id WHERE o.status != 'cancelled' AND o.created_at >= UTC_TIMESTAMP() - INTERVAL 30 DAY AND oi.product_id IS NOT NULL AND oi.kind = 'product'
                GROUP BY oi.product_id ORDER BY sold DESC LIMIT 5"),
            'recent' => Order::decorateAdmin(Model::all('SELECT * FROM orders ORDER BY id DESC LIMIT 8')),
            'open_repairs' => $v("SELECT COUNT(*) FROM repairs WHERE status NOT IN ('delivered', 'cancelled')"),
            // appointment is stored as Baghdad 'Y-m-d H:i' text: a prefix range keeps the index usable
            'repairs_today' => $v("SELECT COUNT(*) FROM repairs WHERE appointment >= ? AND appointment < ? AND status != 'cancelled'", [$today, $today . '~']),
            'finance' => $finance,
        ];
        if (!$finance) {
            foreach ($out['recent'] as &$o) unset($o['items']); unset($o);
            return $out + ['revenue' => null, 'sources' => [], 'utm' => [], 'warnings' => []];
        }
        return $out + [
            'revenue' => $v("SELECT COALESCE(SUM(total + wallet_used),0) FROM orders WHERE status = 'delivered'"),
            'revenue_today' => $v("SELECT COALESCE(SUM(total + wallet_used),0) FROM orders WHERE status = 'delivered' AND delivered_at >= ? AND delivered_at < ?", [$from, $to]),
            'sources' => array_map(fn($r) => Model::ints($r, ['orders', 'revenue']), Model::all("SELECT COALESCE(source, 'unknown') source, COUNT(*) orders, COALESCE(SUM(CASE WHEN status = 'delivered' THEN total + wallet_used END), 0) revenue FROM orders WHERE status != 'cancelled' GROUP BY 1 ORDER BY 2 DESC")),
            'utm' => Model::all("SELECT utm, COUNT(*) orders FROM orders WHERE utm IS NOT NULL AND status != 'cancelled' GROUP BY utm ORDER BY 2 DESC LIMIT 10"),
            'warnings' => array_values(array_filter([
                password_verify('admin123', $u['password_hash']) ? 'default_password' : null,
                !$u['totp_enabled'] ? 'no_2fa' : null,
                Setting::on('otp_test_mode') ? 'otp_test_mode' : null,           // codes shown on screen, even with a key saved
                Setting::get('otpiq_api_key') === '' ? 'sms_console' : null,
                !TelegramService::enabled() ? 'no_telegram' : null,
                Setting::get('last_cron_at') === '' || strtotime(Setting::get('last_cron_at') . ' UTC') < time() - 36 * 3600 ? 'no_cron' : null,
            ])),
        ];
    }
    public function log(): array
    {
        [$page, $limit] = \App\Core\Paginator::from($this->req->query, 100, 300);
        return AuditLog::recent($page, $limit);
    }
    public function upload(): array
    {
        $purpose = ($this->in('purpose') ?? '') === 'cover' ? 'cover' : 'photo';
        $url = ImageUploadService::store($this->req->files['file'] ?? null, $purpose);
        return ['url' => $url, 'thumb' => ImageUploadService::thumb($url)];
    }

    /** Admin → Settings → Storage: unused uploads (scan) and removing them (clean). Owner only. */
    public function media(): array { $s = \App\Services\MediaCleanupService::scan(); return ['count' => count($s['files']), 'bytes' => $s['bytes'], 'scanned' => $s['scanned'], 'sample' => array_slice($s['files'], 0, 20)]; }
    public function mediaClean(): array
    {
        $r = \App\Services\MediaCleanupService::purge();
        AuditLog::add($this->req, 'media_clean', $r);
        return $r;
    }
}
