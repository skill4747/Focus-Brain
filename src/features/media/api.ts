import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { assertConfigured, supabase } from '@/lib/supabase';
import type { Json, MediaAssetRow } from '@/types/database';
import type { QuestionMediaMap } from '@/types/domain';
import { type AcceptedImageType, checkImageSize, MEDIA_BUCKET, mediaStoragePath, sniffImageType } from './mediaFiles';

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  assertConfigured();
  const { data, error } = await (supabase.rpc as unknown as (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>)(fn, args);
  if (error) throw error;
  return data as T;
}

/** Signed links stay valid for an hour; they are refreshed well before that. */
const SIGNED_URL_SECONDS = 60 * 60;

// ------------------------------------------------------------------ reading
/**
 * Images attached to the given questions, filtered by the database: a student
 * only receives what they may currently see. `stage` is part of the cache key
 * so the list is re-read when visibility changes (e.g. after answering).
 */
export function useQuestionMedia(questionIds: string[], stage = 'default') {
  const ids = [...new Set(questionIds)].sort();
  return useQuery({
    queryKey: ['question-media', stage, ids],
    enabled: ids.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<QuestionMediaMap> => {
      const out: QuestionMediaMap = {};
      for (let i = 0; i < ids.length; i += 200) {
        Object.assign(out, await rpc<QuestionMediaMap>('get_question_media', { p_question_ids: ids.slice(i, i + 200) }));
      }
      return out;
    },
  });
}

/** Short-lived signed links for private files (Storage re-checks access for each). */
export function useSignedUrls(paths: string[]) {
  const list = [...new Set(paths)].sort();
  return useQuery({
    queryKey: ['media-urls', list],
    enabled: list.length > 0,
    staleTime: (SIGNED_URL_SECONDS - 10 * 60) * 1000,
    gcTime: (SIGNED_URL_SECONDS - 5 * 60) * 1000,
    queryFn: async (): Promise<Record<string, string>> => {
      assertConfigured();
      const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(list, SIGNED_URL_SECONDS);
      if (error) throw error;
      const out: Record<string, string> = {};
      for (const d of data ?? []) if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl;
      return out;
    },
  });
}

// ------------------------------------------------------------------ staff
export type MediaAsset = MediaAssetRow & {
  subject: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
  question_media: { count: number }[];
};

export function useMediaAssets() {
  return useQuery({
    queryKey: ['admin', 'media'],
    queryFn: async (): Promise<MediaAsset[]> => {
      assertConfigured();
      const { data, error } = await supabase
        .from('media_assets')
        .select('*, subject:subjects(id, name), topic:topics(id, name), question_media(count)')
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as unknown as MediaAsset[];
    },
  });
}

export function useMediaUsage(assetId: string | null) {
  return useQuery({
    queryKey: ['admin', 'media-usage', assetId],
    enabled: !!assetId,
    queryFn: async () => {
      assertConfigured();
      const { data, error } = await supabase
        .from('question_media')
        .select('placement, question:questions(id, stem, status)')
        .eq('asset_id', assetId!)
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as { placement: 'stem' | 'explanation'; question: { id: string; stem: string; status: string } | null }[];
    },
  });
}

export interface MediaDetails {
  title: string;
  alt_text: string;
  caption: string;
  credit: string;
  licence: string;
  source_url: string;
  subject_id: string;
  topic_id: string;
}

function detailsPayload(d: MediaDetails) {
  return {
    title: d.title, alt_text: d.alt_text, caption: d.caption || null, credit: d.credit, licence: d.licence,
    source_url: d.source_url || null, subject_id: d.subject_id || null, topic_id: d.topic_id || null,
  };
}

function readImageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve({ width: img.naturalWidth, height: img.naturalHeight }); URL.revokeObjectURL(url); };
    img.onerror = () => { resolve(null); URL.revokeObjectURL(url); };
    img.src = url;
  });
}

/** Checks a chosen file: real type from its bytes, size, and that it decodes as an image. */
export type ImageInspection = { error: string } | { type: AcceptedImageType; width: number; height: number };

export async function inspectImageFile(file: File): Promise<ImageInspection> {
  const sizeError = checkImageSize(file.size);
  if (sizeError) return { error: sizeError }
  const type = sniffImageType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!type) return { error: 'Only PNG, JPEG or WebP images can be uploaded (SVG, GIF, PDF and other files are not accepted).' }
  const dims = await readImageSize(file);
  if (!dims) return { error: 'The file could not be read as an image. It may be damaged.' }
  return { type, ...dims }
}

/** Upload → catalogue. If cataloguing fails the uploaded file is removed again. */
export function useUploadMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, details }: { file: File; details: MediaDetails }) => {
      assertConfigured();
      const info = await inspectImageFile(file);
      if ('error' in info) throw new Error(info.error);
      const path = mediaStoragePath(info.type, crypto.randomUUID());
      const up = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: info.type, upsert: false, cacheControl: '3600' });
      if (up.error) throw up.error;
      try {
        return await rpc<string>('admin_save_media_asset', {
          p_payload: { ...detailsPayload(details), storage_path: path, width: info.width, height: info.height } as unknown as Json,
        });
      } catch (e) {
        await supabase.storage.from(MEDIA_BUCKET).remove([path]);
        throw e;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'media'] }),
  });
}

export function useUpdateMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, details }: { id: string; details: MediaDetails }) =>
      rpc<string>('admin_save_media_asset', { p_payload: { id, ...detailsPayload(details) } as unknown as Json }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'media'] });
      qc.invalidateQueries({ queryKey: ['question-media'] });
    },
  });
}

export function useDeleteMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const path = await rpc<string>('admin_delete_media_asset', { p_id: id });
      const { error } = await supabase.storage.from(MEDIA_BUCKET).remove([path]);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'media'] }),
  });
}
