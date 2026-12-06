<?php
namespace App\Models;

use App\Core\HttpException;
use App\Core\Model;

/**
 * Repair center: price matrix (original / copy parts), honest advice, walk-in slots (Asia/Baghdad, UTC+3, no DST)
 * or home pickup with an exact map pin, ticket tracking, extra-cost approval, comments, warranty certificates.
 */
final class Repair extends Model
{
    public const STATUSES = ['booked', 'received', 'diagnosing', 'awaiting_approval', 'repairing', 'testing', 'ready', 'delivered', 'cancelled'];
    public const IRAQ_OFFSET = 10800;
    public const PRICE_FIELDS = ['service_id', 'brand', 'model', 'price_original', 'price_copy', 'duration_min', 'warranty_original', 'warranty_copy', 'active'];

    public static function iraqNow(): string { return gmdate('Y-m-d H:i', time() + self::IRAQ_OFFSET); }
    public static function enabled(): bool { return Setting::on('repair_enabled'); }
    public static function mapUrl(array $r): string { return "https://www.google.com/maps/search/?api=1&query={$r['lat']},{$r['lng']}"; }
    public static function newCode(): string
    {
        $A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        for (;;) { $c = 'R'; foreach (str_split(random_bytes(6)) as $b) $c .= $A[ord($b) % strlen($A)]; if (!self::one('SELECT 1 FROM repairs WHERE code = ?', [$c])) return $c; }
    }

    public static function catalog(): array
    {
        return ['enabled' => true, 'services' => self::all('SELECT * FROM repair_services WHERE active = 1 ORDER BY sort, id'),
            'models' => self::all('SELECT DISTINCT brand, model FROM repair_prices WHERE active = 1 ORDER BY brand, model'),
            'pickup' => Setting::on('repair_pickup'), 'pickup_fee' => Setting::int('repair_pickup_fee'), 'free_diagnosis' => Setting::on('repair_free_diagnosis'),
            'from_price' => self::val('SELECT MIN(p) FROM (SELECT price_copy p FROM repair_prices WHERE active = 1 AND price_copy > 0 UNION ALL SELECT price_original FROM repair_prices WHERE active = 1 AND price_original > 0) x') ?: null,
            'fastest_min' => self::val('SELECT MIN(duration_min) FROM repair_prices WHERE active = 1') ?: null];
    }

    public static function quote(string $brand, string $model, $serviceId): array
    {
        $svc = self::one('SELECT * FROM repair_services WHERE id = ? AND active = 1', [toint($serviceId)]);
        if (!$svc) throw new HttpException(422, 'repair_service');
        $row = self::one('SELECT * FROM repair_prices WHERE service_id = ? AND LOWER(brand) = LOWER(?) AND LOWER(model) = LOWER(?) AND active = 1', [$svc['id'], $brand, $model]);
        $opts = [];
        if (!$svc['needs_diagnosis'] && $row) {
            if ($row['price_original']) $opts[] = ['quality' => 'original', 'price' => $row['price_original'], 'warranty_days' => $row['warranty_original']];
            if ($row['price_copy']) $opts[] = ['quality' => 'copy', 'price' => $row['price_copy'], 'warranty_days' => $row['warranty_copy']];
        }
        if (!$opts) $opts[] = ['quality' => 'diagnosis', 'price' => 0, 'warranty_days' => $row ? $row['warranty_original'] : 90];
        $value = self::val('SELECT MAX(base_price) FROM tradein_models WHERE active = 1 AND LOWER(brand) = LOWER(?) AND LOWER(model) = LOWER(?)', [$brand, $model]) ?: null;
        $prices = array_filter(array_column($opts, 'price'));
        $cheapest = $prices ? min($prices) : null;
        // honest advice: repair costs more than X% of what the phone is worth
        $advice = $value && $cheapest !== null && $cheapest > ($value * Setting::int('repair_honest_pct', 50)) / 100 ? ['phone_value' => $value, 'repair_price' => $cheapest] : null;
        return ['service' => $svc, 'options' => $opts, 'duration_min' => $row ? $row['duration_min'] : null, 'advice' => $advice];
    }

    public static function slots(string $date): array
    {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) return [];
        [$y, $m, $d] = array_map('intval', explode('-', $date));
        if (!checkdate($m, $d, $y)) return [];
        // bookable window: today … today + repair_booking_days (Iraq time)
        $today = substr(self::iraqNow(), 0, 10);
        $last = gmdate('Y-m-d', strtotime($today . ' UTC') + max(1, Setting::int('repair_booking_days', 30)) * 86400);
        if (strcmp($date, $today) < 0 || strcmp($date, $last) > 0) return [];
        $open = Setting::int('repair_open', 10); $close = Setting::int('repair_close', 21);
        if ($open < 0 || $close > 24 || $open >= $close) return [];
        $dow = (int)gmdate('w', gmmktime(0, 0, 0, $m, $d, $y));
        $closed = array_map('intval', array_filter(array_map('trim', explode(',', Setting::get('repair_closed_days'))), fn($x) => $x !== ''));
        if (in_array($dow, $closed, true)) return [];
        $now = self::iraqNow(); $cap = max(1, Setting::int('repair_slot_capacity', 2)); $out = [];
        $count = [];
        foreach (self::all("SELECT appointment, COUNT(*) n FROM repairs WHERE appointment >= ? AND appointment < ? AND status != 'cancelled' GROUP BY appointment", [$date, $date . '~']) as $r) $count[$r['appointment']] = (int)$r['n'];
        for ($hr = $open; $hr < $close; $hr++) {
            $slot = sprintf('%s %02d:00', $date, $hr);
            if (strcmp($slot, $now) <= 0) continue;
            $taken = $count[$slot] ?? 0;
            $out[] = ['slot' => $slot, 'time' => substr($slot, 11), 'free' => max(0, $cap - $taken)];
        }
        return $out;
    }

    public static function out(?array $r, bool $customer = true, ?array $pre = null): ?array
    {
        if (!$r) return $r;
        $r['photos'] = parse_json($r['photos'] ?? '[]', []);
        $r['old_part_returned'] = (bool)$r['old_part_returned'];
        $r['unread_reply'] = (bool)($r['unread_reply'] ?? 0);
        $svc = $pre !== null ? ($pre['services'][$r['service_id']] ?? null) : ($r['service_id'] ? self::one('SELECT name_ku, name_ar, name_en FROM repair_services WHERE id = ?', [$r['service_id']]) : null);
        $r['service'] = $svc ?: ['name_ku' => $r['service_label']];
        $r['events'] = $pre !== null ? ($pre['events'][$r['id']] ?? []) : self::all('SELECT status, note, created_at FROM repair_events WHERE repair_id = ? ORDER BY id', [$r['id']]);
        $r['comments'] = $pre !== null ? ($pre['comments'][$r['id']] ?? []) : self::all('SELECT id, author, name, body, created_at FROM repair_comments WHERE repair_id = ? ORDER BY id', [$r['id']]);
        $r['map_url'] = $r['lat'] !== null ? self::mapUrl($r) : null;
        $r['total'] = ($r['final_price'] ?? ($r['quoted_price'] + $r['approved_extra'])) + $r['pickup_fee'];
        if ($customer) unset($r['parts_cost'], $r['technician']);
        return $r;
    }
    public static function find(int $id): ?array { return self::one('SELECT * FROM repairs WHERE id = ?', [$id]); }
    public static function ofUser(string $code, int $uid): array
    {
        $r = self::one('SELECT * FROM repairs WHERE code = ? AND user_id = ?', [strtoupper(tostr($code, 12)), $uid]);
        if (!$r) throw new HttpException(404, 'not_found');
        return $r;
    }

    public static function book(array $user, array $b): array
    {
        $brand = tostr($b['brand'] ?? '', 40); $model = tostr($b['model'] ?? '', 80);
        $q = self::quote($brand, $model, $b['service_id'] ?? 0);
        $opt = null; foreach ($q['options'] as $o) if ($o['quality'] === ($b['quality'] ?? null)) $opt = $o;
        if (!$opt && count($q['options']) === 1) $opt = $q['options'][0];
        if (!$opt) throw new HttpException(422, 'repair_quality');
        $phone = norm_phone(($b['phone'] ?? '') !== '' ? $b['phone'] : $user['phone']);
        if (!is_valid_phone($phone)) throw new HttpException(422, 'invalid_input', ['fields' => ['phone']]);
        $method = ($b['method'] ?? '') === 'pickup' ? 'pickup' : 'walkin';
        $appointment = null; $city = null; $address = null; $lat = null; $lng = null; $acc = null;
        if ($method === 'walkin') {
            $appointment = tostr($b['appointment'] ?? '', 16);
            if (!preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:00$/', $appointment)) throw new HttpException(409, 'repair_slot');
        } else {
            if (!Setting::on('repair_pickup')) throw new HttpException(400, 'repair_pickup');
            $city = tostr($b['city'] ?? '', 60); $address = tostr($b['address'] ?? '', 300);
            if ($city === '' || $address === '') throw new HttpException(422, 'invalid_input', ['fields' => $city === '' ? ['city'] : ['address']]);
            $zones = Setting::zones();
            if ($zones && !in_array($city, array_column($zones, 'name'), true)) throw new HttpException(422, 'invalid_city');
            $lat = is_numeric($b['lat'] ?? null) ? (float)$b['lat'] : null; $lng = is_numeric($b['lng'] ?? null) ? (float)$b['lng'] : null;
            // the courier needs the exact spot: a pin on the map inside Iraq / Kurdistan
            if (!($lat !== null && $lng !== null && $lat >= 29 && $lat <= 37.5 && $lng >= 38.7 && $lng <= 48.8)) throw new HttpException(422, 'repair_location');
            // optional service radius around the shop (Admin → Settings: repair_pickup_radius_km, 0 = whole country)
            $radius = Setting::int('repair_pickup_radius_km', 0); $sl = num(Setting::get('store_lat')); $sg = num(Setting::get('store_lng'));
            if ($radius > 0 && $sl && $sg) {
                $dLat = deg2rad($lat - $sl); $dLng = deg2rad($lng - $sg);
                $km = 6371 * 2 * asin(sqrt(sin($dLat / 2) ** 2 + cos(deg2rad($sl)) * cos(deg2rad($lat)) * sin($dLng / 2) ** 2));
                if ($km > $radius) throw new HttpException(422, 'repair_location');
            }
            $lat = round($lat * 1e6) / 1e6; $lng = round($lng * 1e6) / 1e6;
            $acc = isset($b['loc_accuracy']) && $b['loc_accuracy'] !== '' ? min(max(toint($b['loc_accuracy']), 0), 100000) : null;
        }
        $code = self::newCode();
        // one booking per slot at a time: a named MySQL lock around "is there room?" + insert (no double booking)
        $lockName = $appointment ? 'rp_slot:' . sha1($appointment) : null;
        if ($lockName && (int)self::val('SELECT GET_LOCK(?, 5)', [$lockName]) !== 1) throw new HttpException(409, 'repair_slot');
        try {
        if ($appointment) {
            $slot = null; foreach (self::slots(substr($appointment, 0, 10)) as $x) if ($x['slot'] === $appointment) $slot = $x;
            if (!$slot || $slot['free'] < 1) throw new HttpException(409, 'repair_slot');
        }
        $id = self::tx(function () use ($user, $b, $code, $brand, $model, $q, $opt, $method, $appointment, $city, $address, $lat, $lng, $acc, $phone) {
            self::run('INSERT INTO repairs(code, user_id, customer_name, phone, brand, model, service_id, service_label, quality, quoted_price, pickup_fee, warranty_days, method, appointment, city, address, imei, problem, lat, lng, loc_accuracy, pickup_note, created_at, updated_at)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())',
                [$code, $user['id'], tostr($b['name'] ?? '', 80) ?: $user['name'], $phone, $brand, $model,
                 $q['service']['id'], $q['service']['name_ku'], $opt['quality'], $opt['price'], $method === 'pickup' ? Setting::int('repair_pickup_fee') : 0, $opt['warranty_days'],
                 $method, $appointment, $city, $address, tostr($b['imei'] ?? '', 20) ?: null, tostr($b['problem'] ?? '', 1000) ?: null, $lat, $lng, $acc,
                 $method === 'pickup' ? (tostr($b['pickup_note'] ?? '', 300) ?: null) : null]);
            $rid = self::lastId();
            self::event($rid, 'booked', null, $user['name']);
            return $rid;
        });
        } finally { if ($lockName) self::val('SELECT RELEASE_LOCK(?)', [$lockName]); }
        return self::find($id);
    }

    public static function event(int $id, string $status, ?string $note, ?string $by): void
    {
        self::run('INSERT INTO repair_events(repair_id, status, note, by_name, created_at) VALUES(?,?,?,?,UTC_TIMESTAMP())', [$id, $status, $note, $by]);
    }

    public static function decide(array $r, bool $ok, string $by): void
    {
        if ($r['status'] !== 'awaiting_approval' || $r['extra_status'] !== 'pending') throw new HttpException(409, 'repair_no_request');
        self::tx(function () use ($r, $ok, $by) {
            if ($ok) self::run("UPDATE repairs SET extra_status = 'approved', approved_extra = approved_extra + extra_price, status = 'repairing', updated_at = UTC_TIMESTAMP() WHERE id = ?", [$r['id']]);
            else self::run("UPDATE repairs SET extra_status = 'rejected', status = 'ready', updated_at = UTC_TIMESTAMP() WHERE id = ?", [$r['id']]);
            self::event((int)$r['id'], $ok ? 'repairing' : 'ready', $ok ? "approved:{$r['extra_price']}" : 'rejected', $by);
        });
    }

    public static function comment(array $r, string $author, string $name, $body): void
    {
        $body = tostr($body, 1000);
        if ($body === '') throw new HttpException(422, 'invalid_input', ['fields' => ['body']]);
        if ($author === 'customer' && (int)self::val("SELECT COUNT(*) FROM repair_comments WHERE repair_id = ? AND author = 'customer' AND created_at > UTC_TIMESTAMP() - INTERVAL 1 HOUR", [$r['id']]) >= 20) throw new HttpException(429, 'too_many_attempts');
        self::run('INSERT INTO repair_comments(repair_id, author, name, body, created_at) VALUES(?, ?, ?, ?, UTC_TIMESTAMP())', [$r['id'], $author, $name, $body]);
        // a staff reply shows as "new reply" for the customer until they open the repair
        if ($author === 'staff') self::run('UPDATE repairs SET unread_reply = 1 WHERE id = ?', [$r['id']]);
    }

    public static function warranty(string $code): ?array
    {
        $r = self::one("SELECT code, brand, model, service_id, service_label, quality, warranty_days, warranty_until, status, updated_at FROM repairs WHERE code = ? AND status = 'delivered'", [strtoupper(tostr($code, 12))]);
        if (!$r) return null;
        $svc = $r['service_id'] ? self::one('SELECT name_ku, name_ar, name_en FROM repair_services WHERE id = ?', [$r['service_id']]) : null;
        return $r + ['kind' => 'repair', 'service' => $svc ?: ['name_ku' => $r['service_label']], 'valid' => $r['warranty_until'] && strcmp($r['warranty_until'], substr(self::iraqNow(), 0, 10)) >= 0];
    }

    // ---------- admin ----------
    /** Services, events and comments for many repairs in 3 queries. */
    public static function preload(array $rows): array
    {
        $ids = array_column($rows, 'id'); $sids = array_values(array_unique(array_filter(array_column($rows, 'service_id'))));
        $pre = ['services' => [], 'events' => [], 'comments' => []];
        if ($sids) foreach (self::all('SELECT id, name_ku, name_ar, name_en FROM repair_services WHERE id IN (' . self::marks($sids) . ')', $sids) as $s) { $pre['services'][$s['id']] = ['name_ku' => $s['name_ku'], 'name_ar' => $s['name_ar'], 'name_en' => $s['name_en']]; }
        if ($ids) {
            foreach (self::all('SELECT repair_id, status, note, created_at FROM repair_events WHERE repair_id IN (' . self::marks($ids) . ') ORDER BY id', $ids) as $e) { $rid = $e['repair_id']; unset($e['repair_id']); $pre['events'][$rid][] = $e; }
            foreach (self::all('SELECT id, repair_id, author, name, body, created_at FROM repair_comments WHERE repair_id IN (' . self::marks($ids) . ') ORDER BY id', $ids) as $c) { $rid = $c['repair_id']; unset($c['repair_id']); $pre['comments'][$rid][] = $c; }
        }
        return $pre;
    }

    /** Admin list: paged, related rows batch-loaded, earlier warranty repairs for the same IMEI in one query. */
    public static function adminList(string $status, string $q, int $page = 1, int $limit = 50): array
    {
        $where = []; $p = [];
        if (in_array($status, self::STATUSES, true)) { $where[] = 'status = ?'; $p[] = $status; }
        elseif ($status === 'open') $where[] = "status NOT IN ('delivered', 'cancelled')";
        if ($q !== '') { $where[] = '(code LIKE ? OR phone LIKE ? OR customer_name LIKE ? OR imei LIKE ?)'; array_push($p, "%$q%", '%' . (norm_phone($q) ?: $q) . '%', "%$q%", "%$q%"); }
        $w = $where ? 'WHERE ' . implode(' AND ', $where) : '';
        $total = (int)self::val("SELECT COUNT(*) FROM repairs $w", $p);
        $offset = ($page - 1) * $limit;
        $rows = self::all("SELECT * FROM repairs $w ORDER BY CASE WHEN status IN ('delivered','cancelled') THEN 1 ELSE 0 END, COALESCE(appointment, created_at) LIMIT $limit OFFSET $offset", $p);
        $today = substr(self::iraqNow(), 0, 10);
        $pre = self::preload($rows);
        $imeis = array_values(array_unique(array_filter(array_column($rows, 'imei'))));
        $prior = [];
        if ($imeis) foreach (self::all("SELECT id, imei, code, service_label, warranty_until FROM repairs WHERE status = 'delivered' AND warranty_until >= ? AND imei IN (" . self::marks($imeis) . ') ORDER BY id DESC', array_merge([$today], $imeis)) as $x) $prior[$x['imei']][] = $x;
        $items = array_map(function ($r) use ($pre, $prior) {
            $claim = null;
            foreach ($prior[$r['imei']] ?? [] as $x) if ((int)$x['id'] !== (int)$r['id']) { $claim = ['code' => $x['code'], 'service_label' => $x['service_label'], 'warranty_until' => $x['warranty_until']]; break; }
            $o = self::out($r, false, $pre) + ['warranty_claim' => $claim];
            $o['awaiting_reply'] = $o['comments'] && end($o['comments'])['author'] === 'customer';
            return $o;
        }, $rows);
        return \App\Core\Paginator::result($items, $total, $page, $limit);
    }

    public static function update(array $r, array $b, string $by): string
    {
        $status = in_array($b['status'] ?? '', self::STATUSES, true) ? $b['status'] : $r['status'];
        if ($r['status'] === 'delivered' && $status !== 'delivered') throw new HttpException(409, 'repair_closed');
        $photos = $r['photos'];
        if (is_array($b['photos'] ?? null)) $photos = json_enc(array_slice(array_values(array_filter(array_map(fn($x) => tostr($x, 300), $b['photos']), fn($x) => strncmp($x, '/uploads/', 9) === 0)), 0, 12));
        $final = array_key_exists('final_price', $b) && $b['final_price'] !== '' && $b['final_price'] !== null ? max(0, toint($b['final_price'])) : $r['final_price'];
        $until = $r['warranty_until'];
        if ($status === 'delivered' && $r['status'] !== 'delivered' && $r['extra_status'] !== 'rejected' && $r['warranty_days'] > 0) $until = gmdate('Y-m-d', time() + self::IRAQ_OFFSET + $r['warranty_days'] * 86400);
        self::tx(function () use ($r, $b, $status, $final, $photos, $until, $by) {
            self::run("UPDATE repairs SET status = ?, technician = ?, imei = ?, final_price = ?, parts_cost = ?, photos = ?, old_part_returned = ?, warranty_until = ?, updated_at = UTC_TIMESTAMP(),
                delivered_at = CASE WHEN ? = 'delivered' AND delivered_at IS NULL THEN UTC_TIMESTAMP() ELSE delivered_at END WHERE id = ?", [
                $status, array_key_exists('technician', $b) ? tostr($b['technician'], 60) : $r['technician'], array_key_exists('imei', $b) ? (tostr($b['imei'], 20) ?: null) : $r['imei'],
                $final, array_key_exists('parts_cost', $b) && $b['parts_cost'] !== '' && $b['parts_cost'] !== null ? max(0, toint($b['parts_cost'])) : $r['parts_cost'], $photos,
                array_key_exists('old_part_returned', $b) ? ($b['old_part_returned'] ? 1 : 0) : $r['old_part_returned'], $until, $status, $r['id']]);
            if ($status !== $r['status'] || !empty($b['note'])) self::event((int)$r['id'], $status, tostr($b['note'] ?? '', 300) ?: null, $by);
        });
        return $status;
    }

    public static function askExtra(array $r, $price, $note, string $by): int
    {
        $price = max(0, toint($price)); $note = tostr($note, 300);
        if (!$price || $note === '') throw new HttpException(422, 'invalid_input', ['fields' => !$price ? ['price'] : ['note']]);
        self::tx(function () use ($r, $price, $note, $by) {
            self::run("UPDATE repairs SET extra_price = ?, extra_note = ?, extra_status = 'pending', status = 'awaiting_approval', unread_reply = 1, updated_at = UTC_TIMESTAMP() WHERE id = ?", [$price, $note, $r['id']]);
            self::event((int)$r['id'], 'awaiting_approval', "+$price: $note", $by);
        });
        return $price;
    }

    public static function priceValues(array $b): array
    {
        $n = fn($x) => $x === '' || $x === null ? null : max(0, toint($x));
        $v = ['service_id' => toint($b['service_id'] ?? 0), 'brand' => tostr($b['brand'] ?? '', 40), 'model' => tostr($b['model'] ?? '', 80), 'price_original' => $n($b['price_original'] ?? null), 'price_copy' => $n($b['price_copy'] ?? null),
            'duration_min' => max(5, toint($b['duration_min'] ?? 60, 60)), 'warranty_original' => max(0, toint($b['warranty_original'] ?? 90, 90)), 'warranty_copy' => max(0, toint($b['warranty_copy'] ?? 30, 30)), 'active' => ($b['active'] ?? null) === false ? 0 : 1];
        if (!$v['service_id'] || $v['brand'] === '' || $v['model'] === '') throw new HttpException(422, 'invalid_input');
        return $v;
    }
}
