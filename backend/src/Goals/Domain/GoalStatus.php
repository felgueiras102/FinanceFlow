<?php

declare(strict_types=1);

namespace App\Goals\Domain;

enum GoalStatus: string
{
    case ACTIVE = 'ACTIVE';
    // a soma das contribuições chegou ao alvo; volta a ACTIVE se o alvo subir
    case ACHIEVED = 'ACHIEVED';
    // final: o histórico fica, mas as alocações deixam de contar
    case CANCELLED = 'CANCELLED';
}
