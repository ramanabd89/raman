<?php
namespace App\Models;

use App\Core\HttpException;
use App\Core\Model;

/**
 * The shop's SIM card register: every SIM sold at the till (carrier, the line's number, the card serial/ICCID,
 * who bought it and with which ID), linked to its sale. Also the lists the till offers: carriers and top-up card values.
 */
final class SimSale extends Model
{
    public const ID_TYPES = ['national', 'passport', 'residence', 'old_id', 'other'];
    public const LINE_TYPES = ['prepaid', 'postpaid', 'data'];
    /** The offer the line is sold on: krd = Kurdistan (2 months unlimited), iq = Iraq (1 month). */
    public const REGIONS = ['krd', 'iq'];
    private const MAX_MONEY = 1000000000;

    /** @return string[] carriers in the owner's order */
    public static function carriers(): array
    {
        $list = preg_split('/[\r\n,]+/u', Setting::get('sim_carriers', ''));
        return array_values(array_unique(array_filter(array_map(fn($x) => tostr($x, 40), $list), fn($x) => $x !== '')));
    }

    /** @return int[] top-up card values offered as one-tap choices */
    public static function cardValues(): array
    {
        $v = array_map(fn($x) => toint($x), explode(',', Setting::get('card_values', '')));
        return array_values(array_unique(array_filter($v, fn($x) => $x > 0 && $x <= self::MAX_MONEY)));
    }

    public static function money($v): int
    {
        $n = toint($v, -1);
        if ($n < 0 || $n > self::MAX_MONEY) throw new HttpException(422, 'invalid_input', ['fields' => ['price']]);
        return $n;
    }

    /** A SIM line's own number: digits only, Iraqi mobiles in the 07… form. */
    public static function lineNumber($v): string
    {
        $n = norm_phone($v);
        $n = preg_replace('/\D/', '', $n);
        return strlen($n) >= 7 && strlen($n) <= 15 ? $n : '';
    }

    public static function serial($v): string
    {
        $s = strtoupper(preg_replace('/[^0-9A-Za-z]/', '', strtr(tostr($v, 40), ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9'])));
        return strlen($s) >= 6 && strlen($s) <= 30 ? $s : '';
    }

    /** Checks and cleans the SIM part of a till line (before any row is locked). */
    public static function clean(array $in): array
    {
        $bad = [];
        $carrier = tostr($in['carrier'] ?? '', 40);
        $number = self::lineNumber($in['sim_number'] ?? '');
        // the serial (ICCID) and the buyer's phone are optional; when given they must be valid
        $rawSerial = trim(tostr($in['serial'] ?? '', 40)); $serial = self::serial($rawSerial);
        $rawBuyer = trim((string)($in['buyer_phone'] ?? '')); $buyer = $rawBuyer !== '' ? norm_phone($rawBuyer) : '';
        if ($carrier === '') $bad[] = 'carrier';
        if ($number === '') $bad[] = 'sim_number';
        if ($rawSerial !== '' && $serial === '') $bad[] = 'serial';
        if ($buyer !== '' && !is_valid_phone($buyer)) $bad[] = 'buyer_phone';
        if ($bad) throw new HttpException(422, 'invalid_input', ['fields' => $bad]);
        return [
            'carrier' => $carrier, 'sim_number' => $number, 'serial' => $serial, 'buyer_phone' => $buyer,
            'buyer_name' => tostr($in['buyer_name'] ?? '', 80) ?: null,
            'id_type' => in_array($in['id_type'] ?? '', self::ID_TYPES, true) ? $in['id_type'] : null,
            'id_number' => tostr($in['id_number'] ?? '', 40) ?: null,
            'line_type' => in_array($in['line_type'] ?? '', self::LINE_TYPES, true) ? $in['line_type'] : 'prepaid',
            'region' => in_array($in['region'] ?? '', self::REGIONS, true) ? $in['region'] : null,
            'package' => tostr($in['package'] ?? '', 80) ?: null,
            'credit' => max(0, min(self::MAX_MONEY, toint($in['credit'] ?? 0))),
            'vip' => !empty($in['vip']) ? 1 : 0,
            'registered' => !empty($in['registered']) ? 1 : 0,
            'note' => tostr($in['note'] ?? '', 300) ?: null,
        ];
    }

    /** Inside the sale's transaction: a number or serial can be sold only once (until that sale is cancelled). */
    public static function assertFree(array $sims): void
    {
        $nums = []; $serials = [];
        foreach ($sims as $s) {
            if (isset($nums[$s['sim_number']]) || ($s['serial'] !== '' && isset($serials[$s['serial']]))) throw new HttpException(409, 'sim_already_sold', ['detail' => $s['sim_number']]);
            $nums[$s['sim_number']] = true; if ($s['serial'] !== '') $serials[$s['serial']] = true; // no serial: only the number is checked
        }
        if (!$sims) return;
        $n = array_keys($nums); $sr = array_keys($serials) ?: ['-']; // '-' is never a stored serial (an empty list is not valid SQL)
        $hit = self::one("SELECT sim_number, serial, created_at FROM sim_sales WHERE status = 'sold' AND (sim_number IN (" . self::marks($n) . ') OR serial IN (' . self::marks($sr) . ')) LIMIT 1 FOR UPDATE', array_merge($n, $sr));
        if ($hit) throw new HttpException(409, 'sim_already_sold', ['detail' => isset($nums[$hit['sim_number']]) ? $hit['sim_number'] : $hit['serial']]);
    }

    public static function add(int $orderId, int $itemId, array $s, int $price, int $cost, int $soldBy): void
    {
        self::run('INSERT INTO sim_sales(order_id, order_item_id, carrier, sim_number, serial, buyer_name, buyer_phone, id_type, id_number, line_type, region, package, credit, price, cost, vip, registered, note, sold_by, created_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())',
            [$orderId, $itemId, $s['carrier'], $s['sim_number'], $s['serial'], $s['buyer_name'], $s['buyer_phone'], $s['id_type'], $s['id_number'], $s['line_type'], $s['region'], $s['package'],
                $s['credit'], $price, $cost, $s['vip'], $s['registered'], $s['note'], $soldBy]);
    }

    /** Fields that can be completed after the sale (the line often gets registered to the buyer's ID later). */
    public static function update(int $id, array $in, ?int $onlySeller): array
    {
        $row = self::one('SELECT * FROM sim_sales WHERE id = ?', [$id]);
        if (!$row || ($onlySeller !== null && (int)$row['sold_by'] !== $onlySeller)) throw new HttpException(404, 'not_found');
        $set = []; $p = [];
        if (array_key_exists('registered', $in)) { $set[] = 'registered = ?'; $p[] = !empty($in['registered']) ? 1 : 0; }
        if (array_key_exists('buyer_name', $in)) { $set[] = 'buyer_name = ?'; $p[] = tostr($in['buyer_name'], 80) ?: null; }
        if (array_key_exists('id_type', $in)) { $set[] = 'id_type = ?'; $p[] = in_array($in['id_type'], self::ID_TYPES, true) ? $in['id_type'] : null; }
        if (array_key_exists('id_number', $in)) { $set[] = 'id_number = ?'; $p[] = tostr($in['id_number'], 40) ?: null; }
        if (array_key_exists('region', $in)) { $set[] = 'region = ?'; $p[] = in_array($in['region'], self::REGIONS, true) ? $in['region'] : null; }
        if (array_key_exists('note', $in)) { $set[] = 'note = ?'; $p[] = tostr($in['note'], 300) ?: null; }
        if (array_key_exists('buyer_phone', $in)) {
            $b = trim((string)$in['buyer_phone']) !== '' ? norm_phone($in['buyer_phone']) : ''; // optional: empty clears it
            if ($b !== '' && !is_valid_phone($b)) throw new HttpException(422, 'invalid_input', ['fields' => ['buyer_phone']]);
            $set[] = 'buyer_phone = ?'; $p[] = $b;
        }
        if ($set) { $p[] = $id; self::run('UPDATE sim_sales SET ' . implode(', ', $set) . ' WHERE id = ?', $p); }
        return self::one('SELECT * FROM sim_sales WHERE id = ?', [$id]);
    }

    /**
     * The register: a search (number, serial, buyer phone/name, ID number) looks through every date;
     * otherwise the chosen Baghdad days. Totals count sold SIMs only (a cancelled sale gives its SIM back).
     */
    public static function search(array $f, int $limit, int $offset): array
    {
        $w = ['1 = 1']; $p = [];
        $q = tostr($f['q'] ?? '', 60);
        if ($q !== '') {
            $digits = preg_replace('/\D/', '', norm_phone($q));
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $q) . '%';
            $w[] = '(s.sim_number LIKE ? OR s.serial LIKE ? OR s.buyer_phone LIKE ? OR s.buyer_name LIKE ? OR s.id_number LIKE ?)';
            $d = $digits !== '' ? '%' . $digits . '%' : $like;
            array_push($p, $d, '%' . strtoupper(preg_replace('/[^0-9A-Za-z]/', '', $q) ?: $q) . '%', $d, $like, $like);
        } else {
            [$a, $b] = baghdad_range($f['from'], $f['to']);
            $w[] = 's.created_at >= ? AND s.created_at < ?'; array_push($p, $a, $b);
        }
        if (($f['carrier'] ?? '') !== '') { $w[] = 's.carrier = ?'; $p[] = $f['carrier']; }
        if (!empty($f['seller'])) { $w[] = 's.sold_by = ?'; $p[] = (int)$f['seller']; }
        if (in_array($f['region'] ?? '', self::REGIONS, true)) { $w[] = 's.region = ?'; $p[] = $f['region']; }
        if (($f['registered'] ?? '') === '0') $w[] = "s.registered = 0 AND s.status = 'sold'";
        $where = implode(' AND ', $w);
        $sum = self::ints(self::one("SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN s.status = 'sold' THEN 1 END), 0) sold, COALESCE(SUM(CASE WHEN s.status = 'sold' THEN s.price END), 0) revenue,
            COALESCE(SUM(CASE WHEN s.status = 'sold' THEN s.price - s.cost END), 0) profit, COALESCE(SUM(CASE WHEN s.status = 'sold' AND s.registered = 0 THEN 1 END), 0) unregistered,
            COALESCE(SUM(CASE WHEN s.status = 'sold' AND s.region = 'krd' THEN 1 END), 0) krd, COALESCE(SUM(CASE WHEN s.status = 'sold' AND s.region = 'iq' THEN 1 END), 0) iq FROM sim_sales s WHERE $where", $p),
            ['n', 'sold', 'revenue', 'profit', 'unregistered', 'krd', 'iq']);
        $byCarrier = array_map(fn($r) => ['carrier' => $r['carrier'], 'n' => (int)$r['n'], 'revenue' => (int)$r['revenue'], 'profit' => (int)$r['profit']],
            self::all("SELECT s.carrier, COUNT(*) n, SUM(s.price) revenue, SUM(s.price - s.cost) profit FROM sim_sales s WHERE $where AND s.status = 'sold' GROUP BY s.carrier ORDER BY n DESC", $p));
        $rows = self::all("SELECT s.*, u.name seller_name FROM sim_sales s LEFT JOIN users u ON u.id = s.sold_by WHERE $where ORDER BY s.id DESC LIMIT $limit OFFSET $offset", $p);
        foreach ($rows as &$r) foreach (['id', 'order_id', 'price', 'cost', 'credit', 'vip', 'registered', 'sold_by'] as $k) $r[$k] = $r[$k] === null ? null : (int)$r[$k];
        unset($r);
        return [$rows, $sum, $byCarrier];
    }
}
