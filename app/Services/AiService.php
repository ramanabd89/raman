<?php
namespace App\Services;

use App\Core\HttpException;
use App\Core\Model;
use App\Core\Url;
use App\Models\Product;
use App\Models\Setting;

/**
 * The admin's AI assistant through OpenRouter (one API key, many models).
 * Settings: ai_enabled, openrouter_api_key (secret), ai_model, ai_daily_limit (per staff account, 0 = no limit), ai_staff (staff besides owner/manager may use it).
 * Every request is logged in ai_log (tokens and cost) so the owner sees the spend.
 * Shop facts (prices, stock, options) are taken from the database and handed to the model; it is told never to invent them.
 */
final class AiService
{
    public const DEFAULT_MODEL = 'openrouter/auto';
    public const LANGS = ['ku' => 'Central Kurdish (Sorani, Arabic script)', 'ar' => 'Arabic (simple, clear Modern Standard Arabic that Iraqis read easily)', 'en' => 'English'];

    private static function base(): string { return rtrim(getenv('RP_OPENROUTER_URL') ?: 'https://openrouter.ai/api/v1', '/'); }
    public static function key(): string { return trim(Setting::get('openrouter_api_key')); }
    public static function model(): string { $m = trim(Setting::get('ai_model')); return self::validModel($m) ? $m : self::DEFAULT_MODEL; }
    public static function validModel(string $m): bool { return $m !== '' && strlen($m) <= 120 && (bool)preg_match('#^[A-Za-z0-9._:/~-]+$#', $m); }
    public static function configured(): bool { return Setting::on('ai_enabled') && self::key() !== ''; }

    /** May this staff account use the assistant? */
    public static function allowed(array $user): bool
    {
        return in_array($user['role'] ?? '', ['admin', 'manager'], true) || Setting::get('ai_staff', '1') === '1';
    }

    public static function usedToday(int $uid): int
    {
        [$from, $to] = baghdad_range(baghdad_today());
        return (int)Model::val('SELECT COUNT(*) FROM ai_log WHERE user_id = ? AND created_at >= ? AND created_at < ?', [$uid, $from, $to]);
    }

    /** Throws unless this user may send one more request now. */
    public static function guard(array $user): void
    {
        if (!self::configured()) throw new HttpException(503, 'ai_disabled');
        if (!self::allowed($user)) throw new HttpException(403, 'ai_not_allowed');
        $limit = Setting::int('ai_daily_limit', 100);
        if (($user['role'] ?? '') !== 'admin' && $limit > 0 && self::usedToday((int)$user['id']) >= $limit) throw new HttpException(429, 'ai_daily_limit', ['limit' => $limit]);
    }

    private static function headers(string $key): array
    {
        $title = trim(preg_replace('/[^\x20-\x7E]/', '', Setting::get('store_name', ''))) ?: 'RamanPhone'; // headers are ASCII only
        return ['Content-Type: application/json', 'Authorization: Bearer ' . $key, 'HTTP-Referer: ' . Url::to(''), 'X-Title: ' . $title];
    }

    /** OpenRouter's answer to an error → our code. */
    private static function errorCode(int $status, string $body, string $model = ''): string
    {
        $msg = strtolower((string)(json_decode($body, true)['error']['message'] ?? $body));
        if ($status === 0) return 'ai_network';
        if ($status === 401 || $status === 403 && str_contains($msg, 'key')) return 'ai_bad_key';
        if ($status === 402 || str_contains($msg, 'credit')) return 'ai_no_credit';
        if ($status === 429) return str_ends_with($model, ':free') ? 'ai_free_busy' : 'ai_rate_limited'; // free models are throttled hard by OpenRouter
        if (($status === 400 || $status === 404) && (str_contains($msg, 'model') || str_contains($msg, 'endpoint'))) return 'ai_bad_model';
        return 'ai_failed';
    }

    /**
     * One chat completion. $messages: [['role' => system|user|assistant, 'content' => string], ...]
     * @return array{text:string,model:string,tokens_in:int,tokens_out:int,cost:float}
     */
    public static function complete(array $messages, int $maxTokens = 1500, ?string $model = null, ?string $key = null, float $temperature = 0.4, bool $allowEmpty = false): array
    {
        $key = $key ?? self::key();
        $model = $model ?? self::model();
        if ($key === '') throw new HttpException(503, 'ai_disabled');
        $body = json_encode(['model' => $model, 'messages' => $messages, 'max_tokens' => $maxTokens, 'temperature' => $temperature, 'usage' => ['include' => true]],
            JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        $t0 = microtime(true);
        [$st, $res] = HttpClient::post(self::base() . '/chat/completions', self::headers($key), $body, 90);
        // a slow answer can outlive MySQL's idle timeout: start a fresh link for the writes that follow
        if (microtime(true) - $t0 > 10 && !\App\Config\Database::inTransactionSafe()) \App\Config\Database::reset();
        $j = json_decode($res, true);
        if ($st < 200 || $st >= 300 || !is_array($j) || isset($j['error'])) {
            $code = self::errorCode($st >= 200 && $st < 300 ? (int)($j['error']['code'] ?? 500) : $st, $res, $model);
            error_log('[RamanPhone] OpenRouter ' . $st . ': ' . substr(is_array($j) ? json_encode($j['error'] ?? $j) : $res, 0, 300));
            throw new HttpException($code === 'ai_network' ? 504 : 502, $code);
        }
        $text = trim((string)($j['choices'][0]['message']['content'] ?? ''));
        if ($text === '' && !$allowEmpty) throw new HttpException(502, 'ai_empty'); // e.g. a thinking model spent every token on reasoning
        $u = $j['usage'] ?? [];
        return ['text' => $text, 'model' => (string)($j['model'] ?? $model), 'tokens_in' => (int)($u['prompt_tokens'] ?? 0),
            'tokens_out' => (int)($u['completion_tokens'] ?? 0), 'cost' => (float)($u['cost'] ?? 0)];
    }

    public static function log(int $uid, string $task, array $r, bool $ok = true): void
    {
        Model::run('INSERT INTO ai_log(user_id, task, model, tokens_in, tokens_out, cost, ok) VALUES(?,?,?,?,?,?,?)',
            [$uid ?: null, $task, substr($r['model'] ?? '', 0, 120), $r['tokens_in'] ?? 0, $r['tokens_out'] ?? 0, $r['cost'] ?? 0, $ok ? 1 : 0]);
    }

    /** Models OpenRouter offers (text output), cheapest first; cached for 6 hours. */
    public static function models(): array
    {
        return CacheService::remember('ai', 'models', 21600, function () {
            [$st, $res] = HttpClient::get(self::base() . '/models', ['Accept: application/json'], 15);
            $j = json_decode($res, true);
            if ($st !== 200 || !isset($j['data']) || !is_array($j['data'])) throw new HttpException(502, $st === 0 ? 'ai_network' : 'ai_failed');
            $out = [];
            foreach ($j['data'] as $m) {
                $id = (string)($m['id'] ?? '');
                if (!self::validModel($id)) continue;
                $mods = $m['architecture']['output_modalities'] ?? ['text'];
                if (is_array($mods) && !in_array('text', $mods, true)) continue;
                $in = (float)($m['pricing']['prompt'] ?? 0) * 1e6; $outp = (float)($m['pricing']['completion'] ?? 0) * 1e6;
                if ($in < 0 || $outp < 0) continue; // "-1" = variable price (routers)
                $out[] = ['id' => $id, 'name' => mb_substr((string)($m['name'] ?? $id), 0, 80), 'in' => round($in, 3), 'out' => round($outp, 3), 'ctx' => (int)($m['context_length'] ?? 0)];
            }
            usort($out, fn($a, $b) => [$a['in'] + $a['out'], $a['id']] <=> [$b['in'] + $b['out'], $b['id']]);
            return $out;
        });
    }

    /** The rules every answer follows. */
    public static function system(string $lang): string
    {
        $store = Setting::get('store_name', 'RamanPhone');
        $city = Setting::get('store_city', '') ?: 'Iraq';
        return "You are the in-house assistant of \"$store\", a mobile phone and accessories shop in $city, Iraq. You help the owner and the sales staff.\n"
            . 'Always answer in ' . (self::LANGS[$lang] ?? self::LANGS['ar']) . ". Be practical, concise and honest.\n"
            . "Prices are in Iraqi dinar (IQD). Shop facts — our prices, stock, storage options, condition of used phones — come ONLY from the STORE DATA blocks; never invent or guess them. If something is not in STORE DATA, say we don't have it listed.\n"
            . "For technical specifications that STORE DATA doesn't give, use your general knowledge; if you are not sure (for example a model newer than your knowledge), say so clearly instead of guessing.\n"
            . 'Format with Markdown: short headings, bullet lists, and tables for comparisons. No long introductions.';
    }

    /** One product as compact text for the model (no cost prices). */
    public static function productText(array $p, string $lang): string
    {
        $p = Product::out($p, true);
        $name = trim((string)($p['name_' . $lang] ?? '')) ?: (trim((string)($p['name_en'] ?? '')) ?: (string)$p['name_ku']);
        $parts = ["[Product #{$p['id']}] $name"];
        if (!empty($p['name_en']) && $p['name_en'] !== $name) $parts[] = "English name: {$p['name_en']}";
        if (!empty($p['brand'])) $parts[] = "brand: {$p['brand']}";
        if (!empty($p['model_code'])) $parts[] = "model code: {$p['model_code']}";
        $parts[] = 'our price: ' . iqd($p['price']) . ' IQD' . (!empty($p['old_price']) && $p['old_price'] > $p['price'] ? ' (was ' . iqd($p['old_price']) . ')' : '');
        $parts[] = 'in stock: ' . (int)$p['stock'] . (empty($p['active']) ? ' (hidden from the online store)' : '');
        if (!empty($p['is_used'])) {
            $u = ['used / refurbished'];
            if (!empty($p['condition_grade'])) $u[] = "grade {$p['condition_grade']}";
            if (!empty($p['battery_health'])) $u[] = "battery health {$p['battery_health']}%";
            $u[] = !empty($p['has_box']) ? 'with box' : 'no box';
            $u[] = !empty($p['has_charger']) ? 'with charger' : 'no charger';
            if (!empty($p['used_warranty_days'])) $u[] = "shop warranty {$p['used_warranty_days']} days";
            $parts[] = 'condition: ' . implode(', ', $u);
        } else $parts[] = 'condition: new';
        $variants = Product::variants((int)$p['id']);
        if ($variants) $parts[] = 'options: ' . implode('; ', array_map(fn($v) => "{$v['label']} — " . iqd($v['price']) . ' IQD (stock ' . (int)$v['stock'] . ')', array_slice($variants, 0, 12)));
        $a = (array)$p['attrs'];
        $map = ['ram' => ['RAM', ' GB'], 'storage' => ['storage', ' GB'], 'battery' => ['battery', ' mAh'], 'camera' => ['main camera', ' MP'], 'screen' => ['screen', '"'], 'charging' => ['charging', ' W'], 'os' => ['OS', ''], 'tier' => ['class', '']];
        $kd = [];
        foreach ($map as $k => [$l, $unit]) if (isset($a[$k]) && $a[$k] !== '' && $a[$k] !== null) $kd[] = "$l {$a[$k]}$unit";
        if (isset($a['g5'])) $kd[] = '5G ' . ($a['g5'] ? 'yes' : 'no');
        if ($kd) $parts[] = 'key data: ' . implode(', ', $kd);
        if (!empty($p['specs'])) $parts[] = 'specs: ' . mb_substr(json_enc($p['specs']), 0, 1200);
        if (!empty($p['rating_count'])) $parts[] = "customer rating {$p['rating_avg']}/5 ({$p['rating_count']} reviews)";
        $parts[] = "sold so far: {$p['sold']}";
        $desc = trim(strip_tags((string)($p['desc_' . $lang] ?? '') ?: (string)($p['desc_en'] ?? '')));
        if ($desc !== '') $parts[] = 'our description: ' . mb_substr(preg_replace('/\s+/u', ' ', $desc), 0, 500);
        return implode(' | ', $parts);
    }

    /** STORE DATA block for a few products (ids in the order given, unknown ids skipped). */
    public static function storeData(array $ids, string $lang): array
    {
        $ids = array_values(array_unique(array_filter(array_map('toint', $ids), fn($x) => $x > 0)));
        if (!$ids) return [[], ''];
        $rows = Model::all('SELECT * FROM products WHERE id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids);
        $by = array_column($rows, null, 'id');
        $found = array_values(array_filter(array_map(fn($id) => $by[$id] ?? null, $ids)));
        if (!$found) return [[], ''];
        return [$found, "STORE DATA (our shop):\n" . implode("\n", array_map(fn($p) => self::productText($p, $lang), $found))];
    }
}
