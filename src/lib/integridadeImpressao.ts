// Integridade dos valores impressos nas DFs e NEs (ver arredondamento.ts).
//
// Cada documento declara os seus saldos e somas no Arredondador, em fases:
//   1. DRE e BP (a base: nada depois muda estes valores)
//   2. DMPL e DFC (o saldo do PL e o resultado vêm do BP e da DRE)
//   3. Notas explicativas (o total de cada quadro é a linha do BP/DRE)
// Depois de resolver, cada estrutura é copiada com os valores ajustados (múltiplos exatos
// da unidade impressa). Os layouts continuam iguais: as somas que eles fazem por conta
// própria (totais de coluna, agrupamentos) já fecham, porque somam valores ajustados.
import { isAtivoSg, isPLSg, isResultadoSg, periodoLabel, type CalcDFResult, type GrupoVal, type NotaCampo, type NotaQuadro, type NotaQuadroLinha } from './dfUtils'
import { Arredondador, type Divergencia, type Escala } from './arredondamento'
import { SEM_COLUNA, type DMPLResult } from './dmpl'
import type { DFCResult } from './dfc'
import type { NotaParaImpressao } from './gerarNotasExport'
import type { MovMapa, TrechoMapa } from './imobilizado'
import { QUADRO_LIVRE_SG, type BlocoDetalhe } from './notaDetalhe'

export interface Per { ano: number; mes: number }

const pc = (p: Per) => String(p.ano * 100 + p.mes)
const rot = (p: Per) => periodoLabel(p)

const kRes = (p: string) => `res|${p}`
const kDre = (id: number, p: string) => `dre|${id}|${p}`
const kBp = (sg: number, id: number, p: string) => `bp|${sg}|${id}|${p}`
const kSg = (sg: number, p: string) => `sg|${sg}|${p}`
const kPlt = (p: string) => `plt|${p}`
const kTa = (p: string) => `ta|${p}`
const kTp = (p: string) => `tp|${p}`

const nomeSg = (g: GrupoVal) => (g.subgrupo.desc_subgrupo || g.subgrupo.sigla_subgrupo).toLowerCase()

// ── DRE e BP (fase 1) ──────────────────────────────────────────────────────

function modelarDF(ar: Arredondador, df: CalcDFResult, per: Per): void {
  const p = pc(per)
  const r = rot(per)
  ar.valor(kRes(p), df.totalResultado, `DRE, resultado do exercício (${r})`)
  ar.raiz(kRes(p))   // o resultado da DRE sai exato; o BP distribui o PL em volta dele
  const dre = df.gruposResultado[0]
  if (dre) {
    const folhas = dre.itens.filter(i => !i.isCalculada)
    for (const it of folhas) ar.valor(kDre(it.id, p), it.saldo, `DRE, ${it.desc_bp_dre} (${r})`)
    if (folhas.length) ar.acumulada(kRes(p), folhas.map(i => kDre(i.id, p)), `DRE (${r}): soma das linhas e resultado do exercício`)
  }

  const ativo: string[] = []
  const passivo: string[] = []
  let temPL = false
  for (const g of df.gruposBP) {
    const sg = g.subgrupo.id
    const itens = g.itens.map(it => ar.valor(kBp(sg, it.id, p), it.saldo, `BP, ${it.desc_bp_dre} (${r})`))
    if (isPLSg(g.subgrupo)) {
      temPL = true
      ar.valor(kPlt(p), g.subtotal + df.totalResultado, `BP, total do patrimônio líquido (${r})`)
      ar.soma(kPlt(p), [...itens, kRes(p)], `BP (${r}): total do patrimônio líquido`)
      passivo.push(kPlt(p))
    } else {
      ar.valor(kSg(sg, p), g.subtotal, `BP, total do ${nomeSg(g)} (${r})`)
      ar.soma(kSg(sg, p), itens, `BP (${r}): total do ${nomeSg(g)}`)
      ;(isAtivoSg(g.subgrupo) ? ativo : passivo).push(kSg(sg, p))
    }
  }
  if (!temPL) passivo.push(kRes(p))
  ar.valor(kTa(p), df.totalAtivo, `BP, total do ativo (${r})`)
  ar.soma(kTa(p), ativo, `BP (${r}): total do ativo`)
  ar.valor(kTp(p), df.totalPassivoEPL, `BP, total do passivo e PL (${r})`)
  ar.soma(kTp(p), passivo, `BP (${r}): total do passivo e patrimônio líquido`)
  ar.igual(kTa(p), kTp(p), `BP (${r}): total do ativo = total do passivo e PL`)
}

function ajustarDF(ar: Arredondador, df: CalcDFResult, per: Per): CalcDFResult {
  const p = pc(per)
  const gruposResultado = df.gruposResultado.map(g => {
    const val = new Map<number, number>()
    const itens = g.itens.map(i => {
      if (i.isCalculada) return { ...i }
      const saldo = ar.reais(kDre(i.id, p))
      val.set(i.id, saldo)
      return { ...i, saldo }
    })
    // linha calculada = soma dos operandos já arredondados (os operandos vêm antes dela)
    let falta = itens.filter(i => i.isCalculada)
    for (let volta = 0; falta.length && volta <= itens.length; volta++) {
      falta = falta.filter(i => {
        const ops = i.operandos ?? []
        if (ops.some(o => o.id < 0 && !val.has(o.id))) return true
        i.saldo = ops.reduce((s, o) => s + o.sinal * (val.get(o.id) ?? 0), 0)
        val.set(i.id, i.saldo)
        return false
      })
    }
    return { ...g, itens, subtotal: ar.reais(kRes(p)) }
  })
  const gruposBP = df.gruposBP.map(g => {
    const sg = g.subgrupo.id
    const itens = g.itens.map(i => ({ ...i, saldo: ar.reais(kBp(sg, i.id, p)) }))
    const subtotal = isPLSg(g.subgrupo) ? ar.reais(kPlt(p)) - ar.reais(kRes(p)) : ar.reais(kSg(sg, p))
    return { ...g, itens, subtotal }
  })
  return {
    gruposResultado, gruposBP,
    totalResultado: ar.reais(kRes(p)),
    totalAtivo: ar.reais(kTa(p)),
    totalPassivoEPL: ar.reais(kTp(p)),
  }
}

// ── DMPL (fase 2) ──────────────────────────────────────────────────────────

const kDs = (p: string, c: number) => `dmpl|s|${p}|${c}`

function modelarDMPL(ar: Arredondador, d: DMPLResult, periodosBP: Set<string>): string[] {
  const cols = d.colunas
  const colRes = cols.find(c => c.flResultado)?.id ?? SEM_COLUNA
  d.pontos.forEach((pt, k) => {
    const p = pc(pt)
    for (const c of cols) ar.valor(kDs(p, c.id), d.saldos[k]?.[c.id] ?? 0, `DMPL, ${c.desc} em ${rot(pt)}`)
    const tot = cols.reduce((s, c) => s + (d.saldos[k]?.[c.id] ?? 0), 0)
    const onde = `DMPL, total do PL em ${rot(pt)}`
    const st = periodosBP.has(p) ? ar.compartilhar(kPlt(p), tot, onde, `dmpl|st|${p}`, true) : ar.valor(`dmpl|st|${p}`, tot, onde)
    ar.soma(st, cols.map(c => kDs(p, c.id)), `DMPL: saldo em ${rot(pt)} (soma das colunas)`)
  })
  const chavesRes: string[] = []
  d.trechos.forEach((t, i) => {
    const pi = pc(d.pontos[i]), pf = pc(d.pontos[i + 1])
    const resK = ar.compartilhar(kRes(pc(t.fim)), t.resultado, `DMPL, resultado do exercício até ${rot(t.fim)}`, `dmpl|r|${i}`, false)
    chavesRes.push(resK)
    for (const c of cols) {
      const parcelas = [kDs(pi, c.id)]
      if (c.id === colRes) parcelas.push(resK)
      t.movs.forEach((m, j) => {
        parcelas.push(ar.valor(`dmpl|m|${i}|${j}|${c.id}`, m.valores[c.id] ?? 0, `DMPL, ${m.descricao} (${c.desc})`))
      })
      if (t.temOutras) parcelas.push(ar.valor(`dmpl|o|${i}|${c.id}`, t.outras[c.id] ?? 0, `DMPL, outras movimentações (${c.desc})`))
      ar.soma(kDs(pf, c.id), parcelas, `DMPL: coluna ${c.desc}, de ${rot(t.inicio)} a ${rot(t.fim)}`)
    }
  })
  return chavesRes
}

function ajustarDMPL(ar: Arredondador, d: DMPLResult, chavesRes: string[]): DMPLResult {
  const cols = d.colunas
  const saldos = d.pontos.map(pt => Object.fromEntries(cols.map(c => [c.id, ar.reais(kDs(pc(pt), c.id))])) as Record<number, number>)
  const trechos = d.trechos.map((t, i) => ({
    ...t,
    resultado: ar.reais(chavesRes[i]),
    movs: t.movs.map((m, j) => ({ ...m, valores: Object.fromEntries(cols.map(c => [c.id, ar.reais(`dmpl|m|${i}|${j}|${c.id}`)])) as Record<number, number> })),
    outras: t.temOutras ? Object.fromEntries(cols.map(c => [c.id, ar.reais(`dmpl|o|${i}|${c.id}`)])) as Record<number, number> : t.outras,
  }))
  return { ...d, saldos, trechos }
}

// ── DFC (fase 2) ───────────────────────────────────────────────────────────

const kDl = (chave: string, t: number) => `dfc|l|${chave}|${t}`

function modelarDFC(ar: Arredondador, d: DFCResult): string[] {
  const chavesRes: string[] = []
  d.trechos.forEach((tr, t) => {
    const r = `de ${rot(tr.inicio)} a ${rot(tr.fim)}`
    const ci = ar.valor(`dfc|ci|${t}`, d.caixaInicio[t], `DFC, caixa no início (${r})`)
    const cf = ar.valor(`dfc|cf|${t}`, d.caixaFim[t], `DFC, caixa no final (${r})`)
    const vr = ar.valor(`dfc|var|${t}`, d.variacao[t], `DFC, variação do caixa (${r})`)
    ar.derivada(vr, [cf, { chave: ci, sinal: -1 }], `DFC (${r}): variação = caixa final − caixa inicial`)
    const resK = ar.compartilhar(kRes(pc(tr.fim)), d.resultado[t], `DFC, resultado do exercício (${r})`, `dfc|res|${t}`, false)
    chavesRes.push(resK)
    const linhas = (s: 'OP' | 'INV' | 'FIN', ajuste?: boolean) => d.linhas
      .filter(l => l.secao === s && (ajuste == null || (l.bloco === 'ajustes') === ajuste))
      .map(l => ar.valor(kDl(l.chave, t), l.valores[t], `DFC, ${l.texto} (${r})`))
    const ajustes = linhas('OP', true)
    let baseOp = resK
    if (ajustes.length) {
      baseOp = ar.valor(`dfc|ra|${t}`, d.resultadoAjustado[t], `DFC, resultado ajustado (${r})`)
      ar.soma(baseOp, [resK, ...ajustes], `DFC (${r}): resultado e ajustes`)
    }
    const op = ar.valor(`dfc|op|${t}`, d.total.OP[t], `DFC, atividades operacionais (${r})`)
    ar.soma(op, [baseOp, ...linhas('OP', false)], `DFC (${r}): atividades operacionais`)
    const inv = ar.valor(`dfc|inv|${t}`, d.total.INV[t], `DFC, atividades de investimento (${r})`)
    ar.soma(inv, linhas('INV'), `DFC (${r}): atividades de investimento`)
    const fin = ar.valor(`dfc|fin|${t}`, d.total.FIN[t], `DFC, atividades de financiamento (${r})`)
    ar.soma(fin, linhas('FIN'), `DFC (${r}): atividades de financiamento`)
    ar.soma(vr, [op, inv, fin], `DFC (${r}): variação do caixa = soma das atividades`)
  })
  return chavesRes
}

function ajustarDFC(ar: Arredondador, d: DFCResult, chavesRes: string[]): DFCResult {
  const n = d.trechos.length
  const por = (f: (t: number) => string) => Array.from({ length: n }, (_, t) => ar.reais(f(t)))
  const temAjustes = d.linhas.some(l => l.secao === 'OP' && l.bloco === 'ajustes')
  const resultado = chavesRes.map(k => ar.reais(k))
  return {
    ...d,
    resultado,
    linhas: d.linhas.map(l => ({ ...l, valores: por(t => kDl(l.chave, t)) })),
    total: { OP: por(t => `dfc|op|${t}`), INV: por(t => `dfc|inv|${t}`), FIN: por(t => `dfc|fin|${t}`) },
    resultadoAjustado: temAjustes ? por(t => `dfc|ra|${t}`) : resultado,
    variacao: por(t => `dfc|var|${t}`),
    caixaInicio: por(t => `dfc|ci|${t}`),
    caixaFim: por(t => `dfc|cf|${t}`),
  }
}

// ── DFs: entrada do modal de impressão das demonstrações ───────────────────

export interface DFsAjustadas {
  dfs: CalcDFResult[]
  dmpl: DMPLResult | null
  dfc: DFCResult | null
}

/** Fase 1 (e, se houver, a 2) de todas as DFs, impressas ou não: os valores não dependem da escolha. */
function modelarBase(ar: Arredondador, dfs: CalcDFResult[], pers: Per[]): void {
  ar.fase = 1
  dfs.forEach((df, i) => modelarDF(ar, df, pers[i]))
}

export function prepararDFs(escala: Escala, dfs: CalcDFResult[], pers: Per[], dmpl: DMPLResult | null, dfc: DFCResult | null):
  { divergencias: Divergencia[]; ajustadas: DFsAjustadas | null } {
  const ar = new Arredondador(escala)
  modelarBase(ar, dfs, pers)
  ar.fase = 2
  const periodosBP = new Set(pers.map(pc))
  const resDmpl = dmpl ? modelarDMPL(ar, dmpl, periodosBP) : []
  const resDfc = dfc ? modelarDFC(ar, dfc) : []
  const divergencias = ar.resolver()
  if (divergencias.length) return { divergencias, ajustadas: null }
  return {
    divergencias,
    ajustadas: {
      dfs: dfs.map((df, i) => ajustarDF(ar, df, pers[i])),
      dmpl: dmpl ? ajustarDMPL(ar, dmpl, resDmpl) : null,
      dfc: dfc ? ajustarDFC(ar, dfc, resDfc) : null,
    },
  }
}

// ── Notas explicativas (fase 3) ────────────────────────────────────────────

type Lado = 'F' | 'I'

/** Sinal do operando de cada linha no primeiro campo que a usa (a nota com sinais mostra a contribuição). */
function sinaisOperando(campos: NotaCampo[]): { ne: Map<number, 1 | -1>; bp: Map<number, 1 | -1> } {
  const ne = new Map<number, 1 | -1>()
  const bp = new Map<number, 1 | -1>()
  for (const c of campos) for (const op of c.operandos) {
    if (op.idClassNotaExplicativa != null && !ne.has(op.idClassNotaExplicativa)) ne.set(op.idClassNotaExplicativa, op.sinal)
    if (op.idClassBpDre != null && !bp.has(op.idClassBpDre)) bp.set(op.idClassBpDre, op.sinal)
  }
  return { ne, bp }
}

const ehLinhaValor = (l: NotaQuadroLinha) => !l.isBlank && !l.isCalculado

class ModeloNotas {
  /** chave local da linha/total → chave efetiva (a do BP/DRE quando é o mesmo saldo) */
  private ef = new Map<string, string>()
  private ar: Arredondador
  private perF: Per
  private perI: Per | null

  constructor(ar: Arredondador, perF: Per, perI: Per | null) {
    this.ar = ar
    this.perF = perF
    this.perI = perI
  }

  private per(lado: Lado): Per { return lado === 'F' ? this.perF : (this.perI ?? this.perF) }

  private reg(local: string, efetiva: string): string {
    this.ef.set(local, efetiva)
    return efetiva
  }

  chave(local: string): string { return this.ef.get(local) ?? local }

  reais(local: string): number { return this.ar.reais(this.chave(local)) }

  private titulo(n: NotaParaImpressao): string {
    return `Nota ${n.numeroNota != null ? `${n.numeroNota} ` : ''}(${n.titulo})`
  }

  private lados(temInicial: boolean): Lado[] { return temInicial && this.perI ? ['F', 'I'] : ['F'] }

  modelar(n: NotaParaImpressao): void {
    const ar = this.ar
    const nome = this.titulo(n)
    const sin = n.mostrarSinais && n.campos?.length ? sinaisOperando(n.campos) : null

    n.quadros.forEach((q, qi) => {
      const livre = q.subgrupo.id === QUADRO_LIVRE_SG
      const temInicial = q.subtotalInicial != null
      for (const lado of this.lados(temInicial)) {
        const p = pc(this.per(lado))
        const r = rot(this.per(lado))
        const parcelas: { chave: string; sinal: 1 | -1 }[] = []
        q.linhas.forEach((l, li) => {
          if (!ehLinhaValor(l)) return
          const v = lado === 'F' ? l.saldoFinal : (l.saldoInicial ?? 0)
          const local = `ne|${n.id}|q${qi}|l${li}|${lado}`
          const onde = `${nome}, linha ${l.desc_ne} (${r})`
          const k = livre && l.idClassBpDre != null
            ? this.reg(local, ar.compartilhar(kDre(l.idClassBpDre, p), v, onde, local, false))
            : this.reg(local, ar.valor(local, v, onde))
          const os = sin
            ? (l.idClassNotaExplicativa != null ? sin.ne.get(l.idClassNotaExplicativa) : l.idClassBpDre != null ? sin.bp.get(l.idClassBpDre) : undefined)
            : undefined
          parcelas.push({ chave: k, sinal: os ?? 1 })
        })
        const st = lado === 'F' ? q.subtotalFinal : (q.subtotalInicial ?? 0)
        const local = `ne|${n.id}|q${qi}|st|${lado}`
        const onde = `${nome}, total do quadro ${q.subgrupo.sigla_subgrupo} (${r})`
        const k = n.idClassBpDre != null && !livre
          ? ar.compartilhar(isResultadoSg(q.subgrupo) ? kDre(n.idClassBpDre, p) : kBp(q.subgrupo.id, n.idClassBpDre, p), st, onde, local, true)
          : ar.valor(local, st, onde)
        this.reg(local, k)
        ar.soma(k, parcelas, `${nome}, quadro ${q.subgrupo.sigla_subgrupo} (${r}): soma das linhas`)
      }
    })

    ;(n.detalhes ?? []).forEach((b, bi) => this.modelarDetalhe(n, b, bi, nome))

    n.invest?.subnotas.forEach((sub, si) => {
      sub.infoRows?.forEach((row, ri) => {
        const k = (c: string) => ar.valor(`inv|${n.id}|${si}|${ri}|${c}`, (row as unknown as Record<string, number>)[c], `${nome}, ${row.nome}`)
        const [at, pa, pl] = ['ativo', 'passivo', 'pl'].map(k)
        k('receitaLiquida'); k('resultado')
        ar.soma(at, [pa, pl], `${nome}, ${row.nome}: ativo = passivo + PL`, { seFechar: true })
      })
      sub.movRows?.forEach((row, ri) => {
        const k = (c: string) => ar.valor(`inv|${n.id}|${si}|${ri}|${c}`, (row as unknown as Record<string, number>)[c], `${nome}, ${row.nome}`)
        const [ini, div, aj, eq, fim] = ['saldoInicial', 'dividendos', 'ajuste', 'equivalencia', 'saldoFinal'].map(k)
        ar.soma(fim, [ini, div, aj, eq], `${nome}, ${row.nome}: saldo final = inicial + movimentação`, { seFechar: true })
      })
    })

    n.pl?.subnotas.forEach((sub, si) => {
      if (!sub.capital) return
      const rows = sub.capital.rows.map((row, ri) => ar.valor(`pl|${n.id}|${si}|${ri}`, row.valor, `${nome}, capital de ${row.desc}`))
      const tot = ar.valor(`pl|${n.id}|${si}|tot`, sub.capital.totalValor, `${nome}, total do capital social`)
      ar.soma(tot, rows, `${nome}: capital social (soma das linhas)`)
    })

    if (n.imobTrecho) this.modelarImob(n, n.imobTrecho, nome)
  }

  private modelarDetalhe(n: NotaParaImpressao, b: BlocoDetalhe, bi: number, nome: string): void {
    const ar = this.ar
    for (const lado of this.lados(!!this.perI)) {
      const r = rot(this.per(lado))
      const tot = ar.valor(`det|${n.id}|${bi}|tot|${lado}`, lado === 'F' ? b.totalFinal : b.totalInicial, `${nome}, detalhe (${b.letra}) total (${r})`)
      // o total do detalhe é a linha detalhada do quadro (já fixada pela soma do quadro)
      const origens = (b.origens ?? []).map(o => ({ chave: this.chave(`ne|${n.id}|q${o.qi}|l${o.li}|${lado}`), sinal: o.k }))
      if (origens.length && origens.every(o => this.ar.tem(o.chave))) {
        ar.derivada(tot, origens, `${nome}, detalhe (${b.letra}) (${r}): total = linha detalhada`)
      }
      const itens = b.itens.map((it, ii) => ar.valor(`det|${n.id}|${bi}|${ii}|${lado}`, lado === 'F' ? it.final : it.inicial, `${nome}, detalhe (${b.letra}) ${it.descricao} (${r})`))
      ar.soma(tot, itens, `${nome}, detalhe (${b.letra}) (${r}): soma das linhas`)
    }
  }

  private modelarImob(n: NotaParaImpressao, t: TrechoMapa, nome: string): void {
    const ar = this.ar
    const campos: (keyof MovMapa | 'o')[] = ['ini', 'adicao', 'baixa', 'transf', 'o', 'fim']
    const valor = (m: MovMapa, c: keyof MovMapa | 'o') => (c === 'o' ? m.outros + m.diferenca : m[c])
    for (const nat of ['custo', 'dep'] as const) {
      const rotulo = nat === 'custo' ? 'custo' : 'depreciação'
      const tot = nat === 'custo' ? t.totalCusto : t.totalDep
      const kT = (c: string) => `imob|${n.id}|${nat}|tot|${c}`
      const kL = (li: number, c: string) => `imob|${n.id}|${nat}|${li}|${c}`
      for (const c of campos) ar.valor(kT(c), valor(tot, c), `${nome}, total do ${rotulo} (${c})`)
      t.linhas.forEach((l, li) => {
        for (const c of campos) ar.valor(kL(li, c), valor(l[nat], c), `${nome}, ${l.desc} (${rotulo})`)
      })
      // saldos de cada classe a partir dos totais; movimentos fecham cada linha; total de cada movimento = soma das classes
      for (const c of ['ini', 'fim']) ar.soma(kT(c), t.linhas.map((_, li) => kL(li, c)), `${nome}, ${rotulo}: saldo (${c === 'ini' ? 'inicial' : 'final'}) = soma das classes`)
      t.linhas.forEach((l, li) => {
        ar.soma(kL(li, 'fim'), ['ini', 'adicao', 'baixa', 'transf', 'o'].map(c => kL(li, c)), `${nome}, ${l.desc} (${rotulo}): saldo final = inicial + movimentos`)
      })
      for (const c of ['adicao', 'baixa', 'transf', 'o']) ar.derivada(kT(c), t.linhas.map((_, li) => kL(li, c)), `${nome}, ${rotulo}: total da coluna`)
    }
  }

  // ── cópia com os valores ajustados ──

  ajustar(n: NotaParaImpressao): NotaParaImpressao {
    const ar = this.ar
    const quadros: NotaQuadro[] = n.quadros.map((q, qi) => {
      const temInicial = q.subtotalInicial != null
      const v = (li: number, lado: Lado) => this.reais(`ne|${n.id}|q${qi}|l${li}|${lado}`)
      const linhas = q.linhas.map((l, li) => {
        if (!ehLinhaValor(l)) return { ...l }
        return { ...l, saldoFinal: v(li, 'F'), ...(temInicial && this.perI ? { saldoInicial: v(li, 'I') } : {}) }
      })
      this.recalcularCampos(n, linhas, temInicial)
      return {
        ...q, linhas,
        subtotalFinal: this.reais(`ne|${n.id}|q${qi}|st|F`),
        subtotalInicial: temInicial ? (this.perI ? this.reais(`ne|${n.id}|q${qi}|st|I`) : q.subtotalInicial) : undefined,
      }
    })
    const detalhes = (n.detalhes ?? []).map((b, bi) => ({
      ...b,
      totalFinal: ar.reais(`det|${n.id}|${bi}|tot|F`),
      totalInicial: this.perI ? ar.reais(`det|${n.id}|${bi}|tot|I`) : b.totalInicial,
      itens: b.itens.map((it, ii) => ({
        ...it,
        final: ar.reais(`det|${n.id}|${bi}|${ii}|F`),
        inicial: this.perI ? ar.reais(`det|${n.id}|${bi}|${ii}|I`) : it.inicial,
      })),
    }))
    const inv = (id: string) => ar.reais(`inv|${n.id}|${id}`)
    const invest = n.invest && {
      ...n.invest,
      subnotas: n.invest.subnotas.map((sub, si) => ({
        ...sub,
        infoRows: sub.infoRows?.map((row, ri) => ({
          ...row, ativo: inv(`${si}|${ri}|ativo`), passivo: inv(`${si}|${ri}|passivo`), pl: inv(`${si}|${ri}|pl`),
          receitaLiquida: inv(`${si}|${ri}|receitaLiquida`), resultado: inv(`${si}|${ri}|resultado`),
        })) ?? null,
        movRows: sub.movRows?.map((row, ri) => ({
          ...row, saldoInicial: inv(`${si}|${ri}|saldoInicial`), dividendos: inv(`${si}|${ri}|dividendos`), ajuste: inv(`${si}|${ri}|ajuste`),
          equivalencia: inv(`${si}|${ri}|equivalencia`), saldoFinal: inv(`${si}|${ri}|saldoFinal`),
        })) ?? null,
      })),
    }
    const pl = n.pl && {
      ...n.pl,
      subnotas: n.pl.subnotas.map((sub, si) => !sub.capital ? sub : ({
        ...sub,
        capital: {
          ...sub.capital,
          rows: sub.capital.rows.map((row, ri) => ({ ...row, valor: ar.reais(`pl|${n.id}|${si}|${ri}`) })),
          totalValor: ar.reais(`pl|${n.id}|${si}|tot`),
        },
      })),
    }
    const imobTrecho = n.imobTrecho && this.ajustarImob(n, n.imobTrecho)
    return { ...n, quadros, detalhes, invest, pl, imobTrecho }
  }

  /** Refaz as linhas calculadas da nota com as linhas já ajustadas (mesma regra de injetarCamposNota). */
  private recalcularCampos(n: NotaParaImpressao, linhas: NotaQuadroLinha[], temInicial: boolean): void {
    if (!n.campos?.length || !linhas.some(l => l.isCalculado)) return
    const sin = n.mostrarSinais ? sinaisOperando(n.campos) : null
    const campos = new Map(n.campos.map(c => [c.id, c]))
    const resF = this.ar.tem(kRes(pc(this.perF))) ? this.ar.reais(kRes(pc(this.perF))) : 0
    const resI = this.perI && this.ar.tem(kRes(pc(this.perI))) ? this.ar.reais(kRes(pc(this.perI))) : 0
    // valor base (sem o sinal de contribuição) de cada linha-operando
    const base = (l: NotaQuadroLinha, v: number) => {
      if (!sin) return v
      const os = l.idClassNotaExplicativa != null ? sin.ne.get(l.idClassNotaExplicativa) : l.idClassBpDre != null ? sin.bp.get(l.idClassBpDre) : undefined
      return (os ?? 1) * v
    }
    const porNe = new Map<number, NotaQuadroLinha>()
    const porBp = new Map<number, NotaQuadroLinha>()
    for (const l of linhas) {
      if (!ehLinhaValor(l)) continue
      if (l.idClassNotaExplicativa != null) porNe.set(l.idClassNotaExplicativa, l)
      if (l.idClassBpDre != null) porBp.set(l.idClassBpDre, l)
    }
    const calc = new Map<number, NotaQuadroLinha>()
    for (const l of linhas) if (l.isCalculado && l.idNotaCampo != null) calc.set(l.idNotaCampo, l)
    const feitos = new Set<number>()
    for (let volta = 0; volta <= calc.size; volta++) {
      for (const [id, l] of calc) {
        if (feitos.has(id)) continue
        const campo = campos.get(id)
        if (!campo) { feitos.add(id); continue }
        if (campo.operandos.some(op => op.idNotaCampoRef != null && calc.has(op.idNotaCampoRef) && !feitos.has(op.idNotaCampoRef))) continue
        let f = 0, i = 0
        for (const op of campo.operandos) {
          let vf = 0, vi = 0
          if (op.flResultadoExercicio) { vf = resF; vi = resI }
          else if (op.idClassNotaExplicativa != null) { const b = porNe.get(op.idClassNotaExplicativa); if (b) { vf = base(b, b.saldoFinal); vi = base(b, b.saldoInicial ?? 0) } }
          else if (op.idClassBpDre != null) { const b = porBp.get(op.idClassBpDre); if (b) { vf = base(b, b.saldoFinal); vi = base(b, b.saldoInicial ?? 0) } }
          else if (op.idNotaCampoRef != null) { const c = calc.get(op.idNotaCampoRef); if (c) { vf = c.saldoFinal; vi = c.saldoInicial ?? 0 } }
          f += op.sinal * vf; i += op.sinal * vi
        }
        l.saldoFinal = f
        if (temInicial) l.saldoInicial = i
        feitos.add(id)
      }
    }
  }

  private ajustarImob(n: NotaParaImpressao, t: TrechoMapa): TrechoMapa {
    const mov = (pre: string): MovMapa => {
      const g = (c: string) => this.ar.reais(`${pre}|${c}`)
      return { ini: g('ini'), adicao: g('adicao'), baixa: g('baixa'), transf: g('transf'), outros: g('o'), diferenca: 0, fim: g('fim') }
    }
    return {
      ...t,
      linhas: t.linhas.map((l, li) => ({ ...l, custo: mov(`imob|${n.id}|custo|${li}`), dep: mov(`imob|${n.id}|dep|${li}`) })),
      totalCusto: mov(`imob|${n.id}|custo|tot`),
      totalDep: mov(`imob|${n.id}|dep|tot`),
    }
  }
}

/**
 * Notas: a base (DRE e BP dos dois períodos) entra primeiro, para o total de cada quadro
 * sair igual à linha da demonstração. As chaves de cada nota são dela (menos as do BP/DRE,
 * fixadas na fase 1): o valor de uma nota não depende de quais outras são impressas.
 */
export function prepararNotas(escala: Escala, notas: NotaParaImpressao[], dfs: CalcDFResult[], pers: Per[], perF: Per, perI: Per | null):
  { divergencias: Divergencia[]; ajustadas: NotaParaImpressao[] | null } {
  const ar = new Arredondador(escala)
  modelarBase(ar, dfs, pers)
  ar.fase = 3
  const modelo = new ModeloNotas(ar, perF, perI)
  for (const n of notas) modelo.modelar(n)
  const divergencias = ar.resolver()
  if (divergencias.length) return { divergencias, ajustadas: null }
  return { divergencias, ajustadas: notas.map(n => modelo.ajustar(n)) }
}
