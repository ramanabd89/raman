<?php
namespace App\Core;

/**
 * Sign-in sessions stored in the `sessions` table.
 * Browsers get an HttpOnly, SameSite=Lax cookie (rp_sid) — scripts can't read it. API clients (a future mobile app)
 * may send Authorization: Bearer <token> instead; they ask for the token with the header X-Client: api.
 * Customers stay signed in until they sign out (a session unused for a whole year is dropped); the cookie is renewed
 * as they use the site. Staff: 7 days without use, and at most 30 days from sign-in.
 */
final class Auth
{
    public const COOKIE = 'rp_sid';
    private const CUSTOMER_IDLE_DAYS = 365;
    private const STAFF_IDLE_DAYS = 7;
    private const STAFF_MAX_DAYS = 30;
    private const COOKIE_DAYS = 400; // the longest lifetime browsers keep

    public const STAFF_ROLES = ['admin', 'manager', 'orders', 'technician', 'products', 'seller'];

    public static function isStaff($role): bool { return in_array($role, self::STAFF_ROLES, true); }

    public static function load(Request $req): void
    {
        $h = $req->header('Authorization');
        $token = null; $viaCookie = false;
        if (strncmp($h, 'Bearer ', 7) === 0) $token = substr($h, 7);
        elseif (!empty($_COOKIE[self::COOKIE])) { $token = (string)$_COOKIE[self::COOKIE]; $viaCookie = true; }
        if (!$token || !preg_match('/^[a-f0-9]{64}$/', $token)) return;
        $row = Model::one('SELECT u.*, TIMESTAMPDIFF(SECOND, s.created_at, UTC_TIMESTAMP()) AS session_age_s,
            COALESCE(TIMESTAMPDIFF(SECOND, s.last_seen_at, UTC_TIMESTAMP()), 999999) AS seen_ago_s FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', [$token]);
        if (!$row) { if ($viaCookie) self::clearCookie(); return; }
        $customer = $row['role'] === 'customer';
        $seen = (int)$row['seen_ago_s'] === 999999 ? (int)$row['session_age_s'] : (int)$row['seen_ago_s'];
        $expired = $customer ? $seen > self::CUSTOMER_IDLE_DAYS * 86400
            : ($seen > self::STAFF_IDLE_DAYS * 86400 || (int)$row['session_age_s'] > self::STAFF_MAX_DAYS * 86400);
        // blocked accounts lose every session at once; expired sessions are removed
        if ((int)$row['blocked'] || $expired) {
            Model::run((int)$row['blocked'] ? 'DELETE FROM sessions WHERE user_id = ?' : 'DELETE FROM sessions WHERE token = ?', [(int)$row['blocked'] ? $row['id'] : $token]);
            if ($viaCookie) self::clearCookie();
            return;
        }
        if ((int)$row['seen_ago_s'] > 300) {
            Model::run('UPDATE sessions SET last_seen_at = UTC_TIMESTAMP(), ip = ? WHERE token = ?', [$req->ip, $token]);
            // keep the browser cookie alive while the site is in use
            if ($viaCookie && $customer) self::setCookie($token, self::COOKIE_DAYS);
        }
        unset($row['session_age_s'], $row['seen_ago_s']);
        $req->user = $row; $req->token = $token; $req->viaCookie = $viaCookie;
    }

    /** Starts a session; returns the response body part (token only for API clients). */
    public static function login(Request $req, int $userId): array
    {
        $u = Model::one('SELECT role, blocked FROM users WHERE id = ?', [$userId]);
        if (!$u) throw new HttpException(404, 'not_found');
        if ((int)$u['blocked']) throw new HttpException(403, 'account_blocked');
        $role = (string)$u['role'];
        // this user's expired sessions go first (keeps the table and the device list short)
        Model::run('DELETE FROM sessions WHERE user_id = ? AND COALESCE(last_seen_at, created_at) < UTC_TIMESTAMP() - INTERVAL ? DAY', [$userId, $role === 'customer' ? self::CUSTOMER_IDLE_DAYS : self::STAFF_IDLE_DAYS]);
        $token = rand_hex(32);
        Model::run('INSERT INTO sessions(token, user_id, created_at, last_seen_at, user_agent, ip) VALUES(?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), ?, ?)',
            [$token, $userId, mb_substr($req->header('User-Agent'), 0, 250) ?: null, $req->ip]);
        self::setCookie($token, $role === 'customer' ? self::COOKIE_DAYS : self::STAFF_MAX_DAYS);
        return strtolower($req->header('X-Client')) === 'api' ? ['token' => $token] : [];
    }

    public static function logout(Request $req): void
    {
        if ($req->token) Model::run('DELETE FROM sessions WHERE token = ?', [$req->token]);
        self::clearCookie();
    }

    /** Signed-in devices of a user; the token itself never leaves the server (id = first 12 hex of its hash). */
    public static function sessions(int $userId, ?string $current): array
    {
        return array_map(fn($s) => ['id' => substr(hash('sha256', $s['token']), 0, 12), 'current' => $s['token'] === $current, 'user_agent' => $s['user_agent'],
            'ip' => $s['ip'], 'created_at' => $s['created_at'], 'last_seen_at' => $s['last_seen_at']],
            Model::all('SELECT token, user_agent, ip, created_at, last_seen_at FROM sessions WHERE user_id = ? ORDER BY COALESCE(last_seen_at, created_at) DESC LIMIT 30', [$userId]));
    }
    /** Signs out every other device (keeps the current one); returns how many sessions were removed. */
    public static function logoutOthers(int $userId, ?string $keep): int
    {
        return $keep ? Model::run('DELETE FROM sessions WHERE user_id = ? AND token != ?', [$userId, $keep]) : Model::run('DELETE FROM sessions WHERE user_id = ?', [$userId]);
    }

    private static function setCookie(string $token, int $days): void
    {
        setcookie(self::COOKIE, $token, ['expires' => time() + 86400 * $days, 'path' => Url::base(),
            'secure' => Url::isHttps(), 'httponly' => true, 'samesite' => 'Lax']);
    }

    private static function clearCookie(): void
    {
        setcookie(self::COOKIE, '', ['expires' => time() - 3600, 'path' => Url::base(), 'secure' => Url::isHttps(), 'httponly' => true, 'samesite' => 'Lax']);
    }

    public static function publicUser(?array $u): ?array
    {
        if (!$u) return null;
        return ['id' => $u['id'], 'name' => $u['name'], 'phone' => $u['phone'], 'role' => $u['role'], 'wallet' => $u['wallet'],
            'referral_code' => $u['referral_code'], 'avatar' => $u['avatar'], 'created_at' => $u['created_at'], 'totp_enabled' => (bool)$u['totp_enabled']];
    }
}
