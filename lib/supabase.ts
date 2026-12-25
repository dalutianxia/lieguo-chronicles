import { createClient } from "@supabase/supabase-js";

const url =
  typeof window !== "undefined"
    ? `${window.location.origin}/api/proxy`
    : process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true },
});
