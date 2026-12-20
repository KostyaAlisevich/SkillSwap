import { createClient } from "@supabase/supabase-js";

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

const validUrl = rawUrl && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(rawUrl);

if (!validUrl || !publishableKey) {
  console.error(
    "SkillSwap: Supabase environment variables are missing or invalid. " +
    "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in Vercel."
  );
}

export const supabase = validUrl && publishableKey
  ? createClient(rawUrl.replace(/\/$/, ""), publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;
