<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261220175117 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'User name; bank, IBAN and card digits on accounts';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE account ADD institution VARCHAR(60) DEFAULT NULL');
        $this->addSql('ALTER TABLE account ADD iban VARCHAR(34) DEFAULT NULL');
        $this->addSql('ALTER TABLE account ADD card_last_digits VARCHAR(4) DEFAULT NULL');
        $this->addSql('ALTER TABLE app_user ADD name VARCHAR(100) DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE account DROP institution');
        $this->addSql('ALTER TABLE account DROP iban');
        $this->addSql('ALTER TABLE account DROP card_last_digits');
        $this->addSql('ALTER TABLE app_user DROP name');
    }
}
