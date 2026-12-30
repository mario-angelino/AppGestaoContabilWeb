import { supabase } from './supabase'
import { type PlanoItem, type BpDreSubgrupoLink, type CampoCalculado } from './dfUtils'

export type TipoDF = 'DRE' | 'BP' | 'DRA' | 'DMPL' | 'DFC'

export interface PeriodoDF {
  balanceteId: number
  mes: number
  ano: number
  vigenciaId: number
  planoContasId: number
  anoVigencia: number
}

export interface DFParams {
  empresa: { id: number; abreviacao: string; razao_social: string; nome_logo?: string | null }
  tipo: TipoDF
  periodo2: PeriodoDF
  periodo1: PeriodoDF | null
}

/** Balancete de uma empresa (para os seletores de período das DFs). */
export interface BalanceteEmpresa {
  id: number
  mes: number
  ano: number
  vigencia_id: number
  plano_contas_vigencia: { id: number; ano_vigencia: number; plano_contas_id: number; empresa_id: number }
}

export async function fetchBalancetesEmpresa(empresaId: number): Promise<BalanceteEmpresa[]> {
  const { data, error } = await supabase
    .from('balancete')
    .select('id, mes, ano, vigencia_id, plano_contas_vigencia!inner(id, ano_vigencia, plano_contas_id, empresa_id)')
    .eq('plano_contas_vigencia.empresa_id', empresaId)
    .order('ano')
    .order('mes')
  if (error) throw error
  return data as unknown as BalanceteEmpresa[]
}

export function balanceteParaPeriodo(b: BalanceteEmpresa): PeriodoDF {
  return {
    balanceteId: b.id,
    mes: b.mes,
    ano: b.ano,
    vigenciaId: b.plano_contas_vigencia.id,
    planoContasId: b.plano_contas_vigencia.plano_contas_id,
    anoVigencia: b.plano_contas_vigencia.ano_vigencia,
  }
}

export interface BalanceteItem {
  conta: string
  saldo_atual: number
}

export async function fetchBalanceteItens(balanceteId: number): Promise<BalanceteItem[]> {
  const PAGE = 1000
  const all: BalanceteItem[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('balancete_itens')
      .select('conta, saldo_atual')
      .eq('balancete_id', balanceteId)
      .range(from, from + PAGE - 1)
    if (error) throw error
    all.push(...(data as BalanceteItem[]))
    if (data.length < PAGE) break
  }
  return all
}

export async function fetchPlanoItens(planoContasId: number): Promise<PlanoItem[]> {
  const PAGE = 1000
  const all: PlanoItem[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('plano_contas_itens')
      .select('conta, reduzido, id_class_bp_dre, id_class_subgrupo, id_class_nota_explicativa, class_bp_dre(id, desc_bp_dre), class_subgrupo(id, sigla_subgrupo, desc_subgrupo), class_nota_explicativa(id, desc_ne)')
      .eq('id_plano_contas', planoContasId)
      .not('id_class_bp_dre', 'is', null)
      .range(from, from + PAGE - 1)
    if (error) throw error
    all.push(...(data as unknown as PlanoItem[]))
    if (data.length < PAGE) break
  }
  return all
}

export async function fetchLinks(): Promise<BpDreSubgrupoLink[]> {
  const { data, error } = await supabase
    .from('class_bp_dre_subgrupo')
    .select('id, indice, id_class_bp_dre, id_class_subgrupo, class_bp_dre(id, desc_bp_dre), class_subgrupo(id, sigla_subgrupo, desc_subgrupo)')
    .order('indice', { ascending: true, nullsFirst: false })
  if (error) throw error
  return data as unknown as BpDreSubgrupoLink[]
}

interface CampoCalculadoRaw {
  id: number
  nome: string
  tipo_df: string
  fl_indentado: boolean
  df_campo_calculado_operando: { id_class_bp_dre: number | null; id_campo_calculado_ref: number | null; sinal: number }[]
}

/** Campos calculados das DFs: globais, como o class_bp_dre (§1-L). */
export async function fetchCamposCalculados(): Promise<CampoCalculado[]> {
  const { data, error } = await supabase
    .from('df_campo_calculado')
    .select('id, nome, tipo_df, fl_indentado, df_campo_calculado_operando!id_campo_calculado(id_class_bp_dre, id_campo_calculado_ref, sinal)')
    .order('id')
  if (error) throw error
  const raw = data as unknown as CampoCalculadoRaw[]
  return raw.map(c => ({
    id: c.id,
    nome: c.nome,
    tipoDf: c.tipo_df as 'DRE' | 'BP',
    flIndentado: c.fl_indentado,
    operandos: (c.df_campo_calculado_operando ?? []).map(op => ({
      idClassBpDre: op.id_class_bp_dre,
      idCampoCalculadoRef: op.id_campo_calculado_ref,
      sinal: op.sinal as 1 | -1,
    })),
  }))
}
