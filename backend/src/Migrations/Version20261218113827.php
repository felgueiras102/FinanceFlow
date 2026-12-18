<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261218113827 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Monthly budgets per expense category';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE budget (id UUID NOT NULL, period_type VARCHAR(10) NOT NULL, period_start DATE NOT NULL, limit_amount NUMERIC(19, 4) NOT NULL, currency CHAR(3) NOT NULL, created_at TIMESTAMP(0) WITHOUT TIME ZONE NOT NULL, user_id UUID NOT NULL, category_id UUID NOT NULL, PRIMARY KEY (id))');
        $this->addSql('CREATE UNIQUE INDEX uniq_budget_period ON budget (user_id, category_id, period_start)');
        $this->addSql('CREATE INDEX IDX_73F2F77BA76ED395 ON budget (user_id)');
        $this->addSql('CREATE INDEX IDX_73F2F77B12469DE2 ON budget (category_id)');
        $this->addSql('ALTER TABLE budget ADD CONSTRAINT FK_73F2F77BA76ED395 FOREIGN KEY (user_id) REFERENCES app_user (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE budget ADD CONSTRAINT FK_73F2F77B12469DE2 FOREIGN KEY (category_id) REFERENCES category (id) NOT DEFERRABLE');
        // O Doctrine não gere CHECKs: estes não vêm do mapeamento.
        $this->addSql('ALTER TABLE budget ADD CONSTRAINT chk_budget_limit_positive CHECK (limit_amount > 0)');
        $this->addSql("ALTER TABLE budget ADD CONSTRAINT chk_budget_period_type CHECK (period_type = 'MONTHLY')");
        $this->addSql('ALTER TABLE budget ADD CONSTRAINT chk_budget_period_start CHECK (EXTRACT(DAY FROM period_start) = 1)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE budget DROP CONSTRAINT FK_73F2F77BA76ED395');
        $this->addSql('ALTER TABLE budget DROP CONSTRAINT FK_73F2F77B12469DE2');
        $this->addSql('DROP TABLE budget');
    }
}
