import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useGrupoId } from '../../contexts/GrupoContext'

export const MES_ABREV = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

export interface Empresa { id: number; abreviacao: string; razao_social: string }
export interface BpDreOption { id: number; desc_bp_dre: string }

export interface RawVigencia { id: number; empresa_id: number; plano_contas_id: number; ano_vigencia: number }
export interface RawBalancete { id: number; vigencia_id: number; mes: number; ano: number; dt_importacao: string | null; user_importacao: string | null }
/** Linha de `fn_dashboard_resumo`: total por mês × BP/DRE × subgrupo (agregado no banco, §1-I). */
export interface ResumoRow { mes: number; id_class_bp_dre: number; id_class_subgrupo: number | null; sigla_subgrupo: string | null; saldo: number }
/** Linha de `fn_dashboard_detalhe`: conta de um BP/DRE num mês, somada entre as empresas. */
export interface DetalheRow { conta: string; reduzido: number; descricao: string; saldo_anterior: number; val_debito: number; val_credito: number; saldo_atual: number }

export interface MonthData {
  mes: number; mesAbrev: string
  AC: number; ANC: number; PC: number; PNC: number; PL: number; RESULTADO: number
}

export interface ImportStatus {
  mes: number; mesAbrev: string; imported: boolean
  dt_importacao: string | null; user_importacao: string | null
}

export interface BpDreLink {
  id_class_bp_dre: number
  id_class_subgrupo: number
  class_subgrupo: { sigla_subgrupo: string; desc_subgrupo: string | null } | null
}

export function useEmpresasAcessiveis() {
  const idGrupo = useGrupoId()
  return useQuery({
    queryKey: ['dash_empresas', idGrupo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('empresa').select('id, abreviacao, razao_social')
        .eq('id_grupo_empresarial', idGrupo).order('abreviacao')
      if (error) throw error
      return data as Empresa[]
    }
  })
}

export function useBpDreList() {
  return useQuery({
    queryKey: ['class_bp_dre_list'],
    queryFn: async () => {
      const { data, error } = await supabase.from('class_bp_dre').select('id, desc_bp_dre').order('desc_bp_dre')
      if (error) throw error
      return data as BpDreOption[]
    }
  })
}

export function useAvailableYears(empresaIds: number[]) {
  return useQuery({
    queryKey: ['dash_anos', empresaIds],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('plano_contas_vigencia').select('ano_vigencia').in('empresa_id', empresaIds)
      if (error) throw error
      const anos = [...new Set((data as { ano_vigencia: number }[]).map(r => r.ano_vigencia))].sort((a, b) => b - a)
      return anos
    },
    enabled: empresaIds.length > 0
  })
}

/** Vínculos BP/DRE × subgrupo (tabela global, estática). Usado pelo Dashboard e pelos Indicadores. */
export function useBpDreLinks() {
  return useQuery({
    queryKey: ['dash_bp_dre_links'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('class_bp_dre_subgrupo')
        .select('id_class_bp_dre, id_class_subgrupo, class_subgrupo(sigla_subgrupo, desc_subgrupo)')
      if (error) throw error
      return data as unknown as BpDreLink[]
    }
  })
}

/**
 * Itens de BP/DRE de resultado (DRE) e de PL, pelos vínculos com subgrupo (mesma regra do
 * ValidacaoModal). Os demais itens são de balanço e usam o subgrupo da conta (AC/ANC/PC/PNC).
 */
export function montarConjuntosBpDre(links: BpDreLink[]): { dreSet: Set<number>; plSet: Set<number> } {
  const dreSet = new Set<number>()
  const plSet  = new Set<number>()
  for (const link of links) {
    if (!link.class_subgrupo) continue
    const sigla = link.class_subgrupo.sigla_subgrupo.toUpperCase()
    const desc  = (link.class_subgrupo.desc_subgrupo ?? '').toLowerCase()
    if (sigla === 'RESULTADO' || desc === 'resultado') {
      dreSet.add(link.id_class_bp_dre)
    } else if (sigla === 'PL' || desc.includes('patrimônio') || desc.includes('patrimonio')) {
      plSet.add(link.id_class_bp_dre)
    }
  }
  return { dreSet, plSet }
}

// Mirrors the logic in ValidacaoModal:
// DRE accounts are identified via class_bp_dre_subgrupo N:N (bp_dre linked to RESULTADO subgrupo),
// NOT via plano_contas_itens.id_class_subgrupo (which is null for most DRE accounts).
export function useDashboardData(ano: number, empresaIds: number[]) {
  const enabled = empresaIds.length > 0 && ano > 0

  // class_bp_dre_subgrupo: classifies each bp_dre as RESULTADO, PL, or a balance-sheet subgrupo
  const { data: bpDreLinks = [], isLoading: lLinks } = useBpDreLinks()

  const { data: vigencias = [], isLoading: l1 } = useQuery({
    queryKey: ['dash_vig', ano, empresaIds],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('plano_contas_vigencia').select('id, empresa_id, plano_contas_id, ano_vigencia')
        .in('empresa_id', empresaIds).eq('ano_vigencia', ano)
      if (error) throw error
      return data as RawVigencia[]
    },
    enabled
  })

  const vigenciaIds = vigencias.map(v => v.id)

  const { data: balancetes = [], isLoading: l2 } = useQuery({
    queryKey: ['dash_bal', vigenciaIds],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('balancete').select('id, vigencia_id, mes, ano, dt_importacao, user_importacao')
        .in('vigencia_id', vigenciaIds).order('mes')
      if (error) throw error
      return data as RawBalancete[]
    },
    enabled: vigenciaIds.length > 0
  })

  // Totais já somados no banco (fn_dashboard_resumo, DATABASE.md §1-I): algumas centenas de
  // linhas em vez de todas as linhas de balancete_itens do ano. A RLS de quem chama vale.
  const { data: resumo = [], isLoading: l3 } = useQuery({
    queryKey: ['dash_resumo', ano, empresaIds],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('fn_dashboard_resumo', { p_ano: ano, p_empresas: empresaIds })
      if (error) throw error
      return (data ?? []) as ResumoRow[]
    },
    enabled
  })

  const computed = useMemo(() => {
    const { dreSet, plSet } = montarConjuntosBpDre(bpDreLinks)

    // ── Aggregate by month ─────────────────────────────────────────────────────
    // Classification priority (mirrors ValidacaoModal):
    //   1. bpDreId ∈ dreSet → RESULTADO (DRE accounts)
    //   2. bpDreId ∈ plSet  → PL
    //   3. otherwise        → use the subgrupo sigla to classify as AC/ANC/PC/PNC
    type MesAgg = { AC: number; ANC: number; PC: number; PNC: number; PL: number; RESULTADO: number }
    const mesAggMap    = new Map<number, MesAgg>()
    const bpDreByMonth = new Map<number, Map<number, number>>()

    for (const r of resumo) {
      const mes = r.mes
      const saldo = Number(r.saldo) || 0
      if (!mesAggMap.has(mes)) mesAggMap.set(mes, { AC: 0, ANC: 0, PC: 0, PNC: 0, PL: 0, RESULTADO: 0 })
      const agg = mesAggMap.get(mes)!

      if (dreSet.has(r.id_class_bp_dre)) {
        agg.RESULTADO += saldo
      } else if (plSet.has(r.id_class_bp_dre)) {
        agg.PL += saldo
      } else if (r.id_class_subgrupo !== null) {
        switch ((r.sigla_subgrupo ?? '').toUpperCase()) {
          case 'AC':  agg.AC  += saldo; break
          case 'ANC': agg.ANC += saldo; break
          case 'PC':  agg.PC  += saldo; break
          case 'PNC': agg.PNC += saldo; break
        }
      }

      // bpDre drill-down aggregation
      if (!bpDreByMonth.has(mes)) bpDreByMonth.set(mes, new Map())
      const m = bpDreByMonth.get(mes)!
      m.set(r.id_class_bp_dre, (m.get(r.id_class_bp_dre) ?? 0) + saldo)
    }

    const importedMeses = [...new Set(balancetes.map(b => b.mes))].sort((a, b) => a - b)
    const monthData: MonthData[] = importedMeses.map(mes => ({
      mes, mesAbrev: MES_ABREV[mes - 1],
      ...(mesAggMap.get(mes) ?? { AC: 0, ANC: 0, PC: 0, PNC: 0, PL: 0, RESULTADO: 0 })
    }))

    const balanceteByMes = new Map<number, RawBalancete>()
    for (const b of balancetes) { if (!balanceteByMes.has(b.mes)) balanceteByMes.set(b.mes, b) }

    const importStatus: ImportStatus[] = Array.from({ length: 12 }, (_, i) => {
      const mes = i + 1
      const bal = balanceteByMes.get(mes)
      return { mes, mesAbrev: MES_ABREV[i], imported: !!bal, dt_importacao: bal?.dt_importacao ?? null, user_importacao: bal?.user_importacao ?? null }
    })

    const latestMes = importedMeses[importedMeses.length - 1] ?? null
    const latestAgg = (latestMes ? mesAggMap.get(latestMes) : null) ?? { AC: 0, ANC: 0, PC: 0, PNC: 0, PL: 0, RESULTADO: 0 }

    return {
      monthData, importStatus, latestMes,
      totalAtivo:   latestAgg.AC + latestAgg.ANC,
      totalPassivo: latestAgg.PC + latestAgg.PNC,
      pl:           latestAgg.PL,
      resultado:    latestAgg.RESULTADO,
      bpDreByMonth
    }
  }, [balancetes, resumo, bpDreLinks])

  const isLoading = enabled
    ? (lLinks || l1 || l3 || (vigenciaIds.length > 0 && l2))
    : false

  return { ...computed, balancetes, vigencias, isLoading, hasData: computed.monthData.length > 0 }
}

/** Contas de um BP/DRE no mês escolhido (drill-down), buscadas só quando o drill-down abre. */
export function useDashboardDetalhe(ano: number, empresaIds: number[], mes: number | null, bpDreId: number) {
  return useQuery({
    queryKey: ['dash_detalhe', ano, empresaIds, mes, bpDreId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('fn_dashboard_detalhe', {
        p_ano: ano, p_empresas: empresaIds, p_mes: mes!, p_id_class_bp_dre: bpDreId,
      })
      if (error) throw error
      return (data ?? []) as DetalheRow[]
    },
    enabled: mes != null && empresaIds.length > 0 && ano > 0,
  })
}
