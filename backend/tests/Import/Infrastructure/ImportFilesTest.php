<?php

declare(strict_types=1);

namespace App\Tests\Import\Infrastructure;

use App\Import\Infrastructure\ImportFiles;
use PHPUnit\Framework\TestCase;
use Psr\Log\AbstractLogger;
use Symfony\Component\Filesystem\Filesystem;
use Symfony\Component\Uid\Uuid;

final class ImportFilesTest extends TestCase
{
    private string $dir;

    protected function setUp(): void
    {
        $this->dir = sys_get_temp_dir().'/import-files-'.bin2hex(random_bytes(4));
        mkdir($this->dir);
    }

    protected function tearDown(): void
    {
        chmod($this->dir, 0o755);
        (new Filesystem())->remove($this->dir);
    }

    public function testFailedDeletionIsLoggedNotThrown(): void
    {
        $logger = new class extends AbstractLogger {
            /** @var list<string> */
            public array $messages = [];

            public function log($level, \Stringable|string $message, array $context = []): void
            {
                $this->messages[] = (\is_string($level) ? $level : '?').': '.$message;
            }
        };
        $files = new ImportFiles($this->dir, $logger);
        $id = Uuid::v7();
        touch($files->path($id));
        // a read-only folder: the file cannot be deleted
        chmod($this->dir, 0o555);

        self::assertFalse($files->remove($id));
        self::assertFileExists($files->path($id));
        self::assertSame(['warning: Import file could not be deleted'], $logger->messages);

        chmod($this->dir, 0o755);
        self::assertTrue($files->remove($id, Uuid::v7()), 'missing files are ignored');
        self::assertFileDoesNotExist($files->path($id));
    }

    public function testListsOnlyBatchFiles(): void
    {
        $files = new ImportFiles($this->dir, new \Psr\Log\NullLogger());
        $id = Uuid::v7();
        touch($files->path($id), 1_700_000_000);
        touch($this->dir.'/notes.csv');

        self::assertSame([$id->toRfc4122() => 1_700_000_000], $files->list());
    }
}
