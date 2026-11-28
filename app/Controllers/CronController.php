<?php
namespace App\Controllers;

use App\Core\Controller;
use App\Core\HttpException;
use App\Models\Setting;
use App\Services\BackupService;

/**
 * Daily jobs for Hostinger Cron: GET /api/cron?key=<cron_secret_key> (shown with a copyable command in Admin → Settings).
 * Backup, old-row pruning and cache sweep. The key is compared in constant time; a wrong key is a 403.
 */
final class CronController extends Controller
{
    public function run(): array
    {
        $key = Setting::get('cron_secret_key');
        if ($key === '' || !hash_equals($key, (string)$this->qs('key', ''))) throw new HttpException(403, 'forbidden');
        \App\Core\RateLimiter::gate('cron', 6, 3600);
        $done = BackupService::housekeeping();
        Setting::set('last_cron_at', gmdate('Y-m-d H:i:s'));
        return ['ok' => true, 'at' => gmdate('c')] + $done;
    }
}
