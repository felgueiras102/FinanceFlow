<?php

declare(strict_types=1);

namespace App\Audit\Application;

use App\Audit\Domain\AuditEvent;
use App\Identity\Domain\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Uid\Uuid;

final readonly class AuditLogger
{
    /** Qualquer chave que contenha uma destas palavras é removida (sem distinguir maiúsculas, em qualquer nível). */
    private const SENSITIVE = ['password', 'token', 'secret', 'csrf', 'cookie', 'session', 'signature'];

    public function __construct(private EntityManagerInterface $em)
    {
    }

    /**
     * Só faz persist(): o evento é gravado no flush() de quem o chamou, na mesma transação da alteração.
     *
     * @param array<string, mixed> $changes
     */
    public function record(User $user, string $action, string $resourceType, ?Uuid $resourceId = null, array $changes = []): void
    {
        $this->em->persist(new AuditEvent($user->getId(), $action, $resourceType, $resourceId, self::sanitize($changes)));
    }

    /**
     * @template K of array-key
     *
     * @param array<K, mixed> $data
     *
     * @return array<K, mixed>
     */
    public static function sanitize(array $data): array
    {
        $clean = [];
        foreach ($data as $key => $value) {
            $normalized = strtolower(str_replace(['_', '-'], '', (string) $key));
            foreach (self::SENSITIVE as $word) {
                if (str_contains($normalized, $word)) {
                    continue 2;
                }
            }
            $clean[$key] = \is_array($value) ? self::sanitize($value) : $value;
        }

        return $clean;
    }
}
