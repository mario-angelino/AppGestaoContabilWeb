/**
 * Em que banco o app LOCAL está ligado: `npm run dev` → homologação; `npm run prod` → produção.
 * Quem define é `scripts/subir.mjs`, pela variável VITE_AMBIENTE.
 *
 * No build (site publicado na Netlify) é sempre `null`: o selo nunca aparece no ar.
 */
export type AmbienteLocal = 'homologacao' | 'producao'

export function ambienteLocal(): AmbienteLocal | null {
  if (import.meta.env.PROD) return null
  const a = import.meta.env.VITE_AMBIENTE
  return a === 'homologacao' || a === 'producao' ? a : null
}
