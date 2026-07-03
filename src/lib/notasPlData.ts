import { supabase } from './supabase'
import { isPLSg, type SubgrupoVal } from './dfUtils'
import type { BalanceteItem } from './dfData'

// ── Tipos ────────────────────────────────────────────────────────────────────

export type TipoSubnotaPl = 'capital_social' | 'texto'

export interface NotaPlSubnota {
  id: number
  tipo: TipoSubnotaPl
  titulo: string | null
  texto_antes: string | null
  texto_depois: string | null
  ordem: number | null
}

export interface NotaPlLinha {
  id: number
  conta: string
  quotas: number
  percentual: number
  ordem: number | null
}

export interface NotaPlConfig {
  id_class_ref_capital: number | null
}

/** Conta do subgrupo PL, candidata a compor o quadro Capital Social. */
export interface ContaPlOpt {
  conta: string
  desc_conta: string
  idClassBpDre: number | null
  descBpDre: string
}

/** Linha do quadro de referência (class_bp_dre do PL) para a conferência. */
export interface LinhaRefPl {
  idClassBpDre: number
  descBpDre: string
  total: number
}

const SUBNOTA_SELECT = 'id, tipo, titulo, texto_antes, texto_depois, ordem'

// ── Sub-notas ─────────────────────────────────────────────────────────────────

export async function fetchSubnotasPl(idNota: number): Promise<NotaPlSubnota[]> {
  const { data, error } = await supabase
    .from('nota_pl_subnota')
    .select(SUBNOTA_SELECT)
    .eq('id_nota_explicativa_bp_dre', idNota)
    .order('ordem', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  return (data ?? []) as unknown as NotaPlSubnota[]
}

/**
 * Garante exatamente 1 sub-nota `capital_social` (o único quadro). Cria se faltar e
 * remove duplicatas (mantém a de menor id). Idempotente e seguro contra a corrida do
 * StrictMode — mesmo padrão de `ensureSubnotasCalculadas` da nota de investimento.
 */
export async function ensureSubnotaCapitalSocial(idNota: number): Promise<void> {
  const existentes = await fetchSubnotasPl(idNota)
  const doTipo = existentes.filter(s => s.tipo === 'capital_social').sort((a, b) => a.id - b.id)
  if (doTipo.length === 0) {
    const { error } = await supabase
      .from('nota_pl_subnota')
      .insert({ id_nota_explicativa_bp_dre: idNota, tipo: 'capital_social', titulo: 'Capital social', ordem: 1 })
    if (error) throw error
  } else if (doTipo.length > 1) {
    const { error } = await supabase.from('nota_pl_subnota').delete().in('id', doTipo.slice(1).map(s => s.id))
    if (error) throw error
  }
}

export async function addSubnotaTextoPl(idNota: number, titulo: string, ordem: number | null = null): Promise<NotaPlSubnota> {
  const { data, error } = await supabase
    .from('nota_pl_subnota')
    .insert({ id_nota_explicativa_bp_dre: idNota, tipo: 'texto', titulo, ordem })
    .select(SUBNOTA_SELECT)
    .single()
  if (error) throw error
  return data as unknown as NotaPlSubnota
}

export async function saveSubnotaCamposPl(
  idSubnota: number,
  campos: { titulo?: string | null; texto_antes?: string | null; texto_depois?: string | null; ordem?: number | null },
): Promise<void> {
  const { error } = await supabase
    .from('nota_pl_subnota')
    .update({ ...campos, updated_at: new Date().toISOString() })
    .eq('id', idSubnota)
  if (error) throw error
}

export async function removeSubnotaPl(idSubnota: number): Promise<void> {
  const { error } = await supabase.from('nota_pl_subnota').delete().eq('id', idSubnota)
  if (error) throw error
}

// ── Linhas do quadro Capital Social (contas PL selecionadas) ──────────────────

export async function fetchLinhasPl(idNota: number): Promise<NotaPlLinha[]> {
  const { data, error } = await supabase
    .from('nota_pl_linha')
    .select('id, conta, quotas, percentual, ordem')
    .eq('id_nota_explicativa_bp_dre', idNota)
    .order('ordem', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  return (data ?? []).map(r => ({ ...r, quotas: Number(r.quotas), percentual: Number(r.percentual) })) as NotaPlLinha[]
}

export async function addLinhaPl(idNota: number, conta: string, ordem: number | null = null): Promise<NotaPlLinha> {
  const { data, error } = await supabase
    .from('nota_pl_linha')
    .insert({ id_nota_explicativa_bp_dre: idNota, conta, ordem })
    .select('id, conta, quotas, percentual, ordem')
    .single()
  if (error) throw error
  const r = data as { id: number; conta: string; quotas: number; percentual: number; ordem: number | null }
  return { ...r, quotas: Number(r.quotas), percentual: Number(r.percentual) }
}

export async function removeLinhaPl(idLinha: number): Promise<void> {
  const { error } = await supabase.from('nota_pl_linha').delete().eq('id', idLinha)
  if (error) throw error
}

export async function saveLinhaPl(
  idLinha: number,
  campos: { quotas?: number; percentual?: number; ordem?: number | null },
): Promise<void> {
  const { error } = await supabase
    .from('nota_pl_linha')
    .update({ ...campos, updated_at: new Date().toISOString() })
    .eq('id', idLinha)
  if (error) throw error
}

// ── Config (linha de referência para a conferência) ───────────────────────────

export async function fetchConfigPl(idNota: number): Promise<NotaPlConfig | null> {
  const { data, error } = await supabase
    .from('nota_pl_config')
    .select('id_class_ref_capital')
    .eq('id_nota_explicativa_bp_dre', idNota)
    .maybeSingle()
  if (error) throw error
  return data ? { id_class_ref_capital: (data as { id_class_ref_capital: number | null }).id_class_ref_capital } : null
}

export async function saveConfigPl(idNota: number, idClassRefCapital: number | null): Promise<void> {
  const { error } = await supabase
    .from('nota_pl_config')
    .upsert(
      { id_nota_explicativa_bp_dre: idNota, id_class_ref_capital: idClassRefCapital, updated_at: new Date().toISOString() },
      { onConflict: 'id_nota_explicativa_bp_dre' },
    )
  if (error) throw error
}

// ── Contas do subgrupo PL (candidatas ao quadro) ──────────────────────────────

interface ContaPlRaw {
  conta: string
  desc_conta: string
  id_class_bp_dre: number | null
  class_subgrupo: SubgrupoVal | null
  class_bp_dre: { id: number; desc_bp_dre: string } | null
}

/** Contas do plano cuja classificação de subgrupo é PL (candidatas ao Capital Social). */
export async function fetchContasPL(planoContasId: number): Promise<ContaPlOpt[]> {
  const PAGE = 1000
  const all: ContaPlRaw[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('plano_contas_itens')
      .select('conta, desc_conta, id_class_bp_dre, class_subgrupo(id, sigla_subgrupo, desc_subgrupo), class_bp_dre(id, desc_bp_dre)')
      .eq('id_plano_contas', planoContasId)
      .not('id_class_subgrupo', 'is', null)
      .range(from, from + PAGE - 1)
    if (error) throw error
    const rows = data as unknown as ContaPlRaw[]
    all.push(...rows)
    if (rows.length < PAGE) break
  }
  return all
    .filter(r => r.class_subgrupo && isPLSg(r.class_subgrupo))
    .map(r => ({
      conta: r.conta,
      desc_conta: r.desc_conta,
      idClassBpDre: r.id_class_bp_dre,
      descBpDre: r.class_bp_dre?.desc_bp_dre ?? '',
    }))
}

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** Linhas de referência (class_bp_dre do PL) com seus totais no balancete final. */
export function linhasRefPl(contasPL: ContaPlOpt[], bItemsFinal: BalanceteItem[]): LinhaRefPl[] {
  const bMap = new Map(bItemsFinal.map(b => [b.conta, b.saldo_atual]))
  const map = new Map<number, LinhaRefPl>()
  for (const c of contasPL) {
    if (c.idClassBpDre == null) continue
    const ex = map.get(c.idClassBpDre)
    const v = bMap.get(c.conta) ?? 0
    if (ex) ex.total += v
    else map.set(c.idClassBpDre, { idClassBpDre: c.idClassBpDre, descBpDre: c.descBpDre, total: v })
  }
  return Array.from(map.values()).sort((a, b) => a.descBpDre.localeCompare(b.descBpDre))
}

/** Escolhe a linha de referência: a configurada, senão casa por nome "Capital social". */
export function resolverRefCapital(refs: LinhaRefPl[], idConfig: number | null): LinhaRefPl | null {
  if (idConfig != null) {
    const r = refs.find(x => x.idClassBpDre === idConfig)
    if (r) return r
  }
  const alvo = normalizar('Capital social')
  return refs.find(r => normalizar(r.descBpDre) === alvo)
    ?? refs.find(r => normalizar(r.descBpDre).includes('capital'))
    ?? null
}

// ── Orquestração: dados calculados do quadro Capital Social ────────────────────

export interface CapitalSocialRow {
  idLinha: number
  conta: string
  desc: string
  quotas: number
  percentual: number
  valor: number
}

export interface Conferencia {
  soma: number        // Σ das contas selecionadas
  referencia: number  // total da linha de Capital Social (class_bp_dre de referência)
  refDesc: string
  diff: number        // soma − referencia
}

export interface DadosNotaPl {
  rows: CapitalSocialRow[]
  totalQuotas: number
  totalPercentual: number
  totalValor: number
  conferencia: Conferencia
}

export async function computeDadosNotaPl(
  idNota: number,
  planoContasId: number,
  bItemsFinal: BalanceteItem[],
): Promise<DadosNotaPl> {
  const [linhas, config, contasPL] = await Promise.all([
    fetchLinhasPl(idNota),
    fetchConfigPl(idNota),
    fetchContasPL(planoContasId),
  ])

  const bMap = new Map(bItemsFinal.map(b => [b.conta, b.saldo_atual]))
  const descMap = new Map(contasPL.map(c => [c.conta, c.desc_conta]))

  const rows: CapitalSocialRow[] = linhas.map(l => ({
    idLinha: l.id,
    conta: l.conta,
    desc: descMap.get(l.conta) ?? l.conta,
    quotas: l.quotas,
    percentual: l.percentual,
    valor: bMap.get(l.conta) ?? 0,
  }))

  const totalQuotas = rows.reduce((a, r) => a + r.quotas, 0)
  const totalPercentual = rows.reduce((a, r) => a + r.percentual, 0)
  const totalValor = rows.reduce((a, r) => a + r.valor, 0)

  const refs = linhasRefPl(contasPL, bItemsFinal)
  const ref = resolverRefCapital(refs, config?.id_class_ref_capital ?? null)
  const referencia = ref?.total ?? 0
  const conferencia: Conferencia = {
    soma: totalValor,
    referencia,
    refDesc: ref?.descBpDre ?? '',
    diff: totalValor - referencia,
  }

  return { rows, totalQuotas, totalPercentual, totalValor, conferencia }
}

// ── Modelo de exportação (Word/PDF) — reproduz a prévia ───────────────────────

export interface SubnotaPlExport {
  numero: string   // ex.: "21.1" ("" se a nota não tem número)
  titulo: string
  tipo: TipoSubnotaPl
  textoAntes: string
  textoDepois: string
  capital: DadosNotaPl | null // preenchido para 'capital_social'
}

export interface NotaPlExport {
  subnotas: SubnotaPlExport[]
}

/**
 * Monta o modelo de exportação da nota de PL: Capital Social primeiro, depois as
 * sub-notas de texto, numeradas como `${numeroNota}.${i+1}` (ex.: 21.1, 21.2).
 */
export async function buildNotaPlExport(
  idNota: number,
  numeroNota: number | null,
  planoContasId: number,
  bItemsFinal: BalanceteItem[],
): Promise<NotaPlExport> {
  const [subnotasAll, dados] = await Promise.all([
    fetchSubnotasPl(idNota),
    computeDadosNotaPl(idNota, planoContasId, bItemsFinal),
  ])

  const subCap = subnotasAll.find(s => s.tipo === 'capital_social')
  const textos = subnotasAll.filter(s => s.tipo === 'texto')
  const ordenadas = [subCap, ...textos].filter((s): s is NotaPlSubnota => !!s)

  const prefixo = numeroNota != null ? String(numeroNota) : ''
  const subnotas: SubnotaPlExport[] = ordenadas.map((sn, i) => ({
    numero: prefixo ? `${prefixo}.${i + 1}` : '',
    titulo: sn.titulo || (sn.tipo === 'capital_social' ? 'Capital social' : 'Sub-nota'),
    tipo: sn.tipo,
    textoAntes: sn.texto_antes ?? '',
    textoDepois: sn.texto_depois ?? '',
    capital: sn.tipo === 'capital_social' ? dados : null,
  }))
  return { subnotas }
}
