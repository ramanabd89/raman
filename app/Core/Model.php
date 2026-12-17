<?php
namespace App\Core;

use App\Config\Database;
use PDO;
use PDOStatement;
use Throwable;

/** Base model: prepared-statement helpers. Every query in the app goes through these (no string-built SQL values). */
abstract class Model
{
    public static function db(): PDO { return Database::pdo(); }

    public static function q(string $sql, array $p = []): PDOStatement
    {
        try {
            $st = self::db()->prepare($sql);
            $st->execute(array_values($p));
        } catch (\PDOException $e) {
            // MySQL closes links left idle during a long outside call (e.g. a slow AI answer): reconnect once, never inside a transaction
            $code = (int)($e->errorInfo[1] ?? 0);
            if (!in_array($code, [2006, 2013], true) && !str_contains($e->getMessage(), 'gone away')) throw $e;
            if (Database::inTransactionSafe()) throw $e;
            Database::reset();
            $st = self::db()->prepare($sql);
            $st->execute(array_values($p));
        }
        return $st;
    }

    public static function one(string $sql, array $p = []): ?array
    {
        $r = self::q($sql, $p)->fetch();
        return $r === false ? null : $r;
    }
    public static function all(string $sql, array $p = []): array { return self::q($sql, $p)->fetchAll(); }

    /** SUM()/AVG() come back from MySQL as DECIMAL strings: callers cast the columns they do math with. */
    public static function ints(?array $r, array $cols): ?array
    {
        if ($r) foreach ($cols as $c) if (array_key_exists($c, $r) && $r[$c] !== null) $r[$c] = (int)round((float)$r[$c]);
        return $r;
    }
    public static function floats(?array $r, array $cols): ?array
    {
        if ($r) foreach ($cols as $c) if (array_key_exists($c, $r) && $r[$c] !== null) $r[$c] = (float)$r[$c];
        return $r;
    }
    public static function val(string $sql, array $p = [])
    {
        $r = self::one($sql, $p);
        if (!$r) return null;
        $v = reset($r);
        return $v === false ? null : $v;
    }
    public static function run(string $sql, array $p = []): int { return self::q($sql, $p)->rowCount(); }
    public static function lastId(): int { return (int)self::db()->lastInsertId(); }
    public static function marks(array $xs): string { return implode(',', array_fill(0, max(1, count($xs)), '?')); }

    /** @var callable[] work that must wait until the outer transaction has committed (e.g. Telegram HTTPS calls) */
    private static array $afterCommit = [];

    public static function tx(callable $fn)
    {
        $pdo = self::db();
        if ($pdo->inTransaction()) return $fn();
        $pdo->beginTransaction();
        try { $r = $fn(); $pdo->commit(); }
        catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); self::$afterCommit = []; throw $e; }
        $jobs = self::$afterCommit; self::$afterCommit = [];
        foreach ($jobs as $job) { try { $job(); } catch (Throwable $e) { error_log('[RamanPhone] after-commit job failed: ' . $e->getMessage()); } }
        return $r;
    }

    /** Runs $job after the current transaction commits (dropped on rollback), or right away when no transaction is open. */
    public static function afterCommit(callable $job): void
    {
        if (self::db()->inTransaction()) self::$afterCommit[] = $job;
        else $job();
    }
}
