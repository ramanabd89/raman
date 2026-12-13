<?php use App\Core\Url; use App\Config\Config;
// the panel language is known before the page draws (cookie set by the language buttons): no left/right flash
$al = in_array($_COOKIE['rp_adm_lang'] ?? '', ['ar', 'ku', 'en'], true) ? $_COOKIE['rp_adm_lang'] : (in_array($_COOKIE['rp_lang'] ?? '', ['ar', 'ku', 'en'], true) ? $_COOKIE['rp_lang'] : 'ar');
?><!doctype html>
<html lang="<?= ['ar' => 'ar', 'ku' => 'ckb', 'en' => 'en'][$al] ?>" dir="<?= $al === 'en' ? 'ltr' : 'rtl' ?>" data-adm-lang="<?= e($al) ?>">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#F7F8FA">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="apple-mobile-web-app-title" content="Admin">
  <link rel="manifest" href="<?= e(Url::base() . Config::adminPath() . '/manifest.webmanifest') ?>">
  <link rel="apple-touch-icon" href="<?= e(path('img/icon-192.png')) ?>">
  <meta name="robots" content="noindex, nofollow">
  <meta name="rp-base" content="<?= e(Url::base()) ?>">
  <title>Admin</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;700;800&display=swap" rel="stylesheet">
  <link rel="icon" href="<?= e(path('favicon.svg')) ?>" type="image/svg+xml">
  <link rel="stylesheet" href="<?= e(asset('css/style.css')) ?>">
  <link rel="stylesheet" href="<?= e(asset('admin/admin.css')) ?>">
  <link rel="stylesheet" href="<?= e(asset('admin/mobile.css')) ?>">
</head>
<body>
  <div id="root"></div>
  <div class="toast" id="toast"></div>
  <script src="<?= e(asset('vendor/qrcode/qrcode.js')) ?>" defer></script>
  <script src="<?= e(asset('admin/i18n.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/core.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/dashboard.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/orders.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/products.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/catalog.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/repairs.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/settings.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/pos.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/ai.js')) ?>"></script>
  <script src="<?= e(asset('admin/js/main.js')) ?>"></script>
</body>
</html>
