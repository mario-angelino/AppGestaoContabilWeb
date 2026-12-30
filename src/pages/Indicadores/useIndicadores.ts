import { useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { montarConjuntosBpDre, useBpDreLinks, type ResumoRow } from '../Dashboard/useDashboard'
import { agregarContas, agregarResumo, type ContaRow, type TotaisPorAno } from './base'

interface BpDrePapel { id: number; id_class_indicador: number | null }
interface ClassIndicador { id: number; sigla_indicador: string; nivel: number }

/** Papel (sigla_indicador) de cada item de BP/DRE e o conjunto de papéis já usados. */
function usePapeis() {
  const bp = useQuery({
    queryKey: ['class_bp_dre_papel'],
    queryFn: async () => {
      const { data, error } = await supabase.from('class_bp_dre').select('id, id_class_indicador')
      if (error) throw error
      return data as BpDrePapel[]
    },
  })
  const cat = useQuery({
    queryKey: ['class_indicador', 'siglas'],
    queryFn: async () => {
      const { data, error } = await supabase.from('class_indicador').select('id, sigla_indicador, nivel')
      if (error) throw error
      return data as ClassIndicador[]
    },
  })
  const resultado = useMemo(() => {
    const sigla = new Map((cat.data ?? []).map(c => [c.id, c.sigla_indicador]))
    const papelDoBpDre = new Map<number, string>()
    for (const b of bp.data ?? []) {
      const s = b.id_class_indicador != null ? sigla.get(b.id_class_indicador) : undefined
      if (s) papelDoBpDre.set(b.id, s)
    }
    return { papelDoBpDre, papeisMapeados: new Set(papelDoBpDre.values()) }
  }, [bp.data, cat.data])
  return { ...resultado, isLoading: bp.isLoading || cat.isLoading, error: bp.error ?? cat.error }
}

/** Meses do ano com balancete: `completo` quando todas as empresas com vigência no ano têm o mês. */
function useMesesImportados(ano: number, empresaIds: number[]) {
  return useQuery({
    queryKey: ['ind_meses', ano, empresaIds],
    queryFn: async () => {
      const { data: vig, error: e1 } = await supabase
        .from('plano_contas_vigencia').select('id').in('empresa_id', empresaIds).eq('ano_vigencia', ano)
      if (e1) throw e1
      const ids = (vig ?? []).map(v => v.id)
      if (ids.length === 0) return [] as { mes: number; completo: boolean }[]
      const { data: bal, error: e2 } = await supabase.from('balancete').select('vigencia_id, mes').in('vigencia_id', ids)
      if (e2) throw e2
      const porMes = new Map<number, Set<number>>()
      for (const b of bal ?? []) {
        if (!porMes.has(b.mes)) porMes.set(b.mes, new Set())
        porMes.get(b.mes)!.add(b.vigencia_id)
      }
      return [...porMes.entries()]
        .map(([mes, s]) => ({ mes, completo: s.size === ids.length }))
        .sort((a, b) => a.mes - b.mes)
    },
    enabled: ano > 0 && empresaIds.length > 0,
  })
}

/**
 * Totais de todos os anos com dados até o ano escolhido (série histórica e projeção), mais o ano
 * anterior ao mais antigo (12 meses móveis), pela mesma RPC do Dashboard (fn_dashboard_resumo,
 * security invoker): o cache é compartilhado.
 */
export function useIndicadoresData(ano: number, anosDisponiveis: number[], empresaIds: number[]) {
  const enabled = ano > 0 && empresaIds.length > 0
  const anos = useMemo(() => {
    const s = new Set(anosDisponiveis.filter(a => a <= ano))
    s.add(ano)
    s.add(Math.min(...s) - 1)
    return [...s].sort((a, b) => b - a)
  }, [ano, anosDisponiveis])

  const links = useBpDreLinks()
  const papeis = usePapeis()
  const meses = useMesesImportados(ano, empresaIds)
  const resumos = useQueries({
    queries: anos.map(a => ({
      queryKey: ['dash_resumo', a, empresaIds],
      queryFn: async () => {
        const { data, error } = await supabase.rpc('fn_dashboard_resumo', { p_ano: a, p_empresas: empresaIds })
        if (error) throw error
        return (data ?? []) as ResumoRow[]
      },
      enabled,
    })),
  })

  // contas marcadas com papel de nível 2 (§1-K): depreciação, despesas financeiras, deduções
  const contas = useQueries({
    queries: anos.map(a => ({
      queryKey: ['ind_contas', a, empresaIds],
      queryFn: async () => {
        const { data, error } = await supabase.rpc('fn_indicadores_conta', { p_ano: a, p_empresas: empresaIds })
        if (error) throw error
        return (data ?? []) as ContaRow[]
      },
      enabled,
    })),
  })

  const resumosData = resumos.map(r => r.data)
  const contasData = contas.map(r => r.data)
  const totais: TotaisPorAno = useMemo(() => {
    const { dreSet, plSet } = montarConjuntosBpDre(links.data ?? [])
    const m: TotaisPorAno = new Map()
    anos.forEach((a, i) => {
      const rows = resumosData[i]
      if (!rows) return
      const porMes = agregarResumo(rows, dreSet, plSet, papeis.papelDoBpDre)
      agregarContas(porMes, contasData[i] ?? [])
      m.set(a, porMes)
    })
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links.data, papeis.papelDoBpDre, anos, resumos.map(r => r.dataUpdatedAt).join(), contas.map(r => r.dataUpdatedAt).join()])

  // papel de nível 2 conta como "mapeado" quando alguma conta das empresas escolhidas o usa
  const papeisMapeados = useMemo(() => {
    const s = new Set(papeis.papeisMapeados)
    for (const rows of contasData) for (const r of rows ?? []) s.add(r.sigla_indicador)
    return s
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [papeis.papeisMapeados, contas.map(r => r.dataUpdatedAt).join()])

  const isLoading = enabled && (links.isLoading || papeis.isLoading || meses.isLoading || resumos.some(r => r.isLoading) || contas.some(r => r.isLoading))
  const error = links.error ?? papeis.error ?? meses.error ?? resumos.find(r => r.error)?.error ?? contas.find(r => r.error)?.error ?? null

  return {
    totais,
    meses: meses.data ?? [],
    papeisMapeados,
    isLoading,
    error: error as Error | null,
  }
}
