import { useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { fetchBalanceteItens, fetchLinks, type PeriodoDF } from '../../lib/dfData'
import {
  calcularDFC, fetchAjustesDFC, fetchContasDFC, fetchItensDFC, fetchPapeisDFC, fetchSiglasIndicador,
  type DFCResult,
} from '../../lib/dfc'
import type { DMPLResult, TrechoChave } from '../../lib/dmpl'
import {
  calcularMapaImob, fetchClassesImob, fetchContasImob, fetchImportacoesRazao, fetchLancamentosImob, type TrechoMapa,
} from '../../lib/imobilizado'

export const chaveAjustesDFC = (t: TrechoChave) =>
  ['dfc_ajustes', t.empresaId, t.inicio.ano, t.inicio.mes, t.fim.ano, t.fim.mes] as const

/**
 * DFC dos mesmos pontos e trechos da DMPL (que dá o resultado e as movimentações do PL).
 * `ativo` = só busca quando a DFC está sendo vista ou impressa.
 */
export function useDFC(periodos: PeriodoDF[], trechos: TrechoChave[], dmpl: DMPLResult | null, ativo: boolean) {
  const ligado = ativo && periodos.length > 0

  const qSaldos = useQueries({
    queries: periodos.map(p => ({
      queryKey: ['df_bal_itens', p.balanceteId], enabled: ligado, queryFn: () => fetchBalanceteItens(p.balanceteId),
    })),
  })
  const planos = [...new Set(periodos.map(p => p.planoContasId))]
  const qContas = useQueries({
    queries: planos.map(id => ({ queryKey: ['dfc_contas', id], enabled: ligado, queryFn: () => fetchContasDFC(id) })),
  })
  const qLinks = useQuery({ queryKey: ['dfc_links'], enabled: ligado, queryFn: fetchLinks })
  const qItens = useQuery({ queryKey: ['class_bp_dre', 'dfc_itens'], enabled: ligado, queryFn: fetchItensDFC })
  const qPapeis = useQuery({ queryKey: ['class_dfc'], enabled: ligado, queryFn: fetchPapeisDFC })
  const qSiglas = useQuery({ queryKey: ['class_indicador', 'siglas'], enabled: ligado, queryFn: fetchSiglasIndicador })
  const qAjustes = useQueries({
    queries: trechos.map(t => ({ queryKey: chaveAjustesDFC(t), enabled: ligado, queryFn: () => fetchAjustesDFC(t) })),
  })

  // mapa do imobilizado dos mesmos trechos (Fase 24): só pesa quando há razão importado
  const empresaId = trechos[0]?.empresaId ?? null
  const de = periodos[0], ate = periodos[periodos.length - 1]
  const qContasImob = useQueries({
    queries: planos.map(id => ({ queryKey: ['imob_contas', id], enabled: ligado, queryFn: () => fetchContasImob(id) })),
  })
  const temImob = qContasImob.some(q => (q.data?.length ?? 0) > 0)
  const qClassesImob = useQuery({ queryKey: ['class_imobilizado'], enabled: ligado && temImob, queryFn: fetchClassesImob })
  const qImport = useQuery({
    queryKey: ['razao_importacoes', empresaId], enabled: ligado && temImob && empresaId != null,
    queryFn: () => fetchImportacoesRazao(empresaId!),
  })
  const temRazao = (qImport.data?.length ?? 0) > 0
  const qLanc = useQuery({
    queryKey: ['imob_lancamentos', empresaId, de?.ano, de?.mes, ate?.ano, ate?.mes],
    enabled: ligado && temRazao && !!de && !!ate,
    queryFn: () => fetchLancamentosImob(empresaId!, { ano: de.ano, mes: de.mes }, { ano: ate.ano, mes: ate.mes }),
  })

  const todas = [...qSaldos, ...qContas, qLinks, qItens, qPapeis, qSiglas, ...qAjustes, ...qContasImob, qClassesImob, qImport, qLanc]
  const carregando = ligado && todas.some(q => q.isLoading)
  const erro = todas.find(q => q.error)?.error ?? null
  // muda quando alguma query recebe dado novo (as listas de queries mudam de identidade a cada render)
  const versao = todas.map(q => q.dataUpdatedAt).join(',')

  const dfc: DFCResult | null = useMemo(() => {
    if (!ligado || carregando || erro || !dmpl) return null
    if (!qLinks.data || !qItens.data || !qPapeis.data || !qSiglas.data) return null
    if (qSaldos.some(q => !q.data) || qContas.some(q => !q.data) || qAjustes.some(q => !q.data)) return null
    if (dmpl.trechos.length !== trechos.length) return null
    const contasPorPlano = new Map(planos.map((id, i) => [id, qContas[i].data!]))
    let mapas: (TrechoMapa | null)[] = []
    if (temRazao && qClassesImob.data && qImport.data && qLanc.data) {
      const imobPorPlano = new Map(planos.map((id, i) => [id, qContasImob[i].data ?? []]))
      const importados = new Set(qImport.data.map(i => `${i.ano}-${String(i.mes).padStart(2, '0')}`))
      mapas = calcularMapaImob(
        periodos.map((p, i) => ({ periodo: { ano: p.ano, mes: p.mes }, saldos: qSaldos[i].data!, contas: imobPorPlano.get(p.planoContasId)! })),
        qLanc.data, qClassesImob.data, importados,
      )
    }
    return calcularDFC(
      periodos.map((p, i) => ({
        periodo: { ano: p.ano, mes: p.mes }, saldos: qSaldos[i].data!, contas: contasPorPlano.get(p.planoContasId)!,
      })),
      qLinks.data, qItens.data, qPapeis.data, qSiglas.data, dmpl, qAjustes.map(q => q.data!), mapas,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ligado, carregando, erro, dmpl, periodos, trechos.length, versao])

  return { dfc, carregando, erro, ajustes: qAjustes.map(q => q.data ?? []) }
}
