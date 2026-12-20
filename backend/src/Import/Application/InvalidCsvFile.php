<?php

declare(strict_types=1);

namespace App\Import\Application;

use App\Shared\UI\Http\CodedUnprocessable;

/**
 * The content of the uploaded file cannot be imported. The message is the Problem Details
 * "detail", and the code (FILE_EMPTY, FILE_BINARY, SEPARATOR_NOT_DETECTED, TOO_MANY_LINES, TOO_MANY_COLUMNS) is "code".
 */
final class InvalidCsvFile extends CodedUnprocessable
{
}
