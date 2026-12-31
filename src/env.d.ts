/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** homologacao | producao — só no servidor local (scripts/subir.mjs) */
  readonly VITE_AMBIENTE?: string
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
