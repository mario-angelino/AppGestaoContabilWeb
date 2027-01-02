import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, AlignmentType, VerticalAlign, WidthType, BorderStyle, HeightRule, TableLayoutType } from 'docx'
import { fmtMoeda, isAtivoSg, type NotaCampo, periodoLabel, podeAgruparCNC, podeAgruparAP, montarQuadroAgrupado, descComSinal, type NotaQuadro, type QuadroAgrupadoRender, type ModoAgrupamento } from './dfUtils'
import type { DFParams } from './dfData'
import type { TipoNota } from './notasExplicativasData'
import type { NotaInvestExport, InfoDisplayRow, MovDisplayRow, SubnotaExport } from './notasInvestData'
import type { NotaPlExport, SubnotaPlExport } from './notasPlData'
import type { TabelaExport } from './mapaImobNota'
import type { TrechoMapa } from './imobilizado'
import { emUnidades, deUnidades, type Escala } from './arredondamento'
import { blocoComoQuadro, type BlocoDetalhe } from './notaDetalhe'
import { addHeader } from './gerarDFpdf'
import { buildPageHeader, buildDocxBodyHeader, dataExtenso, cell, downloadBlob } from './gerarDFdocx'
import { addHtmlToPdf, htmlToDocxBlocks, lastAutoTableFinalY } from './richTextExport'

type CellDef = string | { content: string; styles: { fontStyle?: 'bold' | 'normal'; halign?: 'left' | 'center' | 'right' } }


export interface NotaParaImpressao {
  id: number
  numeroNota: number | null
  titulo: string
  tipo: TipoNota
  textoAntes: string
  textoDepois: string
  quadros: NotaQuadro[]
  modoAgrupamento?: ModoAgrupamento // 'cnc' | 'ap' | 'nenhum'
  invest?: NotaInvestExport // preenchido para notas de tipo 'investimento'
  pl?: NotaPlExport // preenchido para notas de tipo 'patrimonio_liquido'
  /** tabelas do mapa do imobilizado (nota 'imobilizado'), já formatadas */
  imob?: (fmt: (v: number) => string) => TabelaExport[]
  /** blocos de detalhe das linhas (Fase 25), impressos depois do quadro */
  detalhes?: BlocoDetalhe[]
  /** item do BP/DRE da nota de quadro (null no quadro livre): o total do quadro é essa linha */
  idClassBpDre?: number | null
  /** campos calculados e sinais: a impressão refaz as linhas calculadas com os valores arredondados */
  campos?: NotaCampo[]
  mostrarSinais?: boolean
  /** mapa do imobilizado (nota 'imobilizado'); `imob` é montado dele depois do arredondamento */
  imobTrecho?: TrechoMapa
}

// Quotas e % não passam pelo formatador de moeda/milhares (não são valores em R$).
const fmtQuotasExp = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const fmtPercentExp = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Resolve o modo de agrupamento efetivo de uma nota de quadro (respeita as condições). */
function modoAgrupamentoEfetivo(nota: NotaParaImpressao): 'cnc' | 'ap' | null {
  if (nota.modoAgrupamento === 'cnc' && podeAgruparCNC(nota.quadros)) return 'cnc'
  if (nota.modoAgrupamento === 'ap' && podeAgruparAP(nota.quadros)) return 'ap'
  return null
}

/** Espaço de uma linha em branco entre os elementos da nota (título, textos e quadro), em mm. */
const BLANK_LINE = 5

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
}

// 0,6cm em twips (1cm = 566,929 twips)
const ROW_HEIGHT = { value: 340, rule: HeightRule.ATLEAST }

// Larguras de coluna fixas em DXA para A4 com margens 2cm (conteúdo = 9638 DXA).
// Garante que todos os quadros de uma mesma nota tenham colunas idênticas.
const TOTAL_DXA  = 9638                                                                       // largura total do conteúdo
const SPACER_DXA = 170                                                                        // 0,30cm
const VAL_DXA    = 1587                                                                       // 2,80cm
const COL_WIDTHS_DUAL   = [TOTAL_DXA - SPACER_DXA - VAL_DXA * 2, VAL_DXA, SPACER_DXA, VAL_DXA] // [6294,1587,170,1587]
const COL_WIDTHS_SINGLE = [TOTAL_DXA - VAL_DXA, VAL_DXA]                                    // [8051,1587]

// Célula espaçadora estreita entre colunas de valores de períodos distintos
function spacerCell(): TableCell {
  return new TableCell({
    width: { size: SPACER_DXA, type: WidthType.DXA },
    borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
    children: [new Paragraph({ text: '' })],
  })
}

// Célula de cabeçalho de data: alinhamento inferior-direito + borda inferior de 1,5pt
function dateHeaderCell(text: string, widthDxa?: number): TableCell {
  return new TableCell({
    width: widthDxa ? { size: widthDxa, type: WidthType.DXA } : undefined,
    verticalAlign: VerticalAlign.BOTTOM,
    borders: {
      top: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      bottom: { style: BorderStyle.SINGLE, size: 12, color: '000000' },
    },
    children: [new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [new TextRun({ text, bold: true, size: 24, font: 'Arial' })],
    })],
  })
}

// Célula de total com borda superior e inferior de 1,5pt
function subtotalCell(text: string, opts: { align?: typeof AlignmentType.RIGHT; widthDxa?: number; italics?: boolean } = {}): TableCell {
  return new TableCell({
    width: opts.widthDxa ? { size: opts.widthDxa, type: WidthType.DXA } : undefined,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 12, color: '000000' },
      bottom: { style: BorderStyle.SINGLE, size: 12, color: '000000' },
      left: NO_BORDER,
      right: NO_BORDER,
    },
    children: [new Paragraph({
      alignment: opts.align,
      children: [new TextRun({ text, bold: !opts.italics, italics: opts.italics, size: 24, font: 'Arial' })],
    })],
  })
}

function tituloNota(nota: NotaParaImpressao): string {
  return nota.numeroNota != null ? `${nota.numeroNota} — ${nota.titulo}` : nota.titulo
}

function fmtLiquido(v: number, fmt: (n: number) => string): string {
  return v < 0 ? `(${fmt(Math.abs(v))})` : fmt(v)
}

function resumoAtivoPassivo(quadros: NotaQuadro[]): { ativoFinal: number; ativoInicial: number; passivoFinal: number; passivoInicial: number } {
  let ativoFinal = 0, ativoInicial = 0, passivoFinal = 0, passivoInicial = 0
  for (const q of quadros) {
    if (isAtivoSg(q.subgrupo)) {
      ativoFinal += q.subtotalFinal
      ativoInicial += q.subtotalInicial ?? 0
    } else {
      passivoFinal += q.subtotalFinal
      passivoInicial += q.subtotalInicial ?? 0
    }
  }
  return { ativoFinal, ativoInicial, passivoFinal, passivoInicial }
}

/** O resumo só faz sentido se houver valores tanto no lado do ATIVO quanto no do PASSIVO. */
function deveExibirResumo(quadros: NotaQuadro[]): boolean {
  const { ativoFinal, ativoInicial, passivoFinal, passivoInicial } = resumoAtivoPassivo(quadros)
  const temAtivo = ativoFinal !== 0 || ativoInicial !== 0
  const temPassivo = passivoFinal !== 0 || passivoInicial !== 0
  return temAtivo && temPassivo
}

// ── Nota de investimento (tabelas de 6 colunas) ────────────────────────────

interface InvestLinha { nome: string; isWrapper: boolean; valores: number[] }

const HEADERS_INFO = ['Investida', 'Ativo', 'Passivo', 'PL', 'Receita Líquida', 'Resultado']
const HEADERS_MOV = ['Investida', 'Saldo inicial', 'Dividendos deliberados', 'Ajuste de Saldo', 'Equivalência Patrimonial', 'Saldo final']

function investLinhas(sub: SubnotaExport): { headers: string[]; linhas: InvestLinha[]; totais: number[] } | null {
  if (sub.infoRows) {
    const linhas = sub.infoRows.map(r => ({ nome: r.nome, isWrapper: r.isWrapper, valores: [r.ativo, r.passivo, r.pl, r.receitaLiquida, r.resultado] }))
    return { headers: HEADERS_INFO, linhas, totais: somaColunas(linhas) }
  }
  if (sub.movRows) {
    const linhas = sub.movRows.map(r => ({ nome: r.nome, isWrapper: r.isWrapper, valores: [r.saldoInicial, r.dividendos, r.ajuste, r.equivalencia, r.saldoFinal] }))
    return { headers: HEADERS_MOV, linhas, totais: somaColunas(linhas) }
  }
  return null
}

function somaColunas(linhas: InvestLinha[]): number[] {
  return [0, 1, 2, 3, 4].map(i => linhas.reduce((a, l) => a + l.valores[i], 0))
}

function tituloSubnota(sub: SubnotaExport): string {
  return sub.numero ? `${sub.numero} — ${sub.titulo}` : sub.titulo
}

// ── PDF ──────────────────────────────────────────────────────────────────

function investTablePdf(doc: jsPDF, headers: string[], linhas: InvestLinha[], totais: number[], x: number, maxWidth: number, y: number, fmt: (v: number) => string): number {
  const head = [headers]
  const body = linhas.map(l => [l.nome, ...l.valores.map(v => fmt(v))])
  const foot: CellDef[][] = [[
    { content: 'Total', styles: { fontStyle: 'bold' } },
    ...totais.map(v => ({ content: fmt(v), styles: { fontStyle: 'bold' as const, halign: 'right' as const } })),
  ]]
  const nameW = maxWidth * 0.28
  const valW = (maxWidth - nameW) / 5
  const colStyles: Record<number, object> = { 0: { cellWidth: nameW } }
  for (let i = 1; i <= 5; i++) colStyles[i] = { cellWidth: valW, halign: 'right' as const }
  const pageW = doc.internal.pageSize.getWidth()
  autoTable(doc, {
    startY: y,
    head,
    body,
    foot,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.2 },
    headStyles: { fontStyle: 'bold' },
    columnStyles: colStyles,
    margin: { left: x, right: pageW - x - maxWidth },
  })
  return lastAutoTableFinalY(doc) + 4
}

function subnotaInvestToPdf(doc: jsPDF, sub: SubnotaExport, margin: number, maxWidth: number, startY: number, fmt: (v: number) => string): number {
  let y = startY
  const pageH = doc.internal.pageSize.getHeight()
  if (y > pageH - 40) { doc.addPage(); y = 20 }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(20, 20, 20)
  for (const ln of doc.splitTextToSize(tituloSubnota(sub), maxWidth) as string[]) {
    doc.text(ln, margin, y)
    y += 5
  }
  y += 2

  if (sub.textoAntes && sub.textoAntes !== '<p></p>') {
    y = addHtmlToPdf(doc, sub.textoAntes, margin, maxWidth, y, margin)
    y += BLANK_LINE
  }
  const tab = investLinhas(sub)
  if (tab) {
    y = investTablePdf(doc, tab.headers, tab.linhas, tab.totais, margin, maxWidth, y, fmt)
    y += 2
  }
  if (sub.textoDepois && sub.textoDepois !== '<p></p>') {
    y = addHtmlToPdf(doc, sub.textoDepois, margin, maxWidth, y, margin)
  }
  return y + BLANK_LINE
}

// ── Tabela genérica (mapa do imobilizado): 1 coluna de nome + N de valores ──

function tabelaGenericaPdf(doc: jsPDF, tab: TabelaExport, x: number, maxWidth: number, startY: number): number {
  let y = startY
  const pageH = doc.internal.pageSize.getHeight()
  if (y > pageH - 50) { doc.addPage(); y = 20 }
  if (tab.titulo) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(20, 20, 20)
    doc.text(tab.titulo, x, y)
    y += 4
  }
  const n = tab.cabecalho.length - 1
  const nameW = maxWidth * (n >= 6 ? 0.22 : 0.28)
  const valW = (maxWidth - nameW) / n
  const colStyles: Record<number, object> = { 0: { cellWidth: nameW } }
  for (let i = 1; i <= n; i++) colStyles[i] = { cellWidth: valW, halign: 'right' as const }
  const pageW = doc.internal.pageSize.getWidth()
  autoTable(doc, {
    startY: y,
    head: [tab.cabecalho.map((h, i) => ({ content: h, styles: { halign: i === 0 ? 'left' as const : 'right' as const } }))],
    body: tab.linhas,
    foot: [tab.total.map((v, i) => ({ content: v, styles: { fontStyle: 'bold' as const, halign: i === 0 ? 'left' as const : 'right' as const } }))],
    theme: 'plain',
    styles: { fontSize: 8, cellPadding: 1.1 },
    headStyles: { fontStyle: 'bold' },
    columnStyles: colStyles,
    margin: { left: x, right: pageW - x - maxWidth },
  })
  return lastAutoTableFinalY(doc) + BLANK_LINE
}

// ── Nota de patrimônio líquido (quadro Capital Social: 4 colunas) ──────────

const HEADERS_CAPITAL = ['Sócio', 'Quotas', '%', 'Valor (R$)']

function capitalTablePdf(doc: jsPDF, dados: NonNullable<SubnotaPlExport['capital']>, x: number, maxWidth: number, y: number, fmt: (v: number) => string): number {
  const head = [HEADERS_CAPITAL]
  const body = dados.rows.map(r => [r.desc, fmtQuotasExp(r.quotas), fmtPercentExp(r.percentual), fmt(r.valor)])
  const foot: CellDef[][] = [[
    { content: 'Total', styles: { fontStyle: 'bold' } },
    { content: fmtQuotasExp(dados.totalQuotas), styles: { fontStyle: 'bold', halign: 'right' } },
    { content: fmtPercentExp(dados.totalPercentual), styles: { fontStyle: 'bold', halign: 'right' } },
    { content: fmt(dados.totalValor), styles: { fontStyle: 'bold', halign: 'right' } },
  ]]
  const nameW = maxWidth * 0.4
  const valW = (maxWidth - nameW) / 3
  const colStyles: Record<number, object> = { 0: { cellWidth: nameW } }
  for (let i = 1; i <= 3; i++) colStyles[i] = { cellWidth: valW, halign: 'right' as const }
  const pageW = doc.internal.pageSize.getWidth()
  autoTable(doc, {
    startY: y, head, body, foot, theme: 'plain',
    styles: { fontSize: 10, cellPadding: 1.2 },
    headStyles: { fontStyle: 'bold' },
    columnStyles: colStyles,
    margin: { left: x, right: pageW - x - maxWidth },
  })
  return lastAutoTableFinalY(doc) + 4
}

function subnotaPlToPdf(doc: jsPDF, sub: SubnotaPlExport, margin: number, maxWidth: number, startY: number, fmt: (v: number) => string): number {
  let y = startY
  const pageH = doc.internal.pageSize.getHeight()
  if (y > pageH - 40) { doc.addPage(); y = 20 }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(20, 20, 20)
  const titulo = sub.numero ? `${sub.numero} — ${sub.titulo}` : sub.titulo
  for (const ln of doc.splitTextToSize(titulo, maxWidth) as string[]) { doc.text(ln, margin, y); y += 5 }
  y += 2

  if (sub.textoAntes && sub.textoAntes !== '<p></p>') {
    y = addHtmlToPdf(doc, sub.textoAntes, margin, maxWidth, y, margin)
    y += BLANK_LINE
  }
  if (sub.capital && sub.capital.rows.length > 0) {
    y = capitalTablePdf(doc, sub.capital, margin, maxWidth, y, fmt)
    y += 2
  }
  if (sub.textoDepois && sub.textoDepois !== '<p></p>') {
    y = addHtmlToPdf(doc, sub.textoDepois, margin, maxWidth, y, margin)
  }
  return y + BLANK_LINE
}

function renderQuadroPdf(doc: jsPDF, quadro: NotaQuadro, params: DFParams, x: number, maxWidth: number, startY: number, fmt: (v: number) => string): number {
  const hasDual = !!params.periodo1
  let y = startY

  const head = hasDual
    ? [['', periodoLabel(params.periodo1!), periodoLabel(params.periodo2)]]
    : [['', periodoLabel(params.periodo2)]]

  const boldR = { fontStyle: 'bold' as const, halign: 'right' as const }
  const body: CellDef[][] = quadro.linhas.map(l => {
    if (l.isBlank) return hasDual ? ['', '', ''] : ['', '']
    if (l.isCalculado) {
      return hasDual
        ? [{ content: l.desc_ne, styles: { fontStyle: 'bold' as const } }, { content: fmt(l.saldoInicial ?? 0), styles: boldR }, { content: fmt(l.saldoFinal), styles: boldR }]
        : [{ content: l.desc_ne, styles: { fontStyle: 'bold' as const } }, { content: fmt(l.saldoFinal), styles: boldR }]
    }
    return hasDual
      ? [descComSinal(l), fmt(l.saldoInicial ?? 0), fmt(l.saldoFinal)]
      : [descComSinal(l), fmt(l.saldoFinal)]
  })

  const foot: CellDef[][] | undefined = quadro.ocultarSubtotal
    ? undefined
    : hasDual
      ? [[
          { content: quadro.rotuloSubtotal ?? '', styles: { fontStyle: 'bold' } },
          { content: fmt(quadro.subtotalInicial ?? 0), styles: { fontStyle: 'bold', halign: 'right' } },
          { content: fmt(quadro.subtotalFinal), styles: { fontStyle: 'bold', halign: 'right' } },
        ]]
      : [[
          { content: quadro.rotuloSubtotal ?? '', styles: { fontStyle: 'bold' } },
          { content: fmt(quadro.subtotalFinal), styles: { fontStyle: 'bold', halign: 'right' } },
        ]]

  const colStyles: Record<number, object> = hasDual
    ? { 0: { cellWidth: maxWidth * 0.5 }, 1: { cellWidth: maxWidth * 0.25, halign: 'right' as const }, 2: { cellWidth: maxWidth * 0.25, halign: 'right' as const } }
    : { 0: { cellWidth: maxWidth * 0.65 }, 1: { cellWidth: maxWidth * 0.35, halign: 'right' as const } }

  const pageW = doc.internal.pageSize.getWidth()
  autoTable(doc, {
    startY: y,
    head,
    body,
    foot,
    theme: 'plain',
    styles: { fontSize: 12, cellPadding: 1.5 },
    headStyles: { fontStyle: 'bold' },
    columnStyles: colStyles,
    margin: { left: x, right: pageW - x - maxWidth },
  })
  return lastAutoTableFinalY(doc) + 4
}

function renderResumoPdf(doc: jsPDF, quadros: NotaQuadro[], params: DFParams, x: number, maxWidth: number, startY: number, fmt: (v: number) => string): number {
  const hasDual = !!params.periodo1
  const { ativoFinal, ativoInicial, passivoFinal, passivoInicial } = resumoAtivoPassivo(quadros)

  const head = hasDual
    ? [['', periodoLabel(params.periodo1!), periodoLabel(params.periodo2)]]
    : [['', periodoLabel(params.periodo2)]]

  const liquidoFinal = ativoFinal - passivoFinal
  const liquidoInicial = ativoInicial - passivoInicial

  const body = hasDual
    ? [
        [{ content: 'ATIVO', styles: { fontStyle: 'bold' } }, { content: fmt(ativoInicial), styles: { fontStyle: 'bold', halign: 'right' } }, { content: fmt(ativoFinal), styles: { fontStyle: 'bold', halign: 'right' } }],
        [{ content: 'PASSIVO', styles: { fontStyle: 'bold' } }, { content: fmt(passivoInicial), styles: { fontStyle: 'bold', halign: 'right' } }, { content: fmt(passivoFinal), styles: { fontStyle: 'bold', halign: 'right' } }],
        [{ content: 'LÍQUIDO', styles: { fontStyle: 'italic' } }, { content: fmtLiquido(liquidoInicial, fmt), styles: { fontStyle: 'italic', halign: 'right' } }, { content: fmtLiquido(liquidoFinal, fmt), styles: { fontStyle: 'italic', halign: 'right' } }],
      ]
    : [
        [{ content: 'ATIVO', styles: { fontStyle: 'bold' } }, { content: fmt(ativoFinal), styles: { fontStyle: 'bold', halign: 'right' } }],
        [{ content: 'PASSIVO', styles: { fontStyle: 'bold' } }, { content: fmt(passivoFinal), styles: { fontStyle: 'bold', halign: 'right' } }],
        [{ content: 'LÍQUIDO', styles: { fontStyle: 'italic' } }, { content: fmtLiquido(liquidoFinal, fmt), styles: { fontStyle: 'italic', halign: 'right' } }],
      ]

  const colStyles: Record<number, object> = hasDual
    ? { 0: { cellWidth: maxWidth * 0.5 }, 1: { cellWidth: maxWidth * 0.25, halign: 'right' as const }, 2: { cellWidth: maxWidth * 0.25, halign: 'right' as const } }
    : { 0: { cellWidth: maxWidth * 0.65 }, 1: { cellWidth: maxWidth * 0.35, halign: 'right' as const } }

  const pageW = doc.internal.pageSize.getWidth()
  autoTable(doc, {
    startY,
    head,
    body: body as unknown as CellDef[][],
    theme: 'plain',
    styles: { fontSize: 12, cellPadding: 1.5 },
    headStyles: { fontStyle: 'bold' },
    columnStyles: colStyles,
    margin: { left: x, right: pageW - x - maxWidth },
  })
  return lastAutoTableFinalY(doc) + 4
}

function renderQuadroAgrupadoPdf(doc: jsPDF, agrupado: QuadroAgrupadoRender, params: DFParams, x: number, maxWidth: number, startY: number, fmt: (v: number) => string): number {
  const hasDual = !!params.periodo1
  const pageW = doc.internal.pageSize.getWidth()
  const colStyles: Record<number, object> = hasDual
    ? { 0: { cellWidth: maxWidth * 0.5 }, 1: { cellWidth: maxWidth * 0.25, halign: 'right' as const }, 2: { cellWidth: maxWidth * 0.25, halign: 'right' as const } }
    : { 0: { cellWidth: maxWidth * 0.65 }, 1: { cellWidth: maxWidth * 0.35, halign: 'right' as const } }

  const head = hasDual
    ? [['', periodoLabel(params.periodo1!), periodoLabel(params.periodo2)]]
    : [['', periodoLabel(params.periodo2)]]
  const body = agrupado.linhas.map(l => hasDual
    ? [l.desc_ne, fmt(l.saldoInicial ?? 0), fmt(l.saldoFinal)]
    : [l.desc_ne, fmt(l.saldoFinal)])

  const linha = (label: string, ini: number, fim: number): CellDef[] => hasDual
    ? [{ content: label, styles: { fontStyle: 'bold' } }, { content: fmt(ini), styles: { fontStyle: 'bold', halign: 'right' } }, { content: fmt(fim), styles: { fontStyle: 'bold', halign: 'right' } }]
    : [{ content: label, styles: { fontStyle: 'bold' } }, { content: fmt(fim), styles: { fontStyle: 'bold', halign: 'right' } }]

  autoTable(doc, {
    startY: startY,
    head,
    body,
    foot: [linha('Total', agrupado.totalInicial ?? 0, agrupado.totalFinal)],
    theme: 'plain',
    styles: { fontSize: 12, cellPadding: 1.5 },
    headStyles: { fontStyle: 'bold' },
    columnStyles: colStyles,
    margin: { left: x, right: pageW - x - maxWidth },
  })
  let y = lastAutoTableFinalY(doc) + 2

  const miniBody: CellDef[][] = agrupado.rodape.map(r => linha(r.label, r.inicial ?? 0, r.final))
  autoTable(doc, {
    startY: y,
    body: miniBody,
    theme: 'plain',
    styles: { fontSize: 12, cellPadding: 1.5 },
    columnStyles: colStyles,
    margin: { left: x, right: pageW - x - maxWidth },
  })
  y = lastAutoTableFinalY(doc) + 4
  return y
}

/** Valor da nota na escala: R$ mil sem casas, reais sem centavos ou com centavos. */
function fmtNota(escala: Escala): (v: number) => string {
  return (v: number) => {
    const reais = deUnidades(emUnidades(v, escala), escala)
    return escala === 'mil' ? fmtMoeda(reais / 1000, 0) : fmtMoeda(reais, escala === 'centavos' ? 2 : 0)
  }
}

export async function gerarNotasPdf(params: DFParams, notas: NotaParaImpressao[], escala: Escala = 'mil'): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const margin = 15
  const pageW = doc.internal.pageSize.getWidth()
  const maxWidth = pageW - margin * 2
  const fmt = fmtNota(escala)

  let first = true
  for (const nota of notas) {
    if (!first) doc.addPage()
    first = false

    let y = await addHeader(doc, params, 'Notas Explicativas')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(20, 20, 20)
    const linhasTitulo = doc.splitTextToSize(tituloNota(nota), maxWidth) as string[]
    for (const linha of linhasTitulo) {
      doc.text(linha, margin, y)
      y += 5.5
    }
    y += BLANK_LINE

    if (nota.tipo === 'investimento' && nota.invest) {
      for (const sub of nota.invest.subnotas) {
        y = subnotaInvestToPdf(doc, sub, margin, maxWidth, y, fmt)
      }
      continue
    }

    if (nota.tipo === 'patrimonio_liquido' && nota.pl) {
      for (const sub of nota.pl.subnotas) {
        y = subnotaPlToPdf(doc, sub, margin, maxWidth, y, fmt)
      }
      continue
    }

    const temTextoAntes = !!nota.textoAntes && nota.textoAntes !== '<p></p>'
    if (temTextoAntes) {
      y = addHtmlToPdf(doc, nota.textoAntes, margin, maxWidth, y, margin)
      y += BLANK_LINE
    }

    if (nota.tipo === 'imobilizado' && nota.imob) {
      for (const tab of nota.imob(fmt)) y = tabelaGenericaPdf(doc, tab, margin, maxWidth, y)
    }

    if (nota.tipo === 'quadro') {
      const modoAgr = modoAgrupamentoEfetivo(nota)
      if (modoAgr) {
        y = renderQuadroAgrupadoPdf(doc, montarQuadroAgrupado(nota.quadros, modoAgr), params, margin, maxWidth, y, fmt)
      } else {
        for (const quadro of nota.quadros) {
          y = renderQuadroPdf(doc, quadro, params, margin, maxWidth, y, fmt)
        }
        if (deveExibirResumo(nota.quadros)) {
          y = renderResumoPdf(doc, nota.quadros, params, margin, maxWidth, y, fmt)
          y += BLANK_LINE
        }
      }
    }

    if (nota.tipo === 'quadro' && nota.detalhes?.length) {
      for (const b of nota.detalhes) {
        if (y > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); y = 20 }
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(12)
        doc.setTextColor(20, 20, 20)
        for (const ln of doc.splitTextToSize(`(${b.letra}) ${b.titulo}`, maxWidth) as string[]) { doc.text(ln, margin, y); y += 5.5 }
        y = renderQuadroPdf(doc, blocoComoQuadro(b, !!params.periodo1), params, margin, maxWidth, y, fmt)
        y += BLANK_LINE
      }
    }

    const temTextoDepois = !!nota.textoDepois && nota.textoDepois !== '<p></p>'
    if (temTextoDepois) {
      y = addHtmlToPdf(doc, nota.textoDepois, margin, maxWidth, y, margin)
    }
  }

  doc.save(`Notas_Explicativas_${params.empresa.abreviacao}_${params.periodo2.anoVigencia}.pdf`)
}

// ── DOCX ─────────────────────────────────────────────────────────────────

function quadroToDocx(quadro: NotaQuadro, params: DFParams, showLabel = false, fmt: (v: number) => string = fmtMoeda): (Paragraph | Table)[] {
  const hasDual = !!params.periodo1
  const cw = hasDual ? COL_WIDTHS_DUAL : COL_WIDTHS_SINGLE
  // cw[0]=desc, cw[1]=val1, cw[2]=spacer (dual only), cw[3]=val2 (dual only)

  const headCells = hasDual
    ? [
        cell('', { size: 24, font: 'Arial', width: cw[0] }),
        dateHeaderCell(periodoLabel(params.periodo1!), cw[1]),
        spacerCell(),
        dateHeaderCell(periodoLabel(params.periodo2), cw[3]),
      ]
    : [
        cell('', { size: 24, font: 'Arial', width: cw[0] }),
        dateHeaderCell(periodoLabel(params.periodo2), cw[1]),
      ]
  const rows: TableRow[] = [new TableRow({ height: ROW_HEIGHT, children: headCells })]

  for (const linha of quadro.linhas) {
    if (linha.isBlank) {
      const blankCells = hasDual
        ? [cell('', { size: 24, font: 'Arial', width: cw[0] }), cell('', { size: 24, font: 'Arial', width: cw[1] }), spacerCell(), cell('', { size: 24, font: 'Arial', width: cw[3] })]
        : [cell('', { size: 24, font: 'Arial', width: cw[0] }), cell('', { size: 24, font: 'Arial', width: cw[1] })]
      rows.push(new TableRow({ height: ROW_HEIGHT, children: blankCells }))
      continue
    }
    const b = !!linha.isCalculado
    const cells = hasDual
      ? [
          cell(descComSinal(linha), { bold: b, size: 24, font: 'Arial', width: cw[0] }),
          cell(fmt(linha.saldoInicial ?? 0), { bold: b, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[1] }),
          spacerCell(),
          cell(fmt(linha.saldoFinal), { bold: b, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[3] }),
        ]
      : [
          cell(descComSinal(linha), { bold: b, size: 24, font: 'Arial', width: cw[0] }),
          cell(fmt(linha.saldoFinal), { bold: b, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[1] }),
        ]
    rows.push(new TableRow({ height: ROW_HEIGHT, children: cells }))
  }

  if (!quadro.ocultarSubtotal) {
    const rot = quadro.rotuloSubtotal ?? ''
    const subtotalCells = hasDual
      ? [
          cell(rot, { bold: true, size: 24, font: 'Arial', width: cw[0] }),
          subtotalCell(fmt(quadro.subtotalInicial ?? 0), { align: AlignmentType.RIGHT, widthDxa: cw[1] }),
          spacerCell(),
          subtotalCell(fmt(quadro.subtotalFinal), { align: AlignmentType.RIGHT, widthDxa: cw[3] }),
        ]
      : [
          cell(rot, { bold: true, size: 24, font: 'Arial', width: cw[0] }),
          subtotalCell(fmt(quadro.subtotalFinal), { align: AlignmentType.RIGHT, widthDxa: cw[1] }),
        ]
    rows.push(new TableRow({ height: ROW_HEIGHT, children: subtotalCells }))
  }

  const result: (Paragraph | Table)[] = []
  if (showLabel) {
    const sg = quadro.subgrupo
    const labelText = sg.desc_subgrupo
      ? `${sg.sigla_subgrupo} — ${sg.desc_subgrupo}`
      : sg.sigla_subgrupo
    result.push(new Paragraph({
      children: [new TextRun({ text: labelText, size: 18, font: 'Arial', color: '888888', italics: true })],
    }))
  }
  result.push(new Table({ width: { size: TOTAL_DXA, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: cw, borders: NO_BORDERS, rows, alignment: AlignmentType.RIGHT }))
  result.push(new Paragraph({ text: '' }))
  return result
}

function resumoToDocx(quadros: NotaQuadro[], params: DFParams, fmt: (v: number) => string = fmtMoeda): Table {
  const hasDual = !!params.periodo1
  const cw = hasDual ? COL_WIDTHS_DUAL : COL_WIDTHS_SINGLE
  const { ativoFinal, ativoInicial, passivoFinal, passivoInicial } = resumoAtivoPassivo(quadros)

  const headCells = hasDual
    ? [
        cell('', { size: 24, font: 'Arial', width: cw[0] }),
        dateHeaderCell(periodoLabel(params.periodo1!), cw[1]),
        spacerCell(),
        dateHeaderCell(periodoLabel(params.periodo2), cw[3]),
      ]
    : [
        cell('', { size: 24, font: 'Arial', width: cw[0] }),
        dateHeaderCell(periodoLabel(params.periodo2), cw[1]),
      ]
  const rows: TableRow[] = [new TableRow({ height: ROW_HEIGHT, children: headCells })]

  const ativoCells = hasDual
    ? [
        cell('ATIVO', { bold: true, size: 24, font: 'Arial', width: cw[0] }),
        cell(fmt(ativoInicial), { bold: true, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[1] }),
        spacerCell(),
        cell(fmt(ativoFinal), { bold: true, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[3] }),
      ]
    : [
        cell('ATIVO', { bold: true, size: 24, font: 'Arial', width: cw[0] }),
        cell(fmt(ativoFinal), { bold: true, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[1] }),
      ]
  const passivoCells = hasDual
    ? [
        cell('PASSIVO', { bold: true, size: 24, font: 'Arial', width: cw[0] }),
        cell(fmt(passivoInicial), { bold: true, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[1] }),
        spacerCell(),
        cell(fmt(passivoFinal), { bold: true, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[3] }),
      ]
    : [
        cell('PASSIVO', { bold: true, size: 24, font: 'Arial', width: cw[0] }),
        cell(fmt(passivoFinal), { bold: true, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[1] }),
      ]
  const liquidoFinal = ativoFinal - passivoFinal
  const liquidoInicial = ativoInicial - passivoInicial

  const liquidoCells = hasDual
    ? [
        cell('LÍQUIDO', { italics: true, size: 24, font: 'Arial', width: cw[0] }),
        subtotalCell(fmtLiquido(liquidoInicial, fmt), { align: AlignmentType.RIGHT, widthDxa: cw[1], italics: true }),
        spacerCell(),
        subtotalCell(fmtLiquido(liquidoFinal, fmt), { align: AlignmentType.RIGHT, widthDxa: cw[3], italics: true }),
      ]
    : [
        cell('LÍQUIDO', { italics: true, size: 24, font: 'Arial', width: cw[0] }),
        subtotalCell(fmtLiquido(liquidoFinal, fmt), { align: AlignmentType.RIGHT, widthDxa: cw[1], italics: true }),
      ]

  rows.push(new TableRow({ height: ROW_HEIGHT, children: ativoCells }))
  rows.push(new TableRow({ height: ROW_HEIGHT, children: passivoCells }))
  rows.push(new TableRow({ height: ROW_HEIGHT, children: liquidoCells }))

  return new Table({ width: { size: TOTAL_DXA, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: cw, borders: NO_BORDERS, rows, alignment: AlignmentType.RIGHT })
}

// Larguras da tabela de investimento: 1 coluna de nome + 5 de valores (= TOTAL_DXA)
const INV_VAL_DXA = 1320
const INV_NAME_DXA = TOTAL_DXA - INV_VAL_DXA * 5 // 3038
const INV_WIDTHS = [INV_NAME_DXA, INV_VAL_DXA, INV_VAL_DXA, INV_VAL_DXA, INV_VAL_DXA, INV_VAL_DXA]

function investTableDocx(headers: string[], linhas: InvestLinha[], totais: number[], fmt: (v: number) => string): Table {
  const headCells = headers.map((h, i) =>
    i === 0
      ? cell(h, { bold: true, size: 24, font: 'Arial', width: INV_WIDTHS[0] })
      : dateHeaderCell(h, INV_WIDTHS[i]),
  )
  const rows: TableRow[] = [new TableRow({ height: ROW_HEIGHT, children: headCells })]
  for (const l of linhas) {
    const cells = [cell(l.nome, { bold: l.isWrapper, size: 24, font: 'Arial', width: INV_WIDTHS[0] })]
    l.valores.forEach((v, i) => cells.push(cell(fmt(v), { bold: l.isWrapper, align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: INV_WIDTHS[i + 1] })))
    rows.push(new TableRow({ height: ROW_HEIGHT, children: cells }))
  }
  const totalCells = [cell('Total', { bold: true, size: 24, font: 'Arial', width: INV_WIDTHS[0] })]
  totais.forEach((v, i) => totalCells.push(subtotalCell(fmt(v), { align: AlignmentType.RIGHT, widthDxa: INV_WIDTHS[i + 1] })))
  rows.push(new TableRow({ height: ROW_HEIGHT, children: totalCells }))
  return new Table({ width: { size: TOTAL_DXA, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: INV_WIDTHS, borders: NO_BORDERS, rows })
}

function subnotaInvestToDocx(sub: SubnotaExport, fmt: (v: number) => string): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = []
  out.push(new Paragraph({ children: [new TextRun({ text: tituloSubnota(sub), bold: true, size: 24, font: 'Arial' })] }))
  out.push(new Paragraph({ text: '' }))
  if (sub.textoAntes && sub.textoAntes !== '<p></p>') {
    out.push(...htmlToDocxBlocks(sub.textoAntes))
    out.push(new Paragraph({ text: '' }))
  }
  const tab = investLinhas(sub)
  if (tab) {
    out.push(investTableDocx(tab.headers, tab.linhas, tab.totais, fmt))
    out.push(new Paragraph({ text: '' }))
  }
  if (sub.textoDepois && sub.textoDepois !== '<p></p>') {
    out.push(...htmlToDocxBlocks(sub.textoDepois))
  }
  out.push(new Paragraph({ text: '' }))
  return out
}

// ── Tabela genérica (DOCX) ─────────────────────────────────────────────────

function tabelaGenericaDocx(tab: TabelaExport): (Paragraph | Table)[] {
  const n = tab.cabecalho.length - 1
  const valDxa = n >= 6 ? 1180 : 1320
  const widths = [TOTAL_DXA - valDxa * n, ...Array(n).fill(valDxa) as number[]]
  const size = n >= 6 ? 18 : 20
  const rows: TableRow[] = [new TableRow({
    height: ROW_HEIGHT,
    children: tab.cabecalho.map((h, i) => (i === 0
      ? cell(h, { bold: true, size, font: 'Arial', width: widths[0] })
      : dateHeaderCell(h, widths[i]))),
  })]
  for (const l of tab.linhas) {
    rows.push(new TableRow({
      height: ROW_HEIGHT,
      children: l.map((v, i) => cell(v, { size, font: 'Arial', width: widths[i], align: i === 0 ? undefined : AlignmentType.RIGHT })),
    }))
  }
  rows.push(new TableRow({
    height: ROW_HEIGHT,
    children: tab.total.map((v, i) => (i === 0
      ? cell(v, { bold: true, size, font: 'Arial', width: widths[0] })
      : subtotalCell(v, { align: AlignmentType.RIGHT, widthDxa: widths[i] }))),
  }))
  const out: (Paragraph | Table)[] = []
  if (tab.titulo) out.push(new Paragraph({ children: [new TextRun({ text: tab.titulo, bold: true, size: 22, font: 'Arial' })] }))
  out.push(new Table({ width: { size: TOTAL_DXA, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: widths, borders: NO_BORDERS, rows }))
  out.push(new Paragraph({ text: '' }))
  return out
}

// ── Nota de patrimônio líquido (DOCX) ──────────────────────────────────────

const CAP_VAL_DXA = 1587
const CAP_PERC_DXA = 1000
const CAP_NAME_DXA = TOTAL_DXA - CAP_VAL_DXA * 2 - CAP_PERC_DXA // 5464
const CAP_WIDTHS = [CAP_NAME_DXA, CAP_VAL_DXA, CAP_PERC_DXA, CAP_VAL_DXA]

function capitalTableDocx(dados: NonNullable<SubnotaPlExport['capital']>, fmt: (v: number) => string): Table {
  const headCells = [
    cell(HEADERS_CAPITAL[0], { bold: true, size: 24, font: 'Arial', width: CAP_WIDTHS[0] }),
    dateHeaderCell(HEADERS_CAPITAL[1], CAP_WIDTHS[1]),
    dateHeaderCell(HEADERS_CAPITAL[2], CAP_WIDTHS[2]),
    dateHeaderCell(HEADERS_CAPITAL[3], CAP_WIDTHS[3]),
  ]
  const rows: TableRow[] = [new TableRow({ height: ROW_HEIGHT, children: headCells })]
  for (const r of dados.rows) {
    rows.push(new TableRow({ height: ROW_HEIGHT, children: [
      cell(r.desc, { size: 24, font: 'Arial', width: CAP_WIDTHS[0] }),
      cell(fmtQuotasExp(r.quotas), { align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: CAP_WIDTHS[1] }),
      cell(fmtPercentExp(r.percentual), { align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: CAP_WIDTHS[2] }),
      cell(fmt(r.valor), { align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: CAP_WIDTHS[3] }),
    ] }))
  }
  rows.push(new TableRow({ height: ROW_HEIGHT, children: [
    cell('Total', { bold: true, size: 24, font: 'Arial', width: CAP_WIDTHS[0] }),
    subtotalCell(fmtQuotasExp(dados.totalQuotas), { align: AlignmentType.RIGHT, widthDxa: CAP_WIDTHS[1] }),
    subtotalCell(fmtPercentExp(dados.totalPercentual), { align: AlignmentType.RIGHT, widthDxa: CAP_WIDTHS[2] }),
    subtotalCell(fmt(dados.totalValor), { align: AlignmentType.RIGHT, widthDxa: CAP_WIDTHS[3] }),
  ] }))
  return new Table({ width: { size: TOTAL_DXA, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: CAP_WIDTHS, borders: NO_BORDERS, rows })
}

function subnotaPlToDocx(sub: SubnotaPlExport, fmt: (v: number) => string): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = []
  const titulo = sub.numero ? `${sub.numero} — ${sub.titulo}` : sub.titulo
  out.push(new Paragraph({ children: [new TextRun({ text: titulo, bold: true, size: 24, font: 'Arial' })] }))
  out.push(new Paragraph({ text: '' }))
  if (sub.textoAntes && sub.textoAntes !== '<p></p>') {
    out.push(...htmlToDocxBlocks(sub.textoAntes))
    out.push(new Paragraph({ text: '' }))
  }
  if (sub.capital && sub.capital.rows.length > 0) {
    out.push(capitalTableDocx(sub.capital, fmt))
    out.push(new Paragraph({ text: '' }))
  }
  if (sub.textoDepois && sub.textoDepois !== '<p></p>') {
    out.push(...htmlToDocxBlocks(sub.textoDepois))
  }
  out.push(new Paragraph({ text: '' }))
  return out
}

function quadroAgrupadoToDocx(agrupado: QuadroAgrupadoRender, params: DFParams, fmt: (v: number) => string): (Paragraph | Table)[] {
  const hasDual = !!params.periodo1
  const cw = hasDual ? COL_WIDTHS_DUAL : COL_WIDTHS_SINGLE

  const headCells = hasDual
    ? [cell('', { size: 24, font: 'Arial', width: cw[0] }), dateHeaderCell(periodoLabel(params.periodo1!), cw[1]), spacerCell(), dateHeaderCell(periodoLabel(params.periodo2), cw[3])]
    : [cell('', { size: 24, font: 'Arial', width: cw[0] }), dateHeaderCell(periodoLabel(params.periodo2), cw[1])]
  const rows: TableRow[] = [new TableRow({ height: ROW_HEIGHT, children: headCells })]
  for (const l of agrupado.linhas) {
    const cells = hasDual
      ? [cell(l.desc_ne, { size: 24, font: 'Arial', width: cw[0] }), cell(fmt(l.saldoInicial ?? 0), { align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[1] }), spacerCell(), cell(fmt(l.saldoFinal), { align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[3] })]
      : [cell(l.desc_ne, { size: 24, font: 'Arial', width: cw[0] }), cell(fmt(l.saldoFinal), { align: AlignmentType.RIGHT, size: 24, font: 'Arial', width: cw[1] })]
    rows.push(new TableRow({ height: ROW_HEIGHT, children: cells }))
  }
  const totalCells = hasDual
    ? [cell('Total', { bold: true, size: 24, font: 'Arial', width: cw[0] }), subtotalCell(fmt(agrupado.totalInicial ?? 0), { align: AlignmentType.RIGHT, widthDxa: cw[1] }), spacerCell(), subtotalCell(fmt(agrupado.totalFinal), { align: AlignmentType.RIGHT, widthDxa: cw[3] })]
    : [cell('Total', { bold: true, size: 24, font: 'Arial', width: cw[0] }), subtotalCell(fmt(agrupado.totalFinal), { align: AlignmentType.RIGHT, widthDxa: cw[1] })]
  rows.push(new TableRow({ height: ROW_HEIGHT, children: totalCells }))
  const mainTable = new Table({ width: { size: TOTAL_DXA, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: cw, borders: NO_BORDERS, rows, alignment: AlignmentType.RIGHT })

  const miniRow = (label: string, ini: number, fim: number): TableRow => new TableRow({
    height: ROW_HEIGHT,
    children: hasDual
      ? [cell(label, { bold: true, size: 24, font: 'Arial', width: cw[0] }), subtotalCell(fmt(ini), { align: AlignmentType.RIGHT, widthDxa: cw[1] }), spacerCell(), subtotalCell(fmt(fim), { align: AlignmentType.RIGHT, widthDxa: cw[3] })]
      : [cell(label, { bold: true, size: 24, font: 'Arial', width: cw[0] }), subtotalCell(fmt(fim), { align: AlignmentType.RIGHT, widthDxa: cw[1] })],
  })
  const miniTable = new Table({
    width: { size: TOTAL_DXA, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: cw, borders: NO_BORDERS, alignment: AlignmentType.RIGHT,
    rows: agrupado.rodape.map(r => miniRow(r.label, r.inicial ?? 0, r.final)),
  })

  return [mainTable, new Paragraph({ text: '' }), miniTable, new Paragraph({ text: '' })]
}

export async function gerarNotasDocx(params: DFParams, notas: NotaParaImpressao[], escala: Escala = 'mil'): Promise<void> {
  const fmt = fmtNota(escala)
  const pageHeader = await buildPageHeader(params)
  const tituloNotas = params.periodo1
    ? `Notas Explicativas às Demonstrações Financeiras dos exercícios findos em ${dataExtenso(params.periodo1.mes, params.periodo1.ano)} e ${dataExtenso(params.periodo2.mes, params.periodo2.ano)}`
    : `Notas Explicativas às Demonstrações Financeiras do exercício findo em ${dataExtenso(params.periodo2.mes, params.periodo2.ano)}`
  const children: (Paragraph | Table)[] = buildDocxBodyHeader(params, tituloNotas, escala)

  for (const nota of notas) {
    children.push(new Paragraph({ children: [new TextRun({ text: tituloNota(nota), bold: true, size: 24, font: 'Arial' })] }))
    children.push(new Paragraph({ text: '' }))

    if (nota.tipo === 'investimento' && nota.invest) {
      for (const sub of nota.invest.subnotas) children.push(...subnotaInvestToDocx(sub, fmt))
      children.push(new Paragraph({ text: '' }))
      continue
    }

    if (nota.tipo === 'patrimonio_liquido' && nota.pl) {
      for (const sub of nota.pl.subnotas) children.push(...subnotaPlToDocx(sub, fmt))
      children.push(new Paragraph({ text: '' }))
      continue
    }

    const temTextoAntes = !!nota.textoAntes && nota.textoAntes !== '<p></p>'
    if (temTextoAntes) {
      children.push(...htmlToDocxBlocks(nota.textoAntes))
      children.push(new Paragraph({ text: '' }))
    }

    if (nota.tipo === 'imobilizado' && nota.imob) {
      for (const tab of nota.imob(fmt)) children.push(...tabelaGenericaDocx(tab))
    }

    if (nota.tipo === 'quadro') {
      const modoAgr = modoAgrupamentoEfetivo(nota)
      if (modoAgr) {
        children.push(...quadroAgrupadoToDocx(montarQuadroAgrupado(nota.quadros, modoAgr), params, fmt))
      } else {
        const multiQuadro = nota.quadros.length > 1
        for (const quadro of nota.quadros) {
          children.push(...quadroToDocx(quadro, params, multiQuadro, fmt))
        }
        if (deveExibirResumo(nota.quadros)) {
          children.push(resumoToDocx(nota.quadros, params, fmt))
          children.push(new Paragraph({ text: '' }))
        }
      }
    }

    if (nota.tipo === 'quadro' && nota.detalhes?.length) {
      for (const b of nota.detalhes) {
        children.push(new Paragraph({ keepNext: true, children: [new TextRun({ text: `(${b.letra}) ${b.titulo}`, bold: true, size: 24, font: 'Arial' })] }))
        children.push(...quadroToDocx(blocoComoQuadro(b, !!params.periodo1), params, false, fmt))
      }
    }

    const temTextoDepois = !!nota.textoDepois && nota.textoDepois !== '<p></p>'
    if (temTextoDepois) {
      children.push(...htmlToDocxBlocks(nota.textoDepois))
    }

    children.push(new Paragraph({ text: '' }))
  }

  const doc = new Document({ sections: [{ properties: { page: { margin: { top: 1276, bottom: 1276, left: 1134, right: 1134 } } }, headers: pageHeader ? { default: pageHeader } : undefined, children }] })
  const blob = await Packer.toBlob(doc)
  downloadBlob(blob, `Notas_Explicativas_${params.empresa.abreviacao}_${params.periodo2.anoVigencia}.docx`)
}
