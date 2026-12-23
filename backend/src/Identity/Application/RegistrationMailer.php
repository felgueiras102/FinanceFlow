<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\Event\UserRegistered;
use App\Identity\Domain\UserRepository;
use App\Identity\Infrastructure\Mail\ExistingAccountEmailSender;
use App\Identity\Infrastructure\Mail\VerificationEmailSender;
use App\Shared\Application\AfterResponse;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Os emails de um registo. A API responde sempre o mesmo: só quem lê a caixa de correio fica a saber
 * se a conta é nova, se faltava confirmá-la ou se já existia.
 */
final readonly class RegistrationMailer
{
    public function __construct(
        private UserRepository $users,
        private VerificationEmailSender $verification,
        private ExistingAccountEmailSender $existing,
        private AfterResponse $afterResponse,
        #[Target('register_email')] private RateLimiterFactoryInterface $limiter,
        private LoggerInterface $logger,
    ) {
    }

    #[AsEventListener]
    public function onRegistered(UserRegistered $event): void
    {
        $this->send($event->userId, false);
    }

    /** Alguém voltou a registar um email que já tem conta. */
    public function onRepeated(Uuid $userId): void
    {
        $this->send($userId, true);
    }

    private function send(Uuid $userId, bool $repeated): void
    {
        $this->afterResponse->run(function () use ($userId, $repeated): void {
            // acima do limite não envia, sem o dizer: a resposta revelava que o email já tinha pedidos
            if (!$this->limiter->create((string) $userId)->consume()->isAccepted()) {
                return;
            }
            $user = $this->users->get($userId);
            try {
                if ($user->isEmailVerified()) {
                    $this->existing->send($user);
                } else {
                    $this->verification->send($user, $repeated);
                }
            } catch (TransportExceptionInterface $e) {
                // a conta já está gravada: registar o mesmo email outra vez volta a enviar o link
                $this->logger->error('Registration email could not be sent.', ['userId' => (string) $userId, 'exception' => $e]);
            }
        });
    }
}
