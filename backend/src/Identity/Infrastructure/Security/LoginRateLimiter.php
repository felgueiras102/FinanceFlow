<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Security;

use App\Identity\Domain\User;
use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\HttpFoundation\IpUtils;
use Symfony\Component\HttpFoundation\RateLimiter\AbstractRequestRateLimiter;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\RateLimiter\LimiterInterface;
use Symfony\Component\RateLimiter\RateLimit;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Security\Http\SecurityRequestAttributes;

/**
 * Limita o login por IP, por email em cada IP e, no total, por email (ataques a partir de muitos IPs).
 *
 * Quem falha de propósito com o email de outra pessoa só se bloqueia a si próprio. Mesmo num ataque
 * distribuído, que esgota o total do email, o dono continua a entrar nos browsers onde já entrou
 * (KnownDevice): esses têm um contador só deles.
 */
final class LoginRateLimiter extends AbstractRequestRateLimiter
{
    public function __construct(
        #[Target('login_ip')] private readonly RateLimiterFactoryInterface $ipLimiter,
        #[Target('login_email_ip')] private readonly RateLimiterFactoryInterface $emailIpLimiter,
        #[Target('login_email')] private readonly RateLimiterFactoryInterface $emailLimiter,
        #[Target('login_device')] private readonly RateLimiterFactoryInterface $deviceLimiter,
        private readonly KnownDevice $devices,
    ) {
    }

    /**
     * Para no primeiro limite atingido. O consume() herdado gasta sempre todos, e assim um só IP, já
     * bloqueado, continuava a gastar o total do email até bloquear toda a gente.
     */
    public function consume(Request $request): RateLimit
    {
        $limits = [];
        foreach ($this->getLimiters($request) as $limiter) {
            $limits[] = $limit = $limiter->consume();
            if (!$limit->isAccepted()) {
                return $limit;
            }
        }

        return $limits[array_key_last($limits)];
    }

    /**
     * Chamado depois de um login certo. Aos limites partilhados (IP e total do email) só devolve a
     * tentativa deste login: se apagasse o do IP, um atacante com conta própria podia repô-lo sempre
     * que quisesse.
     */
    public function reset(Request $request): void
    {
        [$ip, $own, $email] = [...$this->getLimiters($request), null];
        $ip->consume(-1);
        $own->reset();
        $email?->consume(-1);
    }

    /** @return array{0: LimiterInterface, 1: LimiterInterface, 2?: LimiterInterface} do mais específico para o partilhado, depois do IP */
    protected function getLimiters(Request $request): array
    {
        // Um cliente IPv6 costuma ter uma rede /64 inteira, por isso é limitado por essa rede.
        $ip = IpUtils::anonymize($request->getClientIp() ?? 'unknown', 0, 8);
        // A firewall guarda aqui o email enviado, antes de chamar o limiter.
        $email = User::normalizeEmail($request->attributes->getString(SecurityRequestAttributes::LAST_USERNAME));

        $device = $this->devices->id($request, $email);
        if (null !== $device) {
            return [$this->ipLimiter->create($ip), $this->deviceLimiter->create($device)];
        }

        return [$this->ipLimiter->create($ip), $this->emailIpLimiter->create($email.'|'.$ip), $this->emailLimiter->create($email)];
    }
}
