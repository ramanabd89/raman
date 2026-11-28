<?php
namespace App\Controllers;

use App\Core\Auth;
use App\Core\Controller;
use App\Core\HttpException;
use App\Core\Model;
use App\Core\RateLimiter;
use App\Models\User;
use App\Services\OtpiqService;
use App\Services\TotpService;

/**
 * Sign-in / sign-up: passwordless (phone + OTPIQ code), password, reset, staff two-step.
 * Phones are canonical (07XXXXXXXXX). Only FAILED attempts count against an address / network / phone
 * (RateLimitMiddleware checks, failed() records), so Iraqi carrier NAT addresses are not punished for real sign-ins.
 */
final class AuthController extends Controller
{
    private function phone(): string
    {
        $p = norm_phone($this->in('phone', ''));
        if (!is_valid_phone($p)) throw new HttpException(422, strlen(preg_replace('/\D/', '', $p)) >= 7 ? 'phone_not_allowed' : 'invalid_input', ['fields' => ['phone']]);
        return $p;
    }

    /** Runs $fn; a wrong/expired code or password is recorded as a failure for this visitor + phone, then re-thrown. */
    private function counted(string $phone, callable $fn)
    {
        try { return $fn(); }
        catch (HttpException $e) {
            if (in_array($e->errCode, ['otp_invalid', 'otp_expired', 'wrong_credentials', 'wrong_2fa_code'], true)) RateLimiter::hit(RateLimiter::failKeys($this->req, $phone));
            throw $e;
        }
    }

    public function otp(): array
    {
        $phone = $this->phone();
        $purpose = (string)$this->in('purpose', '');
        // every code request counts per address and per /24 network BEFORE anything about the account is looked up
        RateLimiter::throttle(["otpreq:{$this->req->ip}", 'otpnet:' . $this->req->subnetKey()]);
        $u = User::byPhone($phone);
        if ($u && (int)$u['blocked']) throw new HttpException(403, 'account_blocked');      // no SMS spend on suspended accounts
        if ($purpose === 'register' && $u) throw new HttpException(409, 'phone_taken');
        if ($purpose === 'quick' && $u && $u['role'] !== 'customer') throw new HttpException(403, 'use_password');
        if ($purpose === 'change_phone') { if (!$this->req->user) throw new HttpException(401, 'unauthorized'); if ($u) throw new HttpException(409, 'phone_taken'); }
        if ($purpose === 'reset' && !$u) return ['resend_in' => 60, 'expires_in' => 300]; // same answer as a real send: no account lookup by reset
        $out = OtpiqService::send($phone, $purpose, $this->req->ip);
        if ($purpose === 'quick') $out['is_new'] = !$u;
        return $out;
    }

    public function quick(): array
    {
        $phone = $this->phone();
        $existing = User::byPhone($phone);
        if ($existing && $existing['role'] !== 'customer') throw new HttpException(403, 'use_password'); // staff: password (+2FA)
        $name = tostr($this->in('name', ''), 80);
        if (!$existing && $name === '') throw new HttpException(422, 'name_required');
        $ref = !$existing ? User::referrer(strtoupper(tostr($this->in('referral', ''), 20))) : null;
        $this->counted($phone, fn() => OtpiqService::verify($phone, 'quick', $this->in('code')));
        $user = $existing ?: User::find(User::create($name, $phone, rand_hex(24), $ref, 'customer', $this->req->ip));
        return Auth::login($this->req, (int)$user['id']) + ['user' => Auth::publicUser($user), 'created' => !$existing];
    }

    public function reset(): array
    {
        $phone = $this->phone();
        $password = (string)$this->in('password', '');
        if (mb_strlen($password) < 6) throw new HttpException(422, 'password_short');
        $user = User::byPhone($phone);
        $this->counted($phone, function () use ($user, $phone) {
            if (!$user) throw new HttpException(422, 'otp_expired');   // indistinguishable from a wrong code
            OtpiqService::verify($phone, 'reset', $this->in('code'));
        });
        User::setPassword((int)$user['id'], $password);
        Model::run('DELETE FROM sessions WHERE user_id = ?', [$user['id']]); // sign out other devices
        return Auth::login($this->req, (int)$user['id']) + ['user' => Auth::publicUser($user)];
    }

    public function register(): array
    {
        $name = tostr($this->in('name', ''), 80);
        $phone = $this->phone();
        $password = (string)$this->in('password', '');
        if ($name === '') throw new HttpException(422, 'invalid_input', ['fields' => ['name']]);
        if (mb_strlen($password) < 6) throw new HttpException(422, 'password_short');
        if (User::byPhone($phone)) throw new HttpException(409, 'phone_taken');
        $ref = User::referrer(strtoupper(tostr($this->in('referral', ''), 20)));
        $this->counted($phone, fn() => OtpiqService::verify($phone, 'register', $this->in('code')));
        $id = User::create($name, $phone, $password, $ref, 'customer', $this->req->ip);
        return Auth::login($this->req, $id) + ['user' => Auth::publicUser(User::find($id))];
    }

    public function login(): array
    {
        $phone = norm_phone($this->in('phone', ''));
        $keys = array_merge(["ip:{$this->req->ip}"], RateLimiter::failKeys($this->req, $phone));
        RateLimiter::check($keys);
        $user = User::byPhone($phone);
        if (!$user || !password_verify((string)$this->in('password', ''), $user['password_hash'])) { RateLimiter::hit($keys); throw new HttpException(401, 'wrong_credentials'); }
        if ((int)$user['blocked']) throw new HttpException(403, 'account_blocked');
        RateLimiter::clear("phone:$phone");
        if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) User::setPassword((int)$user['id'], (string)$this->in('password'));
        if ($user['totp_enabled']) {
            Model::run('DELETE FROM login_tickets WHERE expires_at < ? OR attempts >= 5', [ms()]);
            // at most a few open tickets per account and per address (stops ticket minting with a known password)
            RateLimiter::throttle(["ticket:u{$user['id']}", "ticket:{$this->req->ip}"]);
            $ticket = rand_hex(24);
            Model::run('INSERT INTO login_tickets(ticket, user_id, expires_at) VALUES(?,?,?)', [$ticket, $user['id'], ms() + 300000]);
            return ['need_2fa' => true, 'ticket' => $ticket];
        }
        return Auth::login($this->req, (int)$user['id']) + ['user' => Auth::publicUser($user)];
    }

    public function twoFactor(): array
    {
        RateLimiter::check(RateLimiter::failKeys($this->req));
        $t = Model::one('SELECT * FROM login_tickets WHERE ticket = ?', [tostr($this->in('ticket', ''), 64)]);
        if (!$t || $t['expires_at'] < ms() || $t['attempts'] >= 5) {
            if ($t) Model::run('DELETE FROM login_tickets WHERE ticket = ?', [$t['ticket']]);
            throw new HttpException(401, 'login_expired');
        }
        $user = User::find((int)$t['user_id']);
        if (!$user || !TotpService::verifyUser($user, $this->in('code'))) {
            if ((int)$t['attempts'] + 1 >= 5) Model::run('DELETE FROM login_tickets WHERE ticket = ?', [$t['ticket']]);
            else Model::run('UPDATE login_tickets SET attempts = attempts + 1 WHERE ticket = ?', [$t['ticket']]);
            RateLimiter::hit(RateLimiter::failKeys($this->req));
            throw new HttpException(401, 'wrong_2fa_code');
        }
        Model::run('DELETE FROM login_tickets WHERE ticket = ?', [$t['ticket']]);
        return Auth::login($this->req, (int)$user['id']) + ['user' => Auth::publicUser($user)];
    }

    public function logout(): array { Auth::logout($this->req); return ['ok' => true]; }
}
