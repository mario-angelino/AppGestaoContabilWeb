import { ambienteLocal, type AmbienteLocal } from '../lib/ambienteLocal'

const DESCRICAO: Record<AmbienteLocal, string> = {
  homologacao: 'Homologação — banco de testes',
  producao: 'Produção — dados reais. Cuidado ao testar.',
}

/**
 * Círculo que diz em que banco o app local está: "H" verde = homologação, "P" amarelo =
 * produção. No site publicado não desenha nada.
 */
export default function SeloAmbiente() {
  const ambiente = ambienteLocal()
  if (!ambiente) return null
  const cor = ambiente === 'producao' ? 'bg-amber-400 text-amber-950' : 'bg-emerald-500 text-white'
  return (
    <span
      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold shrink-0 ${cor}`}
      title={DESCRICAO[ambiente]}
      aria-label={DESCRICAO[ambiente]}
      role="status"
    >
      {ambiente === 'producao' ? 'P' : 'H'}
    </span>
  )
}
