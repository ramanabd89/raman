<?php
namespace App\Core;

use App\Config\Config;
use App\Controllers\SeoController;
use App\Models\Setting;
use App\Services\BackupService;
use App\Services\CacheService;
use Throwable;

/** Request lifecycle: config check → headers → schema upgrade → language → session → API router or server-rendered page. */
final class Kernel
{
    public static function run(): void
    {
        if (!Config::exists()) {
            http_response_code(503);
            if (strncmp(Url::requestPath(), '/api/', 5) === 0) Response::json(['error' => 'not_configured', 'message' => 'Copy config.sample.php to config.php with your MySQL details and import database/ramanphone.sql.'], 503);
            Response::html('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Configuration required</title><body style="font-family:sans-serif;max-width:560px;margin:60px auto;padding:0 16px;line-height:1.7"><h2>Store configuration missing</h2><p>1. Import <code>database/ramanphone.sql</code> into your MySQL database in phpMyAdmin.<br>2. Copy <code>config.sample.php</code> to <code>config.php</code> and fill in your Hostinger database credentials.</p></body>', 503, true);
        }
        Response::securityHeaders();
        $isApi = strncmp(Url::requestPath(), '/api/', 5) === 0;
        try {
            Migrator::run();
            Lang::set(Lang::detect(Setting::get('default_lang', 'ku')));
            $req = new Request();
            Auth::load($req);
            Csrf::token();
            BackupService::fallback($req->user); // daily jobs run from cron; staff requests are the fallback, visitors never wait
            if ($isApi) {
                $router = require APP . '/routes.php';
                $data = $router->dispatch($req);
                CacheService::afterWrite($req->method, $req->path); // drop cached catalogue/settings the change made stale
                Response::json($data);
            }
            (new SeoController($req))->handle();
        } catch (HttpException $e) {
            if ($isApi) Response::json(['error' => $e->errCode, 'message' => Lang::has('err.' . $e->errCode) ? __('err.' . $e->errCode, array_filter($e->extra, 'is_scalar')) : __('err.generic')] + $e->extra, $e->status);
            SeoController::errorPage($e->status);
        } catch (Throwable $e) {
            error_log('[RamanPhone] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
            $debug = Config::isProd() ? [] : ['debug' => $e->getMessage(), 'at' => basename($e->getFile()) . ':' . $e->getLine()];
            if ($isApi) Response::json(['error' => 'server_error', 'message' => __('err.server_error')] + $debug, 500);
            SeoController::errorPage(500);
        }
    }
}
