<?php
namespace App\Core;

use App\Models\Setting;

/** The current HTTP request: method, path, query, JSON/form body, uploaded files, client IP, signed-in user. */
final class Request
{
    public string $method;
    public string $path;
    public array $query;
    public array $body = [];
    public array $files;
    public array $params = [];
    public ?array $user = null;
    public ?string $token = null;
    public bool $viaCookie = false;
    public string $ip;

    public function __construct()
    {
        $this->method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        $this->path = Url::requestPath();
        $this->query = $_GET;
        $this->files = $_FILES;
        $this->ip = self::clientIp();
        $type = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));
        if (str_contains($type, 'application/json')) {
            $raw = (string)file_get_contents('php://input');
            if (strlen($raw) > 1048576) throw new HttpException(413, 'too_large');
            if ($raw !== '') {
                $j = json_decode($raw, true);
                if (!is_array($j)) throw new HttpException(400, 'invalid_json');
                $this->body = $j;
            }
        } else {
            $this->body = $_POST;
        }
    }

    /** Real visitor IP; proxy headers are trusted only when Admin → Settings says the site is behind Cloudflare/a proxy. */
    public static function clientIp(): string
    {
        $remote = (string)($_SERVER['REMOTE_ADDR'] ?? '');
        try { $trust = Setting::get('trust_proxy') === '1'; } catch (\Throwable) { $trust = false; }
        if ($trust) {
            $public = fn($ip) => filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
            $cf = trim((string)($_SERVER['HTTP_CF_CONNECTING_IP'] ?? ''));
            if ($cf !== '' && $public($cf)) return $cf;
            // X-Forwarded-For: client, proxy1, proxy2 — the first public address is the visitor
            foreach (explode(',', (string)($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '')) as $ip) { $ip = trim($ip); if ($ip !== '' && $public($ip)) return $ip; }
        }
        return filter_var($remote, FILTER_VALIDATE_IP) !== false ? $remote : '0.0.0.0';
    }

    /** "/24" network of an IPv4 address, "/48" of IPv6 — used so one carrier NAT pool shares a softer limit. */
    public static function subnet(string $ip): string
    {
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) return implode('.', array_slice(explode('.', $ip), 0, 3)) . '.0/24';
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) { $b = inet_pton($ip); return inet_ntop(substr($b, 0, 6) . str_repeat("\0", 10)) . '/48'; }
        return $ip;
    }

    public function header(string $name): string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        if (isset($_SERVER[$key])) return (string)$_SERVER[$key];
        if ($name === 'Authorization' && isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) return (string)$_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
        if (function_exists('getallheaders')) foreach (getallheaders() as $k => $v) if (strcasecmp($k, $name) === 0) return (string)$v;
        return '';
    }

    public function input(string $key, $default = null) { return $this->body[$key] ?? $default; }
    public function q(string $key, $default = null) { return $this->query[$key] ?? $default; }
    public function param(string $key): string { return (string)($this->params[$key] ?? ''); }
    public function isApi(): bool { return strncmp($this->path, '/api/', 5) === 0 || $this->path === '/api'; }
    public function subnetKey(): string { return self::subnet($this->ip); }
    public function uid(): int { return (int)($this->user['id'] ?? 0); }
}
