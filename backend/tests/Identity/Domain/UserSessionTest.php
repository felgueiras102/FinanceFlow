<?php

declare(strict_types=1);

namespace App\Tests\Identity\Domain;

use App\Identity\Domain\UserSession;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class UserSessionTest extends TestCase
{
    /** @return iterable<array{?string, string}> */
    public static function userAgents(): iterable
    {
        yield ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0', 'Edge em Windows'];
        yield ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox em Linux'];
        yield ['Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 'Chrome em Android'];
        yield ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', 'Safari em iOS'];
        yield ['curl/8.5.0', 'curl'];
        yield [null, 'Outro'];
    }

    #[DataProvider('userAgents')]
    public function testSummarizesUserAgent(?string $userAgent, string $expected): void
    {
        self::assertSame($expected, UserSession::summarizeUserAgent($userAgent));
    }
}
