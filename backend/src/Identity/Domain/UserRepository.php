<?php

declare(strict_types=1);

namespace App\Identity\Domain;

use Symfony\Component\Uid\Uuid;

interface UserRepository
{
    public function findOneByEmail(string $email): ?User;

    public function get(Uuid $id): User;

    public function save(User $user): void;
}
