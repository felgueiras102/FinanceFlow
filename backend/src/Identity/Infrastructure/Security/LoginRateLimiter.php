<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Security;

use App\Identity\Domain\User;
use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\HttpFoundation\IpUtils;
use Symfony\Component\HttpFoundation\RateLimiter\AbstractRequestRateLimiter;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\RateLimiter\LimiterInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Security\Http\SecurityRequestAttributes;

/**
 * Limita o login por IP e por email. O limite por email não depende do IP, para travar ataques distribuídos;
 * o login_throttling nativo só limita por IP e por IP + email.
 */
final class LoginRateLimiter extends AbstractRequestRateLimiter
{
    public function __construct(
        #[Target('login_ip')] private readonly RateLimiterFactoryInterface $ipLimiter,
        #[Target('login_email')] private readonly RateLimiterFactoryInterface $emailLimiter,
    ) {
    }

    /**
     * Chamado depois de um login certo. Só devolve ao limite do IP a tentativa deste login: se o apagasse,
     * um atacante com conta própria podia repor o limite sempre que quisesse.
     */
    public function reset(Request $request): void
    {
        $this->emailLimiter($request)->reset();
        $this->ipLimiter($request)->consume(-1);
    }

    protected function getLimiters(Request $request): array
    {
        return [$this->ipLimiter($request), $this->emailLimiter($request)];
    }

    private function ipLimiter(Request $request): LimiterInterface
    {
        // Um cliente IPv6 costuma ter uma rede /64 inteira, por isso é limitado por essa rede.
        return $this->ipLimiter->create(IpUtils::anonymize($request->getClientIp() ?? 'unknown', 0, 8));
    }

    private function emailLimiter(Request $request): LimiterInterface
    {
        // A firewall guarda aqui o email enviado, antes de chamar o limiter.
        $email = $request->attributes->getString(SecurityRequestAttributes::LAST_USERNAME);

        return $this->emailLimiter->create(User::normalizeEmail($email));
    }
}
