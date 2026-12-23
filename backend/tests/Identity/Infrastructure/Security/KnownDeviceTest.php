<?php

declare(strict_types=1);

namespace App\Tests\Identity\Infrastructure\Security;

use App\Identity\Infrastructure\Security\KnownDevice;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Clock\MockClock;
use Symfony\Component\HttpFoundation\Request;

final class KnownDeviceTest extends TestCase
{
    private const EMAIL = 'ana@example.test';

    private static function requestWith(string $name, ?string $value): Request
    {
        return Request::create('/', cookies: [$name => $value]);
    }

    public function testRecognisesTheBrowserItMarkedWhateverTheEmailCase(): void
    {
        $devices = new KnownDevice('segredo', new MockClock());
        $first = $devices->cookie(self::EMAIL, true);
        $second = $devices->cookie(self::EMAIL, true);

        $id = $devices->id(self::requestWith($first->getName(), $first->getValue()), 'ANA@example.test');
        self::assertNotNull($id);
        self::assertNotSame($id, $devices->id(self::requestWith($second->getName(), $second->getValue()), self::EMAIL));
        self::assertTrue($first->isSecure());
    }

    public function testRejectsMissingForgedAndExpiredCookies(): void
    {
        $clock = new MockClock();
        $devices = new KnownDevice('segredo', $clock);
        $cookie = $devices->cookie(self::EMAIL, true);
        [$id, $expires, $signature] = explode('.', (string) $cookie->getValue());
        $other = (new KnownDevice('outro segredo', $clock))->cookie(self::EMAIL, true);

        self::assertNull($devices->id(new Request(), self::EMAIL));
        foreach (['', 'abc', '..', "x$id.$expires.$signature", "$id.9$expires.$signature", "$id.$expires.", $other->getValue()] as $value) {
            self::assertNull($devices->id(self::requestWith($cookie->getName(), $value), self::EMAIL), (string) $value);
        }

        $clock->modify('+366 days');
        self::assertNull($devices->id(self::requestWith($cookie->getName(), $cookie->getValue()), self::EMAIL));
    }
}
