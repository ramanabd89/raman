<?php
namespace App\Models;

use App\Core\Auth;
use App\Core\HttpException;
use App\Core\Model;

final class User extends Model
{
    public static function find(int $id): ?array { return self::one('SELECT * FROM users WHERE id = ?', [$id]); }
    public static function byPhone(string $phone): ?array { return self::one('SELECT * FROM users WHERE phone = ?', [norm_phone($phone)]); }

    public static function referralCode(): string
    {
        for (;;) { $c = strtoupper(substr(rand_hex(4), 0, 8)); if (!self::one('SELECT 1 FROM users WHERE referral_code = ?', [$c])) return $c; }
    }
    public static function referrer(string $code): ?int
    {
        if ($code === '') return null;
        $r = self::one('SELECT id FROM users WHERE referral_code = ?', [$code]);
        if (!$r) throw new HttpException(422, 'invalid_referral');
        return (int)$r['id'];
    }
    public static function create(string $name, string $phone, string $password, ?int $referredBy = null, string $role = 'customer', ?string $ip = null): int
    {
        self::run('INSERT INTO users(name, phone, password_hash, referral_code, referred_by, role, signup_ip, created_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP())',
            [$name, norm_phone($phone), password_hash($password, PASSWORD_DEFAULT), self::referralCode(), $referredBy, $role, $ip]);
        $id = self::lastId();
        if ($referredBy) self::run("INSERT IGNORE INTO referrals(inviter_id, invitee_id, status, created_at, updated_at) VALUES(?,?,'pending',UTC_TIMESTAMP(),UTC_TIMESTAMP())", [$referredBy, $id]);
        return $id;
    }
    public static function setPassword(int $id, string $password): void { self::run('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), $id]); }

    /** Customers page: one aggregated query for order counts (no query per row), paged. */
    public static function adminList(string $q, int $page = 1, int $limit = 50): array
    {
        $where = ''; $p = [];
        if ($q !== '') { $where = 'WHERE u.name LIKE ? OR u.phone LIKE ?'; $p = ["%$q%", '%' . (norm_phone($q) ?: $q) . '%']; }
        $total = (int)self::val("SELECT COUNT(*) FROM users u $where", $p);
        $offset = ($page - 1) * $limit;
        $rows = self::all("SELECT u.*, COALESCE(o.n, 0) orders_n, COALESCE(o.c, 0) cancelled_n FROM users u
            LEFT JOIN (SELECT user_id, COUNT(*) n, SUM(status = 'cancelled') c FROM orders WHERE user_id IS NOT NULL GROUP BY user_id) o ON o.user_id = u.id
            $where ORDER BY u.id DESC LIMIT $limit OFFSET $offset", $p);
        $items = array_map(fn($u) => Auth::publicUser($u) + ['blocked' => (bool)$u['blocked'], 'block_reason' => $u['block_reason'],
            'orders' => (int)$u['orders_n'], 'cancelled' => (int)$u['cancelled_n']], $rows);
        return \App\Core\Paginator::result($items, $total, $page, $limit);
    }
    public static function staff(): array
    {
        // with this month's shop sales and the products each one added
        [$a] = baghdad_range(substr(baghdad_today(), 0, 8) . '01');
        return array_map(fn($u) => self::ints(['totp_enabled' => (bool)$u['totp_enabled']] + $u, ['sales_n', 'sales_total', 'products_n']), self::all("SELECT u.id, u.name, u.phone, u.role, u.totp_enabled, u.created_at,
            COALESCE(s.n, 0) sales_n, COALESCE(s.t, 0) sales_total, COALESCE(pr.n, 0) products_n FROM users u
            LEFT JOIN (SELECT sold_by, COUNT(*) n, SUM(total) t FROM orders WHERE channel = 'pos' AND status != 'cancelled' AND created_at >= ? GROUP BY sold_by) s ON s.sold_by = u.id
            LEFT JOIN (SELECT created_by, COUNT(*) n FROM products GROUP BY created_by) pr ON pr.created_by = u.id
            WHERE u.role != 'customer' ORDER BY u.id", [$a]));
    }
    public static function setRole(int $id, string $role): void
    {
        self::run('UPDATE users SET role = ? WHERE id = ?', [$role, $id]);
        self::run('DELETE FROM sessions WHERE user_id = ?', [$id]); // must sign in again with the new role
    }
}
