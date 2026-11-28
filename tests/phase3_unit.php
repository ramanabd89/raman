<?php
// Phase 3 unit checks that need no HTTP server:  php tests/phase3_unit.php
// (needs the test install's config.php for the few checks that read settings)
if (PHP_SAPI !== 'cli') exit;
define('ROOT', dirname(__DIR__));
define('APP', ROOT . '/app');
require APP . '/Core/helpers.php';
require APP . '/Core/Autoloader.php';
App\Core\Autoloader::register(APP);
ob_start(null, 0, PHP_OUTPUT_HANDLER_STDFLAGS ^ PHP_OUTPUT_HANDLER_REMOVABLE); // the router may send an Allow header

use App\Core\HttpException;
use App\Core\Request;
use App\Core\Router;
use App\Core\Validator;
use App\Models\Product;
use App\Services\CacheService;

$ok = 0; $bad = 0;
$check = function (string $name, bool $cond, $extra = null) use (&$ok, &$bad) { $cond ? $ok++ : $bad++; echo ($cond ? '✔ ' : '✘ ') . $name . ($cond ? '' : ' → ' . json_encode($extra, JSON_UNESCAPED_UNICODE)) . "\n"; };

// #98 router: :params are URL-decoded; #405 with Allow
final class EchoCtl { public function __construct(public Request $req) {} public function show(): array { return $this->req->params; } }
$_SERVER['REQUEST_METHOD'] = 'GET'; $_SERVER['SCRIPT_NAME'] = '/index.php';
$req = (new ReflectionClass(Request::class))->newInstanceWithoutConstructor();
$req->method = 'GET'; $req->path = '/api/x/' . rawurlencode('A B/ك'); $req->params = []; $req->body = []; $req->query = [];
$r = new Router(); $r->get('/api/x/:code', [EchoCtl::class, 'show']);
$check('#98 router decodes :param', ($r->dispatch($req)['code'] ?? null) === 'A B/ك', $req->params);
$req->method = 'POST';
try { $r->dispatch($req); $check('405 for wrong method', false); } catch (HttpException $e) { $check('405 for wrong method', $e->status === 405); }

// #76 validator: numeric min vs string min_len
try { Validator::check(['code' => '9'], ['code' => 'required|min_len:6']); $check("#76 '9' fails min_len:6", false); } catch (HttpException $e) { $check("#76 '9' fails min_len:6", $e->status === 422); }
try { Validator::check(['qty' => '9'], ['qty' => 'int|min:6']); $check('#76 numeric 9 passes min:6', true); } catch (HttpException) { $check('#76 numeric 9 passes min:6', false); }
try { Validator::check(['qty' => 'abc'], ['qty' => 'min:1']); $check('#76 min: needs a number', false); } catch (HttpException) { $check('#76 min: needs a number', true); }

// #21 canonical phones
$check('#21 +964 → 07…', norm_phone('+964 750 123 4567') === '07501234567');
$check('#21 00964 → 07…', norm_phone('00964-750-123-4567') === '07501234567');
$check('#21 7… → 07…', norm_phone('7501234567') === '07501234567');
$check('#21 Arabic digits', norm_phone('٠٧٥٠١٢٣٤٥٦٧') === '07501234567');
$check('#21 foreign number not made Iraqi', !is_valid_phone(norm_phone('+447700900123')));

// #30 URL rules
$check('#30 javascript: refused', media_url('javascript:alert(1)') === null && link_url('javascript:alert(1)') === null);
$check('#30 data: refused', media_url('data:image/png;base64,AAAA') === null);
$check('#30 //host refused as a link', link_url('//evil.example') === null);
$check('#30 own upload + https allowed', media_url('/uploads/abc.webp') === '/uploads/abc.webp' && link_url('https://example.com/a') === 'https://example.com/a');

// #54 Baghdad coupon expiry
$check('#54 date-only = end of day in Baghdad', baghdad_ts('2026-12-31') === (new DateTimeImmutable('2026-12-31 23:59:59', new DateTimeZone('Asia/Baghdad')))->getTimestamp());
[$a, $b] = baghdad_range('2026-11-28');
$check('#15 Baghdad day as UTC range', $a === '2026-11-27 21:00:00' && $b === '2026-11-28 21:00:00', [$a, $b]);

// #62 model parsing
$s = Product::modelSig('Apple iPhone XS Max');
$check('#62 iPhone XS Max parsed', $s && $s['model'] === 'xs' && $s['mods'] === 'max', $s);
$check('#62 iPhone X / XR / SE are Lightning', Product::usesLightning(Product::modelSig('iPhone X')) && Product::usesLightning(Product::modelSig('iPhone XR')) && Product::usesLightning(Product::modelSig('iPhone SE 2022')));
$check('#62 iPhone 15 / 16e are USB-C', !Product::usesLightning(Product::modelSig('iPhone 15 Pro')) && !Product::usesLightning(Product::modelSig('iPhone 16e')));
$p = Product::modelSig('Galaxy S24+'); $u = Product::modelSig('Galaxy S24 Ultra');
$check('#62 Galaxy S24+ ≠ S24 Ultra', $p && $u && $p['mods'] === 'plus' && $u['mods'] === 'ultra' && $p['model'] === 's24', [$p, $u]);
$check('#62 Galaxy Z Fold 6', (Product::modelSig('Galaxy Z Fold 6')['mods'] ?? '') === 'fold');

// #78 / #79 cache: inode cap and portable clearing
CacheService::clear();
for ($i = 0; $i < 120; $i++) CacheService::set('catalog', "k$i", ['i' => $i], 600);
$n = CacheService::prune(100);
$st = CacheService::stats();
$check('#78 cache capped (120 → ≤ 100 files)', $st['files'] <= 100 && $n >= 20, $st);
CacheService::set('catalog', 'old', 1, 1); touch(ROOT . '/storage/cache/x.tmp', time() - 600);
sleep(2); CacheService::prune(1000);
[$hit] = CacheService::get('catalog', 'old');
$check('#78 expired entries swept', !$hit && !is_file(ROOT . '/storage/cache/x.tmp'));
$check('#79 clear() without GLOB_BRACE', CacheService::clear() >= 1 && CacheService::stats()['files'] === 0);
[$hit, $v] = CacheService::get('catalog', 'nope'); $check('cache miss', $hit === false && $v === null);

// #12 no getColumnMeta in the model layer
$check('#12 Model has no getColumnMeta', strpos(file_get_contents(APP . '/Core/Model.php'), 'getColumnMeta') === false);
// #79 no GLOB_BRACE anywhere
$check('#79 no GLOB_BRACE in the code', !preg_match('/GLOB_BRACE/', implode('', array_map('file_get_contents', glob(APP . '/Services/*.php')))));

echo "\n$ok passed, $bad failed\n";
exit($bad ? 1 : 0);
