<?php
namespace App\Middleware;

use App\Core\RateLimiter;
use App\Core\Request;

/**
 * Sign-in / sign-up routes: blocks a visitor after too many FAILED attempts (wrong code, wrong password) from the same
 * address, the same /24 network (softer limit: Iraqi 4G carriers put many people behind one NAT address) or for the same
 * phone. Successful sign-ins are never counted, so busy carrier addresses are not locked out.
 */
final class RateLimitMiddleware
{
    public function handle(Request $req): void
    {
        $phone = isset($req->body['phone']) ? norm_phone($req->body['phone']) : '';
        RateLimiter::check(RateLimiter::failKeys($req, $phone));
    }
}
