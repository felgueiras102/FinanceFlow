<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Security;

use App\Identity\Application\LeakedPasswords;
use Psr\Log\LoggerInterface;

/**
 * Procura a palavra-passe no Have I Been Pwned. O serviço só recebe os 5 primeiros caracteres do
 * hash SHA-1 e devolve todos os hashes que começam assim: nunca fica a saber qual procurámos.
 * Se falhar ou demorar, a palavra-passe é aceite (o registo não depende de um serviço externo).
 */
final readonly class HaveIBeenPwned implements LeakedPasswords
{
    private const TIMEOUT = 3;

    public function __construct(
        private LoggerInterface $logger,
        private string $endpoint = 'https://api.pwnedpasswords.com/range/',
    ) {
    }

    public function contains(#[\SensitiveParameter] string $password): bool
    {
        $hash = strtoupper(sha1($password));
        $context = stream_context_create(['http' => [
            'timeout' => self::TIMEOUT,
            'follow_location' => 0,
            // Add-Padding: a resposta traz linhas falsas, para o tamanho não dar pistas a quem vê a rede
            'header' => "Add-Padding: true\r\nUser-Agent: password-check",
        ]]);
        $list = @file_get_contents($this->endpoint.substr($hash, 0, 5), false, $context);
        if (false === $list) {
            $this->logger->warning('Leaked password check unavailable; the password was accepted.');

            return false;
        }

        // cada linha é "resto do hash:número de fugas"; as linhas falsas têm 0
        return 1 === preg_match('/^'.substr($hash, 5).':0*[1-9]/m', $list);
    }
}
