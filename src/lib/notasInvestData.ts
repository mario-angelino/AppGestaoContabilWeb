import { supabase } from './supabase'
import {
  calcularDF, calcSaldoInvestimento, extrairTotaisInvestida,
  type TotaisInvestida, type BpDreSubgrupoLink,
} from './dfUtils'
import {
  fetchBalanceteItens, fetchPlanoItens, fetchLinks, fetchCamposCalculados, type BalanceteItem,
} from './dfData'

// ── Tipos ────────────────────────────────────────────────────────────────────

export type LadoInvest = 'ATIVO' | 'PASSIVO'
export type TipoValorMensal = 'dividendos' | 'ajuste' | 'equivalencia'
export type TipoSubnota = 'informacao_investidas' | 'movimentacao' | 'texto'

export const ROTULO_VALOR_MENSAL: Record<TipoValorMensal, string> = {
  dividendos: 'Dividendos deliberados',
  ajuste: 'Ajuste de Saldo',
  equivalencia: 'Equivalência Patrimonial',
}

export interface EmpresaInvestidaOpt {
  id: number
  abreviacao: string
  razao_social: string
}

export interface NotaInvestInvestida {
  id: number
  id_empresa_investida: number
  ordem: number | null
  empresa: EmpresaInvestidaOpt | null
}

export interface NotaInvestConta {
  id: number
  conta: string
  lado: LadoInvest
}

export interface NotaInvestValorMensal {
  id: number
  id_nota_invest_investida: number
  tipo: TipoValorMensal
  ano: number
  mes: number
  valor: number
}

export interface NotaInvestSubnota {
  id: number
  tipo: TipoSubnota
  titulo: string | null
  texto_antes: string | null
  texto_depois: string | null
  ordem: number | null
}

const INVESTIDA_SELECT = 'id, id_empresa_investida, ordem, empresa(id, abreviacao, razao_social)'
const SUBNOTA_SELECT = 'id, tipo, titulo, texto_antes, texto_depois, ordem'

// Receita Líquida vem da class_bp_dre "Receita operacional líquida" (ver
// findClassBpDreReceitaLiquida abaixo); a tabela nota_invest_config deixou de ser usada.

// ── Investidas ────────────────────────────────────────────────────────────────

/** Empresas elegíveis como investidas (controladas e ativas do mesmo grupo). */
export async function fetchInvestidasDisponiveis(idGrupo: number): Promise<EmpresaInvestidaOpt[]> {
  const { data, error } = await supabase
    .from('empresa')
    .select('id, abreviacao, razao_social')
    .eq('id_grupo_empresarial', idGrupo)
    .eq('fl_controlada', true)
    .eq('fl_ativa', true)
    .order('abreviacao', { ascending: true })
  if (error) throw error
  return (data ?? []) as EmpresaInvestidaOpt[]
}

export async function fetchInvestidas(idNota: number): Promise<NotaInvestInvestida[]> {
  const { data, error } = await supabase
    .from('nota_invest_investida')
    .select(INVESTIDA_SELECT)
    .eq('id_nota_explicativa_bp_dre', idNota)
    .order('ordem', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  return (data ?? []) as unknown as NotaInvestInvestida[]
}

export async function addInvestida(idNota: number, idEmpresaInvestida: number, ordem: number | null = null): Promise<NotaInvestInvestida> {
  const { data, error } = await supabase
    .from('nota_invest_investida')
    .insert({ id_nota_explicativa_bp_dre: idNota, id_empresa_investida: idEmpresaInvestida, ordem })
    .select(INVESTIDA_SELECT)
    .single()
  if (error) throw error
  return data as unknown as NotaInvestInvestida
}

export async function removeInvestida(idInvestida: number): Promise<void> {
  const { error } = await supabase.from('nota_invest_investida').delete().eq('id', idInvestida)
  if (error) throw error
}

export async function updateOrdemInvestida(idInvestida: number, ordem: number): Promise<void> {
  const { error } = await supabase.from('nota_invest_investida').update({ ordem }).eq('id', idInvestida)
  if (error) throw error
}

// ── Quadro de link (contas da investidora por investida) ──────────────────────

export async function fetchContas(idInvestida: number): Promise<NotaInvestConta[]> {
  const { data, error } = await supabase
    .from('nota_invest_conta')
    .select('id, conta, lado')
    .eq('id_nota_invest_investida', idInvestida)
    .order('lado', { ascending: true })
    .order('conta', { ascending: true })
  if (error) throw error
  return (data ?? []) as unknown as NotaInvestConta[]
}

/** Substitui todas as contas vinculadas a uma investida (delete + insert). */
export async function setContas(idInvestida: number, contas: { conta: string; lado: LadoInvest }[]): Promise<void> {
  const { error: delErr } = await supabase.from('nota_invest_conta').delete().eq('id_nota_invest_investida', idInvestida)
  if (delErr) throw delErr
  if (contas.length === 0) return
  const rows = contas.map(c => ({ id_nota_invest_investida: idInvestida, conta: c.conta, lado: c.lado }))
  const { error: insErr } = await supabase.from('nota_invest_conta').insert(rows)
  if (insErr) throw insErr
}

// ── Variáveis mensais (dividendos / ajuste / equivalência) ────────────────────

export async function fetchValoresMensais(idInvestida: number): Promise<NotaInvestValorMensal[]> {
  const { data, error } = await supabase
    .from('nota_invest_valor_mensal')
    .select('id, id_nota_invest_investida, tipo, ano, mes, valor')
    .eq('id_nota_invest_investida', idInvestida)
  if (error) throw error
  return (data ?? []) as unknown as NotaInvestValorMensal[]
}

export async function upsertValorMensal(idInvestida: number, tipo: TipoValorMensal, ano: number, mes: number, valor: number): Promise<void> {
  const { error } = await supabase
    .from('nota_invest_valor_mensal')
    .upsert(
      { id_nota_invest_investida: idInvestida, tipo, ano, mes, valor, updated_at: new Date().toISOString() },
      { onConflict: 'id_nota_invest_investida,tipo,ano,mes' },
    )
  if (error) throw error
}

// ── Sub-notas ─────────────────────────────────────────────────────────────────

export async function fetchSubnotas(idNota: number): Promise<NotaInvestSubnota[]> {
  const { data, error } = await supabase
    .from('nota_invest_subnota')
    .select(SUBNOTA_SELECT)
    .eq('id_nota_explicativa_bp_dre', idNota)
    .order('ordem', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  return (data ?? []) as unknown as NotaInvestSubnota[]
}

/**
 * Garante exatamente 1 sub-nota de cada tipo calculado.
 * Cria as que faltam e remove duplicatas (mantém a de menor id — a que o usuário
 * vê/edita no topo). Idempotente e seguro contra criação concorrente (ex.: StrictMode).
 */
export async function ensureSubnotasCalculadas(idNota: number): Promise<void> {
  const existentes = await fetchSubnotas(idNota)
  const defs: { tipo: TipoSubnota; titulo: string; ordem: number }[] = [
    { tipo: 'informacao_investidas', titulo: 'Informação das investidas', ordem: 1 },
    { tipo: 'movimentacao', titulo: 'Movimentação dos investimentos', ordem: 2 },
  ]
  const inserir: { id_nota_explicativa_bp_dre: number; tipo: TipoSubnota; titulo: string; ordem: number }[] = []
  const removerIds: number[] = []
  for (const def of defs) {
    const doTipo = existentes.filter(s => s.tipo === def.tipo).sort((a, b) => a.id - b.id)
    if (doTipo.length === 0) {
      inserir.push({ id_nota_explicativa_bp_dre: idNota, tipo: def.tipo, titulo: def.titulo, ordem: def.ordem })
    } else if (doTipo.length > 1) {
      for (const s of doTipo.slice(1)) removerIds.push(s.id)
    }
  }
  if (removerIds.length > 0) {
    const { error } = await supabase.from('nota_invest_subnota').delete().in('id', removerIds)
    if (error) throw error
  }
  if (inserir.length > 0) {
    const { error } = await supabase.from('nota_invest_subnota').insert(inserir)
    if (error) throw error
  }
}

export async function addSubnotaTexto(idNota: number, titulo: string, ordem: number | null = null): Promise<NotaInvestSubnota> {
  const { data, error } = await supabase
    .from('nota_invest_subnota')
    .insert({ id_nota_explicativa_bp_dre: idNota, tipo: 'texto', titulo, ordem })
    .select(SUBNOTA_SELECT)
    .single()
  if (error) throw error
  return data as unknown as NotaInvestSubnota
}

export async function saveSubnotaCampos(
  idSubnota: number,
  campos: { titulo?: string | null; texto_antes?: string | null; texto_depois?: string | null; ordem?: number | null },
): Promise<void> {
  const { error } = await supabase
    .from('nota_invest_subnota')
    .update({ ...campos, updated_at: new Date().toISOString() })
    .eq('id', idSubnota)
  if (error) throw error
}

export async function removeSubnota(idSubnota: number): Promise<void> {
  const { error } = await supabase.from('nota_invest_subnota').delete().eq('id', idSubnota)
  if (error) throw error
}

// ── Balancete de uma investida por período ────────────────────────────────────

/** Localiza o balancete de uma empresa para um (ano, mês) específico. */
export async function fetchBalancetePorEmpresaPeriodo(
  empresaId: number,
  ano: number,
  mes: number,
): Promise<{ balanceteId: number; planoContasId: number } | null> {
  const { data, error } = await supabase
    .from('balancete')
    .select('id, plano_contas_vigencia!inner(empresa_id, plano_contas_id)')
    .eq('ano', ano)
    .eq('mes', mes)
    .eq('plano_contas_vigencia.empresa_id', empresaId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const vig = (data as unknown as { id: number; plano_contas_vigencia: { plano_contas_id: number } }).plano_contas_vigencia
  return { balanceteId: (data as unknown as { id: number }).id, planoContasId: vig.plano_contas_id }
}

// ── Orquestração: dados calculados das sub-notas ──────────────────────────────

export interface InvestidaInfoRow {
  idInvestida: number
  idEmpresa: number
  nome: string
  semBalancete: boolean
  totais: TotaisInvestida
}

export interface InvestidaMovRow {
  idInvestida: number
  idEmpresa: number
  nome: string
  saldoInicial: number
  dividendos: number
  ajuste: number
  equivalencia: number
  saldoFinal: number
}

export interface DadosNotaInvest {
  infoRows: InvestidaInfoRow[]
  movRows: InvestidaMovRow[]
}

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** Localiza o id da class_bp_dre "Receita operacional líquida" (nome global no banco). */
function findClassBpDreReceitaLiquida(links: BpDreSubgrupoLink[]): number | null {
  const alvo = normalizar('Receita operacional líquida')
  for (const l of links) {
    if (l.class_bp_dre && normalizar(l.class_bp_dre.desc_bp_dre) === alvo) return l.id_class_bp_dre
  }
  // fallback tolerante a variações de nome
  for (const l of links) {
    if (!l.class_bp_dre) continue
    const d = normalizar(l.class_bp_dre.desc_bp_dre)
    if (d.includes('receita') && d.includes('operacional') && d.includes('liquida')) return l.id_class_bp_dre
  }
  return null
}

const chave = (ano: number, mes: number) => ano * 100 + mes

/** true se (ano,mes) está no intervalo (período inicial, período final], ou seja
 * meses posteriores ao período inicial até o período final inclusive. */
function noIntervalo(ano: number, mes: number, ini: { ano: number; mes: number }, fim: { ano: number; mes: number }): boolean {
  const k = chave(ano, mes)
  return k > chave(ini.ano, ini.mes) && k <= chave(fim.ano, fim.mes)
}

function nomeInvestida(inv: NotaInvestInvestida): string {
  return inv.empresa?.abreviacao || inv.empresa?.razao_social || `Empresa ${inv.id_empresa_investida}`
}

/** Grupo empresarial da nota = grupo da empresa investidora (investidas são do mesmo grupo). */
async function fetchGrupoDaNota(idNota: number): Promise<number> {
  const { data, error } = await supabase
    .from('nota_explicativa_bp_dre')
    .select('empresa!inner(id_grupo_empresarial)')
    .eq('id', idNota)
    .single()
  if (error) throw error
  return (data as unknown as { empresa: { id_grupo_empresarial: number } }).empresa.id_grupo_empresarial
}

/**
 * Calcula os dados das duas sub-notas calculadas.
 * - Sub-nota 1 (Informação): lê o balancete da **própria investida** no período final.
 * - Sub-nota 2 (Movimentação): usa os saldos da **investidora** (`bItemsInicial`/`bItemsFinal`)
 *   via contas-link + as variáveis mensais somadas no intervalo.
 */
export async function computeDadosNotaInvest(
  idNota: number,
  periodo1: { ano: number; mes: number },
  periodo2: { ano: number; mes: number },
  bItemsInicial: BalanceteItem[],
  bItemsFinal: BalanceteItem[],
): Promise<DadosNotaInvest> {
  const [investidas, links, campos] = await Promise.all([
    fetchInvestidas(idNota),
    fetchLinks(),
    fetchGrupoDaNota(idNota).then(fetchCamposCalculados),
  ])
  const idReceitaLiquida = findClassBpDreReceitaLiquida(links)

  const linhas = await Promise.all(investidas.map(async (inv): Promise<{ info: InvestidaInfoRow; mov: InvestidaMovRow }> => {
    const nome = nomeInvestida(inv)

    // ── sub-nota 1: fotografia da investida ──
    const bal = await fetchBalancetePorEmpresaPeriodo(inv.id_empresa_investida, periodo2.ano, periodo2.mes)
    let totais: TotaisInvestida = { ativo: 0, passivo: 0, pl: 0, receitaLiquida: 0, resultado: 0 }
    let semBalancete = true
    if (bal) {
      semBalancete = false
      const [bI, pI] = await Promise.all([fetchBalanceteItens(bal.balanceteId), fetchPlanoItens(bal.planoContasId)])
      totais = extrairTotaisInvestida(calcularDF(bI, pI, links, campos), idReceitaLiquida)
    }
    const info: InvestidaInfoRow = { idInvestida: inv.id, idEmpresa: inv.id_empresa_investida, nome, semBalancete, totais }

    // ── sub-nota 2: movimentação (saldos da investidora + variáveis) ──
    const [contas, valores] = await Promise.all([fetchContas(inv.id), fetchValoresMensais(inv.id)])
    const soma = (tipo: TipoValorMensal) => valores
      .filter(v => v.tipo === tipo && noIntervalo(v.ano, v.mes, periodo1, periodo2))
      .reduce((acc, v) => acc + Number(v.valor), 0)
    const mov: InvestidaMovRow = {
      idInvestida: inv.id,
      idEmpresa: inv.id_empresa_investida,
      nome,
      saldoInicial: calcSaldoInvestimento(contas, bItemsInicial),
      dividendos: soma('dividendos'),
      ajuste: soma('ajuste'),
      equivalencia: soma('equivalencia'),
      saldoFinal: calcSaldoInvestimento(contas, bItemsFinal),
    }
    return { info, mov }
  }))

  return { infoRows: linhas.map(l => l.info), movRows: linhas.map(l => l.mov) }
}

// ── Wrappers de quadro (linha agregada que substitui investidas) ──────────────

export interface NotaInvestWrapper {
  id: number
  descricao: string
  ordem: number | null
  investidaIds: number[] // ids de nota_invest_investida agrupadas
}

export async function fetchWrappers(idSubnota: number): Promise<NotaInvestWrapper[]> {
  const { data, error } = await supabase
    .from('nota_invest_wrapper')
    .select('id, descricao, ordem, nota_invest_wrapper_item(id_nota_invest_investida)')
    .eq('id_nota_invest_subnota', idSubnota)
    .order('ordem', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
  if (error) throw error
  const raw = (data ?? []) as unknown as { id: number; descricao: string; ordem: number | null; nota_invest_wrapper_item: { id_nota_invest_investida: number }[] }[]
  return raw.map(w => ({
    id: w.id,
    descricao: w.descricao,
    ordem: w.ordem,
    investidaIds: (w.nota_invest_wrapper_item ?? []).map(it => it.id_nota_invest_investida),
  }))
}

export async function addWrapper(idSubnota: number, descricao: string, ordem: number | null = null): Promise<number> {
  const { data, error } = await supabase
    .from('nota_invest_wrapper')
    .insert({ id_nota_invest_subnota: idSubnota, descricao, ordem })
    .select('id')
    .single()
  if (error) throw error
  return (data as { id: number }).id
}

export async function updateWrapperDescricao(idWrapper: number, descricao: string): Promise<void> {
  const { error } = await supabase.from('nota_invest_wrapper').update({ descricao }).eq('id', idWrapper)
  if (error) throw error
}

export async function removeWrapper(idWrapper: number): Promise<void> {
  const { error } = await supabase.from('nota_invest_wrapper').delete().eq('id', idWrapper)
  if (error) throw error
}

/** Substitui as investidas agrupadas em um wrapper (delete + insert). */
export async function setWrapperInvestidas(idWrapper: number, investidaIds: number[]): Promise<void> {
  const { error: delErr } = await supabase.from('nota_invest_wrapper_item').delete().eq('id_nota_invest_wrapper', idWrapper)
  if (delErr) throw delErr
  if (investidaIds.length === 0) return
  const rows = investidaIds.map(id => ({ id_nota_invest_wrapper: idWrapper, id_nota_invest_investida: id }))
  const { error } = await supabase.from('nota_invest_wrapper_item').insert(rows)
  if (error) throw error
}

// ── Aplicação de wrappers às linhas (soma; investidas agrupadas somem) ─────────

export interface InfoDisplayRow {
  key: string
  nome: string
  isWrapper: boolean
  ativo: number
  passivo: number
  pl: number
  receitaLiquida: number
  resultado: number
}

export interface MovDisplayRow {
  key: string
  nome: string
  isWrapper: boolean
  saldoInicial: number
  dividendos: number
  ajuste: number
  equivalencia: number
  saldoFinal: number
}

/** Mapa investidaId → wrapper que a contém (o primeiro, caso haja sobreposição). */
function mapaWrapperPorInvestida(wrappers: NotaInvestWrapper[]): Map<number, NotaInvestWrapper> {
  const m = new Map<number, NotaInvestWrapper>()
  for (const w of wrappers) for (const id of w.investidaIds) if (!m.has(id)) m.set(id, w)
  return m
}

export function aplicarWrappersInfo(rows: InvestidaInfoRow[], wrappers: NotaInvestWrapper[]): InfoDisplayRow[] {
  const wrapperDe = mapaWrapperPorInvestida(wrappers)
  const emitidos = new Set<number>()
  const out: InfoDisplayRow[] = []
  for (const r of rows) {
    const w = wrapperDe.get(r.idInvestida)
    if (!w) {
      out.push({ key: `inv-${r.idInvestida}`, nome: r.nome, isWrapper: false, ativo: r.totais.ativo, passivo: r.totais.passivo, pl: r.totais.pl, receitaLiquida: r.totais.receitaLiquida, resultado: r.totais.resultado })
      continue
    }
    if (emitidos.has(w.id)) continue
    emitidos.add(w.id)
    const membros = rows.filter(x => w.investidaIds.includes(x.idInvestida))
    out.push({
      key: `wrap-${w.id}`,
      nome: w.descricao,
      isWrapper: true,
      ativo: membros.reduce((a, m) => a + m.totais.ativo, 0),
      passivo: membros.reduce((a, m) => a + m.totais.passivo, 0),
      pl: membros.reduce((a, m) => a + m.totais.pl, 0),
      receitaLiquida: membros.reduce((a, m) => a + m.totais.receitaLiquida, 0),
      resultado: membros.reduce((a, m) => a + m.totais.resultado, 0),
    })
  }
  return out
}

export function aplicarWrappersMov(rows: InvestidaMovRow[], wrappers: NotaInvestWrapper[]): MovDisplayRow[] {
  const wrapperDe = mapaWrapperPorInvestida(wrappers)
  const emitidos = new Set<number>()
  const out: MovDisplayRow[] = []
  for (const r of rows) {
    const w = wrapperDe.get(r.idInvestida)
    if (!w) {
      out.push({ key: `inv-${r.idInvestida}`, nome: r.nome, isWrapper: false, saldoInicial: r.saldoInicial, dividendos: r.dividendos, ajuste: r.ajuste, equivalencia: r.equivalencia, saldoFinal: r.saldoFinal })
      continue
    }
    if (emitidos.has(w.id)) continue
    emitidos.add(w.id)
    const membros = rows.filter(x => w.investidaIds.includes(x.idInvestida))
    out.push({
      key: `wrap-${w.id}`,
      nome: w.descricao,
      isWrapper: true,
      saldoInicial: membros.reduce((a, m) => a + m.saldoInicial, 0),
      dividendos: membros.reduce((a, m) => a + m.dividendos, 0),
      ajuste: membros.reduce((a, m) => a + m.ajuste, 0),
      equivalencia: membros.reduce((a, m) => a + m.equivalencia, 0),
      saldoFinal: membros.reduce((a, m) => a + m.saldoFinal, 0),
    })
  }
  return out
}

// ── Modelo de exportação (Word/PDF) — reproduz a prévia ───────────────────────

export interface SubnotaExport {
  numero: string        // ex.: "14.1" ("" se a nota não tem número)
  titulo: string
  tipo: TipoSubnota
  textoAntes: string
  textoDepois: string
  infoRows: InfoDisplayRow[] | null // preenchido para 'informacao_investidas'
  movRows: MovDisplayRow[] | null   // preenchido para 'movimentacao'
}

export interface NotaInvestExport {
  subnotas: SubnotaExport[]
}

function tituloPadraoSubnota(tipo: TipoSubnota): string {
  if (tipo === 'informacao_investidas') return 'Informação das investidas'
  if (tipo === 'movimentacao') return 'Movimentação dos investimentos'
  return 'Sub-nota'
}

/**
 * Monta o modelo de exportação da nota de investimento: sub-notas ordenadas
 * (Informação → Movimentação → textos), numeradas como `${numeroNota}.${i+1}`,
 * com as linhas já com wrappers aplicados (idêntico à prévia).
 */
export async function buildNotaInvestExport(
  idNota: number,
  numeroNota: number | null,
  periodo1: { ano: number; mes: number },
  periodo2: { ano: number; mes: number },
  bItemsInicial: BalanceteItem[],
  bItemsFinal: BalanceteItem[],
): Promise<NotaInvestExport> {
  const [subnotasAll, dados] = await Promise.all([
    fetchSubnotas(idNota),
    computeDadosNotaInvest(idNota, periodo1, periodo2, bItemsInicial, bItemsFinal),
  ])

  const subInfo = subnotasAll.find(s => s.tipo === 'informacao_investidas')
  const subMov = subnotasAll.find(s => s.tipo === 'movimentacao')
  const textos = subnotasAll.filter(s => s.tipo === 'texto')
  const ordenadas = [subInfo, subMov, ...textos].filter((s): s is NotaInvestSubnota => !!s)

  const prefixo = numeroNota != null ? String(numeroNota) : ''
  const subnotas: SubnotaExport[] = []
  for (let i = 0; i < ordenadas.length; i++) {
    const sn = ordenadas[i]
    let infoRows: InfoDisplayRow[] | null = null
    let movRows: MovDisplayRow[] | null = null
    if (sn.tipo === 'informacao_investidas' || sn.tipo === 'movimentacao') {
      const wrappers = await fetchWrappers(sn.id)
      if (sn.tipo === 'informacao_investidas') infoRows = aplicarWrappersInfo(dados.infoRows, wrappers)
      else movRows = aplicarWrappersMov(dados.movRows, wrappers)
    }
    subnotas.push({
      numero: prefixo ? `${prefixo}.${i + 1}` : '',
      titulo: sn.titulo || tituloPadraoSubnota(sn.tipo),
      tipo: sn.tipo,
      textoAntes: sn.texto_antes ?? '',
      textoDepois: sn.texto_depois ?? '',
      infoRows,
      movRows,
    })
  }
  return { subnotas }
}
