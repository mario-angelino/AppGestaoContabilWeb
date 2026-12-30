// Layout das DFs impressas no padrão do modelo (docs/.Modelo_DFs/MODELO - DFs.docx).
// Cada DF vira uma lista de blocos (um por página: a DRE tem um; o BP tem ativo e passivo),
// com linhas já formatadas. O Word (gerarDFdocx) e o PDF (gerarDFpdf) só desenham,
// para os dois saírem iguais.
//
// Regras do modelo:
// - negativos entre parênteses, zero como "-";
// - DRE: itens antes de um subtotal (receita, custo) em negrito; grupo recuado ganha título
//   tirado do nome do total ("Total de despesas operacionais" → "Despesas operacionais");
//   subtotal com linha em cima; "Lucro líquido do exercício" com linha simples em cima e dupla embaixo;
// - BP: "ATIVO" / "PASSIVO" sublinhado na linha das datas; seção em maiúsculas ("CIRCULANTE");
//   total da seção com linha em cima e embaixo; total do ativo / passivo com linha dupla embaixo.
import { isAtivoSg, isPLSg, type CalcDFResult, type GrupoVal } from './dfUtils'
import type { DFParams } from './dfData'
import { linhasDMPL, tituloDMPL, totalLinha, type DMPLResult } from './dmpl'
import { apresentacaoDFC, tituloDFC, type DFCResult } from './dfc'

export type Borda = 'nenhuma' | 'simples' | 'dupla'

export interface LinhaDF {
  texto: string
  valores: string[]      // um por período, na ordem das colunas; '' = célula vazia
  negrito?: boolean
  recuo?: 0 | 1 | 2      // níveis de recuo do texto
  topo?: boolean         // linha simples em cima dos valores
  base?: Borda           // linha embaixo dos valores
  espaco?: boolean       // linha em branco (meia altura)
  sublinhado?: boolean   // texto sublinhado (títulos de grupo da DFC)
}

export interface BlocoDF {
  rotulo: string         // texto sublinhado na linha das datas ('' na DRE)
  linhas: LinhaDF[]
  /** títulos das colunas de valor no lugar das datas (DMPL: componentes do PL) */
  cabecalhos?: string[]
  /** letra menor e texto quebrando numa coluna estreita (tabelas com muitas colunas) */
  compacto?: boolean
  /** datas das colunas no lugar dos períodos da tela (DFC: o fim de cada trecho) */
  datas?: PeriodoCol[]
  /** letra 10 e linhas mais baixas, para caber numa página (DFC) */
  denso?: boolean
}

export interface PeriodoCol { mes: number; ano: number }

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

function ultimoDia(mes: number, ano: number): number { return new Date(ano, mes, 0).getDate() }

/** 31.12.2025 */
export function rotuloColuna(p: PeriodoCol): string {
  return `${String(ultimoDia(p.mes, p.ano)).padStart(2, '0')}.${String(p.mes).padStart(2, '0')}.${p.ano}`
}

function extenso(p: PeriodoCol): string {
  return `${ultimoDia(p.mes, p.ano)} de ${MESES[p.mes - 1]} de ${p.ano}`
}

/** Períodos na ordem das colunas: o mais antigo primeiro. */
export function periodosDF(params: DFParams): PeriodoCol[] {
  return params.periodo1 ? [params.periodo1, params.periodo2] : [params.periodo2]
}

export function tituloDRE(params: DFParams): string {
  return params.periodo1
    ? `Demonstração do Resultado dos Exercícios findos em ${extenso(params.periodo1)} e ${extenso(params.periodo2)}`
    : `Demonstração do Resultado do Exercício findo em ${extenso(params.periodo2)}`
}

export function tituloBP(params: DFParams): string {
  return params.periodo1
    ? `Balanço Patrimonial em ${extenso(params.periodo1)} e ${extenso(params.periodo2)}`
    : `Balanço Patrimonial em ${extenso(params.periodo2)}`
}

export function tituloDRA(params: DFParams): string {
  return params.periodo1
    ? `Demonstração do Resultado Abrangente dos exercícios findos em ${extenso(params.periodo1)} e ${extenso(params.periodo2)}`
    : `Demonstração do Resultado Abrangente do exercício findo em ${extenso(params.periodo2)}`
}

export function notaValores(emMilhares: boolean): string {
  return emMilhares ? '(valores expressos em milhares de reais)' : '(valores expressos em reais)'
}

export const RODAPE_NE = 'As notas explicativas são parte integrante das demonstrações financeiras'

/** Valor no padrão do modelo: 1.234 / (1.234) / - */
export function fmtValorDF(v: number, emMilhares: boolean): string {
  const n = Math.round(emMilhares ? v / 1000 : v)
  if (n === 0) return '-'
  const abs = Math.abs(n).toLocaleString('pt-BR', { maximumFractionDigits: 0 })
  return n < 0 ? `(${abs})` : abs
}

/** Nome do arquivo: <DF>_<empresa>_<período final> (DFs = capa + índice + várias). */
export function nomeArquivoDF(sigla: SiglaDF | 'DFs', params: DFParams, ext: 'pdf' | 'docx'): string {
  const p = params.periodo2
  const emp = params.empresa.abreviacao.replace(/[^\w-]+/g, '_')
  return `${sigla}_${emp}_${p.ano}-${String(p.mes).padStart(2, '0')}.${ext}`
}

const ESPACO = (n: number): LinhaDF => ({ texto: '', valores: Array(n).fill(''), espaco: true })

// ── DRE ───────────────────────────────────────────────────────────────────

/** "Total de despesas operacionais" → "Despesas operacionais" (título do grupo recuado). */
function tituloDoGrupo(nomeTotal: string): string | null {
  const m = nomeTotal.match(/^total\s+(?:d[aeo]s?\s+)?(.+)$/i)
  if (!m) return null
  const s = m[1].trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/**
 * Linhas da DRE. `dfs` em ordem de coluna (período mais antigo primeiro).
 * Linha cujo valor é zero em todas as colunas não é impressa (como na tela).
 */
export function montarDRE(dfs: CalcDFResult[], emMilhares: boolean): BlocoDF[] {
  const n = dfs.length
  const base = dfs[n - 1]
  const itens = base.gruposResultado.flatMap(g => g.itens)
  const saldoEm = (df: CalcDFResult, id: number) =>
    df.gruposResultado.flatMap(g => g.itens).find(i => i.id === id)?.saldo ?? 0
  const valores = (id: number) => dfs.map(df => fmtValorDF(saldoEm(df, id), emMilhares))

  const visiveis = itens.filter(i => i.isCalculada || dfs.some(df => saldoEm(df, i.id) !== 0))
  const linhas: LinhaDF[] = []
  let dentroDoGrupo = false

  visiveis.forEach((item, idx) => {
    const depois = visiveis.slice(idx + 1)
    if (item.isCalculada) {
      dentroDoGrupo = false
      linhas.push({ texto: item.desc_bp_dre, valores: valores(item.id), negrito: true, topo: true })
      linhas.push(ESPACO(n))
      return
    }
    if (item.isIndentado && !dentroDoGrupo) {
      dentroDoGrupo = true
      const total = depois.find(d => d.isCalculada && d.isIndentado)
      const titulo = total ? tituloDoGrupo(total.desc_bp_dre) : null
      if (titulo) linhas.push({ texto: titulo, valores: Array(n).fill(''), negrito: true })
    }
    linhas.push({
      texto: item.desc_bp_dre,
      valores: valores(item.id),
      // item que entra num subtotal mais abaixo (ex.: receita e custo) vai em negrito
      negrito: !item.isIndentado && depois.some(d => d.isCalculada),
      recuo: item.isIndentado ? 1 : 0,
    })
  })

  if (linhas.length > 0 && !linhas[linhas.length - 1].espaco) linhas.push(ESPACO(n))
  const prejuizo = dfs.every(df => df.totalResultado < 0)
  linhas.push({
    texto: prejuizo ? 'Prejuízo do exercício' : 'Lucro líquido do exercício',
    valores: dfs.map(df => fmtValorDF(df.totalResultado, emMilhares)),
    negrito: true, topo: true, base: 'dupla',
  })
  return [{ rotulo: '', linhas }]
}

// ── DRA ───────────────────────────────────────────────────────────────────

/**
 * DRA no padrão do modelo: resultado do exercício, outros resultados abrangentes e o total.
 * Outros resultados abrangentes ainda não têm origem no app (viriam dos ajustes de avaliação
 * patrimonial no PL, com a class_dmpl): saem zerados ("-").
 */
export function montarDRA(dfs: CalcDFResult[], emMilhares: boolean): BlocoDF[] {
  const n = dfs.length
  const ora = dfs.map(() => 0)
  return [{
    rotulo: '',
    linhas: [
      { texto: 'Resultado do exercício', valores: dfs.map(df => fmtValorDF(df.totalResultado, emMilhares)) },
      ESPACO(n), ESPACO(n),
      { texto: 'Outros resultados abrangentes', valores: ora.map(v => fmtValorDF(v, emMilhares)) },
      ESPACO(n), ESPACO(n),
      {
        texto: 'Resultado abrangente total',
        valores: dfs.map((df, i) => fmtValorDF(df.totalResultado + ora[i], emMilhares)),
        negrito: true, topo: true, base: 'dupla',
      },
    ],
  }]
}

// ── BP ────────────────────────────────────────────────────────────────────

/** "ATIVO NÃO CIRCULANTE" → "NÃO CIRCULANTE"; "PATRIMÔNIO LÍQUIDO" fica. */
function nomeSecao(g: GrupoVal): string {
  const d = (g.subgrupo.desc_subgrupo || g.subgrupo.sigla_subgrupo).toUpperCase().trim()
  return d.replace(/^(ATIVO|PASSIVO)\s+/, '')
}

/** "NÃO CIRCULANTE" → "Total do não circulante"; "PATRIMÔNIO LÍQUIDO" → "Total do patrimônio líquido". */
function nomeTotalSecao(secao: string): string {
  return `Total do ${secao.toLocaleLowerCase('pt-BR')}`
}

/**
 * Blocos do BP: ativo numa página, passivo e PL na outra. O resultado do período entra no PL
 * como linha própria (como na tela), e o total do passivo inclui o PL.
 * Item zerado em todas as colunas não é impresso.
 */
export function montarBP(dfs: CalcDFResult[], emMilhares: boolean): BlocoDF[] {
  const n = dfs.length
  const fmt = (v: number) => fmtValorDF(v, emMilhares)
  const base = dfs[n - 1]
  const grupoEm = (df: CalcDFResult, id: number) => df.gruposBP.find(g => g.subgrupo.id === id)
  const saldoEm = (df: CalcDFResult, sg: number, id: number) => grupoEm(df, sg)?.itens.find(i => i.id === id)?.saldo ?? 0

  // grupos e itens de todos os períodos, na ordem do período mais recente
  const grupos: GrupoVal[] = []
  for (const df of [base, ...dfs]) {
    for (const g of df.gruposBP) {
      let alvo = grupos.find(x => x.subgrupo.id === g.subgrupo.id)
      if (!alvo) { alvo = { subgrupo: g.subgrupo, itens: [], subtotal: 0 }; grupos.push(alvo) }
      for (const it of g.itens) if (!alvo.itens.some(i => i.id === it.id)) alvo.itens.push(it)
    }
  }

  const secao = (g: GrupoVal): LinhaDF[] => {
    const nome = nomeSecao(g)
    const pl = isPLSg(g.subgrupo)
    const linhas: LinhaDF[] = [{ texto: nome, valores: Array(n).fill(''), negrito: true }]
    for (const it of g.itens) {
      const vals = dfs.map(df => saldoEm(df, g.subgrupo.id, it.id))
      if (vals.every(v => v === 0)) continue
      linhas.push({ texto: it.desc_bp_dre, valores: vals.map(fmt) })
    }
    if (pl) linhas.push({ texto: 'Resultado do período', valores: dfs.map(df => fmt(df.totalResultado)) })
    linhas.push(ESPACO(n))
    linhas.push({
      texto: nomeTotalSecao(nome),
      valores: dfs.map(df => fmt((grupoEm(df, g.subgrupo.id)?.subtotal ?? 0) + (pl ? df.totalResultado : 0))),
      negrito: true, recuo: pl ? 0 : 1, topo: true, base: 'simples',
    })
    linhas.push(ESPACO(n), ESPACO(n))   // no modelo, uma linha inteira antes da próxima seção
    return linhas
  }

  const ativo = grupos.filter(g => isAtivoSg(g.subgrupo))
  const passivo = grupos.filter(g => !isAtivoSg(g.subgrupo) && !isPLSg(g.subgrupo))
  const pl = grupos.filter(g => isPLSg(g.subgrupo))

  const blocoAtivo: LinhaDF[] = [...ativo.flatMap(secao), {
    texto: 'Total do ativo', valores: dfs.map(df => fmt(df.totalAtivo)),
    negrito: true, recuo: 2, topo: true, base: 'dupla',
  }]
  const blocoPassivo: LinhaDF[] = [...passivo.flatMap(secao), ...pl.flatMap(secao), {
    texto: 'Total do passivo', valores: dfs.map(df => fmt(df.totalPassivoEPL)),
    negrito: true, recuo: 2, topo: true, base: 'dupla',
  }]
  return [{ rotulo: 'ATIVO', linhas: blocoAtivo }, { rotulo: 'PASSIVO', linhas: blocoPassivo }]
}

// ── DMPL ──────────────────────────────────────────────────────────────────

/**
 * DMPL no padrão do modelo: uma coluna por componente do PL e o total. Saldos em negrito
 * com linha em cima e embaixo dos valores (o último com linha dupla); entre os trechos,
 * resultado do exercício, movimentações e "Outras movimentações".
 */
export function montarDMPL(d: DMPLResult, emMilhares: boolean): BlocoDF[] {
  const cols = d.colunas
  const n = cols.length + 1
  const fmt = (v: number) => fmtValorDF(v, emMilhares)
  const linhas: LinhaDF[] = []
  for (const l of linhasDMPL(d)) {
    const valores = [...cols.map(c => fmt(l.valores[c.id] ?? 0)), fmt(totalLinha(l.valores, cols))]
    if (l.tipo === 'saldo') {
      if (l.trecho >= 0) linhas.push(ESPACO(n))
      // o primeiro saldo já tem o sublinhado dos títulos em cima
      linhas.push({ texto: l.texto, valores, negrito: true, topo: l.trecho >= 0, base: l.ultima ? 'dupla' : 'simples' })
      if (!l.ultima) linhas.push(ESPACO(n))
    } else {
      linhas.push({ texto: l.texto, valores })
    }
  }
  return [{ rotulo: '', linhas, cabecalhos: [...cols.map(c => c.desc), 'Total do Patrimônio Líquido'], compacto: true }]
}

// ── DFC ───────────────────────────────────────────────────────────────────

/**
 * DFC no padrão do modelo: uma coluna por trecho (o fim do trecho), títulos de grupo
 * sublinhados, itens com ". " e recuo, total de cada atividade em negrito com linha em cima
 * e embaixo; no fim, a variação do caixa e a conferência com o saldo inicial e final.
 */
export function montarDFC(d: DFCResult, emMilhares: boolean): BlocoDF[] {
  const n = d.trechos.length
  const fmt = (vs: number[]) => vs.map(v => fmtValorDF(v, emMilhares))
  const linhas: LinhaDF[] = []
  for (const l of apresentacaoDFC(d)) {
    switch (l.tipo) {
      case 'titulo': linhas.push({ texto: l.texto, valores: Array(n).fill(''), sublinhado: true, recuo: l.recuo ?? 0 }); break
      case 'valor': linhas.push({ texto: l.texto, valores: fmt(l.valores) }); break
      case 'item': linhas.push({ texto: `. ${l.texto}`, valores: fmt(l.valores), recuo: 2 }); break
      case 'subtotal':
      case 'total': linhas.push({ texto: l.texto, valores: fmt(l.valores), negrito: true, topo: true, base: 'simples' }); break
      case 'final': linhas.push({ texto: l.texto, valores: fmt(l.valores), negrito: true, topo: true, base: 'dupla' }); break
      case 'espaco': linhas.push(ESPACO(n)); break
      case 'diferenca': break   // só na tela
    }
  }
  return [{ rotulo: '', linhas, datas: d.trechos.map(t => t.fim), denso: true }]
}

// ── Conjunto: capa + índice + DFs na ordem do modelo ─────────────────────

export type SiglaDF = 'BP' | 'DRE' | 'DRA' | 'DMPL' | 'DFC'

/** Ordem e nome no índice, como no modelo. */
export const ORDEM_DFS: { sigla: SiglaDF; nome: string }[] = [
  { sigla: 'BP', nome: 'Balanço Patrimonial' },
  { sigla: 'DRE', nome: 'Demonstração do Resultado' },
  { sigla: 'DRA', nome: 'Demonstração do Resultado Abrangente' },
  { sigla: 'DMPL', nome: 'Demonstração da Mutação do Patrimônio Líquido' },
  { sigla: 'DFC', nome: 'Demonstração do Fluxo de Caixa' },
]

export interface DFImpressa {
  sigla: SiglaDF
  nome: string      // no índice
  titulo: string    // no cabeçalho das páginas
  blocos: BlocoDF[]
}

/** Dados das DFs que não saem só do CalcDFResult. */
export interface ExtrasDF {
  dmpl?: DMPLResult | null
  dfc?: DFCResult | null
}

/** As DFs escolhidas, já montadas e na ordem do modelo. `dfs` em ordem de coluna. */
export function montarDFs(params: DFParams, dfs: CalcDFResult[], siglas: Iterable<string>, emMilhares: boolean,
  extras: ExtrasDF = {}): DFImpressa[] {
  const quero = new Set(siglas)
  const out: DFImpressa[] = []
  for (const { sigla, nome } of ORDEM_DFS) {
    if (!quero.has(sigla)) continue
    if (sigla === 'BP') out.push({ sigla, nome, titulo: tituloBP(params), blocos: montarBP(dfs, emMilhares) })
    if (sigla === 'DRE') out.push({ sigla, nome, titulo: tituloDRE(params), blocos: montarDRE(dfs, emMilhares) })
    if (sigla === 'DRA') out.push({ sigla, nome, titulo: tituloDRA(params), blocos: montarDRA(dfs, emMilhares) })
    if (sigla === 'DMPL' && extras.dmpl) out.push({ sigla, nome, titulo: tituloDMPL(extras.dmpl), blocos: montarDMPL(extras.dmpl, emMilhares) })
    if (sigla === 'DFC' && extras.dfc) out.push({ sigla, nome, titulo: tituloDFC(extras.dfc), blocos: montarDFC(extras.dfc, emMilhares) })
  }
  return out
}

export function textosCapa(params: DFParams): { chamada: string; empresa: string; data: string } {
  return {
    chamada: 'Demonstrações Financeiras da',
    empresa: params.empresa.razao_social.toUpperCase(),
    data: `Em ${extenso(params.periodo2)}`,
  }
}

/** Geometria da página do PDF (mm), usada também para estimar as páginas do Word no índice. */
export const PAGINA_DF = { inicioCorpo: 69, linhaTituloExtra: 5, limite: 267, altLinha: 6.2, altEspaco: 3.72 }

/** Bloco compacto (DMPL): coluna do texto, altura de cada linha de texto e folga da linha (mm). */
export const COMPACTO_DF = { colTexto: 46, altTexto: 4.4, folga: 2.2, caracteresPorLinha: 24, linhasCabecalho: 4 }

/** Altura (mm) de uma linha de bloco compacto com `linhasTexto` linhas de texto. */
export const altCompacto = (linhasTexto: number) => Math.max(1, linhasTexto) * COMPACTO_DF.altTexto + COMPACTO_DF.folga

/** Bloco denso (DFC): altura da linha e da linha em branco (mm). */
export const DENSO_DF = { altLinha: 4.4, altEspaco: 2.4 }

/** Quantas páginas uma DF ocupa (mesma regra de quebra do PDF). */
export function paginasDF(df: DFImpressa, linhasTitulo: number): number {
  const g = PAGINA_DF
  const inicio = g.inicioCorpo + (linhasTitulo - 1) * g.linhaTituloExtra
  let paginas = 0
  for (const b of df.blocos) {
    paginas++
    const ini = inicio + (b.cabecalhos ? (COMPACTO_DF.linhasCabecalho - 1) * 3.6 : 0)
    let y = ini
    for (const l of b.linhas) {
      const alt = l.espaco ? (b.denso ? DENSO_DF.altEspaco : g.altEspaco)
        : b.denso ? DENSO_DF.altLinha
        : b.compacto ? altCompacto(Math.ceil(l.texto.length / COMPACTO_DF.caracteresPorLinha)) : g.altLinha
      if (y + (b.compacto ? alt - g.altLinha : 0) > g.limite) { paginas++; y = ini }
      y += alt
    }
  }
  return paginas
}
