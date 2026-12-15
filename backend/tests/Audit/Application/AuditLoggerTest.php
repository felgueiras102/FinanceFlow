<?php

declare(strict_types=1);

namespace App\Tests\Audit\Application;

use App\Audit\Application\AuditLogger;
use PHPUnit\Framework\TestCase;

final class AuditLoggerTest extends TestCase
{
    public function testSensitiveKeysAreRemovedAtAnyLevel(): void
    {
        $clean = AuditLogger::sanitize([
            'timezone' => ['from' => 'Europe/Lisbon', 'to' => 'Europe/Madrid'],
            'password' => 'x',
            'passwordHash' => 'x',
            'Set-Cookie' => 'x',
            'sessionId' => 'x',
            'meta' => ['access_token' => 'x', 'X-CSRF-Token' => 'x', 'ip' => '127.0.0.1'],
        ]);

        self::assertSame([
            'timezone' => ['from' => 'Europe/Lisbon', 'to' => 'Europe/Madrid'],
            'meta' => ['ip' => '127.0.0.1'],
        ], $clean);
    }
}
