<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\Event\UserRegistered;
use App\Identity\Domain\UserRepository;
use App\Identity\Infrastructure\Mail\VerificationEmailSender;
use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

#[AsEventListener]
final readonly class SendVerificationEmailOnRegistration
{
    public function __construct(
        private UserRepository $users,
        private VerificationEmailSender $sender,
        private LoggerInterface $logger,
    ) {
    }

    public function __invoke(UserRegistered $event): void
    {
        try {
            $this->sender->send($this->users->get($event->userId));
        } catch (TransportExceptionInterface $e) {
            // A conta já está gravada: o registo não falha e o utilizador pode pedir o reenvio.
            $this->logger->error('Verification email could not be sent.', ['userId' => (string) $event->userId, 'exception' => $e]);
        }
    }
}
