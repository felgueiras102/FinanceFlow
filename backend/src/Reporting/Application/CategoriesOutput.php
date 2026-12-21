<?php

declare(strict_types=1);

namespace App\Reporting\Application;

use App\Reporting\Domain\PercentShare;
use App\Reporting\Domain\ReportPeriod;
use App\Shared\Domain\Money\MoneyFactory;
use Brick\Money\Money;

/** GET /reports/categories. */
final readonly class CategoriesOutput
{
    /** A chave interna das transações sem categoria; não é um UUID, por isso não colide com uma categoria. */
    private const string UNCATEGORIZED = 'uncategorized';

    /** @param list<CategoryTotalOutput> $items por total decrescente (empate: nome); vazio quando não há movimentos */
    public function __construct(
        public string $type,
        public string $currency,
        public PeriodOutput $period,
        public string $total,
        public array $items,
    ) {
    }

    /**
     * Monta a árvore a partir das linhas por categoria (CategoryTotalsQuery). As percentagens, das
     * mães e das filhas, são a parte do total geral. A linha sem categoria (`id` null) vira um item
     * de topo com `categoryId` e `name` a null, sem filhas: a interface dá-lhe o nome.
     *
     * @param list<array{id: ?string, name: ?string, parent_id: ?string, parent_name: ?string, total: numeric-string}> $rows
     */
    public static function from(string $type, string $currency, ReportPeriod $period, array $rows): self
    {
        $grandTotal = Money::zero($currency);
        /** @var array<string, array{name: string, total: Money, children: list<array{id: string, name: string, total: Money}>}> $roots */
        $roots = [];
        foreach ($rows as $row) {
            $amount = Money::of($row['total'], $currency);
            $grandTotal = $grandTotal->plus($amount);
            // uma mãe só com movimentos nas filhas não vem na query como linha própria: entra com 0 diretos
            $rootId = $row['parent_id'] ?? $row['id'] ?? self::UNCATEGORIZED;
            $roots[$rootId] ??= ['name' => $row['parent_name'] ?? $row['name'] ?? '', 'total' => Money::zero($currency), 'children' => []];
            $roots[$rootId]['total'] = $roots[$rootId]['total']->plus($amount);
            // uma filha tem sempre id e nome (só a linha sem categoria os tem a null)
            if (null !== $row['parent_id'] && null !== $row['id'] && null !== $row['name']) {
                $roots[$rootId]['children'][] = ['id' => $row['id'], 'name' => $row['name'], 'total' => $amount];
            }
        }

        $items = [];
        foreach ($roots as $id => $root) {
            $children = array_map(
                static fn (array $c): CategoryChildTotalOutput => new CategoryChildTotalOutput($c['id'], $c['name'], MoneyFactory::toApi($c['total']), PercentShare::of($c['total'], $grandTotal)),
                self::sorted($root['children']),
            );
            $items[] = ['id' => (string) $id, 'name' => $root['name'], 'total' => $root['total'], 'children' => $children];
        }

        return new self($type, $currency, PeriodOutput::from($period), MoneyFactory::toApi($grandTotal), array_map(
            static fn (array $r): CategoryTotalOutput => self::UNCATEGORIZED === $r['id']
                ? new CategoryTotalOutput(null, null, MoneyFactory::toApi($r['total']), PercentShare::of($r['total'], $grandTotal), [])
                : new CategoryTotalOutput($r['id'], $r['name'], MoneyFactory::toApi($r['total']), PercentShare::of($r['total'], $grandTotal), $r['children']),
            self::sorted($items),
        ));
    }

    /**
     * Total decrescente; empate pelo nome e depois pelo id, para a ordem ser sempre a mesma.
     *
     * @template T of array{id: string, name: string, total: Money}
     *
     * @param list<T> $nodes
     *
     * @return list<T>
     */
    private static function sorted(array $nodes): array
    {
        usort($nodes, static fn (array $a, array $b): int => $b['total']->compareTo($a['total'])
            ?: strcmp($a['name'], $b['name'])
            ?: strcmp($a['id'], $b['id']));

        return $nodes;
    }
}
