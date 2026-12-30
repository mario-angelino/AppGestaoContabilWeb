// Catálogo dos indicadores: fórmula, interpretação, faixas e referências.
// As fórmulas usam só a Base (base.ts), que por sua vez usa as siglas de class_indicador —
// nunca ids de class_bp_dre. Ver docs/DATABASE.md §1-J e docs/PLAN.md Fase 22.

import type { Base, CampoBase } from './base'

export type Formato = 'indice' | 'pct' | 'dias' | 'moeda' | 'texto'
export type Faixa = 'bom' | 'atencao' | 'ruim'
export type Resultado = { valor: number; texto?: string } | { erro: string }

export type CategoriaId =
  | 'liquidez' | 'giro' | 'endividamento' | 'prazos' | 'margens' | 'rentabilidade' | 'resultado' | 'solvencia'

export interface Categoria { id: CategoriaId; nome: string; descricao: string }

export const CATEGORIAS: Categoria[] = [
  { id: 'liquidez', nome: 'Liquidez', descricao: 'Capacidade de pagar as obrigações com os recursos de curto e de longo prazo.' },
  { id: 'giro', nome: 'Capital de giro (modelo Fleuriet)', descricao: 'Separa o circulante em operacional e financeiro e mostra como o giro é financiado.' },
  { id: 'endividamento', nome: 'Endividamento e estrutura de capital', descricao: 'Quanto do ativo é financiado por terceiros e onde o capital próprio está aplicado.' },
  { id: 'prazos', nome: 'Atividade: prazos e ciclos', descricao: 'Tempo médio de recebimento, estocagem e pagamento, e o giro do ativo.' },
  { id: 'margens', nome: 'Lucratividade', descricao: 'Quanto de cada real de receita vira lucro, em cada etapa da DRE.' },
  { id: 'rentabilidade', nome: 'Rentabilidade', descricao: 'Retorno sobre o ativo, o capital próprio e o capital investido.' },
  { id: 'resultado', nome: 'Econômicos e estrutura do resultado', descricao: 'Crescimento e peso de despesas, resultado financeiro e tributos sobre o lucro.' },
  { id: 'solvencia', nome: 'Solvência', descricao: 'Modelos de previsão de insolvência a partir das demonstrações.' },
]

export const REFERENCIAS = {
  MATARAZZO: 'MATARAZZO, Dante Carmine. Análise Financeira de Balanços: abordagem gerencial. São Paulo: Atlas.',
  ASSAF: 'ASSAF NETO, Alexandre. Estrutura e Análise de Balanços: um enfoque econômico-financeiro. São Paulo: Atlas.',
  IUDICIBUS: 'IUDÍCIBUS, Sérgio de. Análise de Balanços. São Paulo: Atlas.',
  MARION: 'MARION, José Carlos. Análise das Demonstrações Contábeis: contabilidade empresarial. São Paulo: Atlas.',
  FLEURIET: 'FLEURIET, Michel; KEHDY, Ricardo; BLANC, Georges. O Modelo Fleuriet: a dinâmica financeira das empresas brasileiras. Rio de Janeiro: Campus/Elsevier, 2003.',
  BRAGA: 'BRAGA, Roberto. Análise avançada do capital de giro. Caderno de Estudos FIPECAFI, n. 3, 1991.',
  KANITZ: 'KANITZ, Stephen Charles. Como Prever Falências. São Paulo: McGraw-Hill do Brasil, 1978.',
  GARDNER: 'GARDNER, Everette S.; McKENZIE, Ed. Forecasting trends in time series. Management Science, v. 31, n. 10, p. 1237-1246, 1985.',
  HYNDMAN: 'HYNDMAN, Rob J.; ATHANASOPOULOS, George. Forecasting: Principles and Practice. OTexts (otexts.com/fpp3).',
} as const
export type RefId = keyof typeof REFERENCIAS

export interface IndicadorDef {
  id: string
  nome: string
  categoria: CategoriaId
  formato: Formato
  formula: string
  interpretacao: string
  /** Papéis de class_indicador sem os quais o índice fica "classificação pendente". */
  papeis: string[]
  /** Campos da Base mostrados em "valores usados". */
  campos: CampoBase[]
  calcular: (b: Base) => Resultado
  faixa?: (v: number) => Faixa
  faixaTexto?: string
  referencias: RefId[]
}

// ── auxiliares ───────────────────────────────────────────────────────────────

const SEM_PERIODO = 'Sem dados suficientes: o cálculo precisa de balancetes do ano anterior.'

function div(n: number | null, d: number | null, nomeDen: string): Resultado {
  if (n == null || d == null) return { erro: SEM_PERIODO }
  if (d === 0) return { erro: `${nomeDen} igual a zero.` }
  return { valor: n / d }
}

function plPositivo(b: Base): string | null {
  return b.PL <= 0 ? 'Patrimônio líquido zero ou negativo: o índice perde o sentido.' : null
}

const maiorMelhor = (bom: number, atencao: number) => (v: number): Faixa =>
  v >= bom ? 'bom' : v >= atencao ? 'atencao' : 'ruim'
const menorMelhor = (bom: number, atencao: number) => (v: number): Faixa =>
  v <= bom ? 'bom' : v <= atencao ? 'atencao' : 'ruim'
const positivo = (v: number): Faixa => (v > 0 ? 'bom' : v === 0 ? 'atencao' : 'ruim')

const GENERICA = 'Referência genérica: o adequado varia por setor e porte. Compare com a própria série histórica e com empresas do mesmo ramo.'

function custoAbs(b: Base): number | null { return b.CUSTO == null ? null : -b.CUSTO }
function ebit(b: Base): number | null {
  if (b.LL == null || b.RESFIN == null || b.IRCS == null) return null
  return b.LL - b.RESFIN - b.IRCS
}
/** EBITDA = EBIT + depreciação e amortização (DEPREC vem negativa). */
function ebitda(b: Base): number | null {
  const e = ebit(b)
  if (e == null || b.DEPREC == null) return null
  return e - b.DEPREC
}
const dividaLiquida = (b: Base) => b.EMP_PC + b.EMP_PNC - b.DISP

/** Papéis de nível 2 (marcação da conta, §1-K): a pendência é resolvida em outra tela. */
export const PAPEIS_NIVEL2 = new Set(['DEPRECIACAO_AMORT', 'DESP_FINANCEIRA', 'DEDUCAO_RECEITA'])
export function textoPendencia(pendentes: string[]): string {
  const n1 = pendentes.filter(p => !PAPEIS_NIVEL2.has(p))
  const n2 = pendentes.filter(p => PAPEIS_NIVEL2.has(p))
  const partes: string[] = []
  if (n1.length) partes.push(`ligar itens de BP/DRE ao papel ${n1.join(', ')} (tela BP/DRE)`)
  if (n2.length) partes.push(`marcar contas com o papel ${n2.join(', ')} (tela Contas nos indicadores)`)
  return `Classificação pendente: falta ${partes.join(' e ')}.`
}

function aliquotaEfetiva(b: Base): number | null {
  if (b.LL == null || b.IRCS == null) return null
  const lair = b.LL - b.IRCS
  if (lair <= 0) return 0
  return Math.min(Math.max(-b.IRCS / lair, 0), 1)
}
const compras = (b: Base): number | null => b.COMPRAS
function prazo(saldo: number, fluxo: number | null, dias: number, nomeFluxo: string): Resultado {
  if (fluxo == null) return { erro: SEM_PERIODO }
  if (fluxo <= 0) return { erro: `${nomeFluxo} zero ou negativo no período.` }
  return { valor: (saldo / fluxo) * dias }
}

// ── Fleuriet ─────────────────────────────────────────────────────────────────

const acFin = (b: Base) => b.DISP
const pcFin = (b: Base) => b.EMP_PC + b.FIN_PC
const ncg = (b: Base) => (b.AC - acFin(b)) - (b.PC - pcFin(b))
const tesouraria = (b: Base) => acFin(b) - pcFin(b)

const TIPOS_FLEURIET: Record<string, { n: number; nome: string; faixa: Faixa }> = {
  '+-+': { n: 1, nome: 'Tipo I: excelente', faixa: 'bom' },
  '+++': { n: 2, nome: 'Tipo II: sólida', faixa: 'bom' },
  '++-': { n: 3, nome: 'Tipo III: insatisfatória', faixa: 'atencao' },
  '-+-': { n: 4, nome: 'Tipo IV: péssima', faixa: 'ruim' },
  '---': { n: 5, nome: 'Tipo V: muito ruim', faixa: 'ruim' },
  '--+': { n: 6, nome: 'Tipo VI: alto risco', faixa: 'ruim' },
}
function chaveFleuriet(b: Base): string {
  const sg = (v: number) => (v >= 0 ? '+' : '-')
  const cdg = ncg(b) + tesouraria(b)
  return sg(cdg) + sg(ncg(b)) + sg(tesouraria(b))
}

// ── Kanitz ───────────────────────────────────────────────────────────────────

export function kanitzFatores(b: Base): { x: number[]; fi: number } | string {
  if (b.LL == null) return SEM_PERIODO
  if (b.PL <= 0) return 'Patrimônio líquido zero ou negativo: o modelo não se aplica.'
  if (b.PC === 0) return 'Passivo circulante igual a zero.'
  if (b.ET === 0) return 'Exigível total igual a zero.'
  const x = [
    b.LL / b.PL,
    (b.AC + b.RLP) / b.ET,
    (b.AC - b.EST_AC) / b.PC,
    b.AC / b.PC,
    b.ET / b.PL,
  ]
  const fi = 0.05 * x[0] + 1.65 * x[1] + 3.55 * x[2] - 1.06 * x[3] - 0.33 * x[4]
  return { x, fi }
}

// ── catálogo ─────────────────────────────────────────────────────────────────

export const INDICADORES: IndicadorDef[] = [
  // Liquidez
  {
    id: 'lc', nome: 'Liquidez corrente', categoria: 'liquidez', formato: 'indice',
    formula: 'Ativo circulante ÷ Passivo circulante',
    interpretacao: 'Quanto a empresa tem no ativo circulante para cada R$ 1 de dívida de curto prazo. Acima de 1, o circulante cobre o passivo circulante.',
    papeis: [], campos: ['AC', 'PC'],
    calcular: b => div(b.AC, b.PC, 'Passivo circulante'),
    faixa: maiorMelhor(1.5, 1), faixaTexto: `Bom ≥ 1,50; atenção entre 1,00 e 1,50; ruim < 1,00. ${GENERICA}`,
    referencias: ['MATARAZZO', 'ASSAF'],
  },
  {
    id: 'ls', nome: 'Liquidez seca', categoria: 'liquidez', formato: 'indice',
    formula: '(Ativo circulante − Estoques do AC) ÷ Passivo circulante',
    interpretacao: 'Liquidez corrente sem os estoques, que são o item menos líquido do circulante. Mostra quanto do curto prazo é coberto sem depender de vender o estoque.',
    papeis: ['ESTOQUE'], campos: ['AC', 'EST_AC', 'PC'],
    calcular: b => div(b.AC - b.EST_AC, b.PC, 'Passivo circulante'),
    faixa: maiorMelhor(1, 0.7), faixaTexto: `Bom ≥ 1,00; atenção entre 0,70 e 1,00; ruim < 0,70. ${GENERICA}`,
    referencias: ['MATARAZZO', 'ASSAF'],
  },
  {
    id: 'li', nome: 'Liquidez imediata', categoria: 'liquidez', formato: 'indice',
    formula: 'Disponível ÷ Passivo circulante',
    interpretacao: 'Parcela do passivo circulante que pode ser paga hoje com caixa, equivalentes e aplicações. Valores altos demais podem indicar caixa ocioso.',
    papeis: ['DISPONIVEL'], campos: ['DISP', 'PC'],
    calcular: b => div(b.DISP, b.PC, 'Passivo circulante'),
    referencias: ['MATARAZZO', 'IUDICIBUS'],
  },
  {
    id: 'lg', nome: 'Liquidez geral', categoria: 'liquidez', formato: 'indice',
    formula: '(Ativo circulante + Realizável a longo prazo) ÷ (Passivo circulante + Passivo não circulante)',
    interpretacao: 'Quanto a empresa tem a receber e realizar, no curto e no longo prazo, para cada R$ 1 de dívida total. O realizável a longo prazo é o ANC sem investimentos, imobilizado e intangível.',
    papeis: ['PERMANENTE'], campos: ['AC', 'RLP', 'ET'],
    calcular: b => div(b.AC + b.RLP, b.ET, 'Exigível total'),
    faixa: maiorMelhor(1, 0.8), faixaTexto: `Bom ≥ 1,00; atenção entre 0,80 e 1,00; ruim < 0,80. ${GENERICA}`,
    referencias: ['MATARAZZO', 'MARION'],
  },
  {
    id: 'ccl', nome: 'Capital circulante líquido', categoria: 'liquidez', formato: 'moeda',
    formula: 'Ativo circulante − Passivo circulante',
    interpretacao: 'Folga (ou falta) de recursos de curto prazo em reais. Negativo significa que parte do ativo de longo prazo é financiada com dívida de curto prazo.',
    papeis: [], campos: ['AC', 'PC'],
    calcular: b => ({ valor: b.AC - b.PC }),
    faixa: positivo, faixaTexto: 'Positivo: bom; negativo: ruim.',
    referencias: ['ASSAF', 'MARION'],
  },

  // Capital de giro (Fleuriet)
  {
    id: 'ncg', nome: 'Necessidade de capital de giro (NCG)', categoria: 'giro', formato: 'moeda',
    formula: '(AC − Disponível) − (PC − Empréstimos do PC − Outros itens financeiros do PC)',
    interpretacao: 'Quanto a operação (clientes, estoques, fornecedores, salários, tributos…) consome de recursos. Positiva: a operação precisa de financiamento; negativa: a própria operação gera folga.',
    papeis: ['DISPONIVEL', 'EMPRESTIMOS'], campos: ['AC', 'DISP', 'PC', 'EMP_PC', 'FIN_PC'],
    calcular: b => ({ valor: ncg(b) }),
    referencias: ['FLEURIET', 'BRAGA'],
  },
  {
    id: 'tesouraria', nome: 'Saldo de tesouraria', categoria: 'giro', formato: 'moeda',
    formula: 'Disponível − (Empréstimos do PC + Outros itens financeiros do PC)',
    interpretacao: 'Folga financeira de curto prazo. Negativo e crescente é o "efeito tesoura": a empresa financia o giro com dívida bancária de curto prazo.',
    papeis: ['DISPONIVEL', 'EMPRESTIMOS'], campos: ['DISP', 'EMP_PC', 'FIN_PC'],
    calcular: b => ({ valor: tesouraria(b) }),
    faixa: positivo, faixaTexto: 'Positivo: bom; negativo: ruim.',
    referencias: ['FLEURIET', 'BRAGA'],
  },
  {
    id: 'fleuriet', nome: 'Tipo de estrutura financeira', categoria: 'giro', formato: 'texto',
    formula: 'Sinais de CDG (= NCG + Tesouraria), NCG e Tesouraria:\nI (+ − +) excelente · II (+ + +) sólida · III (+ + −) insatisfatória\nIV (− + −) péssima · V (− − −) muito ruim · VI (− − +) alto risco',
    interpretacao: 'Classificação de Braga (1991) a partir do modelo Fleuriet. O capital de giro (CDG) é a parte do longo prazo que financia o giro; a estrutura diz se ele cobre a necessidade da operação.',
    papeis: ['DISPONIVEL', 'EMPRESTIMOS'], campos: ['AC', 'DISP', 'PC', 'EMP_PC', 'FIN_PC'],
    calcular: b => {
      const t = TIPOS_FLEURIET[chaveFleuriet(b)]
      return t ? { valor: t.n, texto: t.nome } : { erro: 'Combinação de sinais fora dos seis tipos.' }
    },
    faixa: v => Object.values(TIPOS_FLEURIET).find(t => t.n === v)?.faixa ?? 'atencao',
    faixaTexto: 'Tipos I e II: bom; III: atenção; IV a VI: ruim.',
    referencias: ['FLEURIET', 'BRAGA'],
  },

  // Endividamento
  {
    id: 'pct', nome: 'Participação de capital de terceiros', categoria: 'endividamento', formato: 'indice',
    formula: '(Passivo circulante + Passivo não circulante) ÷ Patrimônio líquido',
    interpretacao: 'Quanto a empresa deve a terceiros para cada R$ 1 de capital próprio. Quanto maior, maior a dependência de terceiros.',
    papeis: [], campos: ['ET', 'PL'],
    calcular: b => plPositivo(b) ? { erro: plPositivo(b)! } : div(b.ET, b.PL, 'PL'),
    faixa: menorMelhor(1, 2), faixaTexto: `Bom ≤ 1,00; atenção entre 1,00 e 2,00; ruim > 2,00. ${GENERICA}`,
    referencias: ['MATARAZZO'],
  },
  {
    id: 'eg', nome: 'Endividamento geral', categoria: 'endividamento', formato: 'pct',
    formula: '(Passivo circulante + Passivo não circulante) ÷ Ativo total',
    interpretacao: 'Percentual do ativo financiado por terceiros.',
    papeis: [], campos: ['ET', 'AT'],
    calcular: b => div(b.ET, b.AT, 'Ativo total'),
    faixa: menorMelhor(0.5, 0.7), faixaTexto: `Bom ≤ 50%; atenção entre 50% e 70%; ruim > 70%. ${GENERICA}`,
    referencias: ['ASSAF', 'MARION'],
  },
  {
    id: 'ce', nome: 'Composição do endividamento', categoria: 'endividamento', formato: 'pct',
    formula: 'Passivo circulante ÷ (Passivo circulante + Passivo não circulante)',
    interpretacao: 'Quanto da dívida vence no curto prazo. Concentração no curto prazo pressiona o caixa.',
    papeis: [], campos: ['PC', 'ET'],
    calcular: b => div(b.PC, b.ET, 'Exigível total'),
    referencias: ['MATARAZZO'],
  },
  {
    id: 'ipl', nome: 'Imobilização do patrimônio líquido', categoria: 'endividamento', formato: 'pct',
    formula: '(Investimentos + Imobilizado + Intangível) ÷ Patrimônio líquido',
    interpretacao: 'Quanto do capital próprio está aplicado em ativos permanentes. Acima de 100%, parte deles é financiada por terceiros e sobra menos capital próprio para o giro.',
    papeis: ['PERMANENTE'], campos: ['PERM', 'PL'],
    calcular: b => plPositivo(b) ? { erro: plPositivo(b)! } : div(b.PERM, b.PL, 'PL'),
    referencias: ['MATARAZZO'],
  },
  {
    id: 'irnc', nome: 'Imobilização dos recursos não correntes', categoria: 'endividamento', formato: 'pct',
    formula: '(Investimentos + Imobilizado + Intangível) ÷ (Patrimônio líquido + Passivo não circulante)',
    interpretacao: 'Quanto dos recursos de longo prazo está aplicado em ativos permanentes. Acima de 100%, o permanente é financiado em parte com dívida de curto prazo.',
    papeis: ['PERMANENTE'], campos: ['PERM', 'PL', 'PNC'],
    calcular: b => div(b.PERM, b.PL + b.PNC, 'PL + PNC'),
    faixa: menorMelhor(0.8, 1), faixaTexto: 'Bom ≤ 80%; atenção entre 80% e 100%; ruim > 100%.',
    referencias: ['MATARAZZO'],
  },
  {
    id: 'dl', nome: 'Dívida líquida', categoria: 'endividamento', formato: 'moeda',
    formula: 'Empréstimos e financiamentos (PC + PNC) − Disponível',
    interpretacao: 'Dívida bancária que sobraria depois de usar todo o caixa. Negativa significa caixa líquido.',
    papeis: ['EMPRESTIMOS', 'DISPONIVEL'], campos: ['EMP_PC', 'EMP_PNC', 'DISP'],
    calcular: b => ({ valor: b.EMP_PC + b.EMP_PNC - b.DISP }),
    referencias: ['ASSAF'],
  },
  {
    id: 'dl_pl', nome: 'Dívida líquida ÷ PL', categoria: 'endividamento', formato: 'indice',
    formula: '(Empréstimos e financiamentos − Disponível) ÷ Patrimônio líquido',
    interpretacao: 'Alavancagem financeira: dívida bancária líquida para cada R$ 1 de capital próprio.',
    papeis: ['EMPRESTIMOS', 'DISPONIVEL'], campos: ['EMP_PC', 'EMP_PNC', 'DISP', 'PL'],
    calcular: b => plPositivo(b) ? { erro: plPositivo(b)! } : div(b.EMP_PC + b.EMP_PNC - b.DISP, b.PL, 'PL'),
    faixa: menorMelhor(0.5, 1), faixaTexto: `Bom ≤ 0,50; atenção entre 0,50 e 1,00; ruim > 1,00. ${GENERICA}`,
    referencias: ['ASSAF'],
  },  {
    id: 'dl_ebitda', nome: 'Dívida líquida ÷ EBITDA', categoria: 'endividamento', formato: 'indice',
    formula: '(Empréstimos e financiamentos − Disponível) ÷ EBITDA de 12 meses',
    interpretacao: 'Quantos anos de geração de caixa operacional seriam precisos para quitar a dívida bancária líquida. É a medida que bancos e contratos de dívida (covenants) mais usam. Negativa com EBITDA positivo: caixa maior que a dívida.',
    papeis: ['EMPRESTIMOS', 'DISPONIVEL', 'RES_FINANCEIRO', 'IR_CS', 'DEPRECIACAO_AMORT'],
    campos: ['EMP_PC', 'EMP_PNC', 'DISP', 'LL', 'RESFIN', 'IRCS', 'DEPREC'],
    calcular: b => {
      const e = ebitda(b)
      if (e == null) return { erro: SEM_PERIODO }
      if (e <= 0) return { erro: 'EBITDA zero ou negativo: o índice perde o sentido.' }
      return { valor: dividaLiquida(b) / e }
    },
    faixa: menorMelhor(2, 3.5), faixaTexto: `Bom ≤ 2,0; atenção entre 2,0 e 3,5; ruim > 3,5. ${GENERICA}`,
    referencias: ['ASSAF'],
  },
  {
    id: 'cob_juros', nome: 'Cobertura de juros', categoria: 'endividamento', formato: 'indice',
    formula: 'EBIT de 12 meses ÷ Despesas financeiras de 12 meses',
    interpretacao: 'Quantas vezes o lucro da operação paga as despesas financeiras. Abaixo de 1, a operação não gera o suficiente para os juros.',
    papeis: ['RES_FINANCEIRO', 'IR_CS', 'DESP_FINANCEIRA'],
    campos: ['LL', 'RESFIN', 'IRCS', 'DESPFIN'],
    calcular: b => {
      const e = ebit(b)
      if (e == null || b.DESPFIN == null) return { erro: SEM_PERIODO }
      if (b.DESPFIN >= 0) return { erro: 'Sem despesas financeiras no período.' }
      return { valor: e / -b.DESPFIN }
    },
    faixa: maiorMelhor(3, 1.5), faixaTexto: `Bom ≥ 3,0; atenção entre 1,5 e 3,0; ruim < 1,5. ${GENERICA}`,
    referencias: ['ASSAF', 'MATARAZZO'],
  },


  // Prazos
  {
    id: 'pmr', nome: 'Prazo médio de recebimento', categoria: 'prazos', formato: 'dias',
    formula: 'Clientes (AC) ÷ Receita bruta de 12 meses × 365\nReceita bruta = Receita líquida − Deduções',
    interpretacao: 'Dias, em média, entre a venda e o recebimento. Usa a receita bruta, que é o valor faturado (com os impostos que o cliente paga). Sem as deduções marcadas no plano, a receita bruta fica igual à líquida e o prazo sai um pouco maior.',
    papeis: ['CLIENTES', 'RECEITA_LIQ'], campos: ['CLI', 'REC', 'DEDUC', 'REC_BRUTA', 'dias'],
    calcular: b => prazo(b.CLI, b.REC_BRUTA, b.dias, 'Receita bruta'),
    referencias: ['ASSAF', 'MATARAZZO'],
  },
  {
    id: 'pme', nome: 'Prazo médio de estocagem', categoria: 'prazos', formato: 'dias',
    formula: 'Estoques ÷ Custos de 12 meses × 365',
    interpretacao: 'Dias, em média, que o estoque leva para ser vendido.',
    papeis: ['ESTOQUE', 'CUSTO'], campos: ['EST', 'CUSTO', 'dias'],
    calcular: b => prazo(b.EST, custoAbs(b), b.dias, 'Custo'),
    referencias: ['ASSAF', 'MATARAZZO'],
  },
  {
    id: 'pmp', nome: 'Prazo médio de pagamento', categoria: 'prazos', formato: 'dias',
    formula: 'Fornecedores (PC) ÷ Compras de 12 meses × 365\nCompras (estimadas) = Custos + Estoque final − Estoque de 12 meses antes',
    interpretacao: 'Dias, em média, entre a compra e o pagamento ao fornecedor. As compras são estimadas pelo custo e pela variação dos estoques.',
    papeis: ['FORNECEDORES', 'CUSTO', 'ESTOQUE'], campos: ['FORN', 'CUSTO', 'EST', 'COMPRAS', 'dias'],
    calcular: b => prazo(b.FORN, compras(b), b.dias, 'Compras estimadas'),
    referencias: ['ASSAF', 'MATARAZZO'],
  },
  {
    id: 'co', nome: 'Ciclo operacional', categoria: 'prazos', formato: 'dias',
    formula: 'Prazo médio de estocagem + Prazo médio de recebimento',
    interpretacao: 'Dias entre a compra do estoque e o recebimento da venda.',
    papeis: ['ESTOQUE', 'CUSTO', 'CLIENTES', 'RECEITA_LIQ'], campos: ['EST', 'CUSTO', 'CLI', 'REC', 'dias'],
    calcular: b => {
      const e = prazo(b.EST, custoAbs(b), b.dias, 'Custo'); if ('erro' in e) return e
      const r = prazo(b.CLI, b.REC, b.dias, 'Receita líquida'); if ('erro' in r) return r
      return { valor: e.valor + r.valor }
    },
    referencias: ['ASSAF'],
  },
  {
    id: 'cf', nome: 'Ciclo financeiro (de caixa)', categoria: 'prazos', formato: 'dias',
    formula: 'Ciclo operacional − Prazo médio de pagamento',
    interpretacao: 'Dias que a empresa precisa financiar entre pagar o fornecedor e receber do cliente. Quanto menor, menos capital de giro é preciso.',
    papeis: ['ESTOQUE', 'CUSTO', 'CLIENTES', 'RECEITA_LIQ', 'FORNECEDORES'],
    campos: ['EST', 'CUSTO', 'CLI', 'REC', 'FORN', 'COMPRAS', 'dias'],
    calcular: b => {
      const e = prazo(b.EST, custoAbs(b), b.dias, 'Custo'); if ('erro' in e) return e
      const r = prazo(b.CLI, b.REC, b.dias, 'Receita líquida'); if ('erro' in r) return r
      const p = prazo(b.FORN, compras(b), b.dias, 'Compras estimadas'); if ('erro' in p) return p
      return { valor: e.valor + r.valor - p.valor }
    },
    referencias: ['ASSAF'],
  },
  {
    id: 'giro_ativo', nome: 'Giro do ativo', categoria: 'prazos', formato: 'indice',
    formula: 'Receita líquida de 12 meses ÷ Ativo total',
    interpretacao: 'Quantas vezes o ativo "girou" em receita em 12 meses.',
    papeis: ['RECEITA_LIQ'], campos: ['REC', 'AT'],
    calcular: b => div(b.REC, b.AT, 'Ativo total'),
    referencias: ['MATARAZZO', 'ASSAF'],
  },

  // Margens
  {
    id: 'mb', nome: 'Margem bruta', categoria: 'margens', formato: 'pct',
    formula: '(Receita líquida − Custos) ÷ Receita líquida',
    interpretacao: 'Quanto sobra da receita depois do custo do que foi vendido.',
    papeis: ['RECEITA_LIQ', 'CUSTO'], campos: ['REC', 'CUSTO'],
    calcular: b => (b.REC == null || b.CUSTO == null) ? { erro: SEM_PERIODO } : div(b.REC + b.CUSTO, b.REC, 'Receita líquida'),
    faixa: positivo, faixaTexto: 'Negativa: ruim.',
    referencias: ['ASSAF', 'MARION'],
  },
  {
    id: 'mo', nome: 'Margem operacional (EBIT)', categoria: 'margens', formato: 'pct',
    formula: 'Resultado antes do resultado financeiro e do IR/CS ÷ Receita líquida\nEBIT = Lucro líquido − Resultado financeiro − IR e CS',
    interpretacao: 'Lucro da operação para cada R$ 1 de receita, antes de juros e tributos sobre o lucro. Inclui equivalência patrimonial e outras receitas e despesas operacionais.',
    papeis: ['RECEITA_LIQ', 'RES_FINANCEIRO', 'IR_CS'], campos: ['LL', 'RESFIN', 'IRCS', 'REC'],
    calcular: b => div(ebit(b), b.REC, 'Receita líquida'),
    faixa: positivo, faixaTexto: 'Negativa: ruim.',
    referencias: ['ASSAF'],
  },  {
    id: 'ebitda', nome: 'EBITDA', categoria: 'margens', formato: 'moeda',
    formula: 'EBIT + Depreciação, amortização e exaustão (12 meses)\nEBIT = Lucro líquido − Resultado financeiro − IR e CS',
    interpretacao: 'Geração de caixa da operação antes de juros, tributos sobre o lucro, depreciação e amortização. Aproxima o caixa operacional, mas não considera a variação do capital de giro nem os investimentos.',
    papeis: ['RES_FINANCEIRO', 'IR_CS', 'DEPRECIACAO_AMORT'],
    campos: ['LL', 'RESFIN', 'IRCS', 'DEPREC'],
    calcular: b => { const e = ebitda(b); return e == null ? { erro: SEM_PERIODO } : { valor: e } },
    faixa: positivo, faixaTexto: 'Positivo: bom; negativo: ruim.',
    referencias: ['ASSAF'],
  },
  {
    id: 'm_ebitda', nome: 'Margem EBITDA', categoria: 'margens', formato: 'pct',
    formula: 'EBITDA ÷ Receita líquida',
    interpretacao: 'Geração de caixa operacional para cada R$ 1 de receita. Permite comparar empresas com níveis diferentes de imobilizado e de dívida.',
    papeis: ['RECEITA_LIQ', 'RES_FINANCEIRO', 'IR_CS', 'DEPRECIACAO_AMORT'],
    campos: ['LL', 'RESFIN', 'IRCS', 'DEPREC', 'REC'],
    calcular: b => div(ebitda(b), b.REC, 'Receita líquida'),
    faixa: positivo, faixaTexto: 'Negativa: ruim.',
    referencias: ['ASSAF'],
  },

  {
    id: 'ml', nome: 'Margem líquida', categoria: 'margens', formato: 'pct',
    formula: 'Lucro líquido ÷ Receita líquida',
    interpretacao: 'Quanto de cada R$ 1 de receita vira lucro líquido.',
    papeis: ['RECEITA_LIQ'], campos: ['LL', 'REC'],
    calcular: b => div(b.LL, b.REC, 'Receita líquida'),
    faixa: positivo, faixaTexto: 'Negativa: ruim.',
    referencias: ['MATARAZZO', 'ASSAF'],
  },

  // Rentabilidade
  {
    id: 'roa', nome: 'Retorno sobre o ativo (ROA)', categoria: 'rentabilidade', formato: 'pct',
    formula: 'Lucro líquido ÷ Ativo total',
    interpretacao: 'Lucro de 12 meses gerado para cada R$ 1 de ativo.',
    papeis: [], campos: ['LL', 'AT'],
    calcular: b => div(b.LL, b.AT, 'Ativo total'),
    faixa: positivo, faixaTexto: 'Negativo: ruim.',
    referencias: ['ASSAF', 'MATARAZZO'],
  },
  {
    id: 'roe', nome: 'Retorno sobre o PL (ROE)', categoria: 'rentabilidade', formato: 'pct',
    formula: 'Lucro líquido ÷ Patrimônio líquido',
    interpretacao: 'Retorno de 12 meses para os sócios sobre o capital próprio. Compare com o custo de oportunidade (ex.: taxa básica de juros).',
    papeis: [], campos: ['LL', 'PL'],
    calcular: b => plPositivo(b) ? { erro: plPositivo(b)! } : div(b.LL, b.PL, 'PL'),
    faixa: positivo, faixaTexto: 'Negativo: ruim.',
    referencias: ['ASSAF', 'MATARAZZO'],
  },
  {
    id: 'roic', nome: 'Retorno sobre o capital investido (ROIC)', categoria: 'rentabilidade', formato: 'pct',
    formula: 'EBIT × (1 − alíquota efetiva de IR/CS) ÷ (Empréstimos e financiamentos + PL)',
    interpretacao: 'Retorno da operação, depois dos tributos, sobre todo o capital que financia a empresa (dívida bancária e capital próprio). A alíquota efetiva é IR e CS ÷ lucro antes do IR (zero se houver prejuízo).',
    papeis: ['RES_FINANCEIRO', 'IR_CS', 'EMPRESTIMOS'], campos: ['LL', 'RESFIN', 'IRCS', 'EMP_PC', 'EMP_PNC', 'PL'],
    calcular: b => {
      const e = ebit(b); const t = aliquotaEfetiva(b)
      if (e == null || t == null) return { erro: SEM_PERIODO }
      const capital = b.EMP_PC + b.EMP_PNC + b.PL
      if (capital <= 0) return { erro: 'Capital investido zero ou negativo.' }
      return { valor: (e * (1 - t)) / capital }
    },
    faixa: positivo, faixaTexto: 'Negativo: ruim.',
    referencias: ['ASSAF'],
  },
  {
    id: 'alav', nome: 'Multiplicador de alavancagem', categoria: 'rentabilidade', formato: 'indice',
    formula: 'Ativo total ÷ Patrimônio líquido\nDu Pont: ROE = Margem líquida × Giro do ativo × Multiplicador',
    interpretacao: 'Quantas vezes o ativo é maior que o capital próprio. Na análise Du Pont, explica quanto do ROE vem do uso de capital de terceiros, e não da margem ou do giro.',
    papeis: [], campos: ['AT', 'PL'],
    calcular: b => plPositivo(b) ? { erro: plPositivo(b)! } : div(b.AT, b.PL, 'PL'),
    referencias: ['ASSAF', 'IUDICIBUS'],
  },

  // Estrutura do resultado
  {
    id: 'cresc_rec', nome: 'Crescimento da receita', categoria: 'resultado', formato: 'pct',
    formula: 'Receita líquida de 12 meses ÷ Receita líquida dos 12 meses anteriores − 1',
    interpretacao: 'Variação da receita de 12 meses contra os 12 meses anteriores. Valores nominais, sem descontar a inflação.',
    papeis: ['RECEITA_LIQ'], campos: ['REC', 'REC_ANT'],
    calcular: b => {
      if (b.REC == null || b.REC_ANT == null) return { erro: SEM_PERIODO }
      if (b.REC_ANT <= 0) return { erro: 'Receita do ano anterior zero ou negativa.' }
      return { valor: b.REC / b.REC_ANT - 1 }
    },
    faixa: positivo, faixaTexto: 'Positivo: bom; negativo: ruim.',
    referencias: ['MATARAZZO'],
  },
  {
    id: 'cresc_ll', nome: 'Crescimento do lucro líquido', categoria: 'resultado', formato: 'pct',
    formula: 'Lucro líquido de 12 meses ÷ Lucro líquido dos 12 meses anteriores − 1',
    interpretacao: 'Variação do lucro de 12 meses contra os 12 meses anteriores. Não é calculado quando o período anterior teve prejuízo.',
    papeis: [], campos: ['LL', 'LL_ANT'],
    calcular: b => {
      if (b.LL == null || b.LL_ANT == null) return { erro: SEM_PERIODO }
      if (b.LL_ANT <= 0) return { erro: 'Ano anterior com lucro zero ou prejuízo.' }
      return { valor: b.LL / b.LL_ANT - 1 }
    },
    faixa: positivo, faixaTexto: 'Positivo: bom; negativo: ruim.',
    referencias: ['MATARAZZO'],
  },
  {
    id: 'desp_rec', nome: 'Despesas operacionais ÷ Receita', categoria: 'resultado', formato: 'pct',
    formula: 'Despesas administrativas, de vendas e tributárias ÷ Receita líquida',
    interpretacao: 'Peso da estrutura (despesas) sobre a receita.',
    papeis: ['DESP_OPERACIONAL', 'RECEITA_LIQ'], campos: ['DESP', 'REC'],
    calcular: b => div(b.DESP == null ? null : -b.DESP, b.REC, 'Receita líquida'),
    referencias: ['MATARAZZO', 'MARION'],
  },
  {
    id: 'resfin_rec', nome: 'Resultado financeiro ÷ Receita', categoria: 'resultado', formato: 'pct',
    formula: 'Resultado financeiro ÷ Receita líquida',
    interpretacao: 'Peso dos juros e demais itens financeiros sobre a receita. Negativo: a empresa paga mais juros do que recebe.',
    papeis: ['RES_FINANCEIRO', 'RECEITA_LIQ'], campos: ['RESFIN', 'REC'],
    calcular: b => div(b.RESFIN, b.REC, 'Receita líquida'),
    referencias: ['ASSAF'],
  },  {
    id: 'despfin_rec', nome: 'Despesas financeiras ÷ Receita', categoria: 'resultado', formato: 'pct',
    formula: 'Despesas financeiras ÷ Receita líquida',
    interpretacao: 'Quanto da receita vai para juros, encargos e demais despesas financeiras, sem descontar as receitas financeiras.',
    papeis: ['RECEITA_LIQ', 'DESP_FINANCEIRA'], campos: ['DESPFIN', 'REC'],
    calcular: b => div(b.DESPFIN == null ? null : -b.DESPFIN, b.REC, 'Receita líquida'),
    faixa: menorMelhor(0.03, 0.08), faixaTexto: `Bom ≤ 3%; atenção entre 3% e 8%; ruim > 8%. ${GENERICA}`,
    referencias: ['ASSAF'],
  },
  {
    id: 'deduc_rec', nome: 'Deduções ÷ Receita bruta', categoria: 'resultado', formato: 'pct',
    formula: 'Deduções da receita ÷ Receita bruta\nReceita bruta = Receita líquida − Deduções',
    interpretacao: 'Peso dos impostos sobre vendas, devoluções e abatimentos sobre o faturamento. Varia com o regime tributário e o setor; aumento sem mudança de regime pode indicar mais devoluções ou descontos.',
    papeis: ['RECEITA_LIQ', 'DEDUCAO_RECEITA'], campos: ['DEDUC', 'REC', 'REC_BRUTA'],
    calcular: b => div(b.DEDUC == null ? null : -b.DEDUC, b.REC_BRUTA, 'Receita bruta'),
    referencias: ['ASSAF', 'IUDICIBUS'],
  },

  {
    id: 'aliq_ir', nome: 'Alíquota efetiva de IR e CS', categoria: 'resultado', formato: 'pct',
    formula: 'IR e CS ÷ Lucro antes do IR e CS',
    interpretacao: 'Carga de tributos sobre o lucro. Diferenças grandes em relação à alíquota nominal (34% no lucro real) costumam vir de equivalência, prejuízos fiscais, lucro presumido ou diferidos.',
    papeis: ['IR_CS'], campos: ['IRCS', 'LL'],
    calcular: b => {
      if (b.LL == null || b.IRCS == null) return { erro: SEM_PERIODO }
      const lair = b.LL - b.IRCS
      if (lair <= 0) return { erro: 'Prejuízo antes do IR e CS.' }
      return { valor: -b.IRCS / lair }
    },
    referencias: ['ASSAF'],
  },

  // Solvência
  {
    id: 'kanitz', nome: 'Termômetro de insolvência de Kanitz', categoria: 'solvencia', formato: 'indice',
    formula: 'FI = 0,05·X1 + 1,65·X2 + 3,55·X3 − 1,06·X4 − 0,33·X5\nX1 = Lucro líquido ÷ PL\nX2 = (AC + Realizável a longo prazo) ÷ Exigível total\nX3 = (AC − Estoques) ÷ PC\nX4 = AC ÷ PC\nX5 = Exigível total ÷ PL',
    interpretacao: 'Modelo estatístico (análise discriminante) criado por Stephen Kanitz nos anos 1970 com empresas brasileiras. A nota indica a faixa em que a empresa se parece com as que faliram ou não; não é uma probabilidade nem substitui a avaliação de continuidade operacional (NBC TG 26 / NBC TA 570). Foi construído com demonstrações anuais; aqui o lucro é sempre o de 12 meses. Não foi pensado para holdings, imobiliárias e instituições financeiras.',
    papeis: ['ESTOQUE', 'PERMANENTE'], campos: ['LL', 'PL', 'AC', 'RLP', 'ET', 'EST_AC', 'PC'],
    calcular: b => {
      const k = kanitzFatores(b)
      return typeof k === 'string' ? { erro: k } : { valor: k.fi }
    },
    faixa: v => (v > 0 ? 'bom' : v >= -3 ? 'atencao' : 'ruim'),
    faixaTexto: 'Acima de 0: solvente; de 0 a −3: penumbra (indefinição); abaixo de −3: insolvente.',
    referencias: ['KANITZ', 'MATARAZZO'],
  },
]
