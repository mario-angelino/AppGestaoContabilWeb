// Detalhamento de linhas da nota de quadro (Fase 25, DATABASE.md §1-P).
//
// Uma linha do quadro (classificação de nota ou wrapper, num subgrupo) abre em sub-linhas
// nomeadas abaixo do quadro. Cada sub-linha é um conjunto de contas do plano escolhidas entre
// as que compõem o saldo da linha. Fecha quando toda conta com saldo (final ou inicial) está
// numa sub-linha — aí o total do detalhe é o da linha nos dois períodos.
import { supabase } from './supabase'
import type { NotaQuadro, NotaQuadroLinha, NotaWrapper, PlanoItem } from './dfUtils'

export interface DetalheItem {
  descricao: string
  contas: string[]   // dígitos
}

export interface DetalheGravado {
  id: number
  idNota: number
  idSubgrupo: number
  idClassNe: number | null
  idWrapper: number | null
  titulo: string
  itens: DetalheItem[]
}

/** Conta que compõe o saldo da linha, com o saldo nos dois períodos (contribuição à linha). */
export interface ContaCandidata {
  digitos: string
  conta: string      // como no plano (final, ou inicial se só existir lá)
  final: number
  inicial: number
}

export interface LinhaDetalhavel {
  idSubgrupo: number
  idClassNe: number | null
  idWrapper: number | null
}

/** Contexto para somar as contas de uma linha (o mesmo do `computeNotaQuadros`). */
export interface CtxDetalhe {
  planoItensFinal: PlanoItem[]
  bItemsFinal: { conta: string; saldo_atual: number }[]
  planoItensInicial?: PlanoItem[]
  bItemsInicial?: { conta: string; saldo_atual: number }[]
  wrappers: NotaWrapper[]
  allowedBpDreId?: number
}

export const QUADRO_LIVRE_SG = -777
const dig = (c: string) => c.replace(/\D/g, '')
const r2 = (n: number) => Math.round(n * 100) / 100 || 0
export const chaveLinha = (l: LinhaDetalhavel) =>
  `${l.idSubgrupo}|${l.idClassNe != null ? `n${l.idClassNe}` : `w${l.idWrapper}`}`

/** A linha do quadro pode ser detalhada? (classificação ou wrapper, fora do quadro livre) */
export function linhaDetalhavel(q: NotaQuadro, l: NotaQuadroLinha): LinhaDetalhavel | null {
  if (q.subgrupo.id === QUADRO_LIVRE_SG || l.isBlank || l.isCalculado) return null
  if (l.isWrapper && l.idNotaWrapper != null) return { idSubgrupo: q.subgrupo.id, idClassNe: null, idWrapper: l.idNotaWrapper }
  if (l.idClassNotaExplicativa != null) return { idSubgrupo: q.subgrupo.id, idClassNe: l.idClassNotaExplicativa, idWrapper: null }
  return null
}

// ── Dados ───────────────────────────────────────────────────────────────────

export async function fetchDetalhesNotas(idsNota: number[]): Promise<DetalheGravado[]> {
  if (!idsNota.length) return []
  const { data, error } = await supabase
    .from('nota_detalhe')
    .select('id, id_nota_explicativa_bp_dre, id_class_subgrupo, id_class_nota_explicativa, id_nota_wrapper, titulo, nota_detalhe_item(id, descricao, ordem, nota_detalhe_conta(conta))')
    .in('id_nota_explicativa_bp_dre', idsNota)
  if (error) throw error
  return (data ?? []).map(d => ({
    id: d.id,
    idNota: d.id_nota_explicativa_bp_dre,
    idSubgrupo: d.id_class_subgrupo,
    idClassNe: d.id_class_nota_explicativa,
    idWrapper: d.id_nota_wrapper,
    titulo: d.titulo,
    itens: [...(d.nota_detalhe_item ?? [])]
      .sort((a, b) => a.ordem - b.ordem)
      .map(i => ({ descricao: i.descricao, contas: (i.nota_detalhe_conta ?? []).map(c => c.conta) })),
  }))
}

/** Regrava o detalhe da linha (lista vazia = exclui). */
export async function salvarDetalhe(idNota: number, linha: LinhaDetalhavel, titulo: string, itens: DetalheItem[]): Promise<void> {
  const { error } = await supabase.rpc('fn_nota_detalhe_salvar', {
    p_id_nota: idNota,
    p_id_subgrupo: linha.idSubgrupo,
    p_id_class_ne: linha.idClassNe as number,
    p_id_wrapper: linha.idWrapper as number,
    p_id_bp_dre: null as unknown as number,
    p_titulo: titulo.trim().slice(0, 120),
    p_itens: itens.map(i => ({ descricao: i.descricao.trim().slice(0, 120), contas: [...new Set(i.contas.map(dig))] })),
  })
  if (error) throw error
}

/** Copia os detalhes de uma nota para outra (cópia de nota para outro período/empresa). */
export async function copiarDetalhes(idOrigem: number, idDestino: number): Promise<void> {
  const dets = await fetchDetalhesNotas([idOrigem])
  for (const d of dets) {
    await salvarDetalhe(idDestino, { idSubgrupo: d.idSubgrupo, idClassNe: d.idClassNe, idWrapper: d.idWrapper }, d.titulo, d.itens)
  }
}

// ── Cálculo ─────────────────────────────────────────────────────────────────

/** Contas que compõem o saldo da linha, casadas pelos dígitos entre os dois períodos. */
export function contasDaLinha(linha: LinhaDetalhavel, ctx: CtxDetalhe): ContaCandidata[] {
  let sinais: Map<number, number>
  if (linha.idWrapper != null) {
    const w = ctx.wrappers.find(x => x.id === linha.idWrapper)
    sinais = new Map((w?.operandos ?? []).map(o => [o.idClassNotaExplicativa, o.sinal]))
  } else {
    sinais = new Map([[linha.idClassNe!, 1]])
  }
  const out = new Map<string, ContaCandidata>()
  const somar = (plano: PlanoItem[], saldos: { conta: string; saldo_atual: number }[], campo: 'final' | 'inicial') => {
    const bMap = new Map(saldos.map(b => [b.conta, Number(b.saldo_atual)]))
    for (const pi of plano) {
      if (pi.id_class_subgrupo !== linha.idSubgrupo || pi.id_class_nota_explicativa == null) continue
      const s = sinais.get(pi.id_class_nota_explicativa)
      if (s == null) continue
      if (ctx.allowedBpDreId != null && pi.id_class_bp_dre !== ctx.allowedBpDreId) continue
      const d = dig(pi.conta)
      let c = out.get(d)
      if (!c) { c = { digitos: d, conta: pi.conta, final: 0, inicial: 0 }; out.set(d, c) }
      c[campo] += (bMap.get(pi.conta) ?? 0) * s
    }
  }
  somar(ctx.planoItensFinal, ctx.bItemsFinal, 'final')
  if (ctx.planoItensInicial && ctx.bItemsInicial) somar(ctx.planoItensInicial, ctx.bItemsInicial, 'inicial')
  return [...out.values()]
    .map(c => ({ ...c, final: r2(c.final), inicial: r2(c.inicial) }))
    .sort((a, b) => a.digitos.localeCompare(b.digitos))
}

export interface ResultadoDetalhe {
  itens: { descricao: string; final: number; inicial: number }[]
  totalFinal: number
  totalInicial: number
  /** contas com saldo que não estão em nenhuma sub-linha */
  semItem: ContaCandidata[]
  /** contas em mais de uma sub-linha */
  repetidas: string[]
  fecha: boolean
}

export function calcularDetalhe(itens: DetalheItem[], candidatas: ContaCandidata[]): ResultadoDetalhe {
  const porDig = new Map(candidatas.map(c => [c.digitos, c]))
  const usadas = new Map<string, number>()
  const linhas = itens.map(i => {
    let f = 0, ini = 0
    for (const conta of new Set(i.contas.map(dig))) {
      usadas.set(conta, (usadas.get(conta) ?? 0) + 1)
      const c = porDig.get(conta)
      if (c) { f += c.final; ini += c.inicial }
    }
    return { descricao: i.descricao, final: r2(f), inicial: r2(ini) }
  })
  const semItem = candidatas.filter(c => (c.final !== 0 || c.inicial !== 0) && !usadas.has(c.digitos))
  const repetidas = [...usadas].filter(([, n]) => n > 1).map(([c]) => c)
  const totalFinal = r2(linhas.reduce((s, l) => s + l.final, 0))
  const totalInicial = r2(linhas.reduce((s, l) => s + l.inicial, 0))
  const nomesOk = itens.length > 0 && itens.every(i => i.descricao.trim() && i.contas.length > 0)
  return { itens: linhas, totalFinal, totalInicial, semItem, repetidas, fecha: nomesOk && semItem.length === 0 && repetidas.length === 0 }
}

// ── Apresentação: letras (a), (b)… e blocos abaixo do quadro ───────────────

export interface BlocoDetalhe {
  letra: string
  titulo: string
  itens: { descricao: string; final: number; inicial: number }[]
  totalFinal: number
  totalInicial: number
  /** o detalhe não fecha mais com a linha (conta nova com saldo, conta tirada da linha) */
  naoFecha: boolean
  /** linhas do quadro que o bloco detalha (índices em `quadros`) e o sinal com que entram */
  origens?: { qi: number; li: number; k: 1 | -1 }[]
}

const letraDe = (i: number) => {
  let s = '', n = i
  do { s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26) - 1 } while (n >= 0)
  return s
}

/** "Total de bancos conta movimento" (primeira letra minúscula, como no modelo). */
export const rotuloTotalDetalhe = (titulo: string) => `Total de ${titulo.charAt(0).toLowerCase()}${titulo.slice(1)}`

/**
 * Põe as letras nas linhas detalhadas (cópia dos quadros) e monta os blocos, na ordem das
 * linhas. `agrupado` = os quadros vão ser mesclados (C/NC, A/P): a mesma linha em subgrupos
 * diferentes vira um bloco só, somando as sub-linhas de mesmo nome.
 */
export function montarDetalhes(
  quadros: NotaQuadro[], detalhes: DetalheGravado[], ctx: CtxDetalhe, agrupado: boolean,
): { quadros: NotaQuadro[]; blocos: BlocoDetalhe[] } {
  if (!detalhes.length) return { quadros, blocos: [] }
  const porChave = new Map(detalhes.map(d => [chaveLinha(d), d]))
  const temInicial = !!(ctx.planoItensInicial && ctx.bItemsInicial)
  const blocos: (BlocoDetalhe & { chave: string })[] = []
  const chaveAgr = (ld: LinhaDetalhavel) => (agrupado ? (ld.idClassNe != null ? `n${ld.idClassNe}` : `w${ld.idWrapper}`) : chaveLinha(ld))
  // agrupado: a mesma linha sem detalhe em outro subgrupo deixa o bloco sem fechar com a linha mesclada
  const comDetalhe = new Set(detalhes.map(d => chaveAgr(d)))
  const faltaSubgrupo = new Set<string>()
  const novos = quadros.map((q, qi) => ({
    ...q,
    linhas: q.linhas.map((l, li) => {
      const ld = linhaDetalhavel(q, l)
      const det = ld ? porChave.get(chaveLinha(ld)) : undefined
      if (ld && !det && agrupado && comDetalhe.has(chaveAgr(ld)) && (l.saldoFinal !== 0 || (l.saldoInicial ?? 0) !== 0)) {
        faltaSubgrupo.add(chaveAgr(ld))
      }
      if (!ld || !det) return l
      const cand = contasDaLinha(ld, ctx)
      const res = calcularDetalhe(det.itens, cand)
      // nota com sinais: a linha pode estar com o sinal trocado (contribuição)
      const brutoF = cand.reduce((s, c) => s + c.final, 0)
      const k = brutoF !== 0 && Math.sign(l.saldoFinal) === -Math.sign(brutoF) ? -1 : 1
      const ch = chaveAgr(ld)
      let b = blocos.find(x => x.chave === ch)
      if (!b) {
        b = { chave: ch, letra: letraDe(blocos.length), titulo: det.titulo, itens: [], totalFinal: 0, totalInicial: 0, naoFecha: false, origens: [] }
        blocos.push(b)
      }
      b.origens!.push({ qi, li, k: k as 1 | -1 })
      for (const it of res.itens) {
        const ex = b.itens.find(x => x.descricao.trim().toLowerCase() === it.descricao.trim().toLowerCase())
        if (ex) { ex.final += k * it.final; ex.inicial += k * it.inicial }
        else b.itens.push({ descricao: it.descricao, final: k * it.final, inicial: k * it.inicial })
      }
      b.totalFinal += k * res.totalFinal
      b.totalInicial += k * res.totalInicial
      if (!res.fecha) b.naoFecha = true
      return { ...l, desc_ne: `${l.desc_ne} (${b.letra})` }
    }),
  }))
  return {
    quadros: novos,
    blocos: blocos.map(({ chave, ...b }) => ({
      ...b,
      naoFecha: b.naoFecha || faltaSubgrupo.has(chave),
      totalFinal: r2(b.totalFinal),
      totalInicial: temInicial ? r2(b.totalInicial) : 0,
      itens: b.itens.map(i => ({ ...i, final: r2(i.final), inicial: r2(i.inicial) })),
    })),
  }
}

/** O bloco como um quadro (para reaproveitar os renderizadores de tela, PDF e Word). */
export function blocoComoQuadro(b: BlocoDetalhe, temInicial: boolean): NotaQuadro {
  return {
    subgrupo: { id: -888, sigla_subgrupo: '', desc_subgrupo: null },
    linhas: b.itens.map(i => ({ desc_ne: i.descricao, saldoFinal: i.final, ...(temInicial ? { saldoInicial: i.inicial } : {}) })),
    subtotalFinal: b.totalFinal,
    subtotalInicial: temInicial ? b.totalInicial : undefined,
    rotuloSubtotal: rotuloTotalDetalhe(b.titulo),
  }
}
