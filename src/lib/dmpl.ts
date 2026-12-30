// DMPL — Demonstração da Mutação do Patrimônio Líquido (DATABASE.md §1-M).
//
// Colunas = class_dmpl (global); cada item de PL de class_bp_dre aponta para uma coluna
// (id_class_dmpl). Pontos = período de partida (opcional), inicial e final, em ordem.
// Cada par de pontos seguidos é um trecho: saldo no início, resultado do exercício,
// movimentações informadas na tela, "Outras movimentações" (o que faltar) e saldo no fim.
import { supabase } from './supabase'
import { isPLSg, type CalcDFResult } from './dfUtils'

export interface PeriodoDMPL { mes: number; ano: number }

export interface ColunaDMPL {
  id: number           // SEM_COLUNA para itens de PL sem coluna
  desc: string
  indice: number
  flResultado: boolean
}

/** Coluna virtual dos itens de PL que não têm coluna na DMPL (não aceita movimentação). */
export const SEM_COLUNA = 0

export interface MovDMPL {
  descricao: string
  valores: Record<number, number>   // id da coluna → valor (R$, sinal do PL: + aumenta)
  /** efeito no caixa, para a DFC (§1-N); null = não informado */
  atividade?: 'OPERACIONAL' | 'INVESTIMENTO' | 'FINANCIAMENTO' | 'SEM_CAIXA' | null
}

export const ATIVIDADES_MOV = ['OPERACIONAL', 'INVESTIMENTO', 'FINANCIAMENTO', 'SEM_CAIXA'] as const

export interface TrechoDMPL {
  inicio: PeriodoDMPL
  fim: PeriodoDMPL
  resultado: number
  /** por coluna: variação do saldo menos o resultado (o que as movimentações explicam) */
  aExplicar: Record<number, number>
  movs: MovDMPL[]
  /** aExplicar − Σ movimentações, por coluna */
  outras: Record<number, number>
  temOutras: boolean
  /** o trecho cruza o ano sem começar em dezembro: o resultado considera só o ano final */
  resultadoParcial: boolean
}

export interface DMPLResult {
  colunas: ColunaDMPL[]                 // as que aparecem, na ordem
  pontos: PeriodoDMPL[]
  saldos: Record<number, number>[]      // um por ponto: id da coluna → saldo
  trechos: TrechoDMPL[]
  avisos: string[]
}

const cents = (v: number) => Math.round(v * 100) / 100
const chave = (p: PeriodoDMPL) => p.ano * 100 + p.mes
export const mesmoPeriodo = (a: PeriodoDMPL, b: PeriodoDMPL) => chave(a) === chave(b)

/** Diferença menor que meio centavo conta como zero. */
export const ehZero = (v: number) => Math.abs(v) < 0.005

// ── Dados ───────────────────────────────────────────────────────────────────

export async function fetchColunasDMPL(): Promise<ColunaDMPL[]> {
  const { data, error } = await supabase
    .from('class_dmpl')
    .select('id, desc_dmpl, indice, fl_resultado')
    .order('indice')
    .order('id')
  if (error) throw error
  return data.map(c => ({ id: c.id, desc: c.desc_dmpl, indice: c.indice, flResultado: c.fl_resultado }))
}

/** id do item de BP/DRE → id da coluna da DMPL. */
export async function fetchMapaDMPL(): Promise<Map<number, number>> {
  const { data, error } = await supabase
    .from('class_bp_dre')
    .select('id, id_class_dmpl')
    .not('id_class_dmpl', 'is', null)
  if (error) throw error
  return new Map(data.map(b => [b.id, b.id_class_dmpl as number]))
}

export interface TrechoChave { empresaId: number; inicio: PeriodoDMPL; fim: PeriodoDMPL }

export async function fetchMovsDMPL(t: TrechoChave): Promise<MovDMPL[]> {
  const { data, error } = await supabase
    .from('dmpl_movimentacao')
    .select('id, descricao, ordem, atividade_dfc, dmpl_movimentacao_valor(id_class_dmpl, valor)')
    .eq('empresa_id', t.empresaId)
    .eq('ano_inicio', t.inicio.ano).eq('mes_inicio', t.inicio.mes)
    .eq('ano_fim', t.fim.ano).eq('mes_fim', t.fim.mes)
    .order('ordem')
    .order('id')
  if (error) throw error
  return data.map(m => ({
    descricao: m.descricao,
    valores: Object.fromEntries((m.dmpl_movimentacao_valor ?? []).map(v => [v.id_class_dmpl, Number(v.valor)])),
    atividade: (ATIVIDADES_MOV as readonly string[]).includes(m.atividade_dfc ?? '') ? m.atividade_dfc as MovDMPL['atividade'] : null,
  }))
}

export const MAX_MOVS = 50
export const MAX_DESC_MOV = 120

/** Confere o que vai ser gravado (a tela já confere, mas o dado vem de input do usuário). */
export function validarMovs(movs: MovDMPL[], colunasValidas: Set<number>): string | null {
  if (movs.length > MAX_MOVS) return `No máximo ${MAX_MOVS} movimentações por trecho.`
  for (const m of movs) {
    const d = m.descricao.trim()
    if (!d) return 'Toda movimentação precisa de um nome.'
    if (d.length > MAX_DESC_MOV) return `Nome com mais de ${MAX_DESC_MOV} caracteres: "${d.slice(0, 30)}…".`
    if (m.atividade != null && !(ATIVIDADES_MOV as readonly string[]).includes(m.atividade)) return `Efeito no caixa inválido em "${d}".`
    for (const [col, v] of Object.entries(m.valores)) {
      if (!colunasValidas.has(Number(col))) return 'Movimentação numa coluna que não existe mais.'
      if (!Number.isFinite(v) || Math.abs(v) >= 1e15) return `Valor inválido em "${d}".`
    }
  }
  return null
}

/**
 * Substitui as movimentações do trecho. Grava as novas antes de apagar as antigas:
 * se algo falhar no meio, as antigas continuam (e as novas parciais são removidas).
 */
export async function salvarMovsDMPL(t: TrechoChave, movs: MovDMPL[]): Promise<void> {
  const { data: antigas, error: e1 } = await supabase
    .from('dmpl_movimentacao')
    .select('id')
    .eq('empresa_id', t.empresaId)
    .eq('ano_inicio', t.inicio.ano).eq('mes_inicio', t.inicio.mes)
    .eq('ano_fim', t.fim.ano).eq('mes_fim', t.fim.mes)
  if (e1) throw e1

  const novas: number[] = []
  try {
    for (const [ordem, m] of movs.entries()) {
      const { data: mov, error } = await supabase
        .from('dmpl_movimentacao')
        .insert({
          empresa_id: t.empresaId,
          ano_inicio: t.inicio.ano, mes_inicio: t.inicio.mes,
          ano_fim: t.fim.ano, mes_fim: t.fim.mes,
          descricao: m.descricao.trim(), ordem, atividade_dfc: m.atividade ?? null,
        })
        .select('id')
        .single()
      if (error) throw error
      novas.push(mov.id)
      const valores = Object.entries(m.valores)
        .filter(([, v]) => !ehZero(v))
        .map(([col, v]) => ({ id_dmpl_movimentacao: mov.id, id_class_dmpl: Number(col), valor: cents(v) }))
      if (valores.length > 0) {
        const { error: ev } = await supabase.from('dmpl_movimentacao_valor').insert(valores)
        if (ev) throw ev
      }
    }
  } catch (err) {
    if (novas.length > 0) await supabase.from('dmpl_movimentacao').delete().in('id', novas)
    throw err
  }

  const ids = (antigas ?? []).map(a => a.id)
  if (ids.length > 0) {
    const { data: del, error: e2 } = await supabase.from('dmpl_movimentacao').delete().in('id', ids).select('id')
    if (e2) throw e2
    if ((del ?? []).length < ids.length) throw new Error('Sem permissão para substituir as movimentações.')
  }
}

// ── Cálculo ─────────────────────────────────────────────────────────────────

/** Saldo de cada coluna num ponto. A coluna de resultado soma o resultado do exercício (como o BP). */
function saldosDoPonto(df: CalcDFResult, mapa: Map<number, number>, colResultado: number): Record<number, number> {
  const s: Record<number, number> = {}
  const add = (col: number, v: number) => { s[col] = (s[col] ?? 0) + v }
  for (const g of df.gruposBP) {
    if (!isPLSg(g.subgrupo)) continue
    for (const it of g.itens) add(mapa.get(it.id) ?? SEM_COLUNA, it.saldo)
  }
  add(colResultado, df.totalResultado)
  return s
}

/**
 * DMPL a partir dos pontos (em qualquer ordem; repetidos são ignorados).
 * `movsPorTrecho[i]` são as movimentações gravadas do trecho i (pontos já ordenados).
 */
export function calcularDMPL(
  pontosIn: { periodo: PeriodoDMPL; df: CalcDFResult }[],
  catalogo: ColunaDMPL[],
  mapa: Map<number, number>,
  movsPorTrecho: MovDMPL[][],
): DMPLResult {
  const pontos = [...pontosIn]
    .sort((a, b) => chave(a.periodo) - chave(b.periodo))
    .filter((p, i, arr) => i === 0 || !mesmoPeriodo(p.periodo, arr[i - 1].periodo))
  const avisos: string[] = []

  const colRes = catalogo.find(c => c.flResultado)
  const idRes = colRes?.id ?? SEM_COLUNA
  if (!colRes) avisos.push('Nenhuma coluna da DMPL recebe o resultado do exercício (tela Colunas da DMPL): ele saiu em "Sem coluna na DMPL".')

  const saldos = pontos.map(p => saldosDoPonto(p.df, mapa, idRes))

  const trechos: TrechoDMPL[] = []
  for (let i = 1; i < pontos.length; i++) {
    const a = pontos[i - 1], b = pontos[i]
    const mesmoAno = a.periodo.ano === b.periodo.ano
    const resultado = cents(b.df.totalResultado - (mesmoAno ? a.df.totalResultado : 0))
    const resultadoParcial = !mesmoAno && !(a.periodo.mes === 12 && b.periodo.ano === a.periodo.ano + 1)
    const movs = movsPorTrecho[i - 1] ?? []
    const cols = new Set([...Object.keys(saldos[i - 1]), ...Object.keys(saldos[i])].map(Number))
    for (const m of movs) for (const c of Object.keys(m.valores)) cols.add(Number(c))
    const aExplicar: Record<number, number> = {}
    const outras: Record<number, number> = {}
    let temOutras = false
    for (const c of cols) {
      aExplicar[c] = cents((saldos[i][c] ?? 0) - (saldos[i - 1][c] ?? 0) - (c === idRes ? resultado : 0))
      const lancado = movs.reduce((s, m) => s + (m.valores[c] ?? 0), 0)
      outras[c] = cents(aExplicar[c] - lancado)
      if (!ehZero(outras[c])) temOutras = true
    }
    trechos.push({ inicio: a.periodo, fim: b.periodo, resultado, aExplicar, movs, outras, temOutras, resultadoParcial })
  }

  // colunas que aparecem: as que têm algum valor (saldo ou movimentação) e a de resultado
  const usadas = new Set<number>([idRes])
  for (const s of saldos) for (const [c, v] of Object.entries(s)) if (!ehZero(v)) usadas.add(Number(c))
  for (const t of trechos) for (const m of t.movs) for (const [c, v] of Object.entries(m.valores)) if (!ehZero(v)) usadas.add(Number(c))
  const colunas = catalogo.filter(c => usadas.has(c.id))
  if (usadas.has(SEM_COLUNA)) {
    colunas.push({ id: SEM_COLUNA, desc: 'Sem coluna na DMPL', indice: Number.MAX_SAFE_INTEGER, flResultado: !colRes })
    if (colRes) avisos.push('Há itens do patrimônio líquido sem coluna na DMPL (tela BP/DRE, campo "Coluna na DMPL").')
  }

  if (pontos.length < 2) avisos.push('A DMPL precisa de dois períodos diferentes.')
  if (trechos.some(t => t.resultadoParcial))
    avisos.push('Um trecho cruza o ano sem começar em dezembro: o resultado do exercício considera só o ano final, e o restante cai em "Outras movimentações".')
  if (trechos.some(t => t.temOutras))
    avisos.push('Parte da variação do PL não está explicada e saiu como "Outras movimentações". Lance as movimentações do trecho.')

  return { colunas, pontos: pontos.map(p => p.periodo), saldos, trechos, avisos }
}

/** Total do PL de uma linha (soma das colunas). */
export const totalLinha = (v: Record<number, number>, colunas: ColunaDMPL[]) =>
  colunas.reduce((s, c) => s + (v[c.id] ?? 0), 0)

// ── Linhas (tela e impressão) ───────────────────────────────────────────────

const MESES_EXT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "31 de dezembro de 2024" */
export function dataExtensoDMPL(p: PeriodoDMPL): string {
  return `${new Date(p.ano, p.mes, 0).getDate()} de ${MESES_EXT[p.mes - 1]} de ${p.ano}`
}

export interface LinhaDMPL {
  tipo: 'saldo' | 'resultado' | 'mov' | 'outras'
  texto: string
  valores: Record<number, number>
  trecho: number          // índice do trecho (saldo inicial: -1)
  ultima?: boolean        // saldo final da DMPL
}

/** Saldo inicial; por trecho: resultado, movimentações, outras, saldo no fim. */
export function linhasDMPL(d: DMPLResult): LinhaDMPL[] {
  if (d.pontos.length === 0) return []
  const colRes = d.colunas.find(c => c.flResultado)?.id ?? SEM_COLUNA
  const out: LinhaDMPL[] = [{ tipo: 'saldo', texto: `Saldo em ${dataExtensoDMPL(d.pontos[0])}`, valores: d.saldos[0], trecho: -1 }]
  d.trechos.forEach((t, i) => {
    out.push({ tipo: 'resultado', texto: 'Resultado do exercício', valores: { [colRes]: t.resultado }, trecho: i })
    for (const m of t.movs) out.push({ tipo: 'mov', texto: m.descricao, valores: m.valores, trecho: i })
    if (t.temOutras) out.push({ tipo: 'outras', texto: 'Outras movimentações', valores: t.outras, trecho: i })
    out.push({
      tipo: 'saldo', texto: `Saldo em ${dataExtensoDMPL(t.fim)}`, valores: d.saldos[i + 1], trecho: i,
      ultima: i === d.trechos.length - 1,
    })
  })
  return out
}

/** Título no padrão do modelo: exercícios findos nos fins dos trechos. */
export function tituloDMPL(d: DMPLResult): string {
  const fins = d.trechos.map(t => dataExtensoDMPL(t.fim))
  const base = 'Demonstração da Mutação do Patrimônio Líquido'
  if (fins.length >= 2) return `${base} dos exercícios findos em ${fins.slice(0, -1).join(', ')} e ${fins[fins.length - 1]}`
  if (fins.length === 1) return `${base} do exercício findo em ${fins[0]}`
  const ultimo = d.pontos[d.pontos.length - 1]
  return ultimo ? `${base} em ${dataExtensoDMPL(ultimo)}` : base
}
