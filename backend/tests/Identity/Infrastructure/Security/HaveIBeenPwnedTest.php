<?php

declare(strict_types=1);

namespace App\Tests\Identity\Infrastructure\Security;

use App\Identity\Infrastructure\Security\HaveIBeenPwned;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/** Uma pasta faz de serviço: cada ficheiro tem o nome dos 5 primeiros caracteres do hash. */
final class HaveIBeenPwnedTest extends TestCase
{
    private const LEAKED = 'password1234';
    private string $dir;

    protected function setUp(): void
    {
        $this->dir = sys_get_temp_dir().'/hibp-'.bin2hex(random_bytes(4)).'/';
        mkdir($this->dir);
    }

    protected function tearDown(): void
    {
        array_map(unlink(...), glob($this->dir.'*') ?: []);
        rmdir($this->dir);
    }

    /** @param string $lines o que o serviço responde; {suffix} é o resto do hash */
    private function respond(string $password, string $lines): void
    {
        $hash = strtoupper(sha1($password));
        file_put_contents($this->dir.substr($hash, 0, 5), str_replace('{suffix}', substr($hash, 5), $lines));
    }

    private function service(int $warnings = 0): HaveIBeenPwned
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::exactly($warnings))->method('warning');

        return new HaveIBeenPwned($logger, $this->dir);
    }

    public function testFindsALeakedPasswordKnowingOnlyThePrefixOfItsHash(): void
    {
        $this->respond(self::LEAKED, "0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n{suffix}:37\r\n");

        self::assertTrue($this->service()->contains(self::LEAKED));
    }

    public function testAPasswordMissingFromTheListIsAccepted(): void
    {
        $this->respond('outra-frase-longa', "0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n");

        self::assertFalse($this->service()->contains('outra-frase-longa'));
    }

    /** O serviço junta linhas falsas, com contagem 0, para a resposta ter sempre um tamanho parecido. */
    public function testPaddingLinesDoNotCount(): void
    {
        $this->respond(self::LEAKED, "{suffix}:0\r\n");

        self::assertFalse($this->service()->contains(self::LEAKED));
    }

    /** Se o serviço falhar, ninguém fica impedido de criar conta. */
    public function testAFailingServiceAcceptsThePasswordAndIsLogged(): void
    {
        self::assertFalse($this->service(warnings: 1)->contains(self::LEAKED));
    }
}
