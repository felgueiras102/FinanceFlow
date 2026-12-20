<?php

declare(strict_types=1);

namespace App\Tests\Import\UI\Http;

final class MapImportTest extends ImportTestCase
{
    public function testPortugueseFileIsParsed(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $id = $this->uploadOk($client, $user, $this->createAccount($client, $user));

        $result = $this->map($client, $user, $id);

        self::assertResponseIsSuccessful();
        self::assertSame(['id' => $id, 'status' => 'VALIDATED', 'totalRows' => 4, 'validRows' => 2, 'invalidRows' => 2, 'duplicateRows' => 0], $result);

        $rows = $this->rows($client, $user, $id);
        self::assertSame([2, 3, 4, 5], array_column($rows, 'rowNumber'), 'row 1 is the header');
        self::assertSame(['2026-12-01', '2026-12-02', null, null], array_column($rows, 'date'));
        self::assertSame(['-45.20', '1850.00', null, null], array_column($rows, 'amount'));
        self::assertSame(['VALID', 'VALID', 'INVALID', 'INVALID'], array_column($rows, 'status'));
        self::assertSame([null, null, 'INVALID_DATE', 'INVALID_AMOUNT'], array_column($rows, 'errorCode'));
        self::assertSame([null, null, 'Invalid date "32/12/2026".', 'Invalid amount "abc".'], array_column($rows, 'errorMessage'));
        self::assertSame(['32/12/2026', 'Data inválida', '-10,00'], $rows[2]['raw']);
        self::assertSame(['Supermercado Continente', 'Salário', 'Data inválida', 'Valor inválido'], array_column($rows, 'description'));

        $batch = $this->show($client, $user, $id);
        self::assertEquals(self::PT_MAPPING + ['debitColumn' => null, 'creditColumn' => null], $batch['mapping']);
        self::assertIsArray($batch['preview']);
        self::assertSame(['Data', 'Descrição', 'Valor'], $batch['preview'][0], 'the mapping step can show the column names again');
        self::assertSame([
            'total' => 4, 'valid' => 2, 'invalid' => 2, 'duplicate' => 0, 'skipped' => 0, 'imported' => 0, 'uncategorized' => 2,
            'inflow' => '1850.00', 'outflow' => '45.20', 'net' => '1804.80', 'firstDate' => '2026-12-01', 'lastDate' => '2026-12-02',
        ], $batch['summary']);
    }

    public function testDebitCreditColumnsWithoutHeader(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $id = $this->uploadOk($client, $user, $this->createAccount($client, $user),
            "2026-12-01,Rent,650.00,\n2026-12-02,Salary,,\"1,850.00\"\n");

        $result = $this->map($client, $user, $id, [
            'dateFormat' => 'Y-m-d', 'amountColumn' => null, 'debitColumn' => 2, 'creditColumn' => 3, 'decimalSeparator' => '.', 'hasHeader' => false,
        ]);

        self::assertSame(2, $result['validRows']);
        self::assertSame(['-650.00', '1850.00'], array_column($this->rows($client, $user, $id), 'amount'));
    }

    public function testMappingAgainReplacesTheRows(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $id = $this->uploadAndMap($client, $user, $this->createAccount($client, $user));

        // the first line is now read as data: one more invalid row (the header has no date)
        $result = $this->map($client, $user, $id, ['hasHeader' => false]);

        self::assertSame(['id' => $id, 'status' => 'VALIDATED', 'totalRows' => 5, 'validRows' => 2, 'invalidRows' => 3, 'duplicateRows' => 0], $result);
        self::assertCount(5, $this->rows($client, $user, $id));
    }

    public function testInvalidMappings(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $id = $this->uploadOk($client, $user, $this->createAccount($client, $user));

        $this->map($client, $user, $id, ['amountColumn' => null]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['amountColumn' => ['Use amountColumn, or debitColumn together with creditColumn.']], self::json($client)['errors']);

        $this->map($client, $user, $id, ['debitColumn' => 2]);
        self::assertResponseStatusCodeSame(422);

        $this->map($client, $user, $id, ['descriptionColumn' => 0]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['dateColumn' => ['Each column can only have one role.']], self::json($client)['errors']);

        $this->map($client, $user, $id, ['dateFormat' => 'm/d/Y', 'decimalSeparator' => ';']);
        self::assertResponseStatusCodeSame(422);
        $errors = self::json($client)['errors'];
        self::assertIsArray($errors);
        self::assertSame(['dateFormat', 'decimalSeparator'], array_keys($errors));

        $this->map($client, $user, $id, ['amountColumn' => 3]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['amountColumn' => ['The file has 3 column(s): use a column from 0 to 2.']], self::json($client)['errors']);

        // nothing was saved
        self::assertSame('UPLOADED', $this->show($client, $user, $id)['status']);
    }

    public function testAnotherUsersBatchIsNotFound(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $id = $this->uploadOk($client, $user, $this->createAccount($client, $user));

        $this->assertNotVisibleToOtherUser($client, 'PUT', "/api/v1/imports/$id/mapping", self::PT_MAPPING);
        $this->assertNotVisibleToOtherUser($client, 'GET', "/api/v1/imports/$id");
    }

    public function testConfirmedBatchCannotBeMappedAgain(): void
    {
        $client = static::createClient();
        $user = $this->createVerifiedUser();
        $id = $this->uploadAndMap($client, $user, $this->createAccount($client, $user));
        $this->confirm($client, $user, $id);
        self::assertResponseIsSuccessful();

        $this->map($client, $user, $id);

        self::assertProblem($client, 409, 'This import can no longer be mapped.');
        self::assertSame('IMPORT_NOT_EDITABLE', self::json($client)['code']);
    }
}
