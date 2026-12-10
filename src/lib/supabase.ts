import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  "https://suzbxmdnxefyvcmddbrw.supabase.co";
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  "sb_publishable_ldNUYEAwbrrcntrpGUYJTw_aEIBLN7L";

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
