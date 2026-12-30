// Sugestão do papel de nível 2 (§1-K) pela descrição da conta e pelo papel do item de BP/DRE.
// É só sugestão: nada é gravado sem o usuário confirmar na tela.

export type PapelNivel2 = 'DEPRECIACAO_AMORT' | 'DESP_FINANCEIRA' | 'DEDUCAO_RECEITA'

/** Minúsculas, sem acentos e com espaços simples. */
export function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

const DEPRECIACAO = /deprec|amortiz|exaust/

const DEDUCAO = new RegExp([
  String.raw`\(\s*-\s*\)`,                 // "(-)" no início da conta redutora
  String.raw`\bdev(\.|olu)`, 'cancel', 'distrat', 'dedu', 'abatim',
  String.raw`\bcofins\b`, String.raw`\bpis\b`, String.raw`\biss\b`, String.raw`\bicms\b`, String.raw`\bipi\b`,
  String.raw`\bi ?n ?s ?s\b`, String.raw`\bcprb\b`, 'simples nacional',
  'impostos e contribuic', 'impostos s/', 'impostos sobre',
].join('|'))

const DESP_FIN = new RegExp([
  String.raw`\bjuros?\b`, 'encargo', String.raw`\bi\.? ?o\.? ?f\b`, String.raw`\bioc\b`,
  String.raw`despesas? banc`, 'tarifa', String.raw`descontos? concedid`, 'desagio',
  String.raw`despesas? financ`, 'multa', 'mutla', String.raw`\bcpmf\b`, String.raw`\btac\b`,
  String.raw`taxa (adm|antecip|pix|escrow)`,
  String.raw`variac\w* monetar\w* (passiv|s/ financ|de impostos|credores)`,
].join('|'))

/** O que soa a receita financeira, ou a juros sobre capital próprio (distribuição, não despesa). */
const NAO_DESP_FIN = /recebid|\bativ[oa]s?\b|aufer|obtid|rendiment|\brend\b|aplica|receita|redutora|capital proprio/

export function sugerirPapel(descricao: string, papelDoItem: string | null): PapelNivel2 | null {
  const d = normalizar(descricao)
  if (papelDoItem === 'RECEITA_LIQ') return DEDUCAO.test(d) ? 'DEDUCAO_RECEITA' : null
  if (papelDoItem === 'RES_FINANCEIRO') return DESP_FIN.test(d) && !NAO_DESP_FIN.test(d) ? 'DESP_FINANCEIRA' : null
  return DEPRECIACAO.test(d) ? 'DEPRECIACAO_AMORT' : null
}
