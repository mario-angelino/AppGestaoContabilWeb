// Monta a "base" de valores dos indicadores a partir dos totais de fn_dashboard_resumo.
//
// Convenção de sinais dos saldos (conferida no banco em 2026-12-28): ativo, passivo, PL e receitas
// vêm positivos; custos e despesas, negativos. O resultado vem acumulado no ano e só entra no PL
// no encerramento, por isso o PL usado nos índices é PL + resultado do exercício.
//
// Fluxos (receita, custos, lucro…) usam sempre 12 meses móveis, para a série mês a mês não
// "zerar" em janeiro e a tendência fazer sentido. Quando falta o ano anterior, usa o acumulado
// no ano anualizado (× 12 ÷ meses) e marca `anualizado`.

import type { ResumoRow } from '../Dashboard/useDashboard'

export type Sub = 'AC' | 'ANC' | 'PC' | 'PNC' | 'PL' | 'RES'

const zeros = (): Record<Sub, number> => ({ AC: 0, ANC: 0, PC: 0, PNC: 0, PL: 0, RES: 0 })

/**
 * Totais de um mês: por subgrupo; dentro de cada papel de nível 1 (item de BP/DRE), por subgrupo;
 * e, em `conta`, o total das contas marcadas com cada papel de nível 2 (fn_indicadores_conta).
 */
export interface MesTotais {
  sub: Record<Sub, number>
  papel: Map<string, Record<Sub, number>>
  conta: Map<string, number>
}

/** Linha de `fn_indicadores_conta`: total por mês × papel de nível 2 (§1-K). */
export interface ContaRow { mes: number; sigla_indicador: string; saldo: number }

/** ano → mês → totais */
export type TotaisPorAno = Map<number, Map<number, MesTotais>>

export function agregarResumo(
  resumo: ResumoRow[],
  dreSet: Set<number>,
  plSet: Set<number>,
  papelDoBpDre: Map<number, string>,
): Map<number, MesTotais> {
  const porMes = new Map<number, MesTotais>()
  for (const r of resumo) {
    let sub: Sub | null = null
    if (dreSet.has(r.id_class_bp_dre)) sub = 'RES'
    else if (plSet.has(r.id_class_bp_dre)) sub = 'PL'
    else {
      const s = (r.sigla_subgrupo ?? '').toUpperCase()
      if (s === 'AC' || s === 'ANC' || s === 'PC' || s === 'PNC') sub = s
    }
    if (!sub) continue
    const saldo = Number(r.saldo) || 0
    let t = porMes.get(r.mes)
    if (!t) { t = { sub: zeros(), papel: new Map(), conta: new Map() }; porMes.set(r.mes, t) }
    t.sub[sub] += saldo
    const papel = papelDoBpDre.get(r.id_class_bp_dre)
    if (papel) {
      let p = t.papel.get(papel)
      if (!p) { p = zeros(); t.papel.set(papel, p) }
      p[sub] += saldo
    }
  }
  return porMes
}

/** Junta os totais das contas marcadas (nível 2) aos meses já agregados. */
export function agregarContas(porMes: Map<number, MesTotais>, contas: ContaRow[]): void {
  for (const r of contas) {
    const t = porMes.get(r.mes)
    if (!t) continue
    t.conta.set(r.sigla_indicador, (t.conta.get(r.sigla_indicador) ?? 0) + (Number(r.saldo) || 0))
  }
}

/** Valores usados pelas fórmulas. `null` = dado indisponível (ex.: sem o ano anterior). */
export interface Base {
  // saldos no mês de referência
  AC: number; ANC: number; PC: number; PNC: number
  PL: number            // PL + resultado do exercício ainda não encerrado
  AT: number            // ativo total
  ET: number            // exigível total (PC + PNC)
  DISP: number          // disponível no AC
  CLI: number           // clientes no AC
  EST_AC: number        // estoques no AC
  EST: number           // estoques (AC + ANC)
  FORN: number          // fornecedores no PC
  EMP_PC: number; EMP_PNC: number
  FIN_PC: number        // outros itens financeiros no PC
  PERM: number          // investimentos, imobilizado e intangível
  RLP: number           // realizável a longo prazo = ANC − permanente
  // fluxos de 12 meses (ou acumulado anualizado, ver `anualizado`)
  REC: number | null; CUSTO: number | null; DESP: number | null; OUTRAS: number | null
  EQUIV: number | null; RESFIN: number | null; IRCS: number | null; LL: number | null
  DEPREC: number | null      // depreciação, amortização e exaustão (negativa)
  DESPFIN: number | null     // despesas financeiras (negativas)
  DEDUC: number | null       // deduções da receita (negativas)
  REC_BRUTA: number | null   // receita bruta = receita líquida − deduções
  COMPRAS: number | null     // compras estimadas = custos + estoque final − estoque inicial
  REC_ANT: number | null     // receita do mesmo período um ano antes
  LL_ANT: number | null      // lucro líquido do mesmo período um ano antes
  dias: number               // dias do período (365: os fluxos são de 12 meses)
  anualizado: boolean        // fluxos = acumulado no ano anualizado (sem o ano anterior)
}

export type CampoBase = keyof Base

export const ROTULO_BASE: Record<CampoBase, string> = {
  AC: 'Ativo circulante', ANC: 'Ativo não circulante', PC: 'Passivo circulante',
  PNC: 'Passivo não circulante', PL: 'Patrimônio líquido (com o resultado do exercício)',
  AT: 'Ativo total', ET: 'Exigível total (PC + PNC)', DISP: 'Disponível (AC)',
  CLI: 'Clientes (AC)', EST_AC: 'Estoques (AC)', EST: 'Estoques (AC + ANC)',
  FORN: 'Fornecedores (PC)', EMP_PC: 'Empréstimos e financiamentos (PC)',
  EMP_PNC: 'Empréstimos e financiamentos (PNC)', FIN_PC: 'Outros itens financeiros (PC)',
  PERM: 'Investimentos, imobilizado e intangível', RLP: 'Realizável a longo prazo',
  REC: 'Receita líquida (12 meses)', CUSTO: 'Custos (12 meses)', DESP: 'Despesas operacionais (12 meses)',
  OUTRAS: 'Outras receitas e despesas operacionais', EQUIV: 'Equivalência patrimonial',
  RESFIN: 'Resultado financeiro', IRCS: 'IR e CS', LL: 'Lucro líquido (12 meses)',
  COMPRAS: 'Compras estimadas (custos + estoque final − estoque inicial)', REC_ANT: 'Receita líquida dos 12 meses anteriores',
  LL_ANT: 'Lucro líquido dos 12 meses anteriores',
  DEPREC: 'Depreciação, amortização e exaustão (12 meses)', DESPFIN: 'Despesas financeiras (12 meses)',
  DEDUC: 'Deduções da receita (12 meses)', REC_BRUTA: 'Receita bruta (12 meses)', dias: 'Dias do período',
  anualizado: 'Fluxos anualizados',
}

/** Campos em reais (os demais, como `dias`, não levam R$). */
export const CAMPO_MOEDA = (c: CampoBase) => c !== 'dias' && c !== 'anualizado'

function papelEm(t: MesTotais, sigla: string, ...subs: Sub[]): number {
  const p = t.papel.get(sigla)
  if (!p) return 0
  return subs.reduce((s, k) => s + p[k], 0)
}

/** Fluxo acumulado no ano das contas marcadas com um papel de nível 2. */
const contaYtd = (sigla: string) => (t: MesTotais) => t.conta.get(sigla) ?? 0

/** Valor de fluxo (resultado) acumulado no ano até o mês. */
function fluxoYtd(t: MesTotais, sigla: string | null): number {
  return sigla == null ? t.sub.RES : papelEm(t, sigla, 'RES')
}

type Fluxo = { v: number; anualizado: boolean } | null

/** Fluxo de 12 meses até o mês (ou acumulado anualizado quando falta o ano anterior). */
function fluxoMovel(totais: TotaisPorAno, ano: number, mes: number, calc: (t: MesTotais) => number): Fluxo {
  const atual = totais.get(ano)?.get(mes)
  if (!atual) return null
  if (mes === 12) return { v: calc(atual), anualizado: false }
  const antMes = totais.get(ano - 1)?.get(mes)
  const antDez = totais.get(ano - 1)?.get(12)
  if (antMes && antDez) return { v: calc(atual) + calc(antDez) - calc(antMes), anualizado: false }
  return { v: (calc(atual) * 12) / mes, anualizado: true }
}

const papelYtd = (sigla: string | null) => (t: MesTotais) => fluxoYtd(t, sigla)
const estoque = (t: MesTotais) => papelEm(t, 'ESTOQUE', 'AC', 'ANC')

export function montarBase(totais: TotaisPorAno, ano: number, mes: number): Base | null {
  const t = totais.get(ano)?.get(mes)
  if (!t) return null
  const s = t.sub
  const PERM = papelEm(t, 'PERMANENTE', 'ANC')
  const EST = estoque(t)

  const f = (sigla: string | null) => fluxoMovel(totais, ano, mes, papelYtd(sigla))
  const REC = f('RECEITA_LIQ'), CUSTO = f('CUSTO'), LL = f(null)
  const anualizado = !!(REC?.anualizado || CUSTO?.anualizado || LL?.anualizado)

  // compras: custo do período + estoque final − estoque no início do período
  // (12 meses: estoque de 12 meses antes; anualizado: estoque de dezembro do ano anterior)
  let COMPRAS: number | null = null
  const ini = totais.get(ano - 1)?.get(anualizado ? 12 : mes)
  if (CUSTO && ini) {
    COMPRAS = anualizado
      ? ((-fluxoYtd(t, 'CUSTO') + EST - estoque(ini)) * 12) / mes
      : -CUSTO.v + EST - estoque(ini)
  }
  const g = (sigla: string) => fluxoMovel(totais, ano, mes, contaYtd(sigla))?.v ?? null
  const DEDUC = g('DEDUCAO_RECEITA')
  const ant = (sigla: string | null) => fluxoMovel(totais, ano - 1, mes, papelYtd(sigla))?.v ?? null

  return {
    AC: s.AC, ANC: s.ANC, PC: s.PC, PNC: s.PNC,
    PL: s.PL + s.RES,
    AT: s.AC + s.ANC,
    ET: s.PC + s.PNC,
    DISP: papelEm(t, 'DISPONIVEL', 'AC'),
    CLI: papelEm(t, 'CLIENTES', 'AC'),
    EST_AC: papelEm(t, 'ESTOQUE', 'AC'),
    EST,
    FORN: papelEm(t, 'FORNECEDORES', 'PC'),
    EMP_PC: papelEm(t, 'EMPRESTIMOS', 'PC'),
    EMP_PNC: papelEm(t, 'EMPRESTIMOS', 'PNC'),
    FIN_PC: papelEm(t, 'FINANCEIRO_OUTROS', 'PC'),
    PERM,
    RLP: s.ANC - PERM,
    REC: REC?.v ?? null,
    CUSTO: CUSTO?.v ?? null,
    DESP: f('DESP_OPERACIONAL')?.v ?? null,
    OUTRAS: f('OUTRAS_OPERACIONAIS')?.v ?? null,
    EQUIV: f('EQUIVALENCIA')?.v ?? null,
    RESFIN: f('RES_FINANCEIRO')?.v ?? null,
    IRCS: f('IR_CS')?.v ?? null,
    LL: LL?.v ?? null,
    DEPREC: g('DEPRECIACAO_AMORT'),
    DESPFIN: g('DESP_FINANCEIRA'),
    DEDUC,
    REC_BRUTA: REC == null ? null : REC.v - (DEDUC ?? 0),
    COMPRAS,
    REC_ANT: ant('RECEITA_LIQ'),
    LL_ANT: ant(null),
    dias: 365,
    anualizado,
  }
}
