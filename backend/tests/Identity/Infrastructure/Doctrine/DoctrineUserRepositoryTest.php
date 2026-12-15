<?php

declare(strict_types=1);

namespace App\Tests\Identity\Infrastructure;

use App\Identity\Domain\User;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class DoctrineUserRepositoryTest extends KernelTestCase
{
    public function testEmailIsUniqueIgnoringCase(): void
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $local = 'case-'.bin2hex(random_bytes(4));   // email novo em cada execução (ainda não há rollback entre testes)

        $a = new User(strtoupper($local).'@Example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $a->setPasswordHash('irrelevant');
        $em->persist($a);
        $em->flush();

        $b = new User($local.'@example.test', 'Europe/Lisbon', 'pt-PT', 'EUR');
        $b->setPasswordHash('irrelevant');
        $em->persist($b);

        $this->expectException(UniqueConstraintViolationException::class);
        $em->flush();
    }
}
