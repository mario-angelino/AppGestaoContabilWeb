// Sugestão de exceção na DFC (papel na conta, §1-N) pela descrição da conta e pelo papel efetivo.
// É só sugestão: nada é gravado sem o usuário confirmar na tela.
import { normalizar } from '../ContasIndicadores/sugestao'

/** Valor residual ou resultado na venda/baixa de bens do ativo (conta de resultado). */
const BAIXA_ATIVO = new RegExp([
  'valor residual',
  String.raw`(custo|baixa)s? (de |do |da |na |no )?(baixa |venda |alienac\w* )?(de |do |dos )?(bens|ativo|imobiliz)`,
  String.raw`(resultado|ganho|perda|lucro|prejuizo)s? (na |com |de )?(venda|alienac\w*|baixa)s? (de |do |dos )?(bens|ativo|imobiliz)`,
].join('|'))

/** Rateio de consórcio (operacional mesmo dentro de "Empréstimos"). */
const CONSORCIO = /rateio|consorcio|\bcons\./

const DIVIDENDO = /dividend|lucros? a (pagar|distribuir)/

export interface ContextoSugestao {
  descricao: string
  resultado: boolean        // conta de item de resultado
  ativo: boolean
  papelEfetivo: string | null   // sigla do papel que vale hoje (conta ou item)
}

/** Sigla sugerida para a conta, ou null quando o papel atual já serve. */
export function sugerirPapelDFC(c: ContextoSugestao): string | null {
  const d = normalizar(c.descricao)
  let s: string | null = null
  if (c.resultado) s = BAIXA_ATIVO.test(d) ? 'AJ_BAIXA_ATIVO' : null
  else if (c.papelEfetivo === 'FINANCIAMENTO' && CONSORCIO.test(d)) s = 'OPERACIONAL'
  else if (c.papelEfetivo === 'OPERACIONAL' && DIVIDENDO.test(d)) s = c.ativo ? 'INVESTIMENTO' : 'FINANCIAMENTO'
  return s === c.papelEfetivo ? null : s
}
