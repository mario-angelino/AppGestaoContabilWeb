import { useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { calcularDF, type CalcDFResult } from '../../lib/dfUtils'
import {
  fetchBalanceteItens, fetchCamposCalculados, fetchLinks, fetchPlanoItens,
  type DFParams, type PeriodoDF,
} from '../../lib/dfData'
import {
  calcularDMPL, fetchColunasDMPL, fetchMapaDMPL, fetchMovsDMPL, mesmoPeriodo,
  type DMPLResult, type TrechoChave,
} from '../../lib/dmpl'
import type { DFsSharedData } from './DFsContext'

/** DF de um período avulso (o período de partida não vem do "Buscar"). */
async function calcularPonto(p: PeriodoDF): Promise<CalcDFResult> {
  const [bItems, plano, links, campos] = await Promise.all([
    fetchBalanceteItens(p.balanceteId), fetchPlanoItens(p.planoContasId), fetchLinks(), fetchCamposCalculados(),
  ])
  return calcularDF(bItems, plano, links, campos)
}

export const chaveMovsDMPL = (t: TrechoChave) =>
  ['dmpl_movs', t.empresaId, t.inicio.ano, t.inicio.mes, t.fim.ano, t.fim.mes] as const

/**
 * DMPL dos períodos da tela: partida (opcional) → inicial → final.
 * `ativo` = só busca quando a DMPL está sendo vista ou impressa.
 */
export function useDMPL(params: DFParams | null, resultado: DFsSharedData | null, partida: PeriodoDF | null, ativo: boolean) {
  const ligado = ativo && !!params && !!resultado

  const qPartida = useQuery({
    queryKey: ['df_ponto', partida?.balanceteId, partida?.planoContasId],
    enabled: ligado && !!partida,
    queryFn: () => calcularPonto(partida!),
  })
  const qColunas = useQuery({ queryKey: ['class_dmpl', 'dmpl'], enabled: ligado, queryFn: fetchColunasDMPL })
  const qMapa = useQuery({ queryKey: ['class_bp_dre', 'mapa_dmpl'], enabled: ligado, queryFn: fetchMapaDMPL })

  // pontos em ordem, sem repetir (o período inicial pode ser igual ao final)
  const pontos = useMemo(() => {
    if (!params || !resultado) return []
    const lista: { periodo: PeriodoDF; df: CalcDFResult | undefined }[] = []
    if (partida) lista.push({ periodo: partida, df: qPartida.data })
    if (params.periodo1) lista.push({ periodo: params.periodo1, df: resultado.dfInicial })
    lista.push({ periodo: params.periodo2, df: resultado.dfFinal })
    return lista
      .sort((a, b) => (a.periodo.ano * 100 + a.periodo.mes) - (b.periodo.ano * 100 + b.periodo.mes))
      .filter((p, i, arr) => i === 0 || !mesmoPeriodo(p.periodo, arr[i - 1].periodo))
  }, [params, resultado, partida, qPartida.data])

  const trechos: TrechoChave[] = useMemo(() => {
    if (!params) return []
    return pontos.slice(1).map((p, i) => ({
      empresaId: params.empresa.id,
      inicio: { ano: pontos[i].periodo.ano, mes: pontos[i].periodo.mes },
      fim: { ano: p.periodo.ano, mes: p.periodo.mes },
    }))
  }, [params, pontos])

  const qMovs = useQueries({
    queries: trechos.map(t => ({ queryKey: chaveMovsDMPL(t), enabled: ligado, queryFn: () => fetchMovsDMPL(t) })),
  })

  const carregando = ligado && (
    (!!partida && qPartida.isLoading) || qColunas.isLoading || qMapa.isLoading || qMovs.some(q => q.isLoading))
  const erro = [qPartida, qColunas, qMapa, ...qMovs].find(q => q.error)?.error ?? null

  const movsData = qMovs.map(q => q.data)
  // muda quando alguma das queries de movimentações recebe dado novo
  const movsVersao = qMovs.map(q => q.dataUpdatedAt).join(',')
  const dmpl: DMPLResult | null = useMemo(() => {
    if (!ligado || carregando || erro || !qColunas.data || !qMapa.data) return null
    if (pontos.some(p => !p.df) || movsData.some(m => !m)) return null
    return calcularDMPL(
      pontos.map(p => ({ periodo: { ano: p.periodo.ano, mes: p.periodo.mes }, df: p.df! })),
      qColunas.data, qMapa.data, movsData.map(m => m!),
    )
    // movsData muda de identidade a cada render; movsVersao diz quando o conteúdo mudou
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ligado, carregando, erro, qColunas.data, qMapa.data, pontos, movsVersao, trechos.length])

  const periodos = useMemo(() => pontos.map(p => p.periodo), [pontos])
  return { dmpl, carregando, erro, trechos, periodos, catalogo: qColunas.data ?? [] }
}
