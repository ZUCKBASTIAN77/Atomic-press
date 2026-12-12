import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://qjhsafbyooxsbqaqvfqy.supabase.co';
const supabaseKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_kvyTiMM4Uo3gBLOloVbmYg_EgSmlZbt';

export const supabase = createClient(supabaseUrl, supabaseKey);
