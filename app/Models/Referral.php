<?php
namespace App\Models;

use App\Core\Model;
use App\Core\Request;

/**
 * Invite & earn. One `referrals` row per invited customer.
 * On the invitee's first delivered order whose net cash-paid product amount reaches referral_min_order:
 *   inviter gets referral_reward_value (fixed IQD, or % of that amount), invitee gets referral_invitee_bonus.
 * Suppressed (never paid) when inviter and invitee look like the same person: same canonical phone, the order's
 * delivery phone is the inviter's, or both signed up from the same /24 network within 30 days.
 * Cancelling the qualifying order before delivery keeps the invitation pending; after payment the reward is reversed.
 */
final class Referral extends Model
{
    public static function rules(): array
    {
        return ['enabled' => Setting::on('referral_enabled'), 'type' => Setting::get('referral_reward_type', 'fixed') === 'percent' ? 'percent' : 'fixed',
            'value' => max(0, (int)num(Setting::get('referral_reward_value', Setting::get('referral_reward', '0')))),
            'invitee_bonus' => max(0, Setting::int('referral_invitee_bonus')), 'min_order' => max(0, Setting::int('referral_min_order')), 'currency' => 'IQD'];
    }

    /** Cash the customer actually paid for products (no wallet, no trade-in, after bundle deal and coupon). */
    public static function netCash(array $o): int
    {
        return max(0, (int)$o['subtotal'] - (int)$o['bundle_discount'] - (int)$o['discount'] - (int)$o['tradein_credit'] - (int)$o['wallet_used']);
    }

    private static function sameNet(?string $a, ?string $b): bool
    {
        return $a && $b && Request::subnet($a) === Request::subnet($b);
    }

    /** Called inside the delivery transaction. */
    public static function onDelivered(array $o): void
    {
        if (!$o['user_id']) return;
        $r = self::one("SELECT * FROM referrals WHERE invitee_id = ? AND status = 'pending' FOR UPDATE", [$o['user_id']]);
        if (!$r) return;
        $rules = self::rules();
        $net = self::netCash($o);
        if (!$rules['enabled'] || $net <= 0 || $net < $rules['min_order']) return; // a later, bigger order can still qualify
        $inviter = self::one('SELECT id, phone, signup_ip, created_at FROM users WHERE id = ?', [$r['inviter_id']]);
        $invitee = self::one('SELECT id, phone, signup_ip, created_at FROM users WHERE id = ?', [$o['user_id']]);
        if (!$inviter || !$invitee) return;
        $reason = null;
        if (norm_phone($inviter['phone']) === norm_phone($invitee['phone']) || norm_phone($o['phone']) === norm_phone($inviter['phone'])) $reason = 'same_phone';
        elseif (Setting::get('referral_block_same_network', '1') !== '0' && self::sameNet($inviter['signup_ip'], $invitee['signup_ip']) && abs(strtotime($inviter['created_at']) - strtotime($invitee['created_at'])) < 30 * 86400) $reason = 'same_network';
        elseif (self::one("SELECT 1 FROM orders WHERE user_id = ? AND phone = ? AND status != 'cancelled'", [$inviter['id'], norm_phone($o['phone'])])) $reason = 'same_phone';
        if ($reason) {
            self::run("UPDATE referrals SET status = 'suppressed', reason = ?, order_id = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?", [$reason, $o['id'], $r['id']]);
            self::run('UPDATE users SET referral_paid = 1 WHERE id = ?', [$o['user_id']]);
            return;
        }
        $reward = $rules['type'] === 'percent' ? (int)floor($net * min($rules['value'], 50) / 100) : $rules['value'];
        if ($reward > 0) Wallet::change((int)$inviter['id'], $reward, 'referral', (int)$o['id'], 'invitee #' . $invitee['id']);
        if ($rules['invitee_bonus'] > 0) Wallet::change((int)$invitee['id'], $rules['invitee_bonus'], 'referral_bonus', (int)$o['id']);
        self::run("UPDATE referrals SET status = 'credited', order_id = ?, reward = ?, invitee_bonus = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?", [$o['id'], $reward, $rules['invitee_bonus'], $r['id']]);
        self::run('UPDATE users SET referral_paid = 1 WHERE id = ?', [$o['user_id']]);
    }

    /** Order cancelled: a reward already paid for it is taken back and the invitation is closed. */
    public static function onCancelled(array $o): void
    {
        if (!$o['user_id']) return;
        $r = self::one("SELECT * FROM referrals WHERE invitee_id = ? AND order_id = ? AND status = 'credited' FOR UPDATE", [$o['user_id'], $o['id']]);
        if (!$r) return;
        if ($r['reward'] > 0) Wallet::change((int)$r['inviter_id'], -(int)$r['reward'], 'referral_reversal', (int)$o['id']);
        if ($r['invitee_bonus'] > 0) Wallet::change((int)$r['invitee_id'], -(int)$r['invitee_bonus'], 'referral_reversal', (int)$o['id']);
        self::run("UPDATE referrals SET status = 'cancelled', reason = 'order_cancelled', updated_at = UTC_TIMESTAMP() WHERE id = ?", [$r['id']]);
    }
}
