// Mapa do imobilizado da nota "Imobilizado" (Fase 24): um trecho, do período inicial do filtro
// ao final (sem período inicial, parte de dezembro do ano anterior). Usado pela tela e pela impressão.
import { balanceteParaPeriodo, fetchBalanceteItens, fetchBalancetesEmpresa, type DFParams, type PeriodoDF } from './dfData'
import {
  calcularMapaImob, fetchClassesImob, fetchContasImob, fetchImportacoesRazao, fetchLancamentosImob,
  type LinhaMapa, type MovMapa, type TrechoMapa,
} from './imobilizado'

export interface MapaNota {
  trecho: TrechoMapa | null
  /** dígitos da conta → "conta descrição" (para o detalhamento) */
  descricoes: Map<string, string>
  /** nenhuma conta do imobilizado classificada no plano */
  semContas: boolean
  /** sem ponto de partida (nem período inicial nem dezembro do ano anterior) */
  semInicio: boolean
}

export const chaveMapaNota = (params: DFParams) =>
  ['imob_lancamentos', 'mapa_nota', params.empresa.id, params.periodo1?.balanceteId ?? null, params.periodo2.balanceteId] as const

async function pontoInicial(params: DFParams): Promise<PeriodoDF | null> {
  const fim = params.periodo2
  const p1 = params.periodo1
  if (p1 && p1.ano * 100 + p1.mes < fim.ano * 100 + fim.mes) return p1
  const bals = await fetchBalancetesEmpresa(params.empresa.id)
  const dez = bals.find(b => b.mes === 12 && b.ano === fim.ano - 1)
  return dez ? balanceteParaPeriodo(dez) : null
}

export async function montarMapaNota(params: DFParams): Promise<MapaNota> {
  const fim = params.periodo2
  const inicio = await pontoInicial(params)
  if (!inicio) return { trecho: null, descricoes: new Map(), semContas: false, semInicio: true }

  const planos = [...new Set([inicio.planoContasId, fim.planoContasId])]
  const contasLista = await Promise.all(planos.map(fetchContasImob))
  const contasPorPlano = new Map(planos.map((id, i) => [id, contasLista[i]]))
  const descricoes = new Map<string, string>()
  for (const cs of contasLista) for (const c of cs) descricoes.set(c.digitos, `${c.conta} ${c.desc}`)
  if (contasLista.every(c => c.length === 0)) return { trecho: null, descricoes, semContas: true, semInicio: false }

  const [saldoIni, saldoFim, classes, importacoes, lancs] = await Promise.all([
    fetchBalanceteItens(inicio.balanceteId),
    fetchBalanceteItens(fim.balanceteId),
    fetchClassesImob(),
    fetchImportacoesRazao(params.empresa.id),
    fetchLancamentosImob(params.empresa.id, { ano: inicio.ano, mes: inicio.mes }, { ano: fim.ano, mes: fim.mes }),
  ])
  const importados = new Set(importacoes.map(i => `${i.ano}-${String(i.mes).padStart(2, '0')}`))
  const [trecho] = calcularMapaImob(
    [
      { periodo: { ano: inicio.ano, mes: inicio.mes }, saldos: saldoIni, contas: contasPorPlano.get(inicio.planoContasId)! },
      { periodo: { ano: fim.ano, mes: fim.mes }, saldos: saldoFim, contas: contasPorPlano.get(fim.planoContasId)! },
    ],
    lancs, classes, importados,
  )
  return { trecho: trecho ?? null, descricoes, semContas: false, semInicio: false }
}

// ── Exportação (PDF/Word) ──────────────────────────────────────────────────

export interface TabelaExport {
  titulo: string
  cabecalho: string[]
  linhas: string[][]
  total: string[]
}

/**
 * Tabelas da nota no layout do modelo: resumo (taxa, custo, depreciação, líquido nos dois
 * períodos) e as movimentações do custo e da depreciação. O que o razão não classificou
 * (e a diferença com o balancete, se houver) sai numa coluna "Outros", para cada linha fechar.
 */
export function tabelasMapaNota(t: TrechoMapa, fmt: (v: number) => string, rotulo: (p: { ano: number; mes: number }) => string): TabelaExport[] {
  const ini = rotulo(t.inicio), fimR = rotulo(t.fim)
  const taxa = (v: number | null) => (v == null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }))

  const resumo: TabelaExport = {
    titulo: '',
    cabecalho: ['', 'Taxa anual (%)', 'Custo', 'Depreciação acumulada', `Líquido ${fimR}`, `Líquido ${ini}`],
    linhas: t.linhas.map(l => [l.desc, taxa(l.taxa), fmt(l.custo.fim), fmt(l.dep.fim), fmt(l.custo.fim + l.dep.fim), fmt(l.custo.ini + l.dep.ini)]),
    total: ['Total', '', fmt(t.totalCusto.fim), fmt(t.totalDep.fim), fmt(t.totalCusto.fim + t.totalDep.fim), fmt(t.totalCusto.ini + t.totalDep.ini)],
  }

  const mov = (titulo: string, nomeAdicao: string, tot: MovMapa, pega: (l: LinhaMapa) => MovMapa) => {
    const linhas = t.linhas.filter(l => { const m = pega(l); return m.ini || m.fim || m.adicao || m.baixa || m.transf || m.outros })
    const outros = (m: MovMapa) => m.outros + m.diferenca
    const comOutros = linhas.some(l => Math.abs(outros(pega(l))) >= 0.005)
    const comTransf = linhas.some(l => Math.abs(pega(l).transf) >= 0.005)
    const cols = (m: MovMapa) => [
      fmt(m.ini), fmt(m.adicao), fmt(m.baixa), ...(comTransf ? [fmt(m.transf)] : []), ...(comOutros ? [fmt(outros(m))] : []), fmt(m.fim),
    ]
    return {
      titulo,
      cabecalho: ['', `Saldo ${ini}`, nomeAdicao, 'Baixas', ...(comTransf ? ['Transferências'] : []), ...(comOutros ? ['Outros'] : []), `Saldo ${fimR}`],
      linhas: linhas.map(l => [l.desc, ...cols(pega(l))]),
      total: ['Total', ...cols(tot)],
    }
  }

  return [
    resumo,
    mov('Custo', 'Adições', t.totalCusto, l => l.custo),
    mov('Depreciação acumulada', 'Depreciação', t.totalDep, l => l.dep),
  ]
}
