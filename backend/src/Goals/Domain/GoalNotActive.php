<?php

declare(strict_types=1);

namespace App\Goals\Domain;

/** O estado do objetivo não permite a operação. Os casos de uso convertem-na em 409; não deixar chegar ao listener (422). */
final class GoalNotActive extends \DomainException
{
}
