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
        return array_map(fn($u) => ['totp_enabled' => (bool)$u['totp_enabled']] + $u, self::all("SELECT id, name, phone, role, totp_enabled, created_at FROM users WHERE role != 'customer' ORDER BY id"));
    }
    public static function setRole(int $id, string $role): void
    {
        self::run('UPDATE users SET role = ? WHERE id = ?', [$role, $id]);
        self::run('DELETE FROM sessions WHERE user_id = ?', [$id]); // must sign in again with the new role
    }
}
