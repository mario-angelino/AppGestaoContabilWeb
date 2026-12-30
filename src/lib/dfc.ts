// DFC — Demonstração do Fluxo de Caixa, método indireto (DATABASE.md §1-N).
//
// Pontos e trechos iguais aos da DMPL (partida opcional → inicial → final). Por trecho:
// - operacionais: resultado do exercício, ajustes sem caixa (depreciação, valor residual de
//   baixas, equivalência, movimentações da DMPL de efeito operacional) e a variação dos ativos
//   e passivos operacionais;
// - investimento e financiamento: variação dos itens com esses papéis, movimentações da DMPL
//   e ajustes (reclassificações) lançados na tela;
// - fecha com a variação das contas de caixa.
//
// O papel de cada conta é o da própria conta (nível 2, plano_contas_itens.id_class_dfc) ou,
// sem ele, o do item de BP/DRE (nível 1). Cada ajuste sem caixa tem a sua contrapartida
// (depreciação e baixas no imobilizado; equivalência nos investimentos), para a soma fechar.
import { supabase } from './supabase'
import { isAtivoSg, isPLSg, isResultadoSg, type BpDreSubgrupoLink, type SubgrupoVal } from './dfUtils'
import { dataExtensoDMPL, ehZero, type DMPLResult, type PeriodoDMPL, type TrechoChave } from './dmpl'
import type { TrechoMapa } from './imobilizado'

export type AtividadeDFC = 'OPERACIONAL' | 'INVESTIMENTO' | 'FINANCIAMENTO'
/** Efeito no caixa de uma movimentação da DMPL (dmpl_movimentacao.atividade_dfc). */
export type AtividadeMovDFC = AtividadeDFC | 'SEM_CAIXA'

export const ROTULO_ATIVIDADE: Record<AtividadeMovDFC, string> = {
  OPERACIONAL: 'Operacional',
  INVESTIMENTO: 'Investimento',
  FINANCIAMENTO: 'Financiamento',
  SEM_CAIXA: 'Sem efeito no caixa',
}

export interface PapelDFC {
  id: number
  sigla: string
  desc: string
  atividade: 'CAIXA' | AtividadeDFC | 'MISTA'
  uso: 'bp' | 'dre'
}

/** Papéis que o cálculo usa (as siglas do catálogo, §1-N). */
export const SIGLAS_DFC = [
  'CAIXA', 'OPERACIONAL', 'INV_IMOBILIZADO', 'INV_PARTICIPACAO', 'INVESTIMENTO', 'FINANCIAMENTO', 'LIGADAS',
  'AJ_BAIXA_ATIVO', 'AJ_NAO_CAIXA',
] as const

/** Conta do plano com o que a DFC precisa. */
export interface ContaDFC {
  conta: string
  idBpDre: number
  idSubgrupo: number | null
  subgrupo: SubgrupoVal | null
  idDfc: number | null          // papel na conta (nível 2)
  idIndicador: number | null    // papel de indicador na conta (depreciação)
}

/** Item de BP/DRE com o que a DFC precisa. */
export interface ItemDFC { id: number; desc: string; idDfc: number | null; idIndicador: number | null }

export interface AjusteDFC {
  descricao: string
  operacional: number
  investimento: number
  financiamento: number
}

// ── Dados ───────────────────────────────────────────────────────────────────

export async function fetchPapeisDFC(): Promise<PapelDFC[]> {
  const { data, error } = await supabase.from('class_dfc').select('id, sigla_dfc, desc_dfc, atividade, uso').order('id')
  if (error) throw error
  return data.map(p => ({
    id: p.id, sigla: p.sigla_dfc, desc: p.desc_dfc,
    atividade: p.atividade as PapelDFC['atividade'], uso: p.uso as PapelDFC['uso'],
  }))
}

export async function fetchItensDFC(): Promise<ItemDFC[]> {
  const { data, error } = await supabase.from('class_bp_dre').select('id, desc_bp_dre, id_class_dfc, id_class_indicador')
  if (error) throw error
  return data.map(b => ({ id: b.id, desc: b.desc_bp_dre, idDfc: b.id_class_dfc, idIndicador: b.id_class_indicador }))
}

/** id do papel de indicador → sigla (para achar depreciação e equivalência). */
export async function fetchSiglasIndicador(): Promise<Map<number, string>> {
  const { data, error } = await supabase.from('class_indicador').select('id, sigla_indicador')
  if (error) throw error
  return new Map(data.map(i => [i.id, i.sigla_indicador]))
}

export async function fetchContasDFC(planoContasId: number): Promise<ContaDFC[]> {
  const PAGE = 1000
  const out: ContaDFC[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('plano_contas_itens')
      .select('conta, id_class_bp_dre, id_class_subgrupo, id_class_dfc, id_class_indicador, class_subgrupo(id, sigla_subgrupo, desc_subgrupo)')
      .eq('id_plano_contas', planoContasId)
      .not('id_class_bp_dre', 'is', null)
      .range(from, from + PAGE - 1)
    if (error) throw error
    for (const c of data) {
      out.push({
        conta: c.conta,
        idBpDre: c.id_class_bp_dre as number,
        idSubgrupo: c.id_class_subgrupo,
        subgrupo: (c.class_subgrupo as unknown as SubgrupoVal | null) ?? null,
        idDfc: c.id_class_dfc,
        idIndicador: c.id_class_indicador,
      })
    }
    if (data.length < PAGE) break
  }
  return out
}

export async function fetchAjustesDFC(t: TrechoChave): Promise<AjusteDFC[]> {
  const { data, error } = await supabase
    .from('dfc_ajuste')
    .select('id, descricao, valor_operacional, valor_investimento, valor_financiamento, ordem')
    .eq('empresa_id', t.empresaId)
    .eq('ano_inicio', t.inicio.ano).eq('mes_inicio', t.inicio.mes)
    .eq('ano_fim', t.fim.ano).eq('mes_fim', t.fim.mes)
    .order('ordem')
    .order('id')
  if (error) throw error
  return data.map(a => ({
    descricao: a.descricao,
    operacional: Number(a.valor_operacional),
    investimento: Number(a.valor_investimento),
    financiamento: Number(a.valor_financiamento),
  }))
}

export const MAX_AJUSTES = 30
export const MAX_DESC_AJUSTE = 120

/** Confere o que vai ser gravado (o banco também confere a soma zero). */
export function validarAjustes(ajs: AjusteDFC[]): string | null {
  if (ajs.length > MAX_AJUSTES) return `No máximo ${MAX_AJUSTES} ajustes por trecho.`
  for (const a of ajs) {
    const d = a.descricao.trim()
    if (!d) return 'Todo ajuste precisa de um nome.'
    if (d.length > MAX_DESC_AJUSTE) return `Nome com mais de ${MAX_DESC_AJUSTE} caracteres: "${d.slice(0, 30)}…".`
    const vs = [a.operacional, a.investimento, a.financiamento]
    if (vs.some(v => !Number.isFinite(v) || Math.abs(v) >= 1e15)) return `Valor inválido em "${d}".`
    if (!ehZero(cents(vs[0] + vs[1] + vs[2]))) return `"${d}": a soma das três atividades precisa ser zero (o ajuste não muda o caixa).`
    if (vs.every(v => ehZero(v))) return `"${d}": informe os valores.`
  }
  return null
}

/** Substitui os ajustes do trecho (grava os novos antes de apagar os antigos, como na DMPL). */
export async function salvarAjustesDFC(t: TrechoChave, ajs: AjusteDFC[]): Promise<void> {
  const filtro = () => supabase
    .from('dfc_ajuste')
    .select('id')
    .eq('empresa_id', t.empresaId)
    .eq('ano_inicio', t.inicio.ano).eq('mes_inicio', t.inicio.mes)
    .eq('ano_fim', t.fim.ano).eq('mes_fim', t.fim.mes)
  const { data: antigas, error: e1 } = await filtro()
  if (e1) throw e1

  let novas: number[] = []
  if (ajs.length > 0) {
    const { data, error } = await supabase
      .from('dfc_ajuste')
      .insert(ajs.map((a, ordem) => ({
        empresa_id: t.empresaId,
        ano_inicio: t.inicio.ano, mes_inicio: t.inicio.mes,
        ano_fim: t.fim.ano, mes_fim: t.fim.mes,
        descricao: a.descricao.trim(),
        valor_operacional: cents(a.operacional),
        valor_investimento: cents(a.investimento),
        valor_financiamento: cents(a.financiamento),
        ordem,
      })))
      .select('id')
    if (error) throw error
    novas = (data ?? []).map(d => d.id)
    if (novas.length < ajs.length) {
      if (novas.length > 0) await supabase.from('dfc_ajuste').delete().in('id', novas)
      throw new Error('Sem permissão para gravar os ajustes.')
    }
  }

  const ids = (antigas ?? []).map(a => a.id)
  if (ids.length > 0) {
    const { data: del, error: e2 } = await supabase.from('dfc_ajuste').delete().in('id', ids).select('id')
    if (e2) throw e2
    if ((del ?? []).length < ids.length) throw new Error('Sem permissão para substituir os ajustes.')
  }
}

// ── Cálculo ─────────────────────────────────────────────────────────────────

const cents = (v: number) => Math.round(v * 100) / 100

/** Minúsculas, sem acentos e espaços simples (para juntar linhas de mesmo nome entre trechos). */
const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export type SecaoDFC = 'OP' | 'INV' | 'FIN'
/** Onde a linha fica dentro da seção operacional (nas outras seções, sempre 'itens'). */
export type BlocoDFC = 'ajustes' | 'ativo' | 'passivo' | 'itens'

export interface LinhaDFC {
  chave: string
  secao: SecaoDFC
  bloco: BlocoDFC
  texto: string
  valores: number[]     // um por trecho
  ordem: number
}

export interface DFCResult {
  trechos: { inicio: PeriodoDMPL; fim: PeriodoDMPL }[]
  resultado: number[]
  linhas: LinhaDFC[]    // sem as zeradas, na ordem de impressão de cada seção
  total: Record<SecaoDFC, number[]>
  /** resultado + ajustes (subtotal do modelo) */
  resultadoAjustado: number[]
  variacao: number[]    // soma das três atividades
  caixaInicio: number[]
  caixaFim: number[]
  /** variação do caixa (contas) − variação calculada; diferente de zero = não fecha */
  diferenca: number[]
  avisos: string[]
}

/** Um ponto: saldos do balancete e o plano de contas da vigência. */
export interface PontoDFC {
  periodo: PeriodoDMPL
  saldos: { conta: string; saldo_atual: number }[]
  contas: ContaDFC[]
}

interface Classificado {
  tipo: 'caixa' | 'bp' | 'res'
  /** bp: chave da linha e sinal da variação; res: tipo de ajuste */
  chave?: string
  ajuste?: 'DEP' | 'BAIXA' | 'EQ' | 'NAO_CAIXA'
}

const ORDEM_FIXA: Record<string, number> = {
  'op:aj:dep': 10, 'op:aj:baixa': 30, 'op:aj:eq': 40, 'op:aj:nc': 50, 'op:aj:pl': 60,
  'inv:imob': 20, 'inv:imob:aq': 19, 'inv:intang': 21, 'inv:part': 10,
}

/**
 * DFC por trecho. `pontos` em ordem (os mesmos da DMPL); `dmpl` dá o resultado e as
 * movimentações do PL de cada trecho; `ajustes[i]` são as reclassificações do trecho i.
 * `mapas[i]`: mapa do imobilizado do trecho i (Fase 24). Quando fecha com o balancete, a
 * aquisição de imobilizado sai do razão (com caixa) e o resto da variação fica em
 * "Aquisição de intangível e outros"; depreciação e baixa usam o mapa se a DRE não as separa.
 */
export function calcularDFC(
  pontos: PontoDFC[],
  links: BpDreSubgrupoLink[],
  itens: ItemDFC[],
  papeis: PapelDFC[],
  siglasInd: Map<number, string>,
  dmpl: DMPLResult,
  ajustes: AjusteDFC[][],
  mapas: (TrechoMapa | null)[] = [],
): DFCResult {
  const avisos: string[] = []
  const nT = pontos.length - 1
  const zeros = () => Array(Math.max(0, nT)).fill(0) as number[]

  // itens de resultado e de PL (como no calcularDF); ordem dos itens de BP pelo índice
  const dreSet = new Set<number>(), plSet = new Set<number>()
  const indice = new Map<number, number>()
  for (const l of links) {
    if (!l.class_subgrupo) continue
    if (isResultadoSg(l.class_subgrupo)) dreSet.add(l.id_class_bp_dre)
    else if (isPLSg(l.class_subgrupo)) plSet.add(l.id_class_bp_dre)
    else if (l.indice != null) indice.set(l.id_class_bp_dre, Math.min(indice.get(l.id_class_bp_dre) ?? Infinity, l.indice))
  }
  const itemMap = new Map(itens.map(i => [i.id, i]))
  const papelMap = new Map(papeis.map(p => [p.id, p]))
  const semPapel = new Set<string>()
  const naoCaixaSemDefinicao = new Set<string>()

  // linhas
  const linhas = new Map<string, LinhaDFC>()
  const linha = (chave: string, secao: SecaoDFC, bloco: BlocoDFC, texto: string, ordem: number) => {
    let l = linhas.get(chave)
    if (!l) { l = { chave, secao, bloco, texto, valores: zeros(), ordem }; linhas.set(chave, l) }
    return l
  }
  const somar = (l: LinhaDFC, t: number, v: number) => { l.valores[t] += v }

  const classificar = (c: ContaDFC): Classificado | null => {
    const item = itemMap.get(c.idBpDre)
    const papel = c.idDfc != null ? papelMap.get(c.idDfc) : item?.idDfc != null ? papelMap.get(item.idDfc) : undefined
    if (dreSet.has(c.idBpDre)) {
      if (papel?.sigla === 'AJ_BAIXA_ATIVO') return { tipo: 'res', ajuste: 'BAIXA' }
      if (papel?.sigla === 'AJ_NAO_CAIXA') return { tipo: 'res', ajuste: 'NAO_CAIXA' }
      if (c.idIndicador != null && siglasInd.get(c.idIndicador) === 'DEPRECIACAO_AMORT') return { tipo: 'res', ajuste: 'DEP' }
      if (item?.idIndicador != null && siglasInd.get(item.idIndicador) === 'EQUIVALENCIA') return { tipo: 'res', ajuste: 'EQ' }
      return { tipo: 'res' }
    }
    if (plSet.has(c.idBpDre) || !c.subgrupo) return null   // PL entra pela DMPL
    const ativo = isAtivoSg(c.subgrupo)
    const lado = ativo ? 'ativo' : 'passivo'
    const sigla = papel?.sigla ?? null
    if (sigla === 'CAIXA') return { tipo: 'caixa' }
    if (!sigla || papel?.uso !== 'bp') semPapel.add(item?.desc ?? c.conta)
    switch (sigla) {
      case 'INV_IMOBILIZADO': return { tipo: 'bp', chave: 'inv:imob' }
      case 'INV_PARTICIPACAO': return { tipo: 'bp', chave: 'inv:part' }
      case 'INVESTIMENTO': return { tipo: 'bp', chave: `inv:item:${c.idBpDre}` }
      case 'FINANCIAMENTO': return { tipo: 'bp', chave: `fin:item:${c.idBpDre}` }
      case 'LIGADAS': return { tipo: 'bp', chave: ativo ? `inv:item:${c.idBpDre}` : `fin:item:${c.idBpDre}` }
      default: return { tipo: 'bp', chave: `op:${lado}:${c.idBpDre}` }   // OPERACIONAL e sem papel
    }
  }

  const criarLinhaBP = (chave: string) => {
    const [sec, tipo, id] = chave.split(':')
    const idItem = Number(id)
    const desc = itemMap.get(idItem)?.desc ?? '—'
    const ordemItem = indice.get(idItem) ?? 1000 + idItem
    if (chave === 'inv:imob') return linha(chave, 'INV', 'itens', 'Aquisição de imobilizado e intangível', ORDEM_FIXA[chave])
    if (chave === 'inv:part') return linha(chave, 'INV', 'itens', 'Investimentos em participações', ORDEM_FIXA[chave])
    if (sec === 'op') return linha(chave, 'OP', tipo as BlocoDFC, desc, ordemItem)
    return linha(chave, sec === 'inv' ? 'INV' : 'FIN', 'itens', desc, 100 + ordemItem)
  }

  // saldos por ponto: linha → soma (sinal do balancete: ativo D+, demais C+)
  type Soma = { bp: Map<string, number>; caixa: number; res: Map<string, number> }
  const somas: Soma[] = pontos.map(p => {
    const mapa = new Map(p.contas.map(c => [c.conta, c]))
    const s: Soma = { bp: new Map(), caixa: 0, res: new Map() }
    for (const b of p.saldos) {
      const c = mapa.get(b.conta)
      if (!c) continue
      const cl = classificar(c)
      if (!cl) continue
      if (cl.tipo === 'caixa') s.caixa += b.saldo_atual
      else if (cl.tipo === 'bp') {
        // variação com o sinal do caixa: aumento de ativo consome caixa, de passivo gera
        const k = cl.chave!
        const sinal = c.subgrupo && isAtivoSg(c.subgrupo) ? -1 : 1
        s.bp.set(k, (s.bp.get(k) ?? 0) + sinal * b.saldo_atual)
      } else if (cl.ajuste) {
        if (cl.ajuste === 'NAO_CAIXA') naoCaixaSemDefinicao.add(c.conta)
        else s.res.set(cl.ajuste, (s.res.get(cl.ajuste) ?? 0) + b.saldo_atual)
      }
    }
    return s
  })

  const resultado = zeros(), caixaInicio = zeros(), caixaFim = zeros()
  for (let t = 0; t < nT; t++) {
    const a = somas[t], b = somas[t + 1]
    const mesmoAno = pontos[t].periodo.ano === pontos[t + 1].periodo.ano
    const trD = dmpl.trechos[t]
    resultado[t] = trD?.resultado ?? 0
    caixaInicio[t] = cents(a.caixa)
    caixaFim[t] = cents(b.caixa)

    // variação dos itens de BP
    for (const k of new Set([...a.bp.keys(), ...b.bp.keys()])) {
      somar(criarLinhaBP(k), t, (b.bp.get(k) ?? 0) - (a.bp.get(k) ?? 0))
    }

    // ajustes sem caixa (resultado do trecho, com o sinal trocado) e as contrapartidas
    const doTrecho = (k: string) => (b.res.get(k) ?? 0) - (mesmoAno ? a.res.get(k) ?? 0 : 0)
    const mapa = mapas[t] ?? null
    const mp = mapa?.completo ? mapa : null
    const rotTrecho = `${pontos[t].periodo.mes}/${pontos[t].periodo.ano} → ${pontos[t + 1].periodo.mes}/${pontos[t + 1].periodo.ano}`
    if (mapa && !mp && mapa.mesesFaltando.length < mesesNoTrecho(pontos[t].periodo, pontos[t + 1].periodo)) {
      avisos.push(`O mapa do imobilizado de ${rotTrecho} não fecha (mês sem razão, lançamento a revisar ou diferença com o balancete): a DFC usou só os saldos para o imobilizado.`)
    }
    let dep = -doTrecho('DEP'), baixa = -doTrecho('BAIXA')
    if (mp && ehZero(dep)) dep = mp.dfc.depreciacao
    if (mp && ehZero(baixa)) baixa = mp.dfc.residualBaixado
    const ajSemCaixa: [string, string, number, string][] = [
      ['op:aj:dep', 'Depreciação e amortização', dep, 'inv:imob'],
      ['op:aj:baixa', 'Valor residual de ativo imobilizado e intangível baixado', baixa, 'inv:imob'],
      ['op:aj:eq', 'Equivalência patrimonial', -doTrecho('EQ'), 'inv:part'],
    ]
    for (const [k, texto, v, contra] of ajSemCaixa) {
      if (ehZero(v)) continue
      somar(linha(k, 'OP', 'ajustes', texto, ORDEM_FIXA[k]), t, v)
      somar(criarLinhaBP(contra), t, -v)
    }

    // com o mapa fechado: a aquisição de imobilizado vem do razão; o resto (intangível,
    // adições sem desembolso, diferenças) fica numa linha própria, para a soma fechar
    if (mp) {
      const lImob = criarLinhaBP('inv:imob')
      const total = lImob.valores[t]
      const aq = -mp.dfc.aquisicao
      lImob.valores[t] = 0
      somar(linha('inv:imob:aq', 'INV', 'itens', 'Aquisição de imobilizado', ORDEM_FIXA['inv:imob:aq']), t, aq)
      somar(linha('inv:intang', 'INV', 'itens', 'Aquisição de intangível e outros', ORDEM_FIXA['inv:intang']), t, total - aq)
      if (!ehZero(mp.dfc.aquisicaoSemCaixa)) {
        avisos.push(`Adições de imobilizado sem desembolso de ${fmt(mp.dfc.aquisicaoSemCaixa)} em ${rotTrecho} (FINAME, permuta): estão em "Aquisição de intangível e outros". Lance um ajuste na DFC tirando-as do investimento e da atividade da contrapartida.`)
      }
    }

    // movimentações do PL (DMPL): cada uma na atividade informada
    if (trD) {
      const totalPL = (v: Record<number, number>) => Object.values(v).reduce((s, x) => s + x, 0)
      let semAtividade = 0
      trD.movs.forEach((m, i) => {
        const v = totalPL(m.valores)
        if (ehZero(v)) return
        const at = m.atividade ?? null
        if (at === 'SEM_CAIXA') {
          avisos.push(`"${m.descricao}" (DMPL) foi marcada sem efeito no caixa, mas muda o PL em ${fmt(v)}: a DFC não fecha. Informe a atividade.`)
          return
        }
        if (at == null) { semAtividade += v; return }
        const sec: SecaoDFC = at === 'OPERACIONAL' ? 'OP' : at === 'INVESTIMENTO' ? 'INV' : 'FIN'
        const k = `${sec.toLowerCase()}:pl:${normal(m.descricao)}`
        somar(linha(k, sec, sec === 'OP' ? 'ajustes' : 'itens', m.descricao, sec === 'OP' ? 20 : 200 + i), t, v)
      })
      if (!ehZero(semAtividade)) {
        avisos.push('Há movimentação da DMPL sem o efeito no caixa informado: saiu em "Outras variações do patrimônio líquido".')
      }
      const plOutras = semAtividade + totalPL(trD.outras)
      if (!ehZero(plOutras)) somar(linha('op:aj:pl', 'OP', 'ajustes', 'Outras variações do patrimônio líquido', ORDEM_FIXA['op:aj:pl']), t, plOutras)
    }

    // reclassificações lançadas na tela
    ;(ajustes[t] ?? []).forEach((aj, i) => {
      const partes: [SecaoDFC, number][] = [['OP', aj.operacional], ['INV', aj.investimento], ['FIN', aj.financiamento]]
      for (const [sec, v] of partes) {
        if (ehZero(v)) continue
        const k = `${sec.toLowerCase()}:aj:${normal(aj.descricao)}`
        somar(linha(k, sec, 'itens', aj.descricao, 500 + i), t, v)
      }
    })
  }

  // ordem: na seção operacional, ajustes → ativo → passivo → itens; nas outras, por ordem
  const ordemBloco: Record<BlocoDFC, number> = { ajustes: 0, ativo: 1, passivo: 2, itens: 3 }
  const lista = [...linhas.values()]
    .map(l => ({ ...l, valores: l.valores.map(cents) }))
    .filter(l => l.valores.some(v => !ehZero(v)))
    .sort((x, y) => ordemBloco[x.bloco] - ordemBloco[y.bloco] || x.ordem - y.ordem || x.texto.localeCompare(y.texto))

  const soma = (f: (l: LinhaDFC) => boolean) => zeros().map((_, t) => cents(lista.filter(f).reduce((s, l) => s + l.valores[t], 0)))
  const totalOp = soma(l => l.secao === 'OP').map((v, t) => cents(v + resultado[t]))
  const total: Record<SecaoDFC, number[]> = { OP: totalOp, INV: soma(l => l.secao === 'INV'), FIN: soma(l => l.secao === 'FIN') }
  const resultadoAjustado = soma(l => l.secao === 'OP' && l.bloco === 'ajustes').map((v, t) => cents(v + resultado[t]))
  const variacao = zeros().map((_, t) => cents(total.OP[t] + total.INV[t] + total.FIN[t]))
  const diferenca = zeros().map((_, t) => cents(caixaFim[t] - caixaInicio[t] - variacao[t]))

  if (nT < 1) avisos.push('A DFC precisa de dois períodos diferentes.')
  if (!papeis.some(p => p.sigla === 'CAIXA')) avisos.push('O catálogo da DFC não tem o papel CAIXA (§1-N).')
  if (semPapel.size > 0) {
    avisos.push(`Itens sem papel na DFC, tratados como operacionais: ${[...semPapel].sort().join(', ')} (tela BP/DRE, campo "Papel na DFC").`)
  }
  if (naoCaixaSemDefinicao.size > 0) {
    avisos.push('Há contas de resultado marcadas como "outros ajustes sem efeito no caixa": esse papel ainda não tem contrapartida no cálculo e foi ignorado. Use os ajustes da DFC.')
  }
  for (const a of dmpl.avisos) if (a.includes('cruza o ano')) avisos.push(a)
  if (diferenca.some(d => !ehZero(d))) {
    avisos.push('A DFC não fecha com a variação do caixa e equivalentes em algum trecho (linha "Diferença" na tela).')
  }

  return {
    trechos: pontos.slice(1).map((p, i) => ({ inicio: pontos[i].periodo, fim: p.periodo })),
    resultado, linhas: lista, total, resultadoAjustado, variacao, caixaInicio, caixaFim, diferenca,
    avisos: [...new Set(avisos)],
  }
}

function mesesNoTrecho(a: PeriodoDMPL, b: PeriodoDMPL): number {
  return (b.ano - a.ano) * 12 + (b.mes - a.mes)
}

function fmt(v: number): string {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Título no padrão do modelo: exercícios findos nos fins dos trechos. */
export function tituloDFC(d: DFCResult): string {
  const fins = d.trechos.map(t => dataExtensoDMPL(t.fim))
  const base = 'Demonstração do Fluxo de Caixa'
  if (fins.length >= 2) return `${base} dos exercícios findos em ${fins.slice(0, -1).join(', ')} e ${fins[fins.length - 1]}`
  if (fins.length === 1) return `${base} do exercício findo em ${fins[0]}`
  return base
}

/** Linha da DFC já na ordem de apresentação (a tela e a impressão usam a mesma lista). */
export interface LinhaApresDFC {
  tipo: 'titulo' | 'valor' | 'item' | 'subtotal' | 'total' | 'final' | 'espaco' | 'diferenca'
  texto: string
  valores: number[]
  recuo?: 0 | 1
}

/**
 * Estrutura do modelo: operacionais (resultado, ajustes e subtotal, variação no ativo e no
 * passivo, outros), investimento, financiamento, variação do caixa e a conferência com os
 * saldos. A linha "Diferença" só aparece quando não fecha (e não é impressa).
 */
export function apresentacaoDFC(d: DFCResult): LinhaApresDFC[] {
  const n = d.trechos.length
  const vazio = Array(n).fill(0) as number[]
  const out: LinhaApresDFC[] = []
  const titulo = (texto: string, recuo: 0 | 1 = 0) => out.push({ tipo: 'titulo', texto, valores: vazio, recuo })
  const espaco = () => out.push({ tipo: 'espaco', texto: '', valores: vazio })
  const de = (s: SecaoDFC, bloco?: BlocoDFC) => d.linhas.filter(l => l.secao === s && (!bloco || l.bloco === bloco))
  const itens = (ls: LinhaDFC[]) => { for (const l of ls) out.push({ tipo: 'item', texto: l.texto, valores: l.valores }) }

  titulo('Atividades operacionais')
  out.push({ tipo: 'valor', texto: 'Resultado do exercício', valores: d.resultado })
  const ajustes = de('OP', 'ajustes')
  if (ajustes.length > 0) {
    titulo('Ajustes para reconciliar o resultado do exercício')
    itens(ajustes)
    out.push({ tipo: 'subtotal', texto: '', valores: d.resultadoAjustado })
  }
  const blocosOp: [BlocoDFC, string][] = [['ativo', 'Variação no ativo'], ['passivo', 'Variação no passivo'], ['itens', 'Outros']]
  for (const [bloco, nome] of blocosOp) {
    const ls = de('OP', bloco)
    if (ls.length === 0) continue
    titulo(nome)
    itens(ls)
  }
  out.push({ tipo: 'total', texto: 'Fluxo de caixa das atividades operacionais', valores: d.total.OP })
  espaco()
  const secao = (s: SecaoDFC, nome: string, nomeTotal: string) => {
    titulo(nome, 1)
    itens(de(s))
    out.push({ tipo: 'total', texto: nomeTotal, valores: d.total[s] })
    espaco()
  }
  secao('INV', 'Atividades de investimento', 'Fluxo de caixa das atividades de investimento')
  secao('FIN', 'Atividades de financiamento', 'Fluxo de caixa das atividades de financiamento')
  out.push({ tipo: 'total', texto: 'Variação do caixa e equivalentes de caixa', valores: d.variacao })
  espaco()
  out.push({ tipo: 'valor', texto: 'Caixa e equivalentes no início do exercício', valores: d.caixaInicio })
  out.push({ tipo: 'valor', texto: 'Caixa e equivalentes no final do exercício', valores: d.caixaFim })
  out.push({ tipo: 'final', texto: rotuloVariacaoCaixa(d), valores: d.trechos.map((_, t) => cents(d.caixaFim[t] - d.caixaInicio[t])) })
  if (d.diferenca.some(v => !ehZero(v))) out.push({ tipo: 'diferenca', texto: 'Diferença (não fecha)', valores: d.diferenca })
  return out
}

/** "Aumento", "Diminuição" ou "Aumento (diminuição)" do caixa, conforme os sinais. */
export function rotuloVariacaoCaixa(d: DFCResult): string {
  const v = d.trechos.map((_, t) => d.caixaFim[t] - d.caixaInicio[t])
  if (v.length > 0 && v.every(x => x < 0)) return 'Diminuição no caixa e equivalentes de caixa'
  if (v.every(x => x >= 0)) return 'Aumento no caixa e equivalentes de caixa'
  return 'Aumento (diminuição) no caixa e equivalentes de caixa'
}
