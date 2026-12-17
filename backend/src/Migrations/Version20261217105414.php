<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261217105414 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Optional credit limit on credit card accounts';
    }

    public function up(Schema $schema): void
    {
        // As contas que já existem ficam com NULL: não há nada a converter.
        $this->addSql('ALTER TABLE account ADD credit_limit NUMERIC(19, 4) DEFAULT NULL');
        $this->addSql("ALTER TABLE account ADD CONSTRAINT chk_account_credit_limit CHECK (credit_limit IS NULL OR (type = 'CREDIT_CARD' AND credit_limit > 0))");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE account DROP CONSTRAINT chk_account_credit_limit');
        $this->addSql('ALTER TABLE account DROP credit_limit');
    }
}
