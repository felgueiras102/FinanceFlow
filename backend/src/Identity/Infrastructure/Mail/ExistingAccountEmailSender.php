<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Mail;

use App\Identity\Domain\User;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;

/** Avisa o dono de que tentaram criar outra conta com o email dele. */
final readonly class ExistingAccountEmailSender
{
    public function __construct(
        private MailerInterface $mailer,
        private string $frontendBaseUrl,
    ) {
    }

    public function send(User $user): void
    {
        $base = rtrim($this->frontendBaseUrl, '/');
        $this->mailer->send((new Email())
            ->to($user->getEmail())
            ->subject('Já tens conta na FinanceFlow')
            ->text("Olá!\n\nRecebemos um pedido para criar uma conta com este email, mas já tens uma.\n\nEntrar: $base/login\nNão te lembras da palavra-passe? $base/forgot-password\n\nSe não foste tu, ignora este email: nada mudou na tua conta.\n"));
    }
}
