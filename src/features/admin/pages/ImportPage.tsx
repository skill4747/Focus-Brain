import { useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ClipboardPaste, Download, FileSpreadsheet, FileText, RotateCcw, UploadCloud, XCircle } from 'lucide-react';
import {
  Alert, Badge, Button, Card, CardBody, CardFooter, CardHeader, Checkbox, EmptyState, ErrorState, Field, PageHeader, Select, SkeletonRows,
  StatCard, TBody, THead, Table, Td, Th, Tr, Tabs, Textarea, Input, useToast,
} from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { getErrorMessage } from '@/lib/errors';
import { cn, formatDateTime, truncate } from '@/lib/utils';
import type { ContentStatus } from '@/types/database';
import type { ImportError, ImportResult } from '@/types/domain';
import { checkDuplicates, fetchImportReport, importQuestions, useAdminSubjects, useImportHistory } from '../api';
import { ACCEPTED_EXTENSIONS, MAX_FILE_BYTES, readSpreadsheet, type ParsedSheet } from '../import/fileReader';
import { parseMcqText, readDocxText, TEXT_EXAMPLE } from '../import/textParser';
import {
  IMPORT_FIELDS, MAX_IMPORT_ROWS, TEMPLATE_EXAMPLE, TEMPLATE_HEADERS, autoMap, buildRows, errorsToCsv, isBlankRow, missingRequired,
  templateCsv, validateRows, type ColumnMapping, type ValidatedRow, importReportCsv,
} from '../import/importModel';
import { useQueryClient } from '@tanstack/react-query';

type Step = 'upload' | 'map' | 'preview' | 'result';
type Method = 'sheet' | 'document' | 'paste';

function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadXlsxTemplate() {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const header = TEMPLATE_HEADERS.map((h) => ({ value: h, fontWeight: 'bold' as const }));
  const example = TEMPLATE_EXAMPLE.map((v) => ({ value: v }));
  await writeXlsxFile([header, example], { columns: TEMPLATE_HEADERS.map((h) => ({ width: h === 'Question' || h === 'Explanation' ? 60 : 22 })) }).toFile('focus-brain-question-template.xlsx');
}

const steps: { key: Step; label: string }[] = [
  { key: 'upload', label: 'Upload' },
  { key: 'map', label: 'Map columns' },
  { key: 'preview', label: 'Validate & preview' },
  { key: 'result', label: 'Result' },
];

export default function ImportPage() {
  useDocumentTitle('Bulk import');
  const toast = useToast();
  const qc = useQueryClient();
  const subjects = useAdminSubjects();
  const history = useImportHistory();
  const inputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>('upload');
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [readError, setReadError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [method, setMethod] = useState<Method>('sheet');
  const [source, setSource] = useState<'sheet' | 'text'>('sheet');
  const [sourceName, setSourceName] = useState('');
  const [pasted, setPasted] = useState('');
  const [textSubject, setTextSubject] = useState('');
  const [textTopic, setTextTopic] = useState('');
  const [textDifficulty, setTextDifficulty] = useState('');
  const docRef = useRef<HTMLInputElement>(null);

  const [createTopics, setCreateTopics] = useState(false);
  const [mode, setMode] = useState<'all_or_nothing' | 'valid_only'>('all_or_nothing');
  const [defaultStatus, setDefaultStatus] = useState<ContentStatus>('draft');
  const [duplicates, setDuplicates] = useState<Set<number>>(new Set());
  const [checking, setChecking] = useState(false);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'invalid' | 'valid'>('all');

  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const dataRows = useMemo(() => (sheet ? sheet.rows.filter((r) => !isBlankRow(r)) : []), [sheet]);
  const firstRow = source === 'text' ? 1 : 2;
  const builtRows = useMemo(() => buildRows(dataRows, mapping, firstRow), [dataRows, mapping, firstRow]);
  const validated: ValidatedRow[] = useMemo(() => {
    if (!subjects.data) return [];
    return validateRows(builtRows, {
      subjects: subjects.data.map((s) => ({ name: s.name, slug: s.slug, topics: s.topics.flatMap((t) => [t.name, t.slug]) })),
      createMissingTopics: createTopics,
      existingDuplicates: duplicates,
    });
  }, [builtRows, subjects.data, createTopics, duplicates]);
  const invalidCount = validated.filter((v) => v.errors.length).length;
  const validCount = validated.length - invalidCount;
  const allErrors: ImportError[] = validated.flatMap((v) => v.errors);

  function reset() {
    setStep('upload'); setSheet(null); setMapping({}); setReadError(null); setDuplicates(new Set());
    setResult(null); setImportError(null); setPreviewFilter('all'); setSource('sheet'); setSourceName('');
    if (inputRef.current) inputRef.current.value = '';
    if (docRef.current) docRef.current.value = '';
  }

  const handleFile = useCallback(async (f: File) => {
    setReadError(null);
    setReading(true);
    try {
      const parsed = await readSpreadsheet(f);
      const rows = parsed.rows.filter((r) => !isBlankRow(r));
      if (!rows.length) throw new Error('The file has headers but no question rows.');
      if (rows.length > MAX_IMPORT_ROWS) throw new Error(`The file contains ${rows.length} rows. A single import may contain at most ${MAX_IMPORT_ROWS} rows — please split it.`);
      setSource('sheet');
      setSourceName(f.name);
      setSheet(parsed);
      setMapping(autoMap(parsed.headers));
      setStep('map');
    } catch (e) {
      setReadError(getErrorMessage(e));
    } finally {
      setReading(false);
    }
  }, []);

  /** Text (pasted, .txt or Word): questions are read into the template columns and go straight to validation. */
  async function handleText(text: string, name: string) {
    setReadError(null);
    if (!textSubject) { setReadError('Choose the subject for these questions first.'); return; }
    const parsed = parseMcqText(text, { subject: textSubject, topic: textTopic.trim(), difficulty: textDifficulty });
    const rows = parsed.rows.filter((r) => !isBlankRow(r));
    if (!rows.length) { setReadError('No questions were found. Check that each question has options written as “A.”, “B.”, “C.”, “D.” on their own lines.'); return; }
    if (rows.length > MAX_IMPORT_ROWS) { setReadError(`Found ${rows.length} questions. A single import may contain at most ${MAX_IMPORT_ROWS} — please split the text.`); return; }
    const map = autoMap(parsed.headers);
    setSource('text');
    setSourceName(name);
    setSheet(parsed);
    setMapping(map);
    await goToPreview(buildRows(rows, map, 1));
  }

  async function handleDocument(f: File) {
    setReadError(null);
    setReading(true);
    try {
      const name = f.name.toLowerCase();
      if (f.size > MAX_FILE_BYTES) throw new Error('The file is larger than 10 MB. Please split it into smaller files.');
      let text: string;
      if (name.endsWith('.docx')) text = await readDocxText(f);
      else if (name.endsWith('.txt')) text = await f.text();
      else if (name.endsWith('.doc')) throw new Error('Old .doc files are not supported. In Word choose File → Save As → Word Document (.docx).');
      else throw new Error('Upload a Word (.docx) or text (.txt) file.');
      await handleText(text, f.name);
    } catch (e) {
      setReadError(getErrorMessage(e));
    } finally {
      setReading(false);
      if (docRef.current) docRef.current.value = '';
    }
  }

  async function goToPreview(rows = builtRows) {
    setStep('preview');
    setChecking(true);
    try {
      const dups = await checkDuplicates(rows.map((r) => r.stem));
      setDuplicates(new Set(dups.map((d) => d.index)));
    } catch (e) {
      toast.fromError(e, 'Duplicate check failed');
    } finally {
      setChecking(false);
    }
  }

  async function runImport() {
    if (!sourceName) return;
    setImporting(true);
    setImportError(null);
    try {
      // All rows are sent: the server re-validates and reports every rejected row.
      const res = await importQuestions({ rows: builtRows, fileName: sourceName, mode, createMissingTopics: createTopics, defaultStatus });
      setResult(res);
      setStep('result');
      qc.invalidateQueries({ queryKey: ['admin'] });
    } catch (e) {
      setImportError(getErrorMessage(e));
    } finally {
      setImporting(false);
    }
  }

  const missing = missingRequired(mapping);
  const shownRows = validated.filter((v) => (previewFilter === 'all' ? true : previewFilter === 'invalid' ? v.errors.length > 0 : v.errors.length === 0));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Content"
        title="Bulk import questions"
        description="Add many MCQs at once from an Excel or CSV file, a Word or text file, or text pasted straight in. Every question is checked before anything is saved, and every problem is reported."
        actions={
          <>
            <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={() => download('focus-brain-question-template.csv', '\uFEFF' + templateCsv(), 'text/csv;charset=utf-8')}>CSV template</Button>
            <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={() => downloadXlsxTemplate().catch((e) => toast.fromError(e))}>Excel template</Button>
          </>
        }
      />

      <ol className="flex flex-wrap gap-2" aria-label="Import progress">
        {steps.map((s, i) => {
          const idx = steps.findIndex((x) => x.key === step);
          return (
            <li key={s.key} className={cn('flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium', i === idx ? 'bg-brand-600 text-white' : i < idx ? 'bg-brand-50 text-brand-700' : 'bg-ice-100 text-ink-muted')} aria-current={i === idx ? 'step' : undefined}>
              <span className="tabular-nums">{i + 1}</span>{s.label}
            </li>
          );
        })}
      </ol>

      {step === 'upload' && (
        <Card>
          <CardBody>
            <Tabs
              value={method}
              onChange={(m) => { setMethod(m); setReadError(null); }}
              className="mb-5 w-fit max-w-full"
              items={[
                { value: 'sheet', label: <span className="inline-flex items-center gap-1.5"><FileSpreadsheet className="h-4 w-4" aria-hidden />Excel / CSV</span> },
                { value: 'document', label: <span className="inline-flex items-center gap-1.5"><FileText className="h-4 w-4" aria-hidden />Word / text file</span> },
                { value: 'paste', label: <span className="inline-flex items-center gap-1.5"><ClipboardPaste className="h-4 w-4" aria-hidden />Paste text</span> },
              ]}
            />
            {method !== 'sheet' && (
              <div className="mb-5 grid gap-4 sm:grid-cols-3">
                <Field label="Subject" htmlFor="txt-subject" required hint="Used unless a question has its own “Subject:” line">
                  <Select id="txt-subject" value={textSubject} onChange={(e) => setTextSubject(e.target.value)}>
                    <option value="">Choose a subject…</option>
                    {subjects.data?.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                  </Select>
                </Field>
                <Field label="Topic" htmlFor="txt-topic" hint="Optional; or a “Topic:” line per question">
                  <Input id="txt-topic" value={textTopic} onChange={(e) => setTextTopic(e.target.value)} maxLength={120} />
                </Field>
                <Field label="Difficulty" htmlFor="txt-difficulty" hint="Optional default">
                  <Select id="txt-difficulty" value={textDifficulty} onChange={(e) => setTextDifficulty(e.target.value)}>
                    <option value="">Not set</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </Select>
                </Field>
              </div>
            )}
            {method === 'paste' && (
              <div className="space-y-3">
                <Field label="Questions" htmlFor="txt-paste" hint="Paste one or more MCQs in the format shown below.">
                  <Textarea id="txt-paste" rows={14} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={TEXT_EXAMPLE} className="font-mono text-[13px]" />
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button variant="ghost" size="sm" onClick={() => setPasted(TEXT_EXAMPLE)}>Insert example</Button>
                  <Button onClick={() => handleText(pasted, `Pasted text (${new Date().toLocaleDateString()})`)} disabled={!pasted.trim()} leftIcon={<ClipboardPaste className="h-4 w-4" />}>Read questions</Button>
                </div>
              </div>
            )}
            {method === 'document' && (
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) void handleDocument(f); }}
                className={cn('flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors', dragOver ? 'border-brand-400 bg-brand-50/50' : 'border-ice-300 bg-ice-50/50')}
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-xs ring-1 ring-ice-200"><FileText className="h-7 w-7" aria-hidden /></span>
                <p className="mt-4 text-base font-semibold text-ink">Drop a Word or text file here</p>
                <p className="mt-1 text-sm text-ink-muted">.docx or .txt · up to {MAX_IMPORT_ROWS} questions · max 10 MB</p>
                <input ref={docRef} type="file" accept=".docx,.txt" className="sr-only" id="import-doc" aria-label="Word or text file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleDocument(f); }} />
                <Button className="mt-6" loading={reading} onClick={() => docRef.current?.click()} leftIcon={<FileText className="h-4 w-4" />}>Choose file</Button>
              </div>
            )}
            {method === 'sheet' && (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) void handleFile(f); }}
              className={cn('flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors', dragOver ? 'border-brand-400 bg-brand-50/50' : 'border-ice-300 bg-ice-50/50')}
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-xs ring-1 ring-ice-200"><UploadCloud className="h-7 w-7" aria-hidden /></span>
              <p className="mt-4 text-base font-semibold text-ink">Drag and drop your file here</p>
              <p className="mt-1 text-sm text-ink-muted">.xlsx or .csv · up to {MAX_IMPORT_ROWS} questions · max 10 MB</p>
              <input ref={inputRef} type="file" accept={ACCEPTED_EXTENSIONS.join(',')} className="sr-only" id="import-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }} />
              <Button className="mt-6" loading={reading} onClick={() => inputRef.current?.click()} leftIcon={<FileSpreadsheet className="h-4 w-4" />}>Choose file</Button>
            </div>
            )}
            {readError && <Alert tone="danger" className="mt-4" title="This file can’t be imported">{readError}</Alert>}
            {method !== 'sheet' ? (
              <div className="mt-6 rounded-xl bg-ice-50 p-5 text-sm leading-6 text-ink-soft">
                <p className="font-semibold text-ink">Text format</p>
                <p className="mt-1">Number each question (“1.”, “Q1”), put each option on its own line as <strong>A.</strong> to <strong>D.</strong> (<strong>E.</strong> optional), then a line <strong>Answer: B</strong> — or mark the correct option with <strong>*</strong>. Optional lines: <strong>Explanation:</strong>, <strong>Topic:</strong>, <strong>Difficulty:</strong>, <strong>Reference:</strong>, <strong>Subject:</strong>. In Word, type the numbers and letters yourself: automatic list numbering is not part of the document text.</p>
                <pre className="mt-3 overflow-x-auto rounded-lg bg-white p-3 font-mono text-[12px] leading-5 text-ink-soft ring-1 ring-ice-200">{TEXT_EXAMPLE}</pre>
              </div>
            ) : (
            <div className="mt-6 rounded-xl bg-ice-50 p-5 text-sm leading-6 text-ink-soft">
              <p className="font-semibold text-ink">File format</p>
              <p className="mt-1">One question per row. Required columns: <strong>Subject, Question, Option A–D, Correct Answer</strong>. Optional: Option E (a fifth choice), Topic, Explanation, References (separate with “|”), Difficulty (easy/medium/hard), Status (draft/published). Subjects must already exist; topics can be created automatically.</p>
            </div>
            )}
          </CardBody>
        </Card>
      )}

      {step === 'map' && sheet && (
        <Card>
          <CardHeader title="Map columns" description={`${sourceName} · ${dataRows.length} data rows · ${sheet.headers.length} columns. Columns were matched automatically — check and adjust if needed.`} />
          <Table>
            <THead><tr><Th>Field</Th><Th>File column</Th><Th>Sample value (first row)</Th></tr></THead>
            <TBody>
              {IMPORT_FIELDS.map((f) => {
                const idx = mapping[f.key];
                const sample = idx !== undefined ? String(dataRows[0]?.[idx] ?? '') : '';
                return (
                  <Tr key={f.key}>
                    <Td className="whitespace-nowrap font-medium text-ink">{f.label}{f.required && <span className="ml-0.5 text-rose-500">*</span>}{f.hint && <span className="block text-xs font-normal text-ink-faint">{f.hint}</span>}</Td>
                    <Td className="min-w-[220px]">
                      <Select
                        aria-label={`Column for ${f.label}`}
                        value={idx ?? ''}
                        onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value === '' ? undefined : Number(e.target.value) }))}
                        aria-invalid={f.required && idx === undefined}
                      >
                        <option value="">{f.required ? 'Select a column…' : '— Not imported —'}</option>
                        {sheet.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </Select>
                    </Td>
                    <Td className="max-w-[360px] text-xs text-ink-muted">{truncate(sample, 120) || '—'}</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
          <CardFooter className="justify-between">
            <Button variant="ghost" onClick={reset} leftIcon={<RotateCcw className="h-4 w-4" />}>Start over</Button>
            <div className="flex items-center gap-3">
              {missing.length > 0 && <span className="text-sm text-rose-600">Map: {missing.map((m) => m.label).join(', ')}</span>}
              <Button onClick={() => goToPreview()} disabled={missing.length > 0 || !subjects.data}>Validate rows</Button>
            </div>
          </CardFooter>
        </Card>
      )}

      {step === 'preview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Rows in file" value={validated.length} />
            <StatCard label="Ready to import" value={validCount} tone="success" icon={<CheckCircle2 className="h-4 w-4" />} />
            <StatCard label="Rows with problems" value={invalidCount} tone={invalidCount ? 'danger' : 'success'} icon={<XCircle className="h-4 w-4" />} />
          </div>
          <Card>
            <CardHeader title="Import options" />
            <CardBody className="grid gap-6 lg:grid-cols-3">
              <Field label="If some rows are invalid" htmlFor="imp-mode">
                <Select id="imp-mode" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                  <option value="all_or_nothing">Import nothing (all-or-nothing)</option>
                  <option value="valid_only">Import valid rows, report the rest</option>
                </Select>
              </Field>
              <Field label="Status for rows without a Status value" htmlFor="imp-status">
                <Select id="imp-status" value={defaultStatus} onChange={(e) => setDefaultStatus(e.target.value as ContentStatus)}>
                  <option value="draft">Draft (review before publishing)</option>
                  <option value="published">Published immediately</option>
                </Select>
              </Field>
              <div className="pt-6">
                <Checkbox checked={createTopics} onChange={(e) => setCreateTopics(e.target.checked)} label="Create missing topics" description="Topics not found under the row’s subject will be created." />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Row validation"
              description={checking ? 'Checking for duplicates in the question bank…' : 'Validation is repeated on the server during import.'}
              action={allErrors.length > 0 && <Button size="sm" variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={() => download('import-errors.csv', '\uFEFF' + errorsToCsv(allErrors), 'text/csv;charset=utf-8')}>Error report</Button>}
            />
            <div className="border-b border-ice-200 px-5 py-3 sm:px-6">
              <Tabs value={previewFilter} onChange={setPreviewFilter} items={[{ value: 'all', label: 'All', count: validated.length }, { value: 'invalid', label: 'Problems', count: invalidCount }, { value: 'valid', label: 'Valid', count: validCount }]} className="w-fit" />
            </div>
            {checking ? (
              <div className="p-6"><SkeletonRows rows={5} /></div>
            ) : (
              <div className="max-h-[560px] overflow-y-auto scrollbar-thin">
                <Table>
                  <THead><tr><Th>{source === 'text' ? 'No.' : 'Row'}</Th><Th>Subject / Topic</Th><Th>Question</Th><Th>Answer</Th><Th>Validation</Th></tr></THead>
                  <TBody>
                    {shownRows.slice(0, 500).map((v) => (
                      <Tr key={v.data.row} className={cn(v.errors.length > 0 && 'bg-rose-50/40')}>
                        <Td className="tabular-nums">{v.data.row}</Td>
                        <Td className="whitespace-nowrap text-xs">{v.data.subject || <span className="text-rose-600">—</span>}<span className="block text-ink-faint">{v.data.topic || '—'}</span></Td>
                        <Td className="max-w-[380px] text-[13px]">{truncate(v.data.stem, 140) || <span className="text-rose-600">Missing</span>}</Td>
                        <Td className="font-semibold">{v.data.correct || '—'}</Td>
                        <Td className="min-w-[240px]">
                          {v.errors.length ? (
                            <ul className="space-y-1 text-[12.5px] text-rose-700">{v.errors.map((e, i) => <li key={i} className="flex gap-1.5"><XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{e.message}</li>)}</ul>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[12.5px] text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden />Valid</span>
                          )}
                        </Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
                {shownRows.length > 500 && <p className="px-6 py-3 text-xs text-ink-muted">Showing the first 500 rows. Download the error report for the complete list.</p>}
              </div>
            )}
            <CardFooter className="flex-wrap justify-between">
              {source === 'text'
                ? <Button variant="ghost" onClick={() => setStep('upload')}>Back to edit</Button>
                : <Button variant="ghost" onClick={() => setStep('map')}>Back to mapping</Button>}
              <div className="flex flex-wrap items-center gap-3">
                {invalidCount > 0 && mode === 'all_or_nothing' && <span className="flex items-center gap-1.5 text-sm text-amber-700"><AlertTriangle className="h-4 w-4" aria-hidden />Fix the file or switch to “Import valid rows”.</span>}
                <Button onClick={runImport} loading={importing} disabled={checking || validCount === 0 || (mode === 'all_or_nothing' && invalidCount > 0)}>
                  Import {mode === 'valid_only' ? validCount : validated.length} question{(mode === 'valid_only' ? validCount : validated.length) === 1 ? '' : 's'}
                </Button>
              </div>
            </CardFooter>
          </Card>
          {importError && <Alert tone="danger" title="Import failed — no changes were saved">{importError}</Alert>}
        </div>
      )}

      {step === 'result' && result && (
        <Card>
          <CardBody className="space-y-6">
            {result.rolled_back ? (
              <Alert tone="warning" title="Import rolled back — nothing was saved">
                The server found {result.failed} problem row{result.failed === 1 ? '' : 's'}. Because all-or-nothing mode was selected, no questions were imported.
              </Alert>
            ) : result.failed ? (
              <Alert tone="warning" title={`${result.inserted} imported, ${result.failed} rejected`}>The rows listed below were not imported. Correct them and import those rows again.</Alert>
            ) : (
              <Alert tone="success" title="Import complete">All {result.inserted} questions were imported successfully.</Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Rows processed" value={result.total} />
              <StatCard label="Imported" value={result.inserted} tone="success" />
              <StatCard label="Rejected" value={result.failed} tone={result.failed ? 'danger' : 'success'} />
            </div>
            {result.imported.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-ice-200">
                <div className="flex items-center justify-between border-b border-ice-200 bg-ice-50 px-4 py-2.5">
                  <p className="text-sm font-semibold text-ink">Imported rows ({result.imported.length})</p>
                  <Button size="sm" variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={() => download('import-report.csv', '\ufeff' + importReportCsv(result.imported, result.errors), 'text/csv;charset=utf-8')}>Full report</Button>
                </div>
                <div className="max-h-80 overflow-y-auto scrollbar-thin">
                  <Table>
                    <THead><tr><Th>Row</Th><Th>Question</Th><Th /></tr></THead>
                    <TBody>
                      {result.imported.map((r) => (
                        <Tr key={r.question_id}>
                          <Td className="tabular-nums">{r.row}</Td>
                          <Td className="text-[13px]">{truncate(r.stem, 140)}</Td>
                          <Td className="text-right"><Link to={`/admin/questions/${r.question_id}`} className="text-sm font-medium text-brand-700 hover:underline">Open</Link></Td>
                        </Tr>
                      ))}
                    </TBody>
                  </Table>
                </div>
              </div>
            )}
            {result.errors.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-ice-200">
                <div className="flex items-center justify-between border-b border-ice-200 bg-ice-50 px-4 py-2.5">
                  <p className="text-sm font-semibold text-ink">Problems reported by the server</p>
                  <Button size="sm" variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={() => download('import-errors.csv', '\uFEFF' + errorsToCsv(result.errors), 'text/csv;charset=utf-8')}>Download</Button>
                </div>
                <div className="max-h-80 overflow-y-auto scrollbar-thin">
                  <Table>
                    <THead><tr><Th>Row</Th><Th>Field</Th><Th>Problem</Th></tr></THead>
                    <TBody>{result.errors.map((e, i) => <Tr key={i}><Td className="tabular-nums">{e.row}</Td><Td>{e.field}</Td><Td className="text-rose-700">{e.message}</Td></Tr>)}</TBody>
                  </Table>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button onClick={reset} leftIcon={<RotateCcw className="h-4 w-4" />}>Import another file</Button>
              {result.inserted > 0 && <Link to="/admin/questions" className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-brand-700 hover:bg-brand-50">Review imported questions →</Link>}
            </div>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Recent imports" />
        {history.isLoading ? (
          <div className="p-6"><SkeletonRows rows={3} /></div>
        ) : history.isError ? (
          <div className="p-6"><ErrorState error={history.error} onRetry={() => history.refetch()} /></div>
        ) : !history.data?.length ? (
          <div className="p-6"><EmptyState title="No imports yet" /></div>
        ) : (
          <Table>
            <THead><tr><Th>File</Th><Th>When</Th><Th>Mode</Th><Th className="text-right">Rows</Th><Th className="text-right">Imported</Th><Th className="text-right">Rejected</Th><Th>Outcome</Th><Th /></tr></THead>
            <TBody>
              {history.data.map((h) => (
                <Tr key={h.id}>
                  <Td className="font-medium text-ink">{h.file_name}</Td>
                  <Td className="whitespace-nowrap text-xs">{formatDateTime(h.created_at)}</Td>
                  <Td className="text-xs">{h.mode === 'all_or_nothing' ? 'All-or-nothing' : 'Valid rows only'}</Td>
                  <Td className="text-right tabular-nums">{h.total_rows}</Td>
                  <Td className="text-right tabular-nums">{h.inserted_rows}</Td>
                  <Td className="text-right tabular-nums">{h.failed_rows}</Td>
                  <Td>{h.rolled_back ? <Badge tone="warning">Rolled back</Badge> : h.failed_rows ? <Badge tone="brand">Partial</Badge> : <Badge tone="success">Complete</Badge>}</Td>
                  <Td className="text-right">
                    <Button size="sm" variant="ghost" leftIcon={<Download className="h-3.5 w-3.5" />} aria-label={`Download report for ${h.file_name}`}
                      onClick={() => fetchImportReport(h.id).then((r) => download(`import-report-${h.created_at.slice(0, 10)}.csv`, '\ufeff' + importReportCsv(r.imported, r.errors), 'text/csv;charset=utf-8')).catch((e) => toast.fromError(e))}>
                      Report
                    </Button>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
