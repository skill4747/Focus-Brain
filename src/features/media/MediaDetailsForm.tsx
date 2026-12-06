import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { useAdminSubjects } from '@/features/admin/api';
import { inspectImageFile, type MediaDetails } from './api';
import { emptyDetails, validateDetails } from './mediaDetails';
import { ACCEPT_ATTRIBUTE, ACCEPTED_LABEL, formatBytes, MAX_IMAGE_BYTES } from './mediaFiles';

const LICENCE_SUGGESTIONS = ['Owned by Focus Brain', 'Used with written permission', 'Public domain', 'CC0 1.0', 'CC BY 4.0', 'CC BY-SA 4.0'];

/**
 * Upload (file + details) or edit (details only) form for a question image.
 * The licence fields are mandatory: every image must be traceable to its source.
 */
export function MediaDetailsForm({
  initial = emptyDetails, withFile, busy, submitLabel, onSubmit, onCancel,
}: {
  initial?: MediaDetails;
  withFile: boolean;
  busy?: boolean;
  submitLabel: string;
  onSubmit: (details: MediaDetails, file: File | null) => Promise<void>;
  onCancel?: () => void;
}) {
  const subjects = useAdminSubjects();
  const [d, setD] = useState<MediaDetails>(initial);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof MediaDetails, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const topics = useMemo(() => subjects.data?.find((s) => s.id === d.subject_id)?.topics ?? [], [subjects.data, d.subject_id]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const set = (k: keyof MediaDetails) => (e: { target: { value: string } }) => setD((v) => ({ ...v, [k]: e.target.value, ...(k === 'subject_id' ? { topic_id: '' } : {}) }));

  async function choose(f: File | undefined) {
    setFileError(null);
    setFile(null);
    setPreview(null);
    if (!f) return;
    const info = await inspectImageFile(f);
    if ('error' in info) {
      setFileError(info.error);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
    // Suggest a title from the file name only if the user has not typed one meanwhile.
    setD((v) => (v.title ? v : { ...v, title: f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').slice(0, 200) }));
  }

  async function submit() {
    setFormError(null);
    const e = validateDetails(d);
    setErrors(e);
    if (withFile && !file) setFileError(fileError ?? 'Choose an image file');
    if (Object.keys(e).length || (withFile && !file)) return;
    try {
      await onSubmit(d, file);
    } catch (err) {
      setFormError(getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      {withFile && (
        <div>
          <label
            htmlFor="media-file"
            className={cn('flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors',
              fileError ? 'border-rose-300 bg-rose-50/40' : 'border-ice-300 hover:border-brand-300 hover:bg-ice-50')}
          >
            {preview ? (
              <img src={preview} alt="Selected file preview" className="max-h-56 w-auto rounded-lg bg-paper object-contain" />
            ) : (
              <ImagePlus className="h-7 w-7 text-ink-faint" aria-hidden />
            )}
            <span className="text-sm font-medium text-ink">{file ? `${file.name} · ${formatBytes(file.size)}` : 'Choose an image'}</span>
            <span className="text-xs text-ink-muted">{ACCEPTED_LABEL}, up to {formatBytes(MAX_IMAGE_BYTES)}</span>
          </label>
          <input id="media-file" ref={inputRef} type="file" accept={ACCEPT_ATTRIBUTE} className="sr-only" aria-label="Image file" onChange={(e) => choose(e.target.files?.[0])} />
          {fileError && <p className="mt-1.5 text-[13px] text-rose-600" role="alert">{fileError}</p>}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor="m-title" error={errors.title} required>
          <Input id="m-title" value={d.title} onChange={set('title')} maxLength={200} />
        </Field>
        <Field label="Subject" htmlFor="m-subject" hint="For finding the image later">
          <Select id="m-subject" value={d.subject_id} onChange={set('subject_id')}>
            <option value="">Any subject</option>
            {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
      </div>
      {d.subject_id && topics.length > 0 && (
        <Field label="Topic" htmlFor="m-topic">
          <Select id="m-topic" value={d.topic_id} onChange={set('topic_id')}>
            <option value="">Any topic</option>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Alternative text" htmlFor="m-alt" error={errors.alt_text} required
        hint="Read aloud by screen readers. Describe what is shown without giving away the answer, e.g. “Posteroanterior chest radiograph of an adult”.">
        <Textarea id="m-alt" rows={2} value={d.alt_text} onChange={set('alt_text')} maxLength={500} />
      </Field>
      <Field label="Caption" htmlFor="m-caption" error={errors.caption} hint="Optional, shown under the image.">
        <Input id="m-caption" value={d.caption} onChange={set('caption')} maxLength={1000} />
      </Field>
      <div className="rounded-xl border border-ice-200 bg-ice-50/60 p-4">
        <p className="text-[13px] font-semibold text-ink">Source and licence</p>
        <p className="mt-0.5 text-xs text-ink-muted">Only upload images you own or have permission to use. These details are shown with the image.</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label="Credit" htmlFor="m-credit" error={errors.credit} required hint="Author, owner or institution">
            <Input id="m-credit" value={d.credit} onChange={set('credit')} maxLength={300} />
          </Field>
          <Field label="Licence / permission" htmlFor="m-licence" error={errors.licence} required>
            <Input id="m-licence" value={d.licence} onChange={set('licence')} maxLength={120} list="licence-suggestions" />
            <datalist id="licence-suggestions">{LICENCE_SUGGESTIONS.map((l) => <option key={l} value={l} />)}</datalist>
          </Field>
        </div>
        <Field label="Source address" htmlFor="m-source" error={errors.source_url} className="mt-4" hint="Optional link to the original">
          <Input id="m-source" value={d.source_url} onChange={set('source_url')} placeholder="https://…" maxLength={1000} />
        </Field>
      </div>

      {formError && <Alert tone="danger">{formError}</Alert>}
      <div className="flex justify-end gap-2">
        {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
        <Button onClick={submit} loading={busy} leftIcon={withFile ? <Upload className="h-4 w-4" /> : undefined}>{submitLabel}</Button>
      </div>
    </div>
  );
}
