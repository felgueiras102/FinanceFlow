<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Mail;

use App\Identity\Domain\User;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;

final readonly class PasswordResetEmailSender
{
    public function __construct(
        private MailerInterface $mailer,
        private string $frontendBaseUrl,
    ) {
    }

    public function send(User $user, #[\SensitiveParameter] string $token): void
    {
        $link = rtrim($this->frontendBaseUrl, '/').'/reset-password?token='.rawurlencode($token);

        $this->mailer->send((new Email())
            ->to($user->getEmail())
            ->subject('Recuperar palavra-passe')
            ->text("Para escolher uma nova palavra-passe, abre este link (válido durante 1 hora):\n$link\n\nSe não foste tu, ignora este email.\n"));
    }
}
