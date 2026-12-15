<?php

declare(strict_types=1);

namespace App\Shared\Infrastructure\Doctrine;

use App\Identity\Domain\User;
use App\Shared\Domain\UserOwned;
use Doctrine\ORM\QueryBuilder;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Uid\Uuid;

/**
 * Para repositórios de entidades UserOwned. Em código de API usa sempre findOwned(), nunca find($id):
 *
 *     $account = $this->accounts->findOwned($id, $user) ?? throw new NotFoundHttpException();
 *
 * @template T of UserOwned
 */
trait FindsOwned
{
    /** @return T|null null se o recurso não existir ou for de outro utilizador */
    public function findOwned(Uuid $id, User $owner): ?UserOwned
    {
        /** @var T|null $resource */
        $resource = $this->createQueryBuilder('e')
            ->andWhere('e.id = :id')
            ->andWhere('e.user = :owner')
            ->setParameter('id', $id, UuidType::NAME)
            ->setParameter('owner', $owner->getId(), UuidType::NAME)
            ->getQuery()
            ->getOneOrNullResult();

        return $resource;
    }

    abstract public function createQueryBuilder(string $alias, ?string $indexBy = null): QueryBuilder;
}
