<?php
/** @var array $p one product (Product::out) */
use App\Core\Lang;
use App\Models\Product;
use App\Services\SeoService;
$img = $p['thumb'] ?? \App\Services\ImageUploadService::thumb($p['image'] ?? null) ?? '';
$src = preg_match('#^https?://#', (string)$img) ? $img : path((string)($img ?: 'img/placeholder.svg'));
?>
<a class="p-card ssr-card" href="<?= e(path(Lang::current() . '/product/' . Product::urlKey($p))) ?>">
  <div class="img"><?php if (!empty($p['is_used'])): ?><div class="tags-stack start"><span class="tag used used-badge"><?= e(used_badge($p)) ?></span></div><?php endif; ?><img src="<?= e($src) ?>" alt="<?= e(SeoService::L($p, 'name')) ?>" loading="lazy" decoding="async" width="300" height="300"></div>
  <div class="body">
    <?php if (!empty($p['brand'])): ?><div class="c-brand"><?= e($p['brand']) ?></div><?php endif; ?>
    <div class="nm"><?= e(SeoService::L($p, 'name')) ?></div>
    <div class="prices"><span class="price"><span class="num"><?= iqd($p['price']) ?></span> <small><?= e(__('currency')) ?></small></span>
      <?php if (!empty($p['old_price']) && $p['old_price'] > $p['price']): ?><s class="old-price num"><?= iqd($p['old_price']) ?></s><?php endif; ?></div>
  </div>
</a>
