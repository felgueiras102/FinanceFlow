<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Security;

use App\Identity\Domain\User;
use Psr\Clock\ClockInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\Request;

/**
 * Marca os browsers onde uma conta já entrou, com um cookie assinado. Não autentica nada: só faz com
 * que o LoginRateLimiter conte à parte as tentativas desse browser, para que as de outras pessoas
 * não bloqueiem o dono.
 */
final readonly class KnownDevice
{
    private const TTL = 365 * 86400;

    public function __construct(
        #[Autowire('%kernel.secret%')] #[\SensitiveParameter] private string $secret,
        private ClockInterface $clock,
    ) {
    }

    /** Um cookie por conta (várias pessoas podem usar o mesmo browser), sem mostrar o email. */
    public function cookieName(string $email): string
    {
        return 'known_device_'.substr($this->sign('name', $email), 0, 16);
    }

    public function cookie(string $email, bool $secure): Cookie
    {
        $id = bin2hex(random_bytes(16));
        $expires = $this->clock->now()->getTimestamp() + self::TTL;

        return Cookie::create(
            $this->cookieName($email), "$id.$expires.".$this->sign("$id.$expires", $email), $expires,
            '/api/v1/auth/login', null, $secure, true, false, Cookie::SAMESITE_STRICT,
        );
    }

    /** O identificador deste browser, se a conta já entrou aqui. */
    public function id(Request $request, string $email): ?string
    {
        $parts = explode('.', $request->cookies->getString($this->cookieName($email)));
        if (3 !== \count($parts)) {
            return null;
        }
        [$id, $expires, $signature] = $parts;
        if (!hash_equals($this->sign("$id.$expires", $email), $signature)) {
            return null;
        }

        return (int) $expires > $this->clock->now()->getTimestamp() ? $id : null;
    }

    private function sign(string $data, string $email): string
    {
        return hash_hmac('sha256', 'known-device|'.$data.'|'.User::normalizeEmail($email), $this->secret);
    }
}
