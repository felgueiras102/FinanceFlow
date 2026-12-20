<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261219163053 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'CSV import: import_batch, import_row and transaction.import_fingerprint';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE import_batch (id UUID NOT NULL, filename VARCHAR(255) NOT NULL, encoding VARCHAR(20) NOT NULL, delimiter VARCHAR(1) NOT NULL, status VARCHAR(20) NOT NULL, total_rows INT NOT NULL, valid_rows INT NOT NULL, invalid_rows INT NOT NULL, duplicate_rows INT NOT NULL, skipped_rows INT NOT NULL, imported_rows INT NOT NULL, mapping JSON DEFAULT NULL, created_at TIMESTAMP(0) WITHOUT TIME ZONE NOT NULL, confirmed_at TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL, user_id UUID NOT NULL, account_id UUID NOT NULL, PRIMARY KEY (id))');
        $this->addSql('CREATE INDEX idx_import_batch_user_created ON import_batch (user_id, created_at)');
        $this->addSql('CREATE INDEX idx_import_batch_status_created ON import_batch (status, created_at)');
        $this->addSql('CREATE INDEX IDX_155EFD1AA76ED395 ON import_batch (user_id)');
        $this->addSql('CREATE INDEX IDX_155EFD1A9B6B5FBA ON import_batch (account_id)');
        $this->addSql('CREATE TABLE import_row (id UUID NOT NULL, row_number INT NOT NULL, raw_data JSONB NOT NULL, transaction_date DATE DEFAULT NULL, amount NUMERIC(19, 4) DEFAULT NULL, description VARCHAR(255) NOT NULL, status VARCHAR(20) NOT NULL, error_code VARCHAR(30) DEFAULT NULL, error_message VARCHAR(255) DEFAULT NULL, forced BOOLEAN DEFAULT false NOT NULL, fingerprint VARCHAR(64) DEFAULT NULL, category_suggested BOOLEAN DEFAULT false NOT NULL, batch_id UUID NOT NULL, category_id UUID DEFAULT NULL, transaction_id UUID DEFAULT NULL, PRIMARY KEY (id))');
        $this->addSql('CREATE INDEX idx_import_row_batch_status ON import_row (batch_id, status)');
        $this->addSql('CREATE UNIQUE INDEX uniq_import_row_batch_number ON import_row (batch_id, row_number)');
        $this->addSql('CREATE INDEX IDX_105D565BF39EBE7A ON import_row (batch_id)');
        $this->addSql('CREATE INDEX IDX_105D565B12469DE2 ON import_row (category_id)');
        $this->addSql('CREATE INDEX IDX_105D565B2FC0CB0F ON import_row (transaction_id)');
        $this->addSql('ALTER TABLE import_batch ADD CONSTRAINT FK_155EFD1AA76ED395 FOREIGN KEY (user_id) REFERENCES app_user (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE import_batch ADD CONSTRAINT FK_155EFD1A9B6B5FBA FOREIGN KEY (account_id) REFERENCES account (id) NOT DEFERRABLE');
        $this->addSql('ALTER TABLE import_row ADD CONSTRAINT FK_105D565BF39EBE7A FOREIGN KEY (batch_id) REFERENCES import_batch (id) ON DELETE CASCADE NOT DEFERRABLE');
        $this->addSql('ALTER TABLE import_row ADD CONSTRAINT FK_105D565B12469DE2 FOREIGN KEY (category_id) REFERENCES category (id) ON DELETE SET NULL NOT DEFERRABLE');
        $this->addSql('ALTER TABLE import_row ADD CONSTRAINT FK_105D565B2FC0CB0F FOREIGN KEY (transaction_id) REFERENCES transaction (id) ON DELETE SET NULL NOT DEFERRABLE');
        $this->addSql('ALTER TABLE transaction ADD import_fingerprint VARCHAR(64) DEFAULT NULL');
        $this->addSql('CREATE INDEX idx_tx_import_fingerprint ON transaction (import_fingerprint) WHERE (import_fingerprint IS NOT NULL)');
        // O Doctrine não gere CHECKs: estes não vêm do mapeamento.
        $this->addSql("ALTER TABLE import_batch ADD CONSTRAINT chk_import_batch_status CHECK (status IN ('UPLOADED', 'VALIDATED', 'CONFIRMED', 'EXPIRED'))");
        $this->addSql("ALTER TABLE import_batch ADD CONSTRAINT chk_import_batch_encoding CHECK (encoding IN ('UTF-8', 'ISO-8859-1'))");
        $this->addSql("ALTER TABLE import_batch ADD CONSTRAINT chk_import_batch_delimiter CHECK (delimiter IN (';', ','))");
        $this->addSql('ALTER TABLE import_batch ADD CONSTRAINT chk_import_batch_counts CHECK (total_rows >= 0 AND valid_rows >= 0 AND invalid_rows >= 0 AND duplicate_rows >= 0 AND skipped_rows >= 0 AND imported_rows >= 0)');
        $this->addSql("ALTER TABLE import_batch ADD CONSTRAINT chk_import_batch_confirmed CHECK ((status = 'CONFIRMED') = (confirmed_at IS NOT NULL))");
        $this->addSql("ALTER TABLE import_row ADD CONSTRAINT chk_import_row_status CHECK (status IN ('VALID', 'INVALID', 'DUPLICATE', 'SKIPPED', 'IMPORTED'))");
        // a row that can become a transaction has a date, a non-zero amount and a fingerprint
        $this->addSql("ALTER TABLE import_row ADD CONSTRAINT chk_import_row_parsed CHECK (status = 'INVALID' OR (transaction_date IS NOT NULL AND amount IS NOT NULL AND amount <> 0 AND fingerprint IS NOT NULL))");
        // only imported rows point to a transaction (the link becomes NULL if the transaction is deleted)
        $this->addSql("ALTER TABLE import_row ADD CONSTRAINT chk_import_row_imported CHECK (transaction_id IS NULL OR status = 'IMPORTED')");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE import_batch DROP CONSTRAINT FK_155EFD1AA76ED395');
        $this->addSql('ALTER TABLE import_batch DROP CONSTRAINT FK_155EFD1A9B6B5FBA');
        $this->addSql('ALTER TABLE import_row DROP CONSTRAINT FK_105D565BF39EBE7A');
        $this->addSql('ALTER TABLE import_row DROP CONSTRAINT FK_105D565B12469DE2');
        $this->addSql('ALTER TABLE import_row DROP CONSTRAINT FK_105D565B2FC0CB0F');
        $this->addSql('DROP TABLE import_batch');
        $this->addSql('DROP TABLE import_row');
        $this->addSql('DROP INDEX idx_tx_import_fingerprint');
        $this->addSql('ALTER TABLE transaction DROP import_fingerprint');
    }
}
