<?php

declare(strict_types=1);

namespace App\Shared\Infrastructure\Security;

use App\Identity\Domain\User;
use App\Shared\Domain\UserOwned;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Authorization\Voter\Vote;
use Symfony\Component\Security\Core\Authorization\Voter\Voter;

/**
 * Segunda linha de defesa; a primeira é o findOwned() dos repositórios.
 * Quando recusa, o controller responde 404. Por isso não serve com #[IsGranted], que responde 403.
 *
 * @extends Voter<string, UserOwned>
 */
final class OwnerVoter extends Voter
{
    public const VIEW = 'VIEW';
    public const EDIT = 'EDIT';

    protected function supports(string $attribute, mixed $subject): bool
    {
        return \in_array($attribute, [self::VIEW, self::EDIT], true) && $subject instanceof UserOwned;
    }

    protected function voteOnAttribute(string $attribute, mixed $subject, TokenInterface $token, ?Vote $vote = null): bool
    {
        $user = $token->getUser();

        return $user instanceof User && $subject->getOwnerId()->equals($user->getId());
    }
}
