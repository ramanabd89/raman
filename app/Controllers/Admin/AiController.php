<?php
namespace App\Controllers\Admin;

use App\Core\Controller;
use App\Core\HttpException;
use App\Core\Model;
use App\Models\AuditLog;
use App\Models\Product;
use App\Models\Setting;
use App\Services\AiService;
use App\Services\ImageUploadService;

/**
 * Admin → AI assistant (OpenRouter): compare phones, write product descriptions, and free questions.
 * The owner sets the key and the model in Settings; staff may use it when "ai_staff" is on, within the daily limit.
 */
final class AiController extends Controller
{
    private function lang(): string { $l = (string)$this->in('lang', $this->qs('lang', 'ar')); return isset(AiService::LANGS[$l]) ? $l : 'ar'; }
    private function ownerOnly(): void { if (($this->user()['role'] ?? '') !== 'admin') throw new HttpException(403, 'forbidden'); }

    /** What the assistant page needs to know before showing anything. */
    public function status(): array
    {
        $u = $this->user();
        $limit = Setting::int('ai_daily_limit', 100);
        $out = ['enabled' => Setting::on('ai_enabled'), 'has_key' => AiService::key() !== '', 'configured' => AiService::configured(),
            'allowed' => AiService::allowed($u), 'model' => AiService::model(), 'used_today' => AiService::usedToday($this->uid()),
            'limit' => ($u['role'] ?? '') === 'admin' ? 0 : $limit, 'is_owner' => ($u['role'] ?? '') === 'admin'];
        if (in_array($u['role'] ?? '', ['admin', 'manager'], true)) {
            [$from, $to] = baghdad_range(baghdad_today());
            $since = gmdate('Y-m-d H:i:s', time() - 30 * 86400);
            $out['usage'] = [
                'today' => (int)Model::val('SELECT COUNT(*) FROM ai_log WHERE created_at >= ? AND created_at < ?', [$from, $to]),
                'month' => (int)Model::val('SELECT COUNT(*) FROM ai_log WHERE created_at >= ?', [$since]),
                'month_cost' => round((float)Model::val('SELECT COALESCE(SUM(cost),0) FROM ai_log WHERE created_at >= ?', [$since]), 4),
            ];
        }
        return $out;
    }

    /** Models to pick from in Settings (owner only). */
    public function models(): array { $this->ownerOnly(); return ['items' => AiService::models(), 'current' => Setting::get('ai_model')]; }

    /** "Test" button in Settings: the key and model typed in the form (or the saved ones). */
    public function test(): array
    {
        $this->ownerOnly();
        \App\Core\RateLimiter::throttle(["ai_test:{$this->uid()}"]);
        $key = trim(tostr($this->in('key', ''), 300));
        if ($key === '' || str_starts_with($key, Setting::MASK)) $key = AiService::key();
        if ($key === '') throw new HttpException(422, 'ai_no_key');
        $model = trim(tostr($this->in('model', ''), 120));
        if ($model === '') $model = AiService::model();
        if (!AiService::validModel($model)) throw new HttpException(422, 'ai_bad_model');
        @set_time_limit(100);
        $r = AiService::complete([['role' => 'user', 'content' => 'Reply with exactly: OK']], 400, $model, $key, 0, true); // room for models that think first; any answer proves key + credit work
        AiService::log($this->uid(), 'test', $r);
        return ['ok' => true, 'model' => $r['model'], 'reply' => mb_substr($r['text'], 0, 60), 'cost' => $r['cost']];
    }

    /** Product picker on the assistant page (any staff with access; no cost prices). */
    public function products(): array
    {
        $q = tostr($this->qs('q', ''), 80);
        $list = Product::list(['q' => $q, 'limit' => 20, 'sort' => $q !== '' ? 'foryou' : 'popular'], true);
        return array_map(fn($p) => ['id' => (int)$p['id'], 'name_ku' => $p['name_ku'], 'name_ar' => $p['name_ar'], 'name_en' => $p['name_en'], 'brand' => $p['brand'],
            'price' => (int)$p['price'], 'stock' => (int)$p['stock'], 'is_used' => (bool)($p['is_used'] ?? false), 'image' => $p['thumb'] ?? ImageUploadService::thumb($p['image'] ?? null)], $list);
    }

    private function run(string $task, array $messages, int $maxTokens): array
    {
        AiService::guard($this->user());
        @set_time_limit(120);
        try { $r = AiService::complete($messages, $maxTokens); }
        catch (HttpException $e) { AiService::log($this->uid(), $task, ['model' => AiService::model()], false); throw $e; }
        AiService::log($this->uid(), $task, $r);
        return ['text' => $r['text'], 'model' => $r['model'], 'cost' => $r['cost'], 'used_today' => AiService::usedToday($this->uid())];
    }

    private function names(): array
    {
        $n = array_map(fn($x) => trim(tostr(is_scalar($x) ? (string)$x : '', 80)), (array)$this->in('names', []));
        return array_slice(array_values(array_unique(array_filter($n, fn($x) => $x !== ''))), 0, 4);
    }

    /** Compare 2–4 phones: from our catalog and/or typed model names. */
    public function compare(): array
    {
        $lang = $this->lang();
        [$found, $data] = AiService::storeData(array_slice((array)$this->in('ids', []), 0, 4), $lang);
        $names = $this->names();
        if (count($found) + count($names) < 2) throw new HttpException(422, 'ai_pick_two');
        if (count($found) + count($names) > 5) throw new HttpException(422, 'ai_too_many');
        $focus = trim(tostr($this->in('focus', ''), 300));
        $list = array_merge(array_map(fn($p) => 'Product #' . $p['id'] . ' from STORE DATA', $found), array_map(fn($n) => "\"$n\" (not in our shop data — use general knowledge, no price)", $names));
        $prompt = "Compare these phones for a customer standing in our shop:\n- " . implode("\n- ", $list) . "\n\n"
            . "Give:\n1. A table of the key differences: screen, chip / performance, cameras, battery and charging, RAM / storage, 5G, software updates, and our price.\n"
            . "2. The strong points of each one (short bullets).\n3. Who each phone suits best.\n4. A clear recommendation and value for money, using our prices.\n"
            . '5. Two or three sentences the seller can say to the customer.'
            . ($focus !== '' ? "\n\nThe customer cares most about: $focus" : '');
        return $this->run('compare', [['role' => 'system', 'content' => AiService::system($lang)], ['role' => 'user', 'content' => trim($data . "\n\n" . $prompt)]], 1800);
    }

    /** Write an online store description for one product. */
    public function describe(): array
    {
        $lang = $this->lang();
        [$found, $data] = AiService::storeData([$this->in('id', 0)], $lang);
        if (!$found) throw new HttpException(404, 'not_found');
        $tone = trim(tostr($this->in('note', ''), 300));
        $prompt = "Write the online store description of Product #{$found[0]['id']}.\n"
            . "- One short opening sentence, then 4–6 bullet points (\"• \") with what it is best at and its key specs, then one sentence on who it suits.\n"
            . "- Do not mention prices or stock (they change). No headings, no Markdown tables, no emojis, no made-up claims.\n- Under 120 words."
            . ($tone !== '' ? "\n- Also: $tone" : '');
        return $this->run('describe', [['role' => 'system', 'content' => AiService::system($lang)], ['role' => 'user', 'content' => $data . "\n\n" . $prompt]], 700);
    }

    /** Free conversation; optional products from the catalog as context. */
    public function chat(): array
    {
        $lang = $this->lang();
        $msgs = [];
        foreach (array_slice((array)$this->in('messages', []), -16) as $m) {
            if (!is_array($m) || !in_array($m['role'] ?? '', ['user', 'assistant'], true)) continue;
            $c = trim(tostr(is_scalar($m['content'] ?? null) ? (string)$m['content'] : '', 6000));
            if ($c !== '') $msgs[] = ['role' => $m['role'], 'content' => $c];
        }
        if (!$msgs || end($msgs)['role'] !== 'user') throw new HttpException(422, 'invalid_input', ['fields' => ['messages']]);
        [, $data] = AiService::storeData(array_slice((array)$this->in('ids', []), 0, 6), $lang);
        $system = AiService::system($lang) . ($data !== '' ? "\n\n" . $data : '');
        return $this->run('chat', array_merge([['role' => 'system', 'content' => $system]], $msgs), 1500);
    }
}
