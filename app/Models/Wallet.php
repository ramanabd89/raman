<?php
namespace App\Models;

use App\Core\Model;

/** Wallet ledger: every change of users.wallet is written here (cashback, referral, spend at checkout, refunds, admin). */
final class Wallet extends Model
{
    public const TYPES = ['cashback', 'cashback_reversal', 'referral', 'referral_bonus', 'referral_reversal', 'spend', 'refund', 'admin'];

    /** Records an already-applied change. */
    public static function log(int $userId, int $amount, string $type, ?int $orderId = null, ?string $note = null): void
    {
        if (!$amount) return;
        self::run('INSERT INTO wallet_transactions(user_id, amount, type, order_id, note, created_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP())',
            [$userId, $amount, in_array($type, self::TYPES, true) ? $type : 'admin', $orderId, $note !== null ? mb_substr($note, 0, 250) : null]);
    }

    /** Applies + records a change; never lets the balance go below zero. Returns the amount actually applied. */
    public static function change(int $userId, int $amount, string $type, ?int $orderId = null, ?string $note = null): int
    {
        if (!$amount) return 0;
        if ($amount < 0) {
            $bal = (int)self::val('SELECT wallet FROM users WHERE id = ? FOR UPDATE', [$userId]);
            $amount = -min(-$amount, $bal);
            if (!$amount) return 0;
        }
        self::run('UPDATE users SET wallet = wallet + ? WHERE id = ?', [$amount, $userId]);
        self::log($userId, $amount, $type, $orderId, $note);
        return $amount;
    }
}
