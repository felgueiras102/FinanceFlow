<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261219112951 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Savings goals and their contributions (virtual allocations from an account)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE goal_contribution (id UUID NOT NULL, amount NUMERIC(19, 4) NOT NULL, contributed_at DATE NOT NULL, note VARCHAR(255) DEFAULT NULL, created_at TIMESTAMP(0) WITHOUT TIME ZONE NOT NULL, goal_id UUID NOT NULL, account_id UUID NOT NULL, PRIMARY KEY (id))');
        $this->addSql('CREATE INDEX idx_contribution_account ON goal_contribution (account_id)');
        $this->addSql('CREATE INDEX idx_contribution_goal ON goal_contribution (goal_id)');
        $this->addSql('CREATE TABLE savings_goal (id UUID NOT NULL, name VARCHAR(100) NOT NULL, target_amount NUMERIC(19, 4) NOT NULL, currency CHAR(3) NOT NULL, target_date DATE DEFAULT NULL, status VARCHAR(255) NOT NULL, created_at TIMESTAMP(0) WITHOUT TIME ZONE NOT NULL, user_id UUID NOT NULL, PRIMARY KEY (id))');
        $this->addSql('CREATE INDEX idx_goal_user ON savings_goal (user_id)');
        $this->addSql('ALTER TABLE goal_contribution ADD CONSTRAINT FK_CFC48A74667D1AFE FOREIGN KEY (goal_id) REFERENCES savings_goal (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE goal_contribution ADD CONSTRAINT FK_CFC48A749B6B5FBA FOREIGN KEY (account_id) REFERENCES account (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE savings_goal ADD CONSTRAINT FK_D3D1CD16A76ED395 FOREIGN KEY (user_id) REFERENCES app_user (id) NOT DEFERRABLE');
        // O Doctrine não gere CHECKs: estes não vêm do mapeamento.
        $this->addSql('ALTER TABLE savings_goal ADD CONSTRAINT chk_goal_target_positive CHECK (target_amount > 0)');
        $this->addSql("ALTER TABLE savings_goal ADD CONSTRAINT chk_goal_status CHECK (status IN ('ACTIVE', 'ACHIEVED', 'CANCELLED'))");
        $this->addSql('ALTER TABLE goal_contribution ADD CONSTRAINT chk_contribution_positive CHECK (amount > 0)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE goal_contribution DROP CONSTRAINT FK_CFC48A74667D1AFE');
        $this->addSql('ALTER TABLE goal_contribution DROP CONSTRAINT FK_CFC48A749B6B5FBA');
        $this->addSql('ALTER TABLE savings_goal DROP CONSTRAINT FK_D3D1CD16A76ED395');
        $this->addSql('DROP TABLE goal_contribution');
        $this->addSql('DROP TABLE savings_goal');
    }
}
