<?php
namespace App\Middleware;

use App\Core\HttpException;
use App\Core\Request;

/** Route needs a signed-in, not blocked user (Auth::load already drops blocked accounts; this is the second wall). */
final class AuthMiddleware
{
    public function handle(Request $req): void
    {
        if (!$req->user) throw new HttpException(401, 'unauthorized');
        if (!empty($req->user['blocked'])) throw new HttpException(403, 'account_blocked');
    }
}
