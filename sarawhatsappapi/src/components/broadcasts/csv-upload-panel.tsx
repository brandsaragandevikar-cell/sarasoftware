'use client';

import { useRef, useState, useCallback } from 'react';
import { Upload, FileText, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface CsvContact {
  phone: string;
  name?: string;
}

interface CsvUploadPanelProps {
  contacts: CsvContact[];
  onContactsParsed: (contacts: CsvContact[]) => void;
}

/**
 * Parses a raw CSV string into an array of {phone, name} objects.
 * Handles quoted fields (RFC-4180 subset) and skips rows without a phone value.
 */
function parseCsv(raw: string): CsvContact[] | { error: string } {
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { error: 'empty' };

  /** Parse a single CSV line, respecting double-quoted fields. */
  function parseLine(line: string): string[] {
    const cols: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cols.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  }

  const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
  const phoneIdx = headers.indexOf('phone');

  if (phoneIdx === -1) return { error: 'missing_phone' };

  const nameIdx = headers.indexOf('name');

  const contacts: CsvContact[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseLine(lines[i]);
    const phone = cols[phoneIdx]?.trim();
    if (!phone) continue;
    const name =
      nameIdx !== -1 && cols[nameIdx]?.trim() ? cols[nameIdx].trim() : undefined;
    contacts.push({ phone, name });
  }

  return contacts;
}

export function CsvUploadPanel({ contacts, onContactsParsed }: CsvUploadPanelProps) {
  const t = useTranslations('Broadcasts.wizard.selectAudience');
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const processFile = useCallback(
    (file: File) => {
      if (!file.name.toLowerCase().endsWith('.csv')) {
        setError(t('errorCsvParse'));
        return;
      }

      setError(null);
      setFileName(file.name);

      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target?.result as string;
        const result = parseCsv(text);

        if ('error' in result) {
          if (result.error === 'missing_phone') {
            setError(t('errorCsvMissingPhone'));
          } else {
            setError(t('errorCsvParse'));
          }
          onContactsParsed([]);
          return;
        }

        if (result.length === 0) {
          setError(t('errorCsvParse'));
          onContactsParsed([]);
          return;
        }

        onContactsParsed(result);
      };
      reader.onerror = () => {
        setError(t('errorCsvParse'));
      };
      reader.readAsText(file);
    },
    [onContactsParsed, t],
  );

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    // Reset so the same file can be re-uploaded after clearing.
    e.target.value = '';
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  function handleClear() {
    onContactsParsed([]);
    setFileName(null);
    setError(null);
  }

  const hasContacts = contacts.length > 0;

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card/50 p-4">
      {/* Section header */}
      <p className="text-sm font-medium text-foreground">{t('uploadCsv')}</p>
      <p className="text-xs text-muted-foreground">{t('csvFormatDesc')}</p>

      {/* Dropzone */}
      {!hasContacts ? (
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload CSV file"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={[
            'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-all',
            isDragging
              ? 'border-primary bg-primary/10'
              : 'border-border hover:border-primary/50 hover:bg-muted/50',
          ].join(' ')}
        >
          <Upload
            className={[
              'h-8 w-8 transition-colors',
              isDragging ? 'text-primary' : 'text-muted-foreground',
            ].join(' ')}
          />
          <div>
            <p className="text-sm font-medium text-foreground">
              Drag &amp; drop or click to upload
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t('csvFormatDesc')}
            </p>
          </div>
        </div>
      ) : (
        /* Success state — show parsed summary */
        <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 shrink-0 text-primary" />
            <div>
              {fileName && (
                <p className="text-xs font-medium text-foreground">{fileName}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {t('csvContactsFound', { count: contacts.length })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <button
              onClick={handleClear}
              aria-label="Remove uploaded CSV"
              className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Replace link shown when contacts are already loaded */}
      {hasContacts && (
        <button
          onClick={() => inputRef.current?.click()}
          className="text-xs text-primary underline-offset-2 hover:underline"
        >
          Replace file
        </button>
      )}

      <input
        ref={inputRef}
        id="csv-broadcast-upload"
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={handleFileChange}
        aria-label="CSV file input"
      />
    </div>
  );
}
