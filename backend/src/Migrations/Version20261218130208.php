<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261218130208 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'One transaction per recurrence rule and occurrence: the generator relies on it with ON CONFLICT DO NOTHING';
    }

    public function up(Schema $schema): void
    {
        // Índice parcial: o ON CONFLICT do gerador tem de repetir o mesmo WHERE.
        $this->addSql('CREATE UNIQUE INDEX uniq_tx_rule_occurrence ON transaction (recurrence_rule_id, occurrence_date) WHERE recurrence_rule_id IS NOT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP INDEX uniq_tx_rule_occurrence');
    }
}
