<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261216123549 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE transaction ADD reversal_of_id UUID DEFAULT NULL');
        $this->addSql('ALTER TABLE transaction ADD CONSTRAINT FK_723705D129A0BB4E FOREIGN KEY (reversal_of_id) REFERENCES transaction (id)');
        $this->addSql('CREATE UNIQUE INDEX uniq_tx_reversal_of ON transaction (reversal_of_id)');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE transaction DROP CONSTRAINT FK_723705D129A0BB4E');
        $this->addSql('DROP INDEX uniq_tx_reversal_of');
        $this->addSql('ALTER TABLE transaction DROP reversal_of_id');
    }
}
