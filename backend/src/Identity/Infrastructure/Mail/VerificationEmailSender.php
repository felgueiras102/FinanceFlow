<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Mail;

use App\Identity\Domain\User;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;
use SymfonyCasts\Bundle\VerifyEmail\VerifyEmailHelperInterface;

final readonly class VerificationEmailSender
{
    public function __construct(
        private VerifyEmailHelperInterface $verifyEmailHelper,
        private MailerInterface $mailer,
        private string $frontendBaseUrl,
    ) {
    }

    /** @param bool $repeated a conta já tinha sido criada, e a palavra-passe escolhida agora não conta */
    public function send(User $user, bool $repeated = false): void
    {
        $id = (string) $user->getId();
        $signature = $this->verifyEmailHelper->generateSignature('api_verify_email', $id, $user->getEmail(), ['id' => $id]);

        // O link abre o frontend, que envia a query string assinada para a API.
        $query = (string) parse_url($signature->getSignedUrl(), \PHP_URL_QUERY);
        $base = rtrim($this->frontendBaseUrl, '/');
        $link = $base.'/verify-email?'.$query;
        $note = $repeated
            ? "\nEsta conta já tinha sido criada antes. A palavra-passe é a que escolheste da primeira vez; se não te lembras dela, escolhe outra em $base/forgot-password\n"
            : '';

        $this->mailer->send((new Email())
            ->to($user->getEmail())
            ->subject('Confirma o teu email')
            ->text("Olá!\n\nAbre este link para confirmar o teu email (válido durante 1 hora):\n$link\n$note\nSe não foste tu, ignora este email.\n"));
    }
}
