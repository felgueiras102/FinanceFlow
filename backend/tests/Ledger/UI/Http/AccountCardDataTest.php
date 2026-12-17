<?php

declare(strict_types=1);

namespace App\Tests\Ledger\UI\Http;

/** O que o cartão de cada conta mostra além do saldo: o número de transações e a data de arquivo. */
final class AccountCardDataTest extends LedgerTestCase
{
    private const URI = '/api/v1/accounts';

    public function testEachAccountCountsItsTransactionsInTheSameList(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $checking = $this->createAccount($client, $alice);
        $savings = $this->createAccount($client, $alice, ['name' => 'Poupança', 'type' => 'SAVINGS']);
        $empty = $this->createAccount($client, $alice, ['name' => 'Vazia']);
        $food = $this->createCategory($client, $alice, 'Comida');
        $this->createExpense($client, $alice, $checking, $food);
        $this->createExpense($client, $alice, $checking, $food, ['date' => '2026-04-01']);
        // cada perna conta na sua conta
        $this->createTransfer($client, $alice, $checking, $savings);

        $this->requestAs($client, $alice, 'GET', self::URI);
        $counts = array_column(self::json($client), 'transactionCount', 'id');

        self::assertSame([$checking => 3, $savings => 1, $empty => 0], $counts);

        // com asOf, só até essa data
        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$checking.'?asOf=2026-03-31');
        self::assertSame(2, self::json($client)['transactionCount']);
    }

    public function testArchivingRecordsWhenAndKeepsTheFirstDate(): void
    {
        $client = static::createClient();
        $alice = $this->createUser();
        $id = $this->createAccount($client, $alice);

        $this->requestAs($client, $alice, 'POST', self::URI.'/'.$id.'/archive');
        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$id);
        $archivedAt = self::json($client)['archivedAt'];
        self::assertIsString($archivedAt);
        self::assertEqualsWithDelta(time(), (new \DateTimeImmutable($archivedAt))->getTimestamp(), 60);

        $this->requestAs($client, $alice, 'POST', self::URI.'/'.$id.'/archive');
        $this->requestAs($client, $alice, 'GET', self::URI.'/'.$id);
        self::assertSame($archivedAt, self::json($client)['archivedAt']);
    }
}
