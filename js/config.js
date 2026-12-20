/* KYUBI ART standalone configuration */
window.KYUBI_CONFIG={
  // true  = this browser acts as the site owner (LOCAL PREVIEW ONLY — never ship this to production)
  // false = everyone is a plain visitor (use this once a real auth service is connected)
  localAdmin:false,
  // URL of YOUR server endpoint that proxies the Anthropic Messages API (see README). Empty = AI assistant disabled.
  aiEndpoint:'',
  // Supabase (accounts with Google + shared database). Leave both empty to keep the local mode.
  // Supabase dashboard → Project Settings → API: "Project URL" and the "anon public" key.
  // The anon key is PUBLIC by design (security comes from the Row Level Security rules in backend/supabase-schema.sql).
  // NEVER put the "service_role" key (or any other secret) in this file or anywhere on the site.
  // If you change supabaseUrl or set aiEndpoint, add the new address to connect-src in the Content-Security-Policy
  // line at the top of index.html, or the browser will block it (see SECURITY.md).
  supabaseUrl:'https://taufxhssnagzjjfabqlo.supabase.co',
  supabaseAnonKey:'sb_publishable_Y9V-RMpgNthSUntS8UZUJQ_lV2nnj_6'
};
