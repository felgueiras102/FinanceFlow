<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

use Symfony\Bundle\FrameworkBundle\KernelBrowser;

/** Nothing is recorded before the opening date of the account: the opening balance already counts it. */
final class OpeningDateTest extends LedgerTestCase
{
    private const string OPENING = '2026-03-01';

    private static function assertBeforeOpening(KernelBrowser $client): void
    {
        self::assertResponseStatusCodeSame(422);
        $problem = self::json($client);
        self::assertSame('DATE_BEFORE_ACCOUNT_OPENING', $problem['code']);
        self::assertIsString($problem['detail']);
        self::assertStringContainsString('2026-03-01', $problem['detail']);
    }

    public function testTransactionBeforeTheOpeningIsRejectedAndOnTheOpeningDayIsAccepted(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice, ['openingDate' => self::OPENING]);
        $category = $this->createCategory($client, $alice, 'Casa');

        $this->requestAs($client, $alice, 'POST', '/api/v1/transactions', [
            'type' => 'EXPENSE', 'accountId' => $account, 'categoryId' => $category, 'amount' => '12.30', 'date' => '2026-02-28',
        ]);
        self::assertBeforeOpening($client);

        $this->createExpense($client, $alice, $account, $category, ['date' => self::OPENING]);
    }

    public function testEditingTheDateToBeforeTheOpeningIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice, ['openingDate' => self::OPENING]);
        $id = $this->createExpense($client, $alice, $account, $this->createCategory($client, $alice, 'Casa'), ['date' => '2026-03-10']);

        $this->requestAs($client, $alice, 'PATCH', "/api/v1/transactions/$id", ['date' => '2026-02-01']);
        self::assertBeforeOpening($client);

        $this->requestAs($client, $alice, 'GET', "/api/v1/transactions/$id");
        self::assertSame('2026-03-10', self::json($client)['date'], 'nothing changed');
    }

    public function testTransferBeforeTheOpeningOfEitherAccountIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $old = $this->createAccount($client, $alice, ['name' => 'Antiga', 'openingDate' => '2026-01-01']);
        $new = $this->createAccount($client, $alice, ['name' => 'Nova', 'openingDate' => self::OPENING]);

        foreach ([[$old, $new], [$new, $old]] as [$from, $to]) {
            $this->requestAs($client, $alice, 'POST', '/api/v1/transfers', ['fromAccountId' => $from, 'toAccountId' => $to, 'amount' => '10.00', 'date' => '2026-02-15']);
            self::assertBeforeOpening($client);
        }

        $transfer = $this->createTransfer($client, $alice, $old, $new, ['date' => self::OPENING]);
        $this->requestAs($client, $alice, 'PATCH', "/api/v1/transfers/$transfer", ['date' => '2026-02-15']);
        self::assertBeforeOpening($client);
    }

    public function testRecurrenceStartingBeforeTheOpeningIsRejected(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $account = $this->createAccount($client, $alice, ['openingDate' => self::OPENING]);
        $payload = ['accountId' => $account, 'categoryId' => $this->createCategory($client, $alice, 'Saúde'), 'type' => 'EXPENSE',
            'amount' => '34.90', 'frequency' => 'MONTHLY', 'description' => 'Ginásio'];

        $this->requestAs($client, $alice, 'POST', '/api/v1/recurrence-rules', [...$payload, 'startDate' => '2026-02-05']);
        self::assertBeforeOpening($client);

        $this->requestAs($client, $alice, 'POST', '/api/v1/recurrence-rules', [...$payload, 'startDate' => self::OPENING]);
        self::assertResponseStatusCodeSame(201);
    }
}
