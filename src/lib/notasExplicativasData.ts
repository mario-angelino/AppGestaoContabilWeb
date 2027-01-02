import { supabase } from './supabase'
import { copiarDetalhes } from './notaDetalhe'
import type { NotaWrapper, NotaCampo, NotaCampoOperando, LinhaLivre } from './dfUtils'

export const TIPOS_ESPECIAIS = {
  investimento:         'Investimentos',
  imobilizado:          'Imobilizado',
  patrimonio_liquido:   'Patrimônio Líquido',
  resultado_financeiro: 'Resultado Financeiro',
  ebitda:               'EBITDA',
} as const

export type TipoNotaEspecial = keyof typeof TIPOS_ESPECIAIS
export type TipoNota = 'quadro' | 'texto' | TipoNotaEspecial

export interface NotaExplicativaBpDre {
  id: number
  id_class_bp_dre: number | null
  id_empresa: number
  ano: number
  mes: number
  tipo: TipoNota
  titulo: string | null
  numero_nota: number | null
  texto_antes: string | null
  texto_depois: string | null
  fl_agrupar: boolean
  fl_agrupar_ap: boolean
  fl_mostrar_sinais: boolean
  class_bp_dre: { id: number; desc_bp_dre: string } | null
}

export interface NotaExplicativaBpDreItem {
  id: number
  id_nota_explicativa_bp_dre: number
  id_class_nota_explicativa: number
  ordem: number | null
  class_nota_explicativa: { id: number; desc_ne: string } | null
}

/** Linha do quadro comum na ordem escolhida: class_ne direta ou wrapper. */
export interface LinhaOrdemQuadro {
  tipo: 'ne' | 'w'
  id: number // id_class_nota_explicativa (ne) ou id_nota_wrapper (w)
}

export interface ClassNotaExplicativaOpt {
  id: number
  desc_ne: string
}

export interface ClassBpDreOpt {
  id: number
  desc_bp_dre: string
}

export interface PeriodoOpt {
  ano: number
  mes: number
}

export interface EmpresaOpt {
  id: number
  abreviacao: string
  razao_social: string
}

const NOTA_SELECT = 'id, id_class_bp_dre, id_empresa, ano, mes, tipo, titulo, numero_nota, texto_antes, texto_depois, fl_agrupar, fl_agrupar_ap, fl_mostrar_sinais, class_bp_dre(id, desc_bp_dre)'

/** Capas existentes para uma empresa + período (ano/mês de referência). */
export async function fetchNotasExplicativasBpDre(idEmpresa: number, ano: number, mes: number): Promise<NotaExplicativaBpDre[]> {
  const { data, error } = await supabase
    .from('nota_explicativa_bp_dre')
    .select(NOTA_SELECT)
    .eq('id_empresa', idEmpresa)
    .eq('ano', ano)
    .eq('mes', mes)
    .order('numero_nota', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  return data as unknown as NotaExplicativaBpDre[]
}

/** Itens (class_nota_explicativa) vinculados a uma ou mais capas. */
export async function fetchNotaItens(idsNota: number[]): Promise<NotaExplicativaBpDreItem[]> {
  if (idsNota.length === 0) return []
  const { data, error } = await supabase
    .from('nota_explicativa_bp_dre_itens')
    .select('id, id_nota_explicativa_bp_dre, id_class_nota_explicativa, ordem, class_nota_explicativa(id, desc_ne)')
    .in('id_nota_explicativa_bp_dre', idsNota)
  if (error) throw error
  return data as unknown as NotaExplicativaBpDreItem[]
}

/** Salva número, título (notas de texto), texto_antes e texto_depois de uma capa. */
export async function saveNotaCampos(
  idNota: number,
  numeroNota: number | null,
  textoAntes: string,
  textoDepois: string,
  titulo?: string,
): Promise<void> {
  const { error } = await supabase
    .from('nota_explicativa_bp_dre')
    .update({
      numero_nota: numeroNota,
      texto_antes: textoAntes,
      texto_depois: textoDepois,
      ...(titulo !== undefined ? { titulo } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', idNota)
  if (error) throw error
}

/**
 * Persiste imediatamente o modo de agrupamento (auto-save dos checkboxes), garantindo
 * exclusão mútua: 'cnc' → fl_agrupar; 'ap' → fl_agrupar_ap; 'nenhum' → ambos false.
 */
export async function saveModoAgrupamento(idNota: number, modo: 'nenhum' | 'cnc' | 'ap'): Promise<void> {
  const { error } = await supabase
    .from('nota_explicativa_bp_dre')
    .update({ fl_agrupar: modo === 'cnc', fl_agrupar_ap: modo === 'ap', updated_at: new Date().toISOString() })
    .eq('id', idNota)
  if (error) throw error
}

/** Persiste imediatamente o toggle de exibição de sinais (+/−) nas linhas de operando. */
export async function saveMostrarSinais(idNota: number, mostrar: boolean): Promise<void> {
  const { error } = await supabase
    .from('nota_explicativa_bp_dre')
    .update({ fl_mostrar_sinais: mostrar, updated_at: new Date().toISOString() })
    .eq('id', idNota)
  if (error) throw error
}

/**
 * Cria (ou retorna) a capa de quadro para um class_bp_dre + empresa + período.
 *
 * Não usa `.upsert(..., { onConflict })` porque o índice único correspondente
 * (`nota_explicativa_bp_dre_quadro_periodo_key`) é parcial (`where tipo = 'quadro'`),
 * e o Postgres não casa um `ON CONFLICT (colunas)` simples com índices únicos parciais —
 * o upsert falharia com "no unique or exclusion constraint matching the ON CONFLICT".
 */
export async function upsertNotaExplicativaBpDre(idClassBpDre: number, idEmpresa: number, ano: number, mes: number): Promise<NotaExplicativaBpDre> {
  const { data: existente, error: e1 } = await supabase
    .from('nota_explicativa_bp_dre')
    .select(NOTA_SELECT)
    .eq('id_class_bp_dre', idClassBpDre)
    .eq('id_empresa', idEmpresa)
    .eq('ano', ano)
    .eq('mes', mes)
    .eq('tipo', 'quadro')
    .maybeSingle()
  if (e1) throw e1
  if (existente) return existente as unknown as NotaExplicativaBpDre

  const { data, error } = await supabase
    .from('nota_explicativa_bp_dre')
    .insert({ id_class_bp_dre: idClassBpDre, id_empresa: idEmpresa, ano, mes, tipo: 'quadro' })
    .select(NOTA_SELECT)
    .single()
  if (error) throw error
  return data as unknown as NotaExplicativaBpDre
}

/** Exclui uma capa (e seus itens vinculados, via cascade) por id. */
export async function excluirNotaExplicativaBpDre(idNota: number): Promise<void> {
  const { error } = await supabase
    .from('nota_explicativa_bp_dre')
    .delete()
    .eq('id', idNota)
  if (error) throw error
}

/** Cria uma capa de texto livre (sem class_bp_dre) para empresa + período. */
export async function criarNotaTexto(idEmpresa: number, ano: number, mes: number, titulo: string): Promise<NotaExplicativaBpDre> {
  const { data, error } = await supabase
    .from('nota_explicativa_bp_dre')
    .insert({ id_empresa: idEmpresa, ano, mes, tipo: 'texto', titulo })
    .select(NOTA_SELECT)
    .single()
  if (error) throw error
  return data as unknown as NotaExplicativaBpDre
}

/**
 * Cria uma capa de **quadro livre** (tipo='quadro' sem `class_bp_dre`) para empresa +
 * período. Ao contrário do quadro comum, não é amarrada a um item de BP/DRE: o usuário
 * escolhe quaisquer `class_ne` e monta o quadro com campos calculados (ex.: EBITDA).
 */
export async function criarNotaQuadroLivre(idEmpresa: number, ano: number, mes: number, titulo: string): Promise<NotaExplicativaBpDre> {
  const { data, error } = await supabase
    .from('nota_explicativa_bp_dre')
    .insert({ id_empresa: idEmpresa, ano, mes, tipo: 'quadro', titulo })
    .select(NOTA_SELECT)
    .single()
  if (error) throw error
  return data as unknown as NotaExplicativaBpDre
}

/** Substitui o conjunto de itens (class_nota_explicativa) vinculados a uma capa. */
export async function setNotaItens(idNota: number, idsClassNotaExplicativa: number[]): Promise<void> {
  const { error: delError } = await supabase
    .from('nota_explicativa_bp_dre_itens')
    .delete()
    .eq('id_nota_explicativa_bp_dre', idNota)
  if (delError) throw delError

  if (idsClassNotaExplicativa.length === 0) return

  const rows = idsClassNotaExplicativa.map(idClassNotaExplicativa => ({
    id_nota_explicativa_bp_dre: idNota,
    id_class_nota_explicativa: idClassNotaExplicativa,
  }))
  const { error: insError } = await supabase
    .from('nota_explicativa_bp_dre_itens')
    .insert(rows)
  if (insError) throw insError
}

// ── Itens class_bp_dre do quadro livre (nota_bpdre_item) ─────────────────────

/** IDs de class_bp_dre selecionados como linhas de uma nota de quadro livre. */
export async function fetchNotaBpDreItens(idNota: number): Promise<number[]> {
  const { data, error } = await supabase
    .from('nota_bpdre_item')
    .select('id_class_bp_dre')
    .eq('id_nota_explicativa_bp_dre', idNota)
    .order('ordem', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  return (data as { id_class_bp_dre: number }[]).map(r => r.id_class_bp_dre)
}

/** Itens class_bp_dre de várias notas de uma vez (montagem de impressão/lista). */
export async function fetchNotaBpDreItensByNotas(notaIds: number[]): Promise<Map<number, number[]>> {
  const map = new Map<number, number[]>()
  if (notaIds.length === 0) return map
  const { data, error } = await supabase
    .from('nota_bpdre_item')
    .select('id_nota_explicativa_bp_dre, id_class_bp_dre')
    .in('id_nota_explicativa_bp_dre', notaIds)
    .order('ordem', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  for (const r of data as { id_nota_explicativa_bp_dre: number; id_class_bp_dre: number }[]) {
    const arr = map.get(r.id_nota_explicativa_bp_dre) ?? []
    arr.push(r.id_class_bp_dre)
    map.set(r.id_nota_explicativa_bp_dre, arr)
  }
  return map
}

/** Substitui os itens class_bp_dre de uma nota de quadro livre (delete + insert). */
export async function setNotaBpDreItens(idNota: number, idsClassBpDre: number[]): Promise<void> {
  const { error: delErr } = await supabase.from('nota_bpdre_item').delete().eq('id_nota_explicativa_bp_dre', idNota)
  if (delErr) throw delErr
  if (idsClassBpDre.length === 0) return
  const rows = idsClassBpDre.map((id, i) => ({ id_nota_explicativa_bp_dre: idNota, id_class_bp_dre: id, ordem: i + 1 }))
  const { error: insErr } = await supabase.from('nota_bpdre_item').insert(rows)
  if (insErr) throw insErr
}

// ── Linhas ordenadas do quadro livre (class_bp_dre + class_ne num único espaço de ordem) ──

/** Lista unificada e ordenada (por `ordem` global) das linhas de um quadro livre. */
export async function fetchLinhasQuadroLivre(idNota: number): Promise<LinhaLivre[]> {
  const [ne, bp] = await Promise.all([
    supabase.from('nota_explicativa_bp_dre_itens').select('id_class_nota_explicativa, ordem').eq('id_nota_explicativa_bp_dre', idNota),
    supabase.from('nota_bpdre_item').select('id_class_bp_dre, ordem').eq('id_nota_explicativa_bp_dre', idNota),
  ])
  if (ne.error) throw ne.error
  if (bp.error) throw bp.error
  const linhas: { tipo: 'ne' | 'bpdre'; id: number; ordem: number }[] = [
    ...(ne.data as { id_class_nota_explicativa: number; ordem: number | null }[]).map(r => ({ tipo: 'ne' as const, id: r.id_class_nota_explicativa, ordem: r.ordem ?? 0 })),
    ...(bp.data as { id_class_bp_dre: number; ordem: number | null }[]).map(r => ({ tipo: 'bpdre' as const, id: r.id_class_bp_dre, ordem: r.ordem ?? 0 })),
  ]
  linhas.sort((a, b) => a.ordem - b.ordem)
  return linhas.map(l => ({ tipo: l.tipo, id: l.id }))
}

/** Linhas de quadro livre de várias notas de uma vez (montagem de impressão). */
export async function fetchLinhasQuadroLivreByNotas(notaIds: number[]): Promise<Map<number, LinhaLivre[]>> {
  const map = new Map<number, LinhaLivre[]>()
  if (notaIds.length === 0) return map
  const [ne, bp] = await Promise.all([
    supabase.from('nota_explicativa_bp_dre_itens').select('id_nota_explicativa_bp_dre, id_class_nota_explicativa, ordem').in('id_nota_explicativa_bp_dre', notaIds),
    supabase.from('nota_bpdre_item').select('id_nota_explicativa_bp_dre, id_class_bp_dre, ordem').in('id_nota_explicativa_bp_dre', notaIds),
  ])
  if (ne.error) throw ne.error
  if (bp.error) throw bp.error
  const acc = new Map<number, { tipo: 'ne' | 'bpdre'; id: number; ordem: number }[]>()
  for (const r of ne.data as { id_nota_explicativa_bp_dre: number; id_class_nota_explicativa: number; ordem: number | null }[]) {
    const arr = acc.get(r.id_nota_explicativa_bp_dre) ?? []; arr.push({ tipo: 'ne', id: r.id_class_nota_explicativa, ordem: r.ordem ?? 0 }); acc.set(r.id_nota_explicativa_bp_dre, arr)
  }
  for (const r of bp.data as { id_nota_explicativa_bp_dre: number; id_class_bp_dre: number; ordem: number | null }[]) {
    const arr = acc.get(r.id_nota_explicativa_bp_dre) ?? []; arr.push({ tipo: 'bpdre', id: r.id_class_bp_dre, ordem: r.ordem ?? 0 }); acc.set(r.id_nota_explicativa_bp_dre, arr)
  }
  for (const [idNota, arr] of acc) {
    arr.sort((a, b) => a.ordem - b.ordem)
    map.set(idNota, arr.map(l => ({ tipo: l.tipo, id: l.id })))
  }
  return map
}

/**
 * Persiste as linhas de um quadro livre com **ordem global** (índice na lista). Reescreve
 * as duas tabelas (`nota_explicativa_bp_dre_itens` para class_ne e `nota_bpdre_item` para
 * class_bp_dre) usando o mesmo espaço de `ordem`, para permitir intercalar os dois tipos.
 */
export async function setLinhasQuadroLivre(idNota: number, linhas: LinhaLivre[]): Promise<void> {
  const neRows = linhas.map((l, i) => ({ l, ordem: i })).filter(x => x.l.tipo === 'ne')
    .map(x => ({ id_nota_explicativa_bp_dre: idNota, id_class_nota_explicativa: x.l.id, ordem: x.ordem }))
  const bpRows = linhas.map((l, i) => ({ l, ordem: i })).filter(x => x.l.tipo === 'bpdre')
    .map(x => ({ id_nota_explicativa_bp_dre: idNota, id_class_bp_dre: x.l.id, ordem: x.ordem }))

  const { error: delNe } = await supabase.from('nota_explicativa_bp_dre_itens').delete().eq('id_nota_explicativa_bp_dre', idNota)
  if (delNe) throw delNe
  const { error: delBp } = await supabase.from('nota_bpdre_item').delete().eq('id_nota_explicativa_bp_dre', idNota)
  if (delBp) throw delBp
  if (neRows.length > 0) { const { error } = await supabase.from('nota_explicativa_bp_dre_itens').insert(neRows); if (error) throw error }
  if (bpRows.length > 0) { const { error } = await supabase.from('nota_bpdre_item').insert(bpRows); if (error) throw error }
}

/** Lista os class_nota_explicativa do grupo (para o checklist de vínculo). */
export async function fetchClassNotasExplicativas(idGrupo: number): Promise<ClassNotaExplicativaOpt[]> {
  const { data, error } = await supabase
    .from('class_nota_explicativa')
    .select('id, desc_ne')
    .eq('id_grupo_empresarial', idGrupo)
    .order('desc_ne')
  if (error) throw error
  return data as ClassNotaExplicativaOpt[]
}

/** Lista todos os class_bp_dre (para criação de novas capas de quadro). */
export async function fetchClassBpDres(): Promise<ClassBpDreOpt[]> {
  const { data, error } = await supabase
    .from('class_bp_dre')
    .select('id, desc_bp_dre')
    .order('desc_bp_dre')
  if (error) throw error
  return data as ClassBpDreOpt[]
}

/** Lista os períodos (ano/mês) com balancete importado para uma empresa — usado para "copiar para outro período". */
export async function fetchPeriodosDisponiveis(idEmpresa: number): Promise<PeriodoOpt[]> {
  const { data, error } = await supabase
    .from('balancete')
    .select('mes, ano, plano_contas_vigencia!inner(empresa_id)')
    .eq('plano_contas_vigencia.empresa_id', idEmpresa)
    .order('ano', { ascending: false })
    .order('mes', { ascending: false })
  if (error) throw error

  const seen = new Set<string>()
  const out: PeriodoOpt[] = []
  for (const r of data as unknown as { mes: number; ano: number }[]) {
    const key = `${r.ano}-${r.mes}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ ano: r.ano, mes: r.mes })
  }
  return out
}

export type ClonarNotaResultado = { ok: true; novaId: number } | { ok: false; reason: 'conflict' }

/** Lista as empresas ativas do grupo (para "copiar para outra empresa"). */
export async function fetchEmpresasAtivas(idGrupo: number): Promise<EmpresaOpt[]> {
  const { data, error } = await supabase
    .from('empresa')
    .select('id, abreviacao, razao_social')
    .eq('id_grupo_empresarial', idGrupo)
    .eq('fl_ativa', true)
    .order('abreviacao')
  if (error) throw error
  return data as EmpresaOpt[]
}

/**
 * Clona uma capa (com texto e itens vinculados) para outro período (ano/mês) e,
 * opcionalmente, outra empresa (`idEmpresaDestino`; padrão: mesma empresa da origem).
 * Para notas do tipo `quadro`, retorna `{ ok: false, reason: 'conflict' }` se já
 * existir uma capa do mesmo `class_bp_dre` no destino.
 */
/** Cria uma nota de tipo especial (investimento, imobilizado, etc.) para empresa + período. */
export async function criarNotaEspecial(tipo: TipoNotaEspecial, idEmpresa: number, ano: number, mes: number): Promise<NotaExplicativaBpDre> {
  const { data, error } = await supabase
    .from('nota_explicativa_bp_dre')
    .insert({ id_empresa: idEmpresa, ano, mes, tipo, titulo: TIPOS_ESPECIAIS[tipo] })
    .select(NOTA_SELECT)
    .single()
  if (error) throw error
  return data as unknown as NotaExplicativaBpDre
}

export async function clonarNotaParaPeriodo(idNota: number, anoDestino: number, mesDestino: number, idEmpresaDestino?: number): Promise<ClonarNotaResultado> {
  const { data: origem, error: e1 } = await supabase
    .from('nota_explicativa_bp_dre')
    .select('id_class_bp_dre, id_empresa, tipo, titulo, numero_nota, texto_antes, texto_depois')
    .eq('id', idNota)
    .single()
  if (e1) throw e1

  const idEmpresa = idEmpresaDestino ?? origem.id_empresa

  if (origem.tipo === 'quadro' && origem.id_class_bp_dre != null) {
    const { data: existente, error: e2 } = await supabase
      .from('nota_explicativa_bp_dre')
      .select('id')
      .eq('id_class_bp_dre', origem.id_class_bp_dre as number)
      .eq('id_empresa', idEmpresa)
      .eq('ano', anoDestino)
      .eq('mes', mesDestino)
      .maybeSingle()
    if (e2) throw e2
    if (existente) return { ok: false, reason: 'conflict' }
  } else if (origem.titulo) {
    // nota de texto/livre/especial: pula se o destino já tem uma do mesmo tipo e título
    const { data: mesmas, error: e2 } = await supabase
      .from('nota_explicativa_bp_dre')
      .select('id')
      .eq('id_empresa', idEmpresa)
      .eq('ano', anoDestino)
      .eq('mes', mesDestino)
      .eq('tipo', origem.tipo)
      .ilike('titulo', origem.titulo.trim().replace(/[\\%_]/g, '\\$&'))
      .limit(1)
    if (e2) throw e2
    if (mesmas?.length) return { ok: false, reason: 'conflict' }
  }

  const { data: nova, error: e3 } = await supabase
    .from('nota_explicativa_bp_dre')
    .insert({
      id_class_bp_dre: origem.id_class_bp_dre,
      id_empresa: idEmpresa,
      ano: anoDestino,
      mes: mesDestino,
      tipo: origem.tipo,
      titulo: origem.titulo,
      numero_nota: origem.numero_nota,
      texto_antes: origem.texto_antes,
      texto_depois: origem.texto_depois,
    })
    .select('id')
    .single()
  if (e3) throw e3

  const { data: itens, error: e4 } = await supabase
    .from('nota_explicativa_bp_dre_itens')
    .select('id_class_nota_explicativa, ordem')
    .eq('id_nota_explicativa_bp_dre', idNota)
  if (e4) throw e4

  if (itens.length > 0) {
    const rows = itens.map(i => ({
      id_nota_explicativa_bp_dre: nova.id,
      id_class_nota_explicativa: i.id_class_nota_explicativa,
      ordem: i.ordem,
    }))
    const { error: e5 } = await supabase.from('nota_explicativa_bp_dre_itens').insert(rows)
    if (e5) throw e5
  }

  // quadro livre: replica as linhas (class_bp_dre + class_ne) preservando a ordem global
  if (origem.tipo === 'quadro' && origem.id_class_bp_dre == null) {
    const linhasLivre = await fetchLinhasQuadroLivre(idNota)
    if (linhasLivre.length > 0) await setLinhasQuadroLivre(nova.id, linhasLivre)
  }

  const { data: wrappers, error: e6 } = await supabase
    .from('nota_explicativa_bp_dre_wrappers')
    .select('id_nota_wrapper, ordem')
    .eq('id_nota_explicativa_bp_dre', idNota)
  if (e6) throw e6

  if (wrappers.length > 0) {
    const wrapperRows = wrappers.map((w: { id_nota_wrapper: number; ordem: number | null }) => ({
      id_nota_explicativa_bp_dre: nova.id,
      id_nota_wrapper: w.id_nota_wrapper,
      ordem: w.ordem,
    }))
    const { error: e7 } = await supabase.from('nota_explicativa_bp_dre_wrappers').insert(wrapperRows)
    if (e7) throw e7
  }

  // Campos calculados: clona os campos e depois os operandos, remapeando as
  // auto-referências (id_nota_campo_ref) para os novos ids.
  const camposOrigem = await fetchNotaCampos(idNota)
  if (camposOrigem.length > 0) {
    const idMap = new Map<number, number>()
    for (const c of camposOrigem) {
      const novoId = await addNotaCampo(nova.id, c.descricao, c.ordem)
      idMap.set(c.id, novoId)
      if (c.flLinhaBrancoDepois) await updateNotaCampo(novoId, { flLinhaBrancoDepois: true })
    }
    for (const c of camposOrigem) {
      const novoId = idMap.get(c.id)!
      const ops = c.operandos.map(op => ({
        idClassNotaExplicativa: op.idClassNotaExplicativa ?? null,
        idClassBpDre: op.idClassBpDre ?? null,
        idNotaCampoRef: op.idNotaCampoRef != null ? (idMap.get(op.idNotaCampoRef) ?? null) : null,
        flResultadoExercicio: op.flResultadoExercicio ?? false,
        sinal: op.sinal,
      }))
      await setNotaCampoOperandos(novoId, ops)
    }
  }

  // detalhes de linha (Fase 25): as contas são casadas pelos dígitos no destino; o que não
  // casar aparece como diferença no detalhe
  if (origem.tipo === 'quadro') await copiarDetalhes(idNota, nova.id)

  return { ok: true, novaId: nova.id }
}

// ── Wrappers de notas explicativas ─────────────────────────────────────────

interface NotaWrapperRaw {
  id: number
  descricao: string
  nota_wrapper_operando: { id_class_nota_explicativa: number; sinal: number }[]
}

/** Lista os wrappers do grupo com seus operandos. */
export async function fetchNotaWrappers(idGrupo: number): Promise<NotaWrapper[]> {
  const { data, error } = await supabase
    .from('nota_wrapper')
    .select('id, descricao, nota_wrapper_operando(id_class_nota_explicativa, sinal)')
    .eq('id_grupo_empresarial', idGrupo)
    .order('descricao')
  if (error) throw error
  const raw = data as unknown as NotaWrapperRaw[]
  return raw.map(v => ({
    id: v.id,
    descricao: v.descricao,
    operandos: (v.nota_wrapper_operando ?? []).map(op => ({
      idClassNotaExplicativa: op.id_class_nota_explicativa,
      sinal: op.sinal as 1 | -1,
    })),
  }))
}

/** Wrappers selecionados em uma capa de nota, com a posição de cada um no quadro. */
export async function fetchWrappersSelecionados(idNota: number): Promise<{ id_nota_wrapper: number; ordem: number | null }[]> {
  const { data, error } = await supabase
    .from('nota_explicativa_bp_dre_wrappers')
    .select('id_nota_wrapper, ordem')
    .eq('id_nota_explicativa_bp_dre', idNota)
  if (error) throw error
  return data as { id_nota_wrapper: number; ordem: number | null }[]
}

/** Wrappers selecionados para múltiplas capas de uma vez (usado na montagem de impressão). */
export async function fetchWrappersSelecionadosBatch(
  idsNota: number[]
): Promise<{ id_nota_explicativa_bp_dre: number; id_nota_wrapper: number; ordem: number | null }[]> {
  if (idsNota.length === 0) return []
  const { data, error } = await supabase
    .from('nota_explicativa_bp_dre_wrappers')
    .select('id_nota_explicativa_bp_dre, id_nota_wrapper, ordem')
    .in('id_nota_explicativa_bp_dre', idsNota)
  if (error) throw error
  return data as { id_nota_explicativa_bp_dre: number; id_nota_wrapper: number; ordem: number | null }[]
}

/**
 * Mapa de ordem das linhas do quadro comum (`ne:<id>` / `w:<id>` → posição), a partir das
 * posições gravadas nas class_ne e nos wrappers da nota. Vazio quando nada tem posição.
 */
export function mapaOrdemQuadro(
  itens: { id_class_nota_explicativa: number; ordem: number | null }[],
  wrappers: { id_nota_wrapper: number; ordem: number | null }[],
): Map<string, number> {
  const m = new Map<string, number>()
  for (const i of itens) if (i.ordem != null) m.set(`ne:${i.id_class_nota_explicativa}`, i.ordem)
  for (const w of wrappers) if (w.ordem != null) m.set(`w:${w.id_nota_wrapper}`, w.ordem)
  return m
}

/**
 * Grava as class_ne e os wrappers de um quadro comum com a ordem escolhida (posição 1, 2, 3…
 * numa numeração só entre as duas tabelas). Reescreve as duas listas da nota.
 */
export async function setLinhasQuadro(idNota: number, linhas: LinhaOrdemQuadro[]): Promise<void> {
  const [delNe, delW] = await Promise.all([
    supabase.from('nota_explicativa_bp_dre_itens').delete().eq('id_nota_explicativa_bp_dre', idNota),
    supabase.from('nota_explicativa_bp_dre_wrappers').delete().eq('id_nota_explicativa_bp_dre', idNota),
  ])
  if (delNe.error) throw delNe.error
  if (delW.error) throw delW.error
  const neRows = linhas.flatMap((l, i) => l.tipo === 'ne' ? [{ id_nota_explicativa_bp_dre: idNota, id_class_nota_explicativa: l.id, ordem: i + 1 }] : [])
  const wRows = linhas.flatMap((l, i) => l.tipo === 'w' ? [{ id_nota_explicativa_bp_dre: idNota, id_nota_wrapper: l.id, ordem: i + 1 }] : [])
  if (neRows.length > 0) { const { error } = await supabase.from('nota_explicativa_bp_dre_itens').insert(neRows); if (error) throw error }
  if (wRows.length > 0) { const { error } = await supabase.from('nota_explicativa_bp_dre_wrappers').insert(wRows); if (error) throw error }
}

/** Wrappers (com operandos) filtrados por ID — versão direcionada para evitar over-fetch. */
export async function fetchNotaWrappersByIds(ids: number[]): Promise<NotaWrapper[]> {
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('nota_wrapper')
    .select('id, descricao, nota_wrapper_operando(id_class_nota_explicativa, sinal)')
    .in('id', ids)
  if (error) throw error
  const raw = data as unknown as NotaWrapperRaw[]
  return raw.map(v => ({
    id: v.id,
    descricao: v.descricao,
    operandos: (v.nota_wrapper_operando ?? []).map(op => ({
      idClassNotaExplicativa: op.id_class_nota_explicativa,
      sinal: op.sinal as 1 | -1,
    })),
  }))
}

/** Substitui os wrappers selecionados em uma capa de nota. */
export async function setWrappersSelecionados(idNota: number, idsNotaVariavel: number[]): Promise<void> {
  const { error: delErr } = await supabase
    .from('nota_explicativa_bp_dre_wrappers')
    .delete()
    .eq('id_nota_explicativa_bp_dre', idNota)
  if (delErr) throw delErr
  if (idsNotaVariavel.length === 0) return
  const rows = idsNotaVariavel.map(id => ({ id_nota_explicativa_bp_dre: idNota, id_nota_wrapper: id }))
  const { error: insErr } = await supabase.from('nota_explicativa_bp_dre_wrappers').insert(rows)
  if (insErr) throw insErr
}

// ── Campos calculados da nota quadro (linha negrito = soma de operandos) ─────

interface NotaCampoRaw {
  id: number
  descricao: string
  ordem: number | null
  fl_linha_branco_depois: boolean
  nota_campo_operando: { id_class_nota_explicativa: number | null; id_class_bp_dre: number | null; id_nota_campo_ref: number | null; fl_resultado_exercicio: boolean; sinal: number }[]
}

function mapCampo(v: NotaCampoRaw): NotaCampo {
  return {
    id: v.id,
    descricao: v.descricao,
    ordem: v.ordem,
    flLinhaBrancoDepois: v.fl_linha_branco_depois,
    operandos: (v.nota_campo_operando ?? []).map(op => ({
      idClassNotaExplicativa: op.id_class_nota_explicativa,
      idClassBpDre: op.id_class_bp_dre,
      idNotaCampoRef: op.id_nota_campo_ref,
      flResultadoExercicio: op.fl_resultado_exercicio,
      sinal: op.sinal as 1 | -1,
    })),
  }
}

// hint !id_nota_campo desambigua o embed (nota_campo_operando tem 2 FKs para nota_campo:
// id_nota_campo e id_nota_campo_ref) — sem o hint o PostgREST retorna PGRST201.
const CAMPO_SELECT = 'id, descricao, ordem, fl_linha_branco_depois, nota_campo_operando!id_nota_campo(id_class_nota_explicativa, id_class_bp_dre, id_nota_campo_ref, fl_resultado_exercicio, sinal)'

/** Campos calculados (com operandos) de uma nota. */
export async function fetchNotaCampos(idNota: number): Promise<NotaCampo[]> {
  const { data, error } = await supabase
    .from('nota_campo')
    .select(CAMPO_SELECT)
    .eq('id_nota_explicativa_bp_dre', idNota)
    .order('ordem', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  return (data as unknown as NotaCampoRaw[]).map(mapCampo)
}

/** Campos calculados de várias notas de uma vez (para a montagem de impressão/lista). */
export async function fetchNotaCamposByNotas(notaIds: number[]): Promise<Map<number, NotaCampo[]>> {
  const map = new Map<number, NotaCampo[]>()
  if (notaIds.length === 0) return map
  const { data, error } = await supabase
    .from('nota_campo')
    .select(`id_nota_explicativa_bp_dre, ${CAMPO_SELECT}`)
    .in('id_nota_explicativa_bp_dre', notaIds)
    .order('ordem', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  for (const row of data as unknown as (NotaCampoRaw & { id_nota_explicativa_bp_dre: number })[]) {
    const arr = map.get(row.id_nota_explicativa_bp_dre) ?? []
    arr.push(mapCampo(row))
    map.set(row.id_nota_explicativa_bp_dre, arr)
  }
  return map
}

export async function addNotaCampo(idNota: number, descricao: string, ordem: number | null = null): Promise<number> {
  const { data, error } = await supabase
    .from('nota_campo')
    .insert({ id_nota_explicativa_bp_dre: idNota, descricao, ordem })
    .select('id')
    .single()
  if (error) throw error
  return (data as { id: number }).id
}

export async function updateNotaCampo(
  idCampo: number,
  campos: { descricao?: string; ordem?: number | null; flLinhaBrancoDepois?: boolean },
): Promise<void> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (campos.descricao !== undefined) patch.descricao = campos.descricao
  if (campos.ordem !== undefined) patch.ordem = campos.ordem
  if (campos.flLinhaBrancoDepois !== undefined) patch.fl_linha_branco_depois = campos.flLinhaBrancoDepois
  const { error } = await supabase.from('nota_campo').update(patch).eq('id', idCampo)
  if (error) throw error
}

export async function removeNotaCampo(idCampo: number): Promise<void> {
  const { error } = await supabase.from('nota_campo').delete().eq('id', idCampo)
  if (error) throw error
}

/** Substitui os operandos de um campo calculado (delete + insert). */
export async function setNotaCampoOperandos(idCampo: number, operandos: NotaCampoOperando[]): Promise<void> {
  const { error: delErr } = await supabase.from('nota_campo_operando').delete().eq('id_nota_campo', idCampo)
  if (delErr) throw delErr
  if (operandos.length === 0) return
  const rows = operandos.map(op => ({
    id_nota_campo: idCampo,
    id_class_nota_explicativa: op.idClassNotaExplicativa ?? null,
    id_class_bp_dre: op.idClassBpDre ?? null,
    id_nota_campo_ref: op.idNotaCampoRef ?? null,
    fl_resultado_exercicio: op.flResultadoExercicio ?? false,
    sinal: op.sinal,
  }))
  const { error: insErr } = await supabase.from('nota_campo_operando').insert(rows)
  if (insErr) throw insErr
}
