<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261217111109 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'When an account was archived';
    }

    public function up(Schema $schema): void
    {
        // As contas já arquivadas ficam com NULL: não se sabe quando foram arquivadas.
        $this->addSql('ALTER TABLE account ADD archived_at TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL');
        $this->addSql('ALTER TABLE account ADD CONSTRAINT chk_account_archived_at CHECK (archived_at IS NULL OR archived)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE account DROP CONSTRAINT chk_account_archived_at');
        $this->addSql('ALTER TABLE account DROP archived_at');
    }
}
