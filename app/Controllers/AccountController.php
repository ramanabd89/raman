<?php
namespace App\Controllers;

use App\Config\Config;
use App\Core\Auth;
use App\Core\Controller;
use App\Core\HttpException;
use App\Core\Model;
use App\Core\RateLimiter;
use App\Middleware\StaffRbacMiddleware;
use App\Models\AuditLog;
use App\Models\Order;
use App\Models\Setting;
use App\Models\User;
use App\Services\OtpiqService;
use App\Services\TotpService;

/** The signed-in customer: profile, addresses, two-step sign-in, favourites. */
final class AccountController extends Controller
{
    public function me(): array
    {
        $u = $this->user();
        $out = ['user' => Auth::publicUser($u), 'stats' => Order::stats((int)$u['id'])];
        if (Auth::isStaff($u['role'])) { $out['admin_path'] = path(Config::adminPath()); $out['sections'] = StaffRbacMiddleware::ROLE_SECTIONS[$u['role']]; $out['pos_max_discount_pct'] = Setting::int('pos_max_discount_pct', 10); }
        return $out;
    }

    public function update(): array
    {
        $u = $this->user();
        $name = tostr($this->in('name', ''), 80) ?: $u['name'];
        $phone = norm_phone($this->in('phone', '')) ?: $u['phone'];
        $sensitive = false;
        if ($phone !== $u['phone']) {
            if (!is_valid_phone($phone)) throw new HttpException(422, 'invalid_input', ['fields' => ['phone']]);
            if (Model::one('SELECT 1 FROM users WHERE phone = ? AND id != ?', [$phone, $u['id']])) throw new HttpException(409, 'phone_taken');
            OtpiqService::verify($phone, 'change_phone', $this->in('code'));
            $sensitive = true;
        }
        if ($this->in('new_password')) {
            if (!password_verify((string)$this->in('current_password', ''), $u['password_hash'])) {
                RateLimiter::hit(RateLimiter::failKeys($this->req, $u['phone']));
                throw new HttpException(401, 'wrong_credentials');
            }
            if (mb_strlen((string)$this->in('new_password')) < 6) throw new HttpException(422, 'password_short');
            $sensitive = true;
        }
        Model::tx(function () use ($u, $name, $phone) {
            Model::run('UPDATE users SET name = ?, phone = ? WHERE id = ?', [$name, $phone, $u['id']]);
            if ($this->in('new_password')) User::setPassword((int)$u['id'], (string)$this->in('new_password'));
        });
        // a new password or phone signs out every other device
        $revoked = $sensitive ? Auth::logoutOthers((int)$u['id'], $this->req->token) : 0;
        return ['user' => Auth::publicUser(User::find((int)$u['id'])), 'sessions_revoked' => $revoked];
    }

    public function totpSetup(): array
    {
        $u = $this->user();
        if ($u['totp_enabled']) throw new HttpException(409, 'already_enabled');
        $secret = TotpService::newSecret();
        Model::run('UPDATE users SET totp_secret = ? WHERE id = ?', [$secret, $u['id']]);
        return ['secret' => $secret, 'otpauth' => TotpService::url($secret, $u['phone'], Setting::get('store_name', 'Store'))];
    }
    public function totpEnable(): array
    {
        $u = $this->user();
        if (!$u['totp_secret'] || !TotpService::verifyUser($u, $this->in('code'))) throw new HttpException(422, 'wrong_2fa_code');
        Model::run('UPDATE users SET totp_enabled = 1 WHERE id = ?', [$u['id']]);
        Model::run('DELETE FROM sessions WHERE user_id = ? AND token != ?', [$u['id'], $this->req->token]);
        AuditLog::add($this->req, '2fa_enabled', '');
        return ['ok' => true];
    }
    public function totpDisable(): array
    {
        $u = $this->user();
        if (!password_verify((string)$this->in('password', ''), $u['password_hash'])) throw new HttpException(401, 'wrong_credentials');
        if (!TotpService::verifyUser($u, $this->in('code'))) throw new HttpException(422, 'wrong_2fa_code');
        Model::run('UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_last_step = 0 WHERE id = ?', [$u['id']]);
        AuditLog::add($this->req, '2fa_disabled', '');
        return ['ok' => true];
    }

    public function addresses(): array { return Model::all('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC', [$this->uid()]); }
    public function addAddress(): array
    {
        RateLimiter::throttle(['addr:u' . $this->uid()]);
        $v = $this->validate(['city' => 'required|len:60', 'details' => 'required|len:300', 'area' => 'len:100']);
        $max = max(1, Setting::int('max_addresses', 15));
        if ((int)Model::val('SELECT COUNT(*) FROM addresses WHERE user_id = ?', [$this->uid()]) >= $max) throw new HttpException(422, 'too_many_addresses', ['max' => $max]);
        $first = !Model::one('SELECT 1 FROM addresses WHERE user_id = ?', [$this->uid()]);
        $def = $first || $this->in('is_default') ? 1 : 0;
        if ($def) Model::run('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [$this->uid()]);
        Model::run('INSERT INTO addresses(user_id, city, area, details, is_default) VALUES(?,?,?,?,?)', [$this->uid(), $v['city'], $v['area'] ?? '', $v['details'], $def]);
        return Model::one('SELECT * FROM addresses WHERE id = ?', [Model::lastId()]);
    }
    /** Signed-in devices + "log out all devices" */
    public function sessions(): array { return Auth::sessions($this->uid(), $this->req->token); }
    public function logoutAll(): array
    {
        $n = Auth::logoutOthers($this->uid(), $this->req->token);
        AuditLog::add($this->req, 'logout_all', ['sessions' => $n]);
        return ['ok' => true, 'revoked' => $n];
    }

    /** Wallet ledger (cashback, referral rewards, spending) */
    public function wallet(): array
    {
        [$page, $limit, $offset] = \App\Core\Paginator::from($this->req->query, 20, 100);
        $total = (int)Model::val('SELECT COUNT(*) FROM wallet_transactions WHERE user_id = ?', [$this->uid()]);
        $rows = Model::all("SELECT id, amount, type, order_id, note, created_at FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT $limit OFFSET $offset", [$this->uid()]);
        return \App\Core\Paginator::result($rows, $total, $page, $limit) + ['balance' => (int)$this->user()['wallet']];
    }

    /** Invite & earn: live rules and this customer's invitations */
    public function referrals(): array
    {
        $u = $this->user();
        $rows = Model::all('SELECT r.status, r.reward, r.created_at, u.name FROM referrals r JOIN users u ON u.id = r.invitee_id WHERE r.inviter_id = ? ORDER BY r.id DESC LIMIT 100', [$u['id']]);
        $count = ['invited' => count($rows), 'pending' => 0, 'credited' => 0, 'earned' => 0];
        foreach ($rows as $r) { if ($r['status'] === 'pending') $count['pending']++; if ($r['status'] === 'credited') { $count['credited']++; $count['earned'] += (int)$r['reward']; } }
        $mask = fn($n) => mb_substr((string)$n, 0, 1) . str_repeat('•', max(1, mb_strlen((string)$n) - 1));
        return ['code' => $u['referral_code'], 'rules' => \App\Models\Referral::rules(), 'stats' => $count,
            'list' => array_map(fn($r) => ['name' => $mask($r['name']), 'status' => $r['status'], 'reward' => (int)$r['reward'], 'created_at' => $r['created_at']], $rows)];
    }

    public function deleteAddress(): array { Model::run('DELETE FROM addresses WHERE id = ? AND user_id = ?', [$this->id(), $this->uid()]); return ['ok' => true]; }

}
