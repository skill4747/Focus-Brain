import { useQuery } from '@tanstack/react-query';
import { supabase, assertConfigured } from '@/lib/supabase';
import { env } from '@/lib/env';
import { launchSubjects } from '@/content/subjects';
import type { SubjectCategory } from '@/types/database';

export interface CatalogueSubject {
  id: string | null;
  name: string;
  slug: string;
  icon: string;
  category: SubjectCategory;
  description: string | null;
  topics: { id: string; name: string }[];
}

async function fetchCatalogue(): Promise<CatalogueSubject[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('subjects')
    .select('id, name, slug, icon, category, description, sort_order, topics(id, name, sort_order, is_published)')
    .eq('is_published', true)
    .order('sort_order')
    .order('name');
  if (error) throw error;
  return (data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    slug: s.slug,
    icon: s.icon,
    category: s.category,
    description: s.description,
    topics: [...(s.topics ?? [])]
      .filter((t) => t.is_published)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map((t) => ({ id: t.id, name: t.name })),
  }));
}

/** Public subject catalogue. Falls back to the launch list if the backend is unavailable. */
export function useCatalogue() {
  return useQuery({
    queryKey: ['public', 'catalogue'],
    queryFn: fetchCatalogue,
    enabled: env.isSupabaseConfigured,
    staleTime: 5 * 60_000,
    placeholderData: undefined,
  });
}

export function fallbackCatalogue(): CatalogueSubject[] {
  return launchSubjects.map((s) => ({ id: null, name: s.name, slug: s.slug, icon: s.icon, category: s.category, description: s.description, topics: [] }));
}

export async function submitContactMessage(input: {
  fullName: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  website?: string;
  elapsedMs: number;
}) {
  assertConfigured();
  const { error } = await supabase.rpc('submit_contact_message', {
    p_full_name: input.fullName,
    p_email: input.email,
    p_subject: input.subject,
    p_message: input.message,
    p_phone: input.phone || null,
    p_website: input.website || null,
    p_elapsed_ms: Math.round(input.elapsedMs),
  });
  if (error) throw error;
}
