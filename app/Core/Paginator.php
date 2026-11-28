<?php
namespace App\Core;

/** ?page=2&limit=50 → LIMIT/OFFSET, and the standard paged answer {items, total, page, limit, pages}. */
final class Paginator
{
    /** @return array{0:int,1:int,2:int} [page, limit, offset] */
    public static function from(array $query, int $default = 50, int $max = 200): array
    {
        $limit = min(max(toint($query['limit'] ?? $default, $default), 1), $max);
        $page = max(1, toint($query['page'] ?? 1, 1));
        return [$page, $limit, ($page - 1) * $limit];
    }

    public static function result(array $items, int $total, int $page, int $limit): array
    {
        return ['items' => array_values($items), 'total' => $total, 'page' => $page, 'limit' => $limit, 'pages' => max(1, (int)ceil($total / max(1, $limit)))];
    }
}
