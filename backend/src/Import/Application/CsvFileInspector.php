<?php

declare(strict_types=1);

namespace App\Import\Application;

/**
 * Checks an uploaded CSV file and reads its records.
 *
 * Records are counted, not physical lines: blank lines and lines with only separators are left
 * out, and a quoted cell can span several lines.
 */
final class CsvFileInspector
{
    public const int MAX_LINES = 10_000;
    public const int MAX_COLUMNS = 100;
    // bytes kept of each cell: enough for any date, amount or description
    public const int MAX_CELL_BYTES = 1024;
    public const string UTF8 = 'UTF-8';
    public const string LATIN1 = 'ISO-8859-1';
    private const string BOM = "\xEF\xBB\xBF";

    /**
     * @return array{encoding: string, delimiter: string, totalRows: int, preview: list<list<string>>}
     *
     * @throws InvalidCsvFile
     */
    public function inspect(string $path): array
    {
        // the file is at most 5 MB (checked before)
        $content = (string) file_get_contents($path);
        if (str_starts_with($content, self::BOM)) {
            $content = substr($content, 3);
        }
        if ('' === trim($content)) {
            throw new InvalidCsvFile('FILE_EMPTY', 'The file is empty.');
        }
        if (1 === preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', $content)) {
            throw new InvalidCsvFile('FILE_BINARY', 'The file looks binary, not CSV.');
        }
        // ISO-8859-1 accepts any byte sequence, so the useful test is "is it valid UTF-8?"
        $encoding = mb_check_encoding($content, 'UTF-8') ? self::UTF8 : self::LATIN1;

        $firstLine = strtok(ltrim($content), "\r\n") ?: '';
        $semicolons = substr_count($firstLine, ';');
        $commas = substr_count($firstLine, ',');
        if (0 === $semicolons && 0 === $commas) {
            throw new InvalidCsvFile('SEPARATOR_NOT_DETECTED', 'Could not detect the column separator (";" or ",").');
        }
        $delimiter = $semicolons >= $commas ? ';' : ',';

        $lines = 0;
        $preview = [];
        foreach ($this->records($path, $delimiter, $encoding) as $cells) {
            if (++$lines > self::MAX_LINES) {
                throw new InvalidCsvFile('TOO_MANY_LINES', \sprintf('The file has more than %d lines.', self::MAX_LINES));
            }
            if (\count($preview) < 5) {
                $preview[] = $cells;
            }
        }

        return ['encoding' => $encoding, 'delimiter' => $delimiter, 'totalRows' => $lines, 'preview' => $preview];
    }

    /** @return list<list<string>> the first records, in UTF-8 */
    public function preview(string $path, string $delimiter, string $encoding, int $count = 5): array
    {
        $preview = [];
        foreach ($this->records($path, $delimiter, $encoding) as $cells) {
            $preview[] = $cells;
            if (\count($preview) >= $count) {
                break;
            }
        }

        return $preview;
    }

    /**
     * Streams the records of the file, in UTF-8 and without the BOM.
     *
     * @return \Generator<int, list<string>> record number (1 is the first record) => cells
     */
    public function records(string $path, string $delimiter, string $encoding): \Generator
    {
        $file = new \SplFileObject($path);
        $file->setFlags(\SplFileObject::READ_CSV | \SplFileObject::SKIP_EMPTY | \SplFileObject::READ_AHEAD | \SplFileObject::DROP_NEW_LINE);
        // explicit escape: the default value is deprecated since PHP 8.4
        $file->setCsvControl($delimiter, '"', '');

        $number = 0;
        foreach ($file as $row) {
            if (!\is_array($row)) {
                continue;
            }
            $cells = array_map(static fn (mixed $c): string => \is_string($c) ? $c : '', $row);
            if (0 === $number) {
                $cells[0] = str_starts_with($cells[0], self::BOM) ? substr($cells[0], 3) : $cells[0];
            }
            if ('' === trim(implode('', $cells))) {
                continue;
            }
            if (\count($cells) > self::MAX_COLUMNS) {
                throw new InvalidCsvFile('TOO_MANY_COLUMNS', \sprintf('The file has more than %d columns.', self::MAX_COLUMNS));
            }
            $cells = array_map(static fn (string $c): string => \strlen($c) > self::MAX_CELL_BYTES ? mb_strcut($c, 0, self::MAX_CELL_BYTES, 'UTF-8' === $encoding ? 'UTF-8' : '8bit') : $c, $cells);
            if (self::LATIN1 === $encoding) {
                // Windows-1252 is what Excel writes in Portugal, and it is ISO-8859-1 plus "€" and quotes
                $cells = array_map(static fn (string $c): string => mb_convert_encoding($c, 'UTF-8', 'Windows-1252'), $cells);
            }

            yield ++$number => array_values($cells);
        }
    }
}
