<?php
namespace App\Controllers\Admin;

use App\Core\Controller;
use App\Core\HttpException;
use App\Core\Model;
use App\Core\RateLimiter;
use App\Models\AuditLog;
use App\Models\Product;
use App\Models\Setting;
use App\Services\CacheService;
use App\Services\OtpiqService;
use App\Services\TelegramService;

/** Admin → Settings: store, delivery zones, OTPIQ, Telegram, SEO, maintenance. Secrets are masked on the way out. */
final class SettingController extends Controller
{
    /** Staff who can't edit settings still read them (product forms); only the owner sees the cron key and URL. */
    public function show(): array
    {
        $s = Setting::forAdmin();
        if ($this->user()['role'] === 'admin') {
            $url = \App\Core\Url::to('api/cron?key=' . ($s['cron_secret_key'] ?? ''));
            $s['cron_url'] = $url;
            $s['cron_command'] = 'wget -q -O /dev/null "' . $url . '"';
        } else unset($s['cron_secret_key'], $s['analytics_secret']);
        // a seller only needs what the product form uses
        if ($this->user()['role'] === 'seller') $s = array_intersect_key($s, array_flip(['usd_rate', 'usd_round', 'variant_presets', 'pos_max_discount_pct', 'store_name', 'used_default_warranty_days']));
        return $s;
    }

    public function update(): array
    {
        $before = Setting::values(true); $changed = []; $b = $this->req->body;
        if (array_key_exists('delivery_zones', $b)) {
            $zones = is_string($b['delivery_zones']) ? json_decode($b['delivery_zones'], true) : $b['delivery_zones'];
            if (!is_array($zones) || ($zones && !array_is_list($zones))) throw new HttpException(422, 'invalid_input', ['fields' => ['delivery_zones']]);
            $clean = array_values(array_filter(array_map(fn($z) => ['name' => tostr($z['name'] ?? '', 60), 'fee' => max(0, toint($z['fee'] ?? 0)), 'eta' => tostr($z['eta'] ?? '', 40)], array_slice($zones, 0, 100)), fn($z) => $z['name'] !== ''));
            $b['delivery_zones'] = json_enc($clean);
            $b['cities'] = implode(',', array_column($clean, 'name'));
        }
        if (isset($b['otpiq_provider']) && !in_array($b['otpiq_provider'], OtpiqService::PROVIDERS, true)) throw new HttpException(422, 'invalid_input', ['fields' => ['otpiq_provider']]);
        if (isset($b['telegram_lang']) && !in_array($b['telegram_lang'], ['ku', 'ar', 'en'], true)) throw new HttpException(422, 'invalid_input', ['fields' => ['telegram_lang']]);
        if (isset($b['default_lang']) && !in_array($b['default_lang'], ['ku', 'ar', 'en'], true)) throw new HttpException(422, 'invalid_input', ['fields' => ['default_lang']]);
        foreach (array_merge(Setting::PUBLIC, Setting::PRIVATE) as $k) {
            if (!array_key_exists($k, $b)) continue;
            $v = tostr($b[$k], 5000);
            if (isset(Setting::RANGES[$k])) { [$lo, $hi] = Setting::RANGES[$k]; $v = (string)max($lo, min($hi, toint($v, $lo))); }
            if ($k === 'referral_reward_type' && !in_array($v, ['fixed', 'percent'], true)) throw new HttpException(422, 'invalid_input', ['fields' => [$k]]);
            if ($k === 'search_synonyms' && $v !== '' && !is_array(json_decode($v, true))) throw new HttpException(422, 'invalid_input', ['fields' => [$k]]);
            if ($k === 'cron_secret_key' && !preg_match('/^[a-f0-9]{24,64}$/', $v)) throw new HttpException(422, 'invalid_input', ['fields' => [$k]]);
            if (in_array($k, Setting::SECRETS, true) && str_starts_with($v, Setting::MASK)) continue; // masked = unchanged
            if (($before[$k] ?? '') === $v) continue;
            $changed[$k] = in_array($k, Setting::SECRETS, true) ? ['***', '***'] : [$before[$k] ?? '', $v];
            Setting::set($k, $v);
        }
        if ($changed) AuditLog::add($this->req, 'settings_update', array_combine(array_keys($changed), array_map(fn($k, $c) => $k === 'cron_secret_key' ? ['***', '***'] : $c, array_keys($changed), $changed)));
        if (isset($changed['usd_rate']) || isset($changed['usd_round'])) {
            $n = Model::tx(fn() => Product::repriceUsd());
            if ($n) AuditLog::add($this->req, 'usd_reprice', ['products' => $n, 'rate' => Setting::get('usd_rate')]);
        }
        return $this->show();
    }

    /** Admin → Settings → Speed: cache size and the "Clear cache" button. */
    public function cache(): array { return CacheService::stats(); }
    public function clearCache(): array
    {
        $n = CacheService::clear();
        AuditLog::add($this->req, 'cache_clear', ['files' => $n]);
        return ['cleared' => $n] + CacheService::stats();
    }

    /** "Send test OTP" — a real code to the given phone with the saved OTPIQ key / provider. */
    public function testOtp(): array
    {
        RateLimiter::throttle(["otpiq_test:{$this->uid()}"]);
        return OtpiqService::test((string)$this->in('phone', ''));
    }

    /** "Send test Telegram message" — with the token/chat typed in the form, or the saved ones. */
    public function testTelegram(): array
    {
        $token = tostr($this->in('telegram_bot_token', ''), 200);
        if (str_starts_with($token, Setting::MASK)) $token = '';
        return TelegramService::test($token, tostr($this->in('telegram_chat_id', ''), 60));
    }

    /** "Find chat id" — lists the chats that recently wrote to the bot (token typed in the form, or the saved one). */
    public function findTelegramChat(): array
    {
        RateLimiter::throttle(["tg_find:{$this->uid()}"]);
        $token = tostr($this->in('telegram_bot_token', ''), 200);
        if ($token === '' || str_starts_with($token, Setting::MASK)) $token = Setting::get('telegram_bot_token');
        return TelegramService::findChats($token);
    }
}
