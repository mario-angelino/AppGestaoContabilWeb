// Série de 12 meses realizados + projeção dos 12 seguintes de um indicador.
// Usada pela tela (index.tsx) e pela exportação em PDF (gerarPdf.ts).
import { MES_ABREV } from '../Dashboard/useDashboard'
import { montarBase, type Base, type TotaisPorAno } from './base'
import type { Formato, IndicadorDef, Resultado } from './catalogo'
import { projetar, MIN_PONTOS_PROJECAO, type Projecao } from './projecao'

export const HORIZONTE = 12

// ── formatação ───────────────────────────────────────────────────────────────

export const fmtIndice = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtPct = new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })
const fmtMoedaCompacta = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 })
export const fmtMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI']

export function fmtNumero(v: number, formato: Formato): string {
  switch (formato) {
    case 'indice': return fmtIndice.format(v)
    case 'pct': return fmtPct.format(v)
    case 'dias': return `${Math.round(v)}`
    case 'moeda': return fmtMoedaCompacta.format(v)
    case 'texto': return ROMANOS[v] ?? String(v)
  }
}
export function formatar(r: Resultado, formato: Formato): string {
  if ('erro' in r) return 'n/d'
  if (formato === 'texto') return r.texto ?? fmtNumero(r.valor, formato)
  return formato === 'dias' ? `${Math.round(r.valor)} dias` : fmtNumero(r.valor, formato)
}

// ── períodos ─────────────────────────────────────────────────────────────────

export interface Periodo { ano: number; mes: number; rotulo: string }
export const periodo = (ano: number, mes: number): Periodo =>
  ({ ano, mes, rotulo: `${MES_ABREV[mes - 1]}/${String(ano).slice(-2)}` })
export function deslocar(ano: number, mes: number, delta: number): Periodo {
  const idx = ano * 12 + (mes - 1) + delta
  return periodo(Math.floor(idx / 12), (idx % 12) + 1)
}

// ── série e projeção ─────────────────────────────────────────────────────────

export interface Ponto { p: Periodo; r: Resultado | null; anualizado: boolean }
export interface Serie { historico: Ponto[]; projecao: Projecao | null; futuros: Periodo[]; motivoSemProjecao: string | null }

function calcularEm(def: IndicadorDef, totais: TotaisPorAno, p: Periodo): { r: Resultado | null; base: Base | null } {
  const base = montarBase(totais, p.ano, p.mes)
  return { r: base ? def.calcular(base) : null, base }
}
export const numero = (r: Resultado | null): number | null =>
  r && !('erro' in r) && Number.isFinite(r.valor) ? r.valor : null

export function montarSerie(def: IndicadorDef, totais: TotaisPorAno, ano: number, mes: number, anoMin: number): Serie {
  const historico: Ponto[] = []
  for (let k = HORIZONTE - 1; k >= 0; k--) {
    const p = deslocar(ano, mes, -k)
    const { r, base } = calcularEm(def, totais, p)
    historico.push({ p, r, anualizado: !!base?.anualizado })
  }
  const futuros = Array.from({ length: HORIZONTE }, (_, i) => deslocar(ano, mes, i + 1))

  if (def.formato === 'texto') return { historico, projecao: null, futuros, motivoSemProjecao: 'Classificação por tipo: não se projeta.' }

  // todo o histórico contínuo até o mês de referência (não só os 12 meses exibidos)
  const y: number[] = []
  for (let k = 0; ; k++) {
    const p = deslocar(ano, mes, -k)
    if (p.ano < anoMin) break
    const v = numero(calcularEm(def, totais, p).r)
    if (v == null) break
    y.unshift(v)
  }
  const projecao = projetar(y, HORIZONTE)
  return {
    historico, projecao, futuros,
    motivoSemProjecao: projecao ? null : `Histórico insuficiente para projetar (mínimo de ${MIN_PONTOS_PROJECAO} meses seguidos com valor; há ${y.length}).`,
  }
}
