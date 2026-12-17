<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261217093213 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Transferências com duas pernas em transaction';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE transfer (id UUID NOT NULL, amount NUMERIC(19, 4) NOT NULL, currency CHAR(3) NOT NULL, transfer_date DATE NOT NULL, description VARCHAR(255) NOT NULL, status VARCHAR(255) NOT NULL, created_at TIMESTAMP(0) WITHOUT TIME ZONE NOT NULL, user_id UUID NOT NULL, from_account_id UUID NOT NULL, to_account_id UUID NOT NULL, reversal_of_id UUID DEFAULT NULL, PRIMARY KEY (id))');
        $this->addSql('CREATE INDEX idx_transfer_user_date ON transfer (user_id, transfer_date)');
        $this->addSql('CREATE UNIQUE INDEX uniq_transfer_reversal_of ON transfer (reversal_of_id)');
        $this->addSql('CREATE INDEX IDX_4034A3C0A76ED395 ON transfer (user_id)');
        $this->addSql('CREATE INDEX IDX_4034A3C0B0CF99BD ON transfer (from_account_id)');
        $this->addSql('CREATE INDEX IDX_4034A3C0BC58BDC7 ON transfer (to_account_id)');
        $this->addSql('ALTER TABLE transfer ADD CONSTRAINT FK_4034A3C0A76ED395 FOREIGN KEY (user_id) REFERENCES app_user (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE transfer ADD CONSTRAINT FK_4034A3C0B0CF99BD FOREIGN KEY (from_account_id) REFERENCES account (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE transfer ADD CONSTRAINT FK_4034A3C0BC58BDC7 FOREIGN KEY (to_account_id) REFERENCES account (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE transfer ADD CONSTRAINT FK_4034A3C029A0BB4E FOREIGN KEY (reversal_of_id) REFERENCES transfer (id)');
        $this->addSql('ALTER TABLE transaction ADD transfer_id UUID DEFAULT NULL');
        $this->addSql('ALTER TABLE transaction ADD CONSTRAINT FK_723705D1537048AF FOREIGN KEY (transfer_id) REFERENCES transfer (id)');
        $this->addSql('CREATE INDEX IDX_723705D1537048AF ON transaction (transfer_id)');
        // O Doctrine não gere CHECKs: estes não vêm do mapeamento.
        $this->addSql('ALTER TABLE transfer ADD CONSTRAINT chk_transfer_amount_positive CHECK (amount > 0)');
        $this->addSql('ALTER TABLE transfer ADD CONSTRAINT chk_transfer_distinct_accounts CHECK (from_account_id <> to_account_id)');
        // uma perna tem sempre transferência e só as pernas a têm
        $this->addSql("ALTER TABLE transaction ADD CONSTRAINT chk_transaction_transfer_leg CHECK ((type IN ('TRANSFER_IN', 'TRANSFER_OUT')) = (transfer_id IS NOT NULL))");
        $this->addSql("ALTER TABLE transaction ADD CONSTRAINT chk_transaction_leg_no_category CHECK (type IN ('INCOME', 'EXPENSE') OR category_id IS NULL)");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE transaction DROP CONSTRAINT chk_transaction_leg_no_category');
        $this->addSql('ALTER TABLE transaction DROP CONSTRAINT chk_transaction_transfer_leg');
        $this->addSql('ALTER TABLE transaction DROP CONSTRAINT FK_723705D1537048AF');
        $this->addSql('DROP INDEX IDX_723705D1537048AF');
        $this->addSql('ALTER TABLE transaction DROP transfer_id');
        $this->addSql('DROP TABLE transfer');
    }
}
