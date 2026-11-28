<?php
/** @var array $categories @var array $products @var array $banners */
use App\Core\Lang;
use App\Models\Category;
use App\Services\SeoService;
$l = Lang::current();
?>
<div class="container ssr">
  <h1 class="ssr-title"><?= e(__('seo.home_title', ['store' => SeoService::store()])) ?></h1>
  <p class="ssr-lead"><?= e(__('seo.home_desc')) ?></p>
  <nav class="ssr-cats" aria-label="<?= e(__('page.categories')) ?>">
    <?php foreach ($categories as $c): ?><a href="<?= e(path("$l/category/" . Category::urlKey($c))) ?>"><?= e(SeoService::L($c, 'name')) ?></a><?php endforeach; ?>
    <?php if (\App\Models\Setting::on('repair_enabled')): ?><a href="<?= e(path("$l/repair")) ?>"><?= e(__('page.repair')) ?></a><?php endif; ?>
    <?php if (\App\Models\Setting::on('tradein_enabled')): ?><a href="<?= e(path("$l/tradein")) ?>"><?= e(__('page.tradein')) ?></a><?php endif; ?>
    <a href="<?= e(path("$l/finder")) ?>"><?= e(__('page.finder')) ?></a>
    <?php if (\App\Models\Setting::get('used_enabled', '1') !== '0'): ?><a href="<?= e(path("$l/used")) ?>"><?= e(__('page.used')) ?></a><?php endif; ?>
    <?php if (\App\Models\Setting::get('accessories_enabled', '1') !== '0'): ?><a href="<?= e(path("$l/accessories-finder")) ?>"><?= e(__('page.accessories-finder')) ?></a><?php endif; ?>
  </nav>
  <h2 class="section-title"><?= e(__('page.featured')) ?></h2>
  <div class="grid"><?php foreach ($products as $p) require __DIR__ . '/_card.php'; ?></div>
  <?php if (!empty($used)): ?>
    <h2 class="section-title"><a href="<?= e(path("$l/used")) ?>"><?= e(__('page.used')) ?></a></h2>
    <div class="grid"><?php foreach ($used as $p) require __DIR__ . '/_card.php'; ?></div>
  <?php endif; ?>
</div>
