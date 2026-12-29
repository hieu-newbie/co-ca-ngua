import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

function isPlaceholder(value: string): boolean {
  return (
    value.length === 0 ||
    value.includes('your-project-ref') ||
    value.includes('your-supabase-anon')
  );
}

export const SUPABASE_CONFIG_ERROR_VI =
  'Chưa cấu hình kết nối Supabase. Hãy sao chép file .env.example thành .env và điền VITE_SUPABASE_URL cùng VITE_SUPABASE_ANON_KEY.';

export function isSupabaseConfigured(): boolean {
  return !isPlaceholder(rawUrl) && !isPlaceholder(rawAnonKey);
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error(SUPABASE_CONFIG_ERROR_VI);
  }
  if (!cachedClient) {
    cachedClient = createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return cachedClient;
}
