<?php

declare(strict_types=1);

namespace App\Identity\UI\Http;

use App\Identity\Application\DeleteMeInput;
use App\Identity\Application\DeleteUser;
use App\Identity\Domain\User;
use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Core\Authentication\Token\Storage\TokenStorageInterface;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Validator\ConstraintViolation;
use Symfony\Component\Validator\ConstraintViolationList;
use Symfony\Component\Validator\Exception\ValidationFailedException;

/** Apaga a conta. Pede a palavra-passe outra vez: uma sessão deixada aberta não chega. */
final readonly class DeleteMeController
{
    public function __construct(
        private UserPasswordHasherInterface $hasher,
        #[Target('account_delete')] private RateLimiterFactoryInterface $accountDeleteLimiter,
        private DeleteUser $delete,
        private TokenStorageInterface $tokens,
    ) {
    }

    #[Route('/api/v1/me', name: 'me_delete', methods: ['DELETE'])]
    public function __invoke(#[CurrentUser] User $user, #[MapRequestPayload] DeleteMeInput $in, Request $request): JsonResponse
    {
        $limit = $this->accountDeleteLimiter->create($user->getId()->toRfc4122())->consume();
        if (!$limit->isAccepted()) {
            throw new TooManyRequestsHttpException(max(1, $limit->getRetryAfter()->getTimestamp() - time()), 'Too many attempts. Try again later.');
        }
        if (!$this->hasher->isPasswordValid($user, $in->password)) {
            $violation = new ConstraintViolation('Wrong password.', null, [], $in, 'password', null);
            throw new UnprocessableEntityHttpException('Wrong password.', new ValidationFailedException($in, new ConstraintViolationList([$violation])));
        }

        ($this->delete)($user);

        // sem o evento de logout, que escrevia na auditoria de um utilizador que já não existe
        $this->tokens->setToken(null);
        $request->getSession()->invalidate();

        return new JsonResponse(null, 204);
    }
}
