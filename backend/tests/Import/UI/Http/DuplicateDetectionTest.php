<?php

declare(strict_types=1);

namespace App\Tests\Import\UI\Http;

final class DuplicateDetectionTest extends ImportTestCase
{
    private const string CLEAN_CSV = "Data;Descrição;Valor\r\n"
        ."01/12/2026;Supermercado Continente;-45,20\r\n"
        ."02/12/2026;Salário;1.850,00\r\n"
        ."03/12/2026;Farmácia;-12,00\r\n";

    public function testSameFileTwiceMarksEveryRowAsDuplicate(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $accountId = $this->createAccount($client, $user);
        $first = $this->uploadAndMap($client, $user, $accountId, self::CLEAN_CSV);
        $this->confirm($client, $user, $first);
        self::assertResponseIsSuccessful();

        $second = $this->uploadOk($client, $user, $accountId, self::CLEAN_CSV);
        $result = $this->map($client, $user, $second);

        self::assertSame(['id' => $second, 'status' => 'VALIDATED', 'totalRows' => 3, 'validRows' => 0, 'invalidRows' => 0, 'duplicateRows' => 3], $result);
        $rows = $this->rows($client, $user, $second);
        self::assertSame(['ALREADY_IMPORTED', 'ALREADY_IMPORTED', 'ALREADY_IMPORTED'], array_column($rows, 'errorCode'));
        self::assertSame('Already imported into this account.', $rows[0]['errorMessage']);
    }

    public function testRepeatedLineInTheFileIsADuplicate(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $id = $this->uploadOk($client, $user, $this->createAccount($client, $user), "Data;Descrição;Valor\r\n"
            ."01/12/2026;Supermercado Continente;-45,20\r\n"
            ."01/12/2026;SUPERMERCADO  continente;-45,20\r\n"
            ."02/12/2026;Salário;1.850,00\r\n");

        $result = $this->map($client, $user, $id);

        self::assertSame(2, $result['validRows']);
        self::assertSame(1, $result['duplicateRows']);
        $rows = $this->rows($client, $user, $id);
        self::assertSame(['VALID', 'DUPLICATE', 'VALID'], array_column($rows, 'status'), 'the first occurrence stays valid');
        self::assertSame('REPEATED_IN_FILE', $rows[1]['errorCode']);
    }

    public function testTransactionsOfAnotherAccountAreNotDuplicates(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $first = $this->uploadAndMap($client, $user, $this->createAccount($client, $user), self::CLEAN_CSV);
        $this->confirm($client, $user, $first);

        $other = $this->uploadOk($client, $user, $this->createAccount($client, $user, ['name' => 'Poupança']), self::CLEAN_CSV);

        self::assertSame(3, $this->map($client, $user, $other)['validRows']);
    }
}
