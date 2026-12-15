<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\User;
use Doctrine\DBAL\Connection;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Uid\Uuid;

/**
 * Termina sessões. Apagar a linha de user_session basta para o SessionTracker recusar o cookie;
 * a linha de sessions é apagada para não deixar os dados da sessão na base de dados.
 */
final readonly class SessionRevoker
{
    public function __construct(private Connection $db)
    {
    }

    public function revoke(User $user, Uuid $userSessionId): void
    {
        $this->db->transactional(static function (Connection $db) use ($user, $userSessionId): void {
            // O dono é verificado no próprio DELETE: não há forma de apagar a sessão de outro utilizador.
            $sessionId = $db->fetchOne(
                'DELETE FROM user_session WHERE id = :id AND user_id = :user RETURNING session_id',
                ['id' => $userSessionId->toRfc4122(), 'user' => $user->getId()->toRfc4122()],
            );
            if (false === $sessionId) {
                throw new NotFoundHttpException('Session not found.');   // inexistente ou de outro utilizador: a resposta é igual
            }
            $db->executeStatement('DELETE FROM sessions WHERE sess_id = :session', ['session' => $sessionId]);
        });
    }

    public function revokeAllFor(User $user): void
    {
        $this->db->transactional(static function (Connection $db) use ($user): void {
            $params = ['user' => $user->getId()->toRfc4122()];
            $db->executeStatement('DELETE FROM sessions WHERE sess_id IN (SELECT session_id FROM user_session WHERE user_id = :user)', $params);
            $db->executeStatement('DELETE FROM user_session WHERE user_id = :user', $params);
        });
    }
}
