<?php
namespace App\Models;

use App\Core\Model;
use App\Core\Request;

/** Who changed what in the admin (prices, stock, roles, settings…). */
final class AuditLog extends Model
{
    public static function add(Request $req, string $action, $details): void
    {
        self::run('INSERT INTO admin_log(user_id, user_name, action, details, created_at) VALUES(?,?,?,?,UTC_TIMESTAMP())',
            [$req->user['id'] ?? null, $req->user['name'] ?? '', $action, is_string($details) ? $details : json_enc($details ?? '')]);
    }
    public static function recent(int $page = 1, int $limit = 100): array
    {
        $total = (int)self::val('SELECT COUNT(*) FROM admin_log');
        $offset = ($page - 1) * $limit;
        return \App\Core\Paginator::result(self::all("SELECT * FROM admin_log ORDER BY id DESC LIMIT $limit OFFSET $offset"), $total, $page, $limit);
    }
}
