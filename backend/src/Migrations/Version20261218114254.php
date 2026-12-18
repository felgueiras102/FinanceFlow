<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261218114254 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Recurrence rules, and the link from a generated transaction to its rule and occurrence';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE recurrence_rule (id UUID NOT NULL, type VARCHAR(255) NOT NULL, amount NUMERIC(19, 4) NOT NULL, currency CHAR(3) NOT NULL, description VARCHAR(255) NOT NULL, frequency VARCHAR(255) NOT NULL, interval_count SMALLINT NOT NULL, day_of_month SMALLINT DEFAULT NULL, start_date DATE NOT NULL, end_date DATE DEFAULT NULL, next_occurrence_date DATE DEFAULT NULL, status VARCHAR(255) NOT NULL, created_at TIMESTAMP(0) WITHOUT TIME ZONE NOT NULL, user_id UUID NOT NULL, account_id UUID NOT NULL, category_id UUID NOT NULL, PRIMARY KEY (id))');
        $this->addSql('CREATE INDEX idx_rule_status_next ON recurrence_rule (status, next_occurrence_date)');
        $this->addSql('CREATE INDEX idx_rule_user ON recurrence_rule (user_id)');
        $this->addSql('CREATE INDEX IDX_C678E2449B6B5FBA ON recurrence_rule (account_id)');
        $this->addSql('CREATE INDEX IDX_C678E24412469DE2 ON recurrence_rule (category_id)');
        $this->addSql('ALTER TABLE recurrence_rule ADD CONSTRAINT FK_C678E244A76ED395 FOREIGN KEY (user_id) REFERENCES app_user (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE recurrence_rule ADD CONSTRAINT FK_C678E2449B6B5FBA FOREIGN KEY (account_id) REFERENCES account (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE recurrence_rule ADD CONSTRAINT FK_C678E24412469DE2 FOREIGN KEY (category_id) REFERENCES category (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE transaction ADD occurrence_date DATE DEFAULT NULL');
        $this->addSql('ALTER TABLE transaction ADD recurrence_rule_id UUID DEFAULT NULL');
        $this->addSql('ALTER TABLE transaction ADD CONSTRAINT FK_723705D12344888A FOREIGN KEY (recurrence_rule_id) REFERENCES recurrence_rule (id)');
        $this->addSql('CREATE INDEX IDX_723705D12344888A ON transaction (recurrence_rule_id)');
        // O Doctrine não gere CHECKs: estes não vêm do mapeamento.
        $this->addSql('ALTER TABLE recurrence_rule ADD CONSTRAINT chk_rule_amount_positive CHECK (amount > 0)');
        $this->addSql('ALTER TABLE recurrence_rule ADD CONSTRAINT chk_rule_interval CHECK (interval_count >= 1)');
        $this->addSql('ALTER TABLE recurrence_rule ADD CONSTRAINT chk_rule_day CHECK (day_of_month IS NULL OR day_of_month BETWEEN 1 AND 31)');
        $this->addSql('ALTER TABLE recurrence_rule ADD CONSTRAINT chk_rule_dates CHECK (end_date IS NULL OR end_date >= start_date)');
        $this->addSql("ALTER TABLE recurrence_rule ADD CONSTRAINT chk_rule_type CHECK (type IN ('INCOME', 'EXPENSE'))");
        $this->addSql("ALTER TABLE recurrence_rule ADD CONSTRAINT chk_rule_next CHECK ((status = 'ENDED') = (next_occurrence_date IS NULL))");
        $this->addSql('ALTER TABLE transaction ADD CONSTRAINT chk_transaction_occurrence CHECK ((recurrence_rule_id IS NULL) = (occurrence_date IS NULL))');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE transaction DROP CONSTRAINT chk_transaction_occurrence');
        $this->addSql('ALTER TABLE transaction DROP CONSTRAINT FK_723705D12344888A');
        $this->addSql('DROP INDEX IDX_723705D12344888A');
        $this->addSql('ALTER TABLE transaction DROP occurrence_date');
        $this->addSql('ALTER TABLE transaction DROP recurrence_rule_id');
        $this->addSql('DROP TABLE recurrence_rule');
    }
}
