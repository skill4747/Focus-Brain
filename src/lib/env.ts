const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const siteUrl = (import.meta.env.VITE_SITE_URL as string | undefined) || (typeof window !== 'undefined' ? window.location.origin : '');

function isPlaceholder(value: string | undefined) {
  return !value || value.includes('YOUR-PROJECT') || value.includes('YOUR-PUBLIC');
}

export const env = {
  supabaseUrl: url ?? '',
  supabaseAnonKey: anonKey ?? '',
  siteUrl: siteUrl.replace(/\/$/, ''),
  isSupabaseConfigured: !isPlaceholder(url) && !isPlaceholder(anonKey),
};
