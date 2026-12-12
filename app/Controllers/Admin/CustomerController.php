<?php
namespace App\Controllers\Admin;

use App\Core\Auth;
use App\Core\Controller;
use App\Core\HttpException;
use App\Core\Model;
use App\Models\AuditLog;
use App\Models\User;

/** Customers (wallet, blocking) and staff roles (owner only). */
final class CustomerController extends Controller
{
    public function list(): array
    {
        [$page, $limit] = \App\Core\Paginator::from($this->req->query, 50, 200);
        return User::adminList(tostr($this->qs('q', ''), 50), $page, $limit);
    }

    /** Staff may only act on customers; staff accounts are managed by the owner (admin). Admin accounts by nobody but admins. */
    private function guardTarget(array $target): void
    {
        $me = $this->user()['role'];
        if ($me === 'admin') return;
        if (Auth::isStaff($target['role'])) throw new HttpException(403, 'forbidden');
    }

    public function update(): array
    {
        $id = $this->id();
        $u = User::find($id);
        if (!$u) throw new HttpException(404, 'not_found');
        $this->guardTarget($u);
        $b = $this->req->body;
        if (isset($b['wallet']) && !in_array($this->user()['role'], ['admin', 'manager'], true)) throw new HttpException(403, 'forbidden');
        $wallet = isset($b['wallet']) ? max(0, toint($b['wallet'])) : (int)$u['wallet'];
        $blocked = isset($b['blocked']) ? ($b['blocked'] ? 1 : 0) : (int)$u['blocked'];
        if ($id === $this->uid() && $blocked) throw new HttpException(422, 'cannot_demote_self');
        $reason = isset($b['block_reason']) ? tostr($b['block_reason'], 200) : $u['block_reason'];
        Model::tx(function () use ($id, $u, $wallet, $blocked, $reason) {
            Model::run('UPDATE users SET wallet = ?, blocked = ?, block_reason = ? WHERE id = ?', [$wallet, $blocked, $reason, $id]);
            if ($wallet !== (int)$u['wallet']) \App\Models\Wallet::log($id, $wallet - (int)$u['wallet'], 'admin', null, 'admin: ' . $this->user()['name']);
            if ($blocked) Model::run('DELETE FROM sessions WHERE user_id = ?', [$id]); // signed out everywhere, immediately
        });
        $ch = [];
        if ($wallet !== (int)$u['wallet']) $ch['wallet'] = [$u['wallet'], $wallet];
        if ($blocked !== (int)$u['blocked']) $ch['blocked'] = [(bool)$u['blocked'], (bool)$blocked];
        if ($ch) AuditLog::add($this->req, 'user_update', ['id' => $id, 'phone' => $u['phone']] + $ch);
        return Auth::publicUser(User::find($id));
    }

    public function staff(): array { return User::staff(); }
    /**
     * Owner adds a staff member. A phone already signed up just gets the role; a new phone gets a new account
     * with the name and password the owner types (the worker signs in with them at the admin address).
     */
    public function addStaff(): array
    {
        $phone = norm_phone($this->in('phone', ''));
        $role = (string)$this->in('role', '');
        if (!is_valid_phone($phone)) throw new HttpException(422, 'invalid_input', ['fields' => ['phone']]);
        if (!in_array($role, Auth::STAFF_ROLES, true)) throw new HttpException(422, 'invalid_input', ['fields' => ['role']]);
        $u = User::byPhone($phone);
        if ($u) {
            User::setRole((int)$u['id'], $role);
            AuditLog::add($this->req, 'staff_role', ['phone' => $phone, 'from' => $u['role'], 'to' => $role]);
            return ['ok' => true, 'created' => false];
        }
        $name = tostr($this->in('name', ''), 80);
        $password = (string)$this->in('password', '');
        if ($name === '') throw new HttpException(422, 'invalid_input', ['fields' => ['name']]);
        if (mb_strlen($password) < 8) throw new HttpException(422, 'password_short', ['min' => 8]);
        $id = User::create($name, $phone, $password, null, $role, $this->req->ip);
        AuditLog::add($this->req, 'staff_create', ['id' => $id, 'phone' => $phone, 'role' => $role]);
        return ['ok' => true, 'created' => true, 'id' => $id];
    }
    public function updateStaff(): array
    {
        $id = $this->id();
        if ($id === $this->uid()) throw new HttpException(422, 'cannot_demote_self');
        $u = User::find($id);
        if (!$u) throw new HttpException(404, 'not_found');
        // new password typed by the owner (a worker who forgot theirs): every session of that worker ends
        if (($pw = (string)$this->in('password', '')) !== '') {
            if (!Auth::isStaff($u['role'])) throw new HttpException(403, 'forbidden');
            if (mb_strlen($pw) < 8) throw new HttpException(422, 'password_short', ['min' => 8]);
            User::setPassword($id, $pw);
            Model::run('DELETE FROM sessions WHERE user_id = ?', [$id]);
            AuditLog::add($this->req, 'staff_password', ['phone' => $u['phone']]);
            if ($this->in('role') === null) return ['ok' => true];
        }
        $role = (string)$this->in('role', '');
        if ($role !== 'customer' && !in_array($role, Auth::STAFF_ROLES, true)) throw new HttpException(422, 'invalid_input', ['fields' => ['role']]);
        User::setRole($id, $role);
        AuditLog::add($this->req, 'staff_role', ['phone' => $u['phone'], 'from' => $u['role'], 'to' => $role]);
        return ['ok' => true];
    }
}
