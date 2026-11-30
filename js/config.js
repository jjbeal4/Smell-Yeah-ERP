/* Smell Yeah! ERP — website configuration.
   Paste your Supabase project's URL and anon (public) key below.
   Supabase dashboard → Project Settings → API (or "Data API").
   The anon key is meant to be public; the Anthropic API key is NOT stored here (it lives in the Supabase "ai" function). */
window.SY_CONFIG = {
  supabaseUrl: 'https://vodzmzuhvjujvpapbbcm.supabase.co',
  aiEnabled: false,     // AI forecast + Ask the ERP: off on the website (needs a paid API key). Set true after adding ANTHROPIC_API_KEY to the Supabase 'ai' function.
  supabaseAnonKey: 'sb_publishable_v2MDHilxql9GqKZMkre9jQ_vOiFTSZ4',  // publishable key: safe to be public
};
