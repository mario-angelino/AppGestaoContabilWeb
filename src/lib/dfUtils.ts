export const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

export function fmtMoeda(v: number, decimals = 2): string {
  const abs = Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return v < 0 ? `(${abs})` : abs
}

export function periodoLabel(p: { mes: number; ano: number }): string {
  const ultimoDia = new Date(p.ano, p.mes, 0).getDate()
  return `${String(ultimoDia).padStart(2, '0')}/${String(p.mes).padStart(2, '0')}/${p.ano}`
}

export interface SubgrupoVal {
  id: number
  sigla_subgrupo: string
  desc_subgrupo: string | null
}

export interface BpDreSubgrupoLink {
  id: number
  indice: number | null
  id_class_bp_dre: number
  id_class_subgrupo: number
  class_bp_dre: { id: number; desc_bp_dre: string } | null
  class_subgrupo: SubgrupoVal | null
}

export interface PlanoItem {
  conta: string
  reduzido: number
  id_class_bp_dre: number | null
  id_class_subgrupo: number | null
  id_class_nota_explicativa: number | null
  class_bp_dre: { id: number; desc_bp_dre: string } | null
  class_subgrupo: { id: number; sigla_subgrupo: string; desc_subgrupo: string | null } | null
  class_nota_explicativa: { id: number; desc_ne: string } | null
}

export interface CampoCalculadoOperando {
  idClassBpDre: number | null
  idCampoCalculadoRef: number | null
  sinal: 1 | -1
}

export interface CampoCalculado {
  id: number
  nome: string
  tipoDf: 'DRE' | 'BP'
  flIndentado: boolean
  operandos: CampoCalculadoOperando[]
}

export interface NotaWrapperOperando {
  idClassNotaExplicativa: number
  sinal: 1 | -1
}

export interface NotaWrapper {
  id: number
  descricao: string
  operandos: NotaWrapperOperando[]
}

/** Operando de uma linha calculada da DRE: id do item, ou −(id do campo) para outro campo. */
export interface OperandoCalc { id: number; sinal: number }

export interface GrupoVal {
  subgrupo: SubgrupoVal
  itens: { id: number; desc_bp_dre: string; saldo: number; isCalculada?: boolean; isIndentado?: boolean; operandos?: OperandoCalc[] }[]
  subtotal: number
}

export interface CalcDFResult {
  gruposResultado: GrupoVal[]
  gruposBP: GrupoVal[]
  totalResultado: number
  totalAtivo: number
  totalPassivoEPL: number
}

export function isResultadoSg(sg: SubgrupoVal): boolean {
  return (
    sg.sigla_subgrupo.toUpperCase() === 'RESULTADO' ||
    (sg.desc_subgrupo ?? '').toUpperCase() === 'RESULTADO'
  )
}

export function isPLSg(sg: SubgrupoVal): boolean {
  const s = sg.sigla_subgrupo.toUpperCase()
  const d = (sg.desc_subgrupo ?? '').toLowerCase()
  return s === 'PL' || d.includes('patrimônio') || d.includes('patrimonio')
}

export function isAtivoSg(sg: SubgrupoVal): boolean {
  const d = (sg.desc_subgrupo ?? '').toLowerCase()
  const s = sg.sigla_subgrupo.toUpperCase()
  return d.includes('ativo') || s === 'AC' || s === 'ANC'
}

type DFItemMapped = { id: number; desc_bp_dre: string; saldo: number; isCalculada?: boolean; isIndentado?: boolean; operandos?: OperandoCalc[] }

function injetarCamposCalculados(
  items: DFItemMapped[],
  campos: CampoCalculado[],
  saldoBase: Map<number, number>
): DFItemMapped[] {
  if (campos.length === 0) return items
  const result = [...items]
  const saldoCampo = new Map<number, number>()
  const resolved = new Set<number>()

  let iter = 0
  while (resolved.size < campos.length && iter <= campos.length) {
    iter++
    for (const campo of campos) {
      if (resolved.has(campo.id)) continue
      const allDepsResolved = campo.operandos.every(op =>
        op.idCampoCalculadoRef == null || resolved.has(op.idCampoCalculadoRef)
      )
      if (!allDepsResolved) continue

      let saldo = 0
      for (const op of campo.operandos) {
        if (op.idClassBpDre != null) {
          saldo += (saldoBase.get(op.idClassBpDre) ?? 0) * op.sinal
        } else if (op.idCampoCalculadoRef != null) {
          saldo += (saldoCampo.get(op.idCampoCalculadoRef) ?? 0) * op.sinal
        }
      }
      saldoCampo.set(campo.id, saldo)

      // posição: após o último item que seja operando deste campo
      let insertAfter = result.length - 1
      for (let i = 0; i < result.length; i++) {
        const item = result[i]
        if (!item.isCalculada && campo.operandos.some(op => op.idClassBpDre === item.id)) {
          insertAfter = i
        }
        if (item.isCalculada) {
          // id negativo: -(campoId)
          const campoId = -item.id
          if (campo.operandos.some(op => op.idCampoCalculadoRef === campoId)) {
            insertAfter = i
          }
        }
      }

      // operandos guardados para a impressão refazer a linha com os valores arredondados
      const operandos: OperandoCalc[] = campo.operandos
        .filter(op => op.idClassBpDre != null || op.idCampoCalculadoRef != null)
        .map(op => ({ id: op.idClassBpDre != null ? op.idClassBpDre : -(op.idCampoCalculadoRef as number), sinal: op.sinal }))
      result.splice(insertAfter + 1, 0, { id: -(campo.id), desc_bp_dre: campo.nome, saldo, isCalculada: true, operandos })
      resolved.add(campo.id)
    }
  }

  // Mark items that belong to indented calculated fields
  const indentedCampoIds = new Set<number>()
  const indentedBpDreIds = new Set<number>()
  for (const campo of campos) {
    if (!campo.flIndentado) continue
    indentedCampoIds.add(campo.id)
    for (const op of campo.operandos) {
      if (op.idClassBpDre != null) indentedBpDreIds.add(op.idClassBpDre)
    }
  }
  if (indentedCampoIds.size === 0) return result

  return result.map(item => {
    if (item.isCalculada && indentedCampoIds.has(-item.id)) return { ...item, isIndentado: true }
    if (!item.isCalculada && indentedBpDreIds.has(item.id)) return { ...item, isIndentado: true }
    return item
  })
}

export function calcularDF(
  bItems: { conta: string; saldo_atual: number }[],
  planoItens: PlanoItem[],
  links: BpDreSubgrupoLink[],
  camposCalculados: CampoCalculado[] = []
): CalcDFResult {
  // ── Passo 1: classificar itens do N:N em três categorias ──────────────
  const dreSet = new Set<number>()
  const plSet = new Set<number>()

  type Entry = { bpId: number; desc: string; indice: number | null }
  const dreEntriesMap = new Map<number, Entry>()
  const plEntriesMap = new Map<number, Entry>()
  let plSubgrupo: SubgrupoVal | null = null
  const indiceMapBP = new Map<string, number | null>()

  for (const link of links) {
    if (!link.class_bp_dre || !link.class_subgrupo) continue
    if (isResultadoSg(link.class_subgrupo)) {
      dreSet.add(link.id_class_bp_dre)
      if (!dreEntriesMap.has(link.id_class_bp_dre))
        dreEntriesMap.set(link.id_class_bp_dre, { bpId: link.id_class_bp_dre, desc: link.class_bp_dre.desc_bp_dre, indice: link.indice })
    } else if (isPLSg(link.class_subgrupo)) {
      plSet.add(link.id_class_bp_dre)
      plSubgrupo = link.class_subgrupo
      if (!plEntriesMap.has(link.id_class_bp_dre))
        plEntriesMap.set(link.id_class_bp_dre, { bpId: link.id_class_bp_dre, desc: link.class_bp_dre.desc_bp_dre, indice: link.indice })
    } else {
      indiceMapBP.set(`${link.id_class_subgrupo}|${link.id_class_bp_dre}`, link.indice)
    }
  }

  // ── Passo 2: mapear conta → { bpId, sgId } ───────────────────────────
  type ItemClass = { bpId: number; sgId: number | null }
  const itemClassMap = new Map<string, ItemClass>()
  for (const pi of planoItens) {
    if (!pi.id_class_bp_dre) continue
    itemClassMap.set(pi.conta, { bpId: pi.id_class_bp_dre, sgId: pi.id_class_subgrupo })
  }

  // ── Passo 3: acumular saldos ──────────────────────────────────────────
  const saldoDRE = new Map<number, number>()
  const saldoPL = new Map<number, number>()
  const saldoBP = new Map<string, number>()

  for (const item of bItems) {
    const cls = itemClassMap.get(item.conta)
    if (!cls) continue
    if (dreSet.has(cls.bpId)) {
      saldoDRE.set(cls.bpId, (saldoDRE.get(cls.bpId) ?? 0) + item.saldo_atual)
    } else if (plSet.has(cls.bpId)) {
      saldoPL.set(cls.bpId, (saldoPL.get(cls.bpId) ?? 0) + item.saldo_atual)
    } else if (cls.sgId !== null) {
      const key = `${cls.sgId}|${cls.bpId}`
      saldoBP.set(key, (saldoBP.get(key) ?? 0) + item.saldo_atual)
    }
  }

  // ── Passo 4: seção RESULTADO ──────────────────────────────────────────
  const sortEntries = (a: Entry, b: Entry) => {
    if (a.indice != null && b.indice != null) return a.indice - b.indice
    if (a.indice != null) return -1
    if (b.indice != null) return 1
    return a.desc.localeCompare(b.desc)
  }
  const dreItems = Array.from(dreEntriesMap.values()).sort(sortEntries)
  const dreItemsBase = dreItems.map(d => ({ id: d.bpId, desc_bp_dre: d.desc, saldo: saldoDRE.get(d.bpId) ?? 0 }))
  const camposDRE = camposCalculados.filter(c => c.tipoDf === 'DRE')
  const dreItemsWithCalc = injetarCamposCalculados(dreItemsBase, camposDRE, saldoDRE)
  // subtotal exclui linhas calculadas para não duplicar valores no totalResultado
  const gruposResultado: GrupoVal[] = dreItemsWithCalc.length > 0 ? [{
    subgrupo: { id: -1, sigla_subgrupo: 'RESULTADO', desc_subgrupo: null },
    itens: dreItemsWithCalc,
    subtotal: dreItemsWithCalc.filter(i => !i.isCalculada).reduce((acc, d) => acc + d.saldo, 0),
  }] : []

  // ── Passo 5: seção PL ─────────────────────────────────────────────────
  const plItems = Array.from(plEntriesMap.values()).sort(sortEntries)
  const grupoPL: GrupoVal | null = plSubgrupo && plItems.length > 0 ? {
    subgrupo: plSubgrupo,
    itens: plItems.map(p => ({ id: p.bpId, desc_bp_dre: p.desc, saldo: saldoPL.get(p.bpId) ?? 0 })),
    subtotal: plItems.reduce((acc, p) => acc + (saldoPL.get(p.bpId) ?? 0), 0),
  } : null

  // ── Passo 6: seção AC/ANC/PC/PNC ─────────────────────────────────────
  type BpDreRow = { id: number; desc_bp_dre: string; saldo: number; indice: number | null }
  const grupoMapBP = new Map<number, { subgrupo: SubgrupoVal; itensMap: Map<number, BpDreRow>; subtotal: number }>()

  for (const pi of planoItens) {
    if (!pi.id_class_bp_dre || !pi.id_class_subgrupo || !pi.class_bp_dre || !pi.class_subgrupo) continue
    if (dreSet.has(pi.id_class_bp_dre) || plSet.has(pi.id_class_bp_dre)) continue

    const compositeKey = `${pi.id_class_subgrupo}|${pi.id_class_bp_dre}`
    if (!grupoMapBP.has(pi.id_class_subgrupo))
      grupoMapBP.set(pi.id_class_subgrupo, { subgrupo: pi.class_subgrupo, itensMap: new Map(), subtotal: 0 })
    const g = grupoMapBP.get(pi.id_class_subgrupo)!
    if (!g.itensMap.has(pi.id_class_bp_dre)) {
      const saldo = saldoBP.get(compositeKey) ?? 0
      g.itensMap.set(pi.id_class_bp_dre, { id: pi.id_class_bp_dre, desc_bp_dre: pi.class_bp_dre.desc_bp_dre, saldo, indice: indiceMapBP.get(compositeKey) ?? null })
      g.subtotal += saldo
    }
  }

  const gruposBP: GrupoVal[] = []
  for (const g of grupoMapBP.values()) {
    const sorted = Array.from(g.itensMap.values()).sort((a, b) => {
      if (a.indice != null && b.indice != null) return a.indice - b.indice
      if (a.indice != null) return -1
      if (b.indice != null) return 1
      return a.desc_bp_dre.localeCompare(b.desc_bp_dre)
    })
    gruposBP.push({ subgrupo: g.subgrupo, itens: sorted.map(({ id, desc_bp_dre, saldo }) => ({ id, desc_bp_dre, saldo })), subtotal: g.subtotal })
  }
  gruposBP.sort((a, b) => a.subgrupo.sigla_subgrupo.localeCompare(b.subgrupo.sigla_subgrupo))
  if (grupoPL) gruposBP.push(grupoPL)

  // ── Totais ────────────────────────────────────────────────────────────
  const totalResultado = gruposResultado[0]?.subtotal ?? 0
  let totalAtivo = 0
  let totalPassivoEPL = 0
  for (const g of gruposBP) {
    if (isAtivoSg(g.subgrupo)) totalAtivo += g.subtotal
    else totalPassivoEPL += g.subtotal
  }
  totalPassivoEPL += totalResultado

  return { gruposResultado, gruposBP, totalResultado, totalAtivo, totalPassivoEPL }
}

// ── Notas explicativas ──────────────────────────────────────────────────────

export interface NotaQuadroLinha {
  idClassNotaExplicativa?: number  // undefined para linhas de wrapper/calculado/branco
  idClassBpDre?: number            // definido para linhas de class_bp_dre (quadro livre)
  idNotaWrapper?: number           // definido para linhas de wrapper
  idNotaCampo?: number             // definido para linhas de campo calculado
  isWrapper?: boolean
  isCalculado?: boolean            // linha de campo calculado (negrito)
  isBlank?: boolean                // linha em branco (separador visual)
  sinalPrefixo?: 1 | -1            // (+)/(−) na frente da conta (quando fl_mostrar_sinais)
  ordem?: number                   // posição escolhida pelo usuário (quadro comum); o agrupado também segue
  desc_ne: string
  saldoFinal: number
  saldoInicial?: number
}

/** Chave da linha no mapa de ordem do quadro: `ne:<id_class_ne>` ou `w:<id_wrapper>`. */
export function chaveOrdemLinha(l: { isWrapper?: boolean; idNotaWrapper?: number; idClassNotaExplicativa?: number }): string | undefined {
  if (l.isWrapper && l.idNotaWrapper != null) return `w:${l.idNotaWrapper}`
  if (l.idClassNotaExplicativa != null) return `ne:${l.idClassNotaExplicativa}`
  return undefined
}

/** Reordena as linhas pela ordem escolhida (estável: sem posição fica no fim, na ordem de antes). */
function ordenarLinhas(linhas: NotaQuadroLinha[], ordemLinhas: Map<string, number>): NotaQuadroLinha[] {
  const pos = (l: NotaQuadroLinha) => { const k = chaveOrdemLinha(l); return k != null ? ordemLinhas.get(k) : undefined }
  return linhas
    .map((l, i) => ({ l: { ...l, ordem: pos(l) }, i }))
    .sort((a, b) => (a.l.ordem ?? Infinity) - (b.l.ordem ?? Infinity) || a.i - b.i)
    .map(x => x.l)
}

export interface NotaQuadro {
  subgrupo: SubgrupoVal
  linhas: NotaQuadroLinha[]
  subtotalFinal: number
  subtotalInicial?: number
  ocultarSubtotal?: boolean // true quando há campo calculado (o fechamento fica no campo)
  rotuloSubtotal?: string   // texto do rodapé (bloco de detalhe: "Total de …"); padrão vazio/"Subtotal {sigla}"
}

/** Descrição da linha com o prefixo de sinal "(+) "/"(−) " quando aplicável. */
export function descComSinal(l: NotaQuadroLinha): string {
  const p = l.sinalPrefixo === 1 ? '(+) ' : l.sinalPrefixo === -1 ? '(−) ' : ''
  return p + l.desc_ne
}

// ── Campos calculados da nota (linha negrito = soma de operandos com sinal) ──

export interface NotaCampoOperando {
  idClassNotaExplicativa?: number | null // operando = linha class_ne da nota
  idClassBpDre?: number | null           // operando = linha class_bp_dre (quadro livre)
  idNotaCampoRef?: number | null         // operando = outro campo calculado
  flResultadoExercicio?: boolean         // operando = resultado do exercício (total da DRE)
  sinal: 1 | -1
}

export interface NotaCampo {
  id: number
  descricao: string
  ordem: number | null
  flLinhaBrancoDepois: boolean
  operandos: NotaCampoOperando[]
}

/**
 * Injeta os campos calculados nas linhas de um quadro. Cada campo é resolvido quando
 * todos os seus operandos estão disponíveis **neste quadro** (linha class_ne presente
 * ou campo referenciado já injetado) e é inserido **após seu último operando** — mesma
 * regra de `injetarCamposCalculados` das DFs. `flLinhaBrancoDepois` insere uma linha
 * em branco logo após. Campos cujos operandos não pertencem a este quadro são ignorados.
 */
function injetarCamposNota(
  linhas: NotaQuadroLinha[],
  campos: NotaCampo[],
  hasInicial: boolean,
  resultadoDreFinal: number,
  resultadoDreInicial: number,
): { linhas: NotaQuadroLinha[]; ocultarSubtotal: boolean } {
  if (campos.length === 0) return { linhas, ocultarSubtotal: false }

  const baseByNe = new Map<number, NotaQuadroLinha>()
  const baseByBp = new Map<number, NotaQuadroLinha>()
  for (const l of linhas) {
    if (l.idClassNotaExplicativa != null) baseByNe.set(l.idClassNotaExplicativa, l)
    if (l.idClassBpDre != null) baseByBp.set(l.idClassBpDre, l)
  }

  const ordenados = [...campos].sort((a, b) => {
    if (a.ordem != null && b.ordem != null) return a.ordem - b.ordem
    if (a.ordem != null) return -1
    if (b.ordem != null) return 1
    return a.id - b.id
  })

  const result = [...linhas]
  const placed = new Map<number, { saldoFinal: number; saldoInicial: number }>()
  const done = new Set<number>()

  let progress = true
  while (progress) {
    progress = false
    for (const campo of ordenados) {
      if (done.has(campo.id)) continue
      if (campo.operandos.length === 0) continue

      // resolvível neste quadro? todo operando class_ne presente e todo ref já injetado
      // (operando de resultado do exercício é sempre resolvível — vem da DRE)
      let ok = true
      for (const op of campo.operandos) {
        if (op.flResultadoExercicio) continue
        if (op.idClassNotaExplicativa != null) {
          if (!baseByNe.has(op.idClassNotaExplicativa)) { ok = false; break }
        } else if (op.idClassBpDre != null) {
          if (!baseByBp.has(op.idClassBpDre)) { ok = false; break }
        } else if (op.idNotaCampoRef != null) {
          if (!placed.has(op.idNotaCampoRef)) { ok = false; break }
        }
      }
      if (!ok) continue

      let sf = 0, si = 0
      for (const op of campo.operandos) {
        let vF = 0, vI = 0
        if (op.flResultadoExercicio) {
          vF = resultadoDreFinal; vI = resultadoDreInicial
        } else if (op.idClassNotaExplicativa != null) {
          const bl = baseByNe.get(op.idClassNotaExplicativa)!
          vF = bl.saldoFinal; vI = bl.saldoInicial ?? 0
        } else if (op.idClassBpDre != null) {
          const bl = baseByBp.get(op.idClassBpDre)!
          vF = bl.saldoFinal; vI = bl.saldoInicial ?? 0
        } else if (op.idNotaCampoRef != null) {
          const pv = placed.get(op.idNotaCampoRef)!
          vF = pv.saldoFinal; vI = pv.saldoInicial
        }
        sf += vF * op.sinal; si += vI * op.sinal
      }
      placed.set(campo.id, { saldoFinal: sf, saldoInicial: si })
      done.add(campo.id)
      progress = true

      // posição: após o último operando presente em `result`. Se o campo não tem
      // nenhum operando-linha (ex.: só resultado do exercício), vai para o topo (-1).
      let insertAfter = -1
      for (let i = 0; i < result.length; i++) {
        const l = result[i]
        if (l.idClassNotaExplicativa != null && campo.operandos.some(op => op.idClassNotaExplicativa === l.idClassNotaExplicativa)) insertAfter = i
        if (l.idClassBpDre != null && campo.operandos.some(op => op.idClassBpDre === l.idClassBpDre)) insertAfter = i
        if (l.isCalculado && l.idNotaCampo != null && campo.operandos.some(op => op.idNotaCampoRef === l.idNotaCampo)) insertAfter = i
      }

      const calcLine: NotaQuadroLinha = {
        idNotaCampo: campo.id,
        isCalculado: true,
        desc_ne: campo.descricao,
        saldoFinal: sf,
        ...(hasInicial ? { saldoInicial: si } : {}),
      }
      const toInsert: NotaQuadroLinha[] = [calcLine]
      if (campo.flLinhaBrancoDepois) {
        toInsert.push({ isBlank: true, desc_ne: '', saldoFinal: 0, ...(hasInicial ? { saldoInicial: 0 } : {}) })
      }
      result.splice(insertAfter + 1, 0, ...toInsert)
    }
  }

  return { linhas: result, ocultarSubtotal: done.size > 0 }
}

function somarPorSubgrupoNota(
  classNotaExplicativaIds: Set<number>,
  planoItens: PlanoItem[],
  bItems: { conta: string; saldo_atual: number }[],
  allowedBpDreId?: number
): Map<string, number> {
  const bMap = new Map(bItems.map(b => [b.conta, b.saldo_atual]))
  const saldoMap = new Map<string, number>()
  for (const pi of planoItens) {
    if (pi.id_class_nota_explicativa == null || !classNotaExplicativaIds.has(pi.id_class_nota_explicativa)) continue
    if (pi.id_class_subgrupo == null) continue
    if (allowedBpDreId != null && pi.id_class_bp_dre !== allowedBpDreId) continue
    const key = `${pi.id_class_subgrupo}|${pi.id_class_nota_explicativa}`
    saldoMap.set(key, (saldoMap.get(key) ?? 0) + (bMap.get(pi.conta) ?? 0))
  }
  return saldoMap
}

/**
 * Monta os quadros de uma nota explicativa: 1 quadro por subgrupo (AC/ANC/PC/PNC/...)
 * em que algum item vinculado tenha saldo no período final ou inicial. Cada linha do
 * quadro corresponde a um item de `class_nota_explicativa` vinculado à nota.
 *
 * `allowedSubgrupoIds`, quando informado, restringe os quadros aos subgrupos
 * vinculados ao `class_bp_dre` da nota (via `class_bp_dre_subgrupo`) — necessário
 * porque um mesmo `class_nota_explicativa` pode aparecer em subgrupos de mais de
 * um item de BP/DRE.
 */
export function computeNotaQuadros(
  classNotaExplicativaIds: number[],
  planoItensFinal: PlanoItem[],
  bItemsFinal: { conta: string; saldo_atual: number }[],
  planoItensInicial?: PlanoItem[],
  bItemsInicial?: { conta: string; saldo_atual: number }[],
  allowedSubgrupoIds?: Set<number>,
  wrappers?: NotaWrapper[],
  allowedBpDreId?: number,
  campos?: NotaCampo[],
  mostrarSinais?: boolean,
  resultadoDreFinal = 0,
  resultadoDreInicial = 0,
  ordemLinhas?: Map<string, number>
): NotaQuadro[] {
  const idsSet = new Set(classNotaExplicativaIds)
  const saldoFinalMap = somarPorSubgrupoNota(idsSet, planoItensFinal, bItemsFinal, allowedBpDreId)
  const hasInicial = !!(planoItensInicial && bItemsInicial)
  const saldoInicialMap = hasInicial
    ? somarPorSubgrupoNota(idsSet, planoItensInicial!, bItemsInicial!, allowedBpDreId)
    : new Map<string, number>()

  // pares (subgrupo, nota) que existem estruturalmente no plano de contas (qualquer período)
  const sgInfo = new Map<number, SubgrupoVal>()
  const neInfo = new Map<number, string>()
  const pairsBySg = new Map<number, Set<number>>()

  for (const pi of [...planoItensFinal, ...(planoItensInicial ?? [])]) {
    if (pi.id_class_nota_explicativa == null || !idsSet.has(pi.id_class_nota_explicativa)) continue
    if (pi.id_class_subgrupo == null || !pi.class_subgrupo) continue
    if (allowedSubgrupoIds && !allowedSubgrupoIds.has(pi.id_class_subgrupo)) continue
    if (allowedBpDreId != null && pi.id_class_bp_dre !== allowedBpDreId) continue
    sgInfo.set(pi.id_class_subgrupo, pi.class_subgrupo)
    if (pi.class_nota_explicativa) neInfo.set(pi.id_class_nota_explicativa, pi.class_nota_explicativa.desc_ne)
    if (!pairsBySg.has(pi.id_class_subgrupo)) pairsBySg.set(pi.id_class_subgrupo, new Set())
    pairsBySg.get(pi.id_class_subgrupo)!.add(pi.id_class_nota_explicativa)
  }

  const quadros: NotaQuadro[] = []
  for (const [sgId, neIds] of pairsBySg) {
    const linhas: NotaQuadroLinha[] = Array.from(neIds).map(neId => ({
      idClassNotaExplicativa: neId,
      desc_ne: neInfo.get(neId) ?? '',
      saldoFinal: saldoFinalMap.get(`${sgId}|${neId}`) ?? 0,
      saldoInicial: hasInicial ? (saldoInicialMap.get(`${sgId}|${neId}`) ?? 0) : undefined,
    }))
    const subtotalFinal = linhas.reduce((acc, l) => acc + l.saldoFinal, 0)
    const subtotalInicial = hasInicial ? linhas.reduce((acc, l) => acc + (l.saldoInicial ?? 0), 0) : undefined
    const temSaldo = subtotalFinal !== 0 || (subtotalInicial ?? 0) !== 0
    if (!temSaldo) continue
    quadros.push({ subgrupo: sgInfo.get(sgId)!, linhas, subtotalFinal, subtotalInicial })
  }

  // ── Wrappers ───────────────────────────────────────────────────────────
  if (wrappers && wrappers.length > 0) {
    const allWrapperNeIds = new Set(wrappers.flatMap(v => v.operandos.map(op => op.idClassNotaExplicativa)))
    const saldoFinalV = somarPorSubgrupoNota(allWrapperNeIds, planoItensFinal, bItemsFinal, allowedBpDreId)
    const saldoInicialV = hasInicial
      ? somarPorSubgrupoNota(allWrapperNeIds, planoItensInicial!, bItemsInicial!, allowedBpDreId)
      : new Map<string, number>()

    // subgrupos relevantes para os wrappers
    const sgInfoWrapper = new Map<number, SubgrupoVal>()
    for (const pi of [...planoItensFinal, ...(planoItensInicial ?? [])]) {
      if (pi.id_class_nota_explicativa == null || !allWrapperNeIds.has(pi.id_class_nota_explicativa)) continue
      if (pi.id_class_subgrupo == null || !pi.class_subgrupo) continue
      if (allowedSubgrupoIds && !allowedSubgrupoIds.has(pi.id_class_subgrupo)) continue
      if (allowedBpDreId != null && pi.id_class_bp_dre !== allowedBpDreId) continue
      sgInfoWrapper.set(pi.id_class_subgrupo, pi.class_subgrupo)
    }

    for (const v of wrappers) {
      for (const [sgId, sg] of sgInfoWrapper) {
        let sf = 0
        let si = 0
        for (const op of v.operandos) {
          const k = `${sgId}|${op.idClassNotaExplicativa}`
          sf += (saldoFinalV.get(k) ?? 0) * op.sinal
          si += hasInicial ? (saldoInicialV.get(k) ?? 0) * op.sinal : 0
        }
        if (sf === 0 && si === 0) continue

        let quadro = quadros.find(q => q.subgrupo.id === sgId)
        if (!quadro) {
          quadro = { subgrupo: sg, linhas: [], subtotalFinal: 0, subtotalInicial: hasInicial ? 0 : undefined }
          quadros.push(quadro)
        }
        quadro.linhas.push({
          idNotaWrapper: v.id,
          isWrapper: true,
          desc_ne: v.descricao,
          saldoFinal: sf,
          ...(hasInicial ? { saldoInicial: si } : {}),
        })
        quadro.subtotalFinal += sf
        if (hasInicial && quadro.subtotalInicial != null) quadro.subtotalInicial += si
      }
    }
  }

  quadros.sort((a, b) => a.subgrupo.sigla_subgrupo.localeCompare(b.subgrupo.sigla_subgrupo))

  // ordem escolhida pelo usuário (antes dos campos calculados, que se posicionam após seus operandos)
  if (ordemLinhas && ordemLinhas.size > 0) {
    for (const q of quadros) q.linhas = ordenarLinhas(q.linhas, ordemLinhas)
  }

  if (campos && campos.length > 0) {
    for (const q of quadros) {
      const { linhas, ocultarSubtotal } = injetarCamposNota(q.linhas, campos, hasInicial, resultadoDreFinal, resultadoDreInicial)
      q.linhas = linhas
      q.ocultarSubtotal = ocultarSubtotal
    }
    if (mostrarSinais) aplicarSinaisContribuicao(quadros, campos)
  }

  return quadros
}

/**
 * Prefixa (+)/(−) e converte cada linha-operando para a **contribuição** (valor × sinal do
 * operando) no primeiro campo que a referencia. Vale para operandos class_ne e class_bp_dre.
 * Chamado **após** a injeção dos campos (cujo valor já foi computado a partir do bruto).
 */
function aplicarSinaisContribuicao(quadros: NotaQuadro[], campos: NotaCampo[]): void {
  const sinalNe = new Map<number, 1 | -1>()
  const sinalBp = new Map<number, 1 | -1>()
  for (const campo of campos) {
    for (const op of campo.operandos) {
      if (op.idClassNotaExplicativa != null && !sinalNe.has(op.idClassNotaExplicativa)) sinalNe.set(op.idClassNotaExplicativa, op.sinal)
      if (op.idClassBpDre != null && !sinalBp.has(op.idClassBpDre)) sinalBp.set(op.idClassBpDre, op.sinal)
    }
  }
  for (const q of quadros) {
    for (const l of q.linhas) {
      if (l.isCalculado || l.isBlank) continue
      const os = l.idClassNotaExplicativa != null ? sinalNe.get(l.idClassNotaExplicativa)
        : l.idClassBpDre != null ? sinalBp.get(l.idClassBpDre) : undefined
      if (os == null) continue
      l.saldoFinal = os * l.saldoFinal
      if (l.saldoInicial != null) l.saldoInicial = os * l.saldoInicial
      const rep = l.saldoFinal !== 0 ? l.saldoFinal : (l.saldoInicial ?? 0)
      // sinal = sinal da contribuição (soma/subtrai do total). Quando a contribuição é
      // exatamente 0, o valor não revela a direção — usamos o sinal do operando: itens
      // "adicionados de volta" (operando −, ex.: despesa negativa readicionada) exibem (+).
      l.sinalPrefixo = rep > 0 ? 1 : rep < 0 ? -1 : (os === 1 ? -1 : 1)
    }
  }
}

/** Linha selecionada de um quadro livre, na ordem definida pelo usuário. */
export interface LinhaLivre {
  tipo: 'bpdre' | 'ne'
  id: number // id_class_bp_dre (bpdre) ou id_class_nota_explicativa (ne)
}

/**
 * Quadro **livre** (nota `tipo='quadro'` sem `class_bp_dre`): uma lista plana **ordenada**
 * (`linhasLivre`) onde cada linha é uma **class_bp_dre** ou uma **class_ne**, com valor =
 * Σ saldo das contas daquele item. Sem agrupamento por subgrupo. Suporta campos calculados
 * (inclusive operando "resultado do exercício") e a exibição de sinais. Base da nota de
 * EBITDA. A ordem é exatamente a de `linhasLivre` (campos calculados são injetados após ela).
 * Retorna `[]` se não houver nenhuma linha.
 */
export function computeQuadroLivre(
  linhasLivre: LinhaLivre[],
  planoItensFinal: PlanoItem[],
  bItemsFinal: { conta: string; saldo_atual: number }[],
  planoItensInicial?: PlanoItem[],
  bItemsInicial?: { conta: string; saldo_atual: number }[],
  campos: NotaCampo[] = [],
  mostrarSinais = false,
  resultadoDreFinal = 0,
  resultadoDreInicial = 0,
  nomesNe?: Map<number, string>,
  nomesBp?: Map<number, string>,
): NotaQuadro[] {
  const hasInicial = !!(planoItensInicial && bItemsInicial)
  const bMapF = new Map(bItemsFinal.map(b => [b.conta, b.saldo_atual]))
  const bMapI = new Map((bItemsInicial ?? []).map(b => [b.conta, b.saldo_atual]))

  // dedup defensivo: uma linha por (tipo,id), preservando a ordem
  const vistos = new Set<string>()
  const linhasUnicas: LinhaLivre[] = []
  for (const l of linhasLivre) {
    const k = `${l.tipo}:${l.id}`
    if (vistos.has(k)) continue
    vistos.add(k)
    linhasUnicas.push(l)
  }

  const linhas: NotaQuadroLinha[] = []

  for (const ll of linhasUnicas) {
    let desc = ''
    let sf = 0, si = 0
    const bater = (pi: PlanoItem) => ll.tipo === 'bpdre' ? pi.id_class_bp_dre === ll.id : pi.id_class_nota_explicativa === ll.id
    const descDe = (pi: PlanoItem) => ll.tipo === 'bpdre' ? (pi.class_bp_dre?.desc_bp_dre ?? '') : (pi.class_nota_explicativa?.desc_ne ?? '')
    for (const pi of planoItensFinal) {
      if (!bater(pi)) continue
      if (!desc) desc = descDe(pi)
      sf += bMapF.get(pi.conta) ?? 0
    }
    if (hasInicial) for (const pi of planoItensInicial!) {
      if (!bater(pi)) continue
      if (!desc) desc = descDe(pi)
      si += bMapI.get(pi.conta) ?? 0
    }
    // fallback do nome: linha sem conta classificada no plano ainda deve exibir o rótulo
    if (!desc) desc = (ll.tipo === 'bpdre' ? nomesBp?.get(ll.id) : nomesNe?.get(ll.id)) ?? ''
    linhas.push(ll.tipo === 'bpdre'
      ? { idClassBpDre: ll.id, desc_ne: desc, saldoFinal: sf, ...(hasInicial ? { saldoInicial: si } : {}) }
      : { idClassNotaExplicativa: ll.id, desc_ne: desc, saldoFinal: sf, ...(hasInicial ? { saldoInicial: si } : {}) })
  }

  const subgrupo: SubgrupoVal = { id: -777, sigla_subgrupo: 'LIVRE', desc_subgrupo: null }
  const subtotalFinal = linhas.reduce((a, l) => a + l.saldoFinal, 0)
  const subtotalInicial = hasInicial ? linhas.reduce((a, l) => a + (l.saldoInicial ?? 0), 0) : undefined
  const quadro: NotaQuadro = { subgrupo, linhas, subtotalFinal, subtotalInicial }

  if (campos.length > 0) {
    const { linhas: novas, ocultarSubtotal } = injetarCamposNota(quadro.linhas, campos, hasInicial, resultadoDreFinal, resultadoDreInicial)
    quadro.linhas = novas
    quadro.ocultarSubtotal = ocultarSubtotal
    if (mostrarSinais) aplicarSinaisContribuicao([quadro], campos)
  }

  return quadro.linhas.length > 0 ? [quadro] : []
}

/**
 * Soma o saldo_atual do balancete para todas as contas do plano onde:
 *   - id_class_bp_dre === bpDreId
 *   - id_class_nota_explicativa está em neItemIds
 *   - id_class_subgrupo === sgId (quando fornecido — usado em itens de BP para isolar o grupo)
 *
 * Para itens de DRE, omitir sgId para somar todas as contas do bp_dre independente do subgrupo.
 */
export function calcSaldoNE(
  bpDreId: number,
  neItemIds: number[],
  planoItens: PlanoItem[],
  bItems: { conta: string; saldo_atual: number }[],
  sgId?: number,
): number {
  const bMap = new Map(bItems.map(b => [b.conta, b.saldo_atual]))
  const neSet = new Set(neItemIds)
  let total = 0
  for (const pi of planoItens) {
    if (pi.id_class_bp_dre !== bpDreId) continue
    if (sgId !== undefined && pi.id_class_subgrupo !== sgId) continue
    if (pi.id_class_nota_explicativa == null || !neSet.has(pi.id_class_nota_explicativa)) continue
    total += bMap.get(pi.conta) ?? 0
  }
  return total
}

// ── Agrupamento de quadro (circulante + não circulante do mesmo lado) ────────

function isCirculanteSg(sg: SubgrupoVal): boolean {
  const s = sg.sigla_subgrupo.toUpperCase()
  return s === 'AC' || s === 'PC'
}
function isNaoCirculanteSg(sg: SubgrupoVal): boolean {
  const s = sg.sigla_subgrupo.toUpperCase()
  return s === 'ANC' || s === 'PNC'
}

export type ModoAgrupamento = 'nenhum' | 'cnc' | 'ap'

/** C/NC: todos os subgrupos do mesmo lado (AC/ANC ou PC/PNC) e com saldo no circulante e no não circulante. */
export function podeAgruparCNC(quadros: NotaQuadro[]): boolean {
  if (quadros.length < 2) return false
  const siglas = quadros.map(q => q.subgrupo.sigla_subgrupo.toUpperCase())
  const todosAtivo = siglas.every(s => s === 'AC' || s === 'ANC')
  const todosPassivo = siglas.every(s => s === 'PC' || s === 'PNC')
  if (!todosAtivo && !todosPassivo) return false
  const temCirc = quadros.some(q => isCirculanteSg(q.subgrupo))
  const temNaoCirc = quadros.some(q => isNaoCirculanteSg(q.subgrupo))
  return temCirc && temNaoCirc
}

/** A/P: o quadro tem valores tanto no ativo (AC/ANC) quanto no passivo (PC/PNC). */
export function podeAgruparAP(quadros: NotaQuadro[]): boolean {
  if (quadros.length < 2) return false
  const siglas = quadros.map(q => q.subgrupo.sigla_subgrupo.toUpperCase())
  const temAtivo = siglas.some(s => s === 'AC' || s === 'ANC')
  const temPassivo = siglas.some(s => s === 'PC' || s === 'PNC')
  return temAtivo && temPassivo
}

export interface QuadroAgrupadoRodape {
  label: string
  inicial?: number
  final: number
  isTotal?: boolean // linha de fechamento (Total no C/NC, Líquido no A/P)
}

export interface QuadroAgrupadoRender {
  linhas: NotaQuadroLinha[] // uma por class_ne/wrapper, valor = soma dos subgrupos
  totalFinal: number
  totalInicial?: number
  rodape: QuadroAgrupadoRodape[]
}

/** Monta o quadro agrupado (mescla linhas + segrega o rodapé) para o modo escolhido. */
export function montarQuadroAgrupado(quadros: NotaQuadro[], modo: 'cnc' | 'ap'): QuadroAgrupadoRender {
  const hasInicial = quadros.some(q => q.subtotalInicial != null)
  const map = new Map<string, NotaQuadroLinha>()
  const ordem: string[] = []
  for (const q of quadros) {
    for (const l of q.linhas) {
      if (l.isBlank || l.isCalculado) continue // campos calculados/brancos não entram no agrupamento
      const key = l.isWrapper ? `w-${l.idNotaWrapper}` : `n-${l.idClassNotaExplicativa}`
      const ex = map.get(key)
      if (ex) {
        ex.saldoFinal += l.saldoFinal
        if (hasInicial) ex.saldoInicial = (ex.saldoInicial ?? 0) + (l.saldoInicial ?? 0)
      } else {
        map.set(key, { ...l, saldoInicial: hasInicial ? (l.saldoInicial ?? 0) : undefined })
        ordem.push(key)
      }
    }
  }
  // com ordem escolhida, a linha que só existe no 2º subgrupo vai para a sua posição (não para o fim)
  const linhas = ordem.map(k => map.get(k)!)
    .map((l, i) => ({ l, i }))
    .sort((a, b) => (a.l.ordem ?? Infinity) - (b.l.ordem ?? Infinity) || a.i - b.i)
    .map(x => x.l)
  const totalFinal = linhas.reduce((a, l) => a + l.saldoFinal, 0)
  const totalInicial = hasInicial ? linhas.reduce((a, l) => a + (l.saldoInicial ?? 0), 0) : undefined

  if (modo === 'cnc') {
    let cF = 0, cI = 0, ncF = 0, ncI = 0
    for (const q of quadros) {
      if (isNaoCirculanteSg(q.subgrupo)) { ncF += q.subtotalFinal; ncI += q.subtotalInicial ?? 0 }
      else { cF += q.subtotalFinal; cI += q.subtotalInicial ?? 0 }
    }
    return {
      linhas, totalFinal, totalInicial,
      rodape: [
        { label: 'No circulante', inicial: hasInicial ? cI : undefined, final: cF },
        { label: 'No não circulante', inicial: hasInicial ? ncI : undefined, final: ncF },
        { label: 'Total', inicial: hasInicial ? cI + ncI : undefined, final: cF + ncF, isTotal: true },
      ],
    }
  }
  // modo === 'ap'
  let aF = 0, aI = 0, pF = 0, pI = 0
  for (const q of quadros) {
    if (isAtivoSg(q.subgrupo)) { aF += q.subtotalFinal; aI += q.subtotalInicial ?? 0 }
    else { pF += q.subtotalFinal; pI += q.subtotalInicial ?? 0 }
  }
  return {
    linhas, totalFinal, totalInicial,
    rodape: [
      { label: 'No ativo', inicial: hasInicial ? aI : undefined, final: aF },
      { label: 'No passivo', inicial: hasInicial ? pI : undefined, final: pF },
      { label: 'Líquido', inicial: hasInicial ? aI - pI : undefined, final: aF - pF, isTotal: true },
    ],
  }
}

// ── Nota explicativa de investimentos ───────────────────────────────────────

/**
 * Saldo do investimento na investidora = Σ saldo_atual das contas marcadas como
 * ATIVO menos Σ das marcadas como PASSIVO, lido do balancete da investidora.
 * Usado para os Saldos inicial/final da sub-nota "Movimentação dos investimentos".
 */
export function calcSaldoInvestimento(
  contas: { conta: string; lado: 'ATIVO' | 'PASSIVO' }[],
  bItems: { conta: string; saldo_atual: number }[],
): number {
  const bMap = new Map(bItems.map(b => [b.conta, b.saldo_atual]))
  let total = 0
  for (const c of contas) {
    const v = bMap.get(c.conta) ?? 0
    total += c.lado === 'ATIVO' ? v : -v
  }
  return total
}

export interface TotaisInvestida {
  ativo: number          // total do ativo (AC + ANC)
  passivo: number        // passivo exigível (PC + PNC)
  pl: number             // PL + resultado do exercício (PL inclui o resultado)
  receitaLiquida: number // valor do campo calculado de Receita Líquida (0 se não configurado)
  resultado: number      // resultado do exercício (DRE)
}

/**
 * Extrai os totais da fotografia de uma investida a partir do seu `CalcDFResult`
 * (gerado por `calcularDF` sobre o balancete da própria investida).
 *
 * `idClassBpDreReceitaLiquida` é o id da `class_bp_dre` "Receita operacional líquida";
 * seu valor aparece como uma linha real da DRE em `gruposResultado[0].itens`
 * (id positivo = id da própria class_bp_dre).
 */
export function extrairTotaisInvestida(
  calc: CalcDFResult,
  idClassBpDreReceitaLiquida: number | null,
): TotaisInvestida {
  let passivo = 0
  let pl = 0
  for (const g of calc.gruposBP) {
    if (isAtivoSg(g.subgrupo)) continue
    if (isPLSg(g.subgrupo)) { pl += g.subtotal; continue }
    passivo += g.subtotal // PC + PNC (tudo que não é ativo nem PL)
  }
  pl += calc.totalResultado // PL inclui o resultado do exercício da investida

  let receitaLiquida = 0
  if (idClassBpDreReceitaLiquida != null) {
    const linha = calc.gruposResultado[0]?.itens.find(i => i.id === idClassBpDreReceitaLiquida)
    receitaLiquida = linha?.saldo ?? 0
  }

  return { ativo: calc.totalAtivo, passivo, pl, receitaLiquida, resultado: calc.totalResultado }
}
