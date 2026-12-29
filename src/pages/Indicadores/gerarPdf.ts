// Exportação de todos os indicadores em PDF (A4 paisagem, jsPDF + autoTable).
// Uma página por categoria: tabela com os 12 meses realizados e os 12 projetados de cada
// indicador, seguida dos gráficos. No fim, metodologia (fórmulas, faixas, projeção) e referências.
// Carregado sob demanda pela tela (import dinâmico), para não pesar no bundle inicial.
import { jsPDF } from 'jspdf'
import autoTable, { type CellDef, type RowInput } from 'jspdf-autotable'
import { CATEGORIAS, REFERENCIAS, type Categoria, type Faixa, type Formato, type IndicadorDef } from './catalogo'
import { HORIZONTE, fmtNumero, numero, type Serie } from './serie'

export interface ItemPdf { def: IndicadorDef; serie: Serie; pendentes: string[] }
export interface ParamsPdf {
  empresasTexto: string
  referencia: string   // ex.: Nov/26
  notas: string[]
  itens: ItemPdf[]
  nomeArquivo: string
}

const MARGEM = 12
const AZUL_ESCURO: [number, number, number] = [30, 30, 120]
const AZUL_PROJ: [number, number, number] = [29, 78, 216]
const FUNDO_PROJ: [number, number, number] = [239, 246, 255]
const COR_FAIXA: Record<Faixa, [number, number, number]> = {
  bom: [4, 120, 87],
  atencao: [180, 83, 9],
  ruim: [185, 28, 28],
}
const ROTULO_FAIXA: Record<Faixa, string> = { bom: 'Bom', atencao: 'Atenção', ruim: 'Ruim' }

/** A fonte padrão do jsPDF só tem Latin-1/WinAnsi: troca o que ela não desenha. */
function t(s: string): string {
  return s
    .replace(/−/g, '-').replace(/≤/g, '<=').replace(/≥/g, '>=')
    .replace(/α/g, 'alfa').replace(/β/g, 'beta').replace(/φ/g, 'phi')
    .replace(/[\u2009\u202F]/g, ' ')
    .replace(/[^\x00-\xFF—–…“”‘’•]/g, '?')
}

const fmtCompacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumSignificantDigits: 3 })
/** No PDF a moeda sai sem "R$" (as colunas são estreitas); a nota do cabeçalho avisa. */
function fmtPdf(v: number, formato: Formato): string {
  return t(formato === 'moeda' ? fmtCompacto.format(v) : fmtNumero(v, formato))
}

// ── cabeçalho e rodapé ───────────────────────────────────────────────────────

const comCabecalho = new Set<number>()

function cabecalho(doc: jsPDF, p: ParamsPdf, titulo: string): number {
  comCabecalho.add(doc.getCurrentPageInfo().pageNumber)
  const largura = doc.internal.pageSize.getWidth()
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...AZUL_ESCURO)
  doc.text(t(titulo), MARGEM, 14)
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(90, 90, 90)
  doc.text(t(p.empresasTexto), MARGEM, 19, { maxWidth: largura - MARGEM * 2 - 60 })
  doc.text(t(`Mês de referência: ${p.referencia}`), largura - MARGEM, 14, { align: 'right' })
  doc.setDrawColor(180, 180, 200).line(MARGEM, 22, largura - MARGEM, 22)
  return 27
}

function rodapes(doc: jsPDF, p: ParamsPdf): void {
  const n = doc.getNumberOfPages()
  const largura = doc.internal.pageSize.getWidth()
  const altura = doc.internal.pageSize.getHeight()
  const gerado = new Date().toLocaleDateString('pt-BR')
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    if (!comCabecalho.has(i)) cabecalho(doc, p, 'Indicadores econômico-financeiros (continuação)')
    doc.setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(150, 150, 150)
    doc.text(t(`Gerado em ${gerado} · A projeção estende a tendência histórica; não considera sazonalidade, eventos futuros nem decisões da empresa.`), MARGEM, altura - 6)
    doc.text(`Página ${i} de ${n}`, largura - MARGEM, altura - 6, { align: 'right' })
  }
}

// ── tabela da categoria ──────────────────────────────────────────────────────

interface CelulaInfo { faixa?: Faixa | null; projecao?: boolean }

function tabelaCategoria(doc: jsPDF, itens: ItemPdf[], y: number): number {
  const largura = doc.internal.pageSize.getWidth() - MARGEM * 2
  const colNome = 42
  const colMes = (largura - colNome) / (HORIZONTE * 2)
  const ref = itens[0].serie

  const head: RowInput[] = [
    [
      { content: 'Indicador', rowSpan: 2, styles: { valign: 'middle' } },
      { content: 'Realizado', colSpan: HORIZONTE, styles: { halign: 'center' } },
      { content: t('Projeção'), colSpan: HORIZONTE, styles: { halign: 'center', fillColor: AZUL_PROJ } },
    ],
    [
      ...ref.historico.map(h => ({ content: t(h.p.rotulo), styles: { halign: 'right' as const } })),
      ...ref.futuros.map(f => ({ content: t(f.rotulo), styles: { halign: 'right' as const, fillColor: AZUL_PROJ } })),
    ],
  ]

  const info = new Map<string, CelulaInfo>()   // `${linha}:${coluna}`
  const body: RowInput[] = itens.map(({ def, serie, pendentes }, linha) => {
    const nome: CellDef = { content: t(def.nome), styles: { fontStyle: 'bold' } }
    if (pendentes.length > 0) {
      return [nome, {
        content: t(`Classificação pendente: falta ligar itens de BP/DRE ao papel ${pendentes.join(', ')}.`),
        colSpan: HORIZONTE * 2, styles: { textColor: COR_FAIXA.atencao, fontStyle: 'italic', halign: 'left' },
      }]
    }
    const realizados: CellDef[] = serie.historico.map((h, i) => {
      const v = numero(h.r)
      if (def.formato === 'texto' && h.r && !('erro' in h.r)) {
        info.set(`${linha}:${i + 1}`, { faixa: def.faixa ? def.faixa(h.r.valor) : null })
        return { content: fmtPdf(h.r.valor, 'texto') }
      }
      info.set(`${linha}:${i + 1}`, { faixa: v != null && def.faixa ? def.faixa(v) : null })
      return { content: v == null ? '—' : `${fmtPdf(v, def.formato)}${h.anualizado ? '*' : ''}` }
    })
    const projetados: CellDef[] = serie.futuros.map((_, i) => {
      info.set(`${linha}:${HORIZONTE + i + 1}`, { projecao: true })
      const v = serie.projecao ? serie.projecao.previsto[i] : null
      return { content: v == null ? '—' : fmtPdf(v, def.formato) }
    })
    return [nome, ...realizados, ...projetados]
  })

  const columnStyles: Record<number, { cellWidth: number; halign?: 'right' }> = { 0: { cellWidth: colNome } }
  for (let c = 1; c <= HORIZONTE * 2; c++) columnStyles[c] = { cellWidth: colMes, halign: 'right' }

  autoTable(doc, {
    startY: y,
    margin: { left: MARGEM, right: MARGEM, top: 27 },
    head,
    body,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 5.8, cellPadding: { top: 1, bottom: 1, left: 0.5, right: 0.7 }, lineColor: [225, 228, 235], lineWidth: 0.1, overflow: 'linebreak' },
    headStyles: { fillColor: AZUL_ESCURO, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6 },
    columnStyles,
    didParseCell: (d) => {
      if (d.section !== 'body') return
      const ci = info.get(`${d.row.index}:${d.column.index}`)
      if (!ci) return
      if (ci.projecao) {
        d.cell.styles.textColor = AZUL_PROJ
        d.cell.styles.fontStyle = 'italic'
        d.cell.styles.fillColor = FUNDO_PROJ
      } else if (ci.faixa) {
        d.cell.styles.textColor = COR_FAIXA[ci.faixa]
      }
    },
  })
  return (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
}

// ── gráfico de um indicador ──────────────────────────────────────────────────

function grafico(doc: jsPDF, x: number, y: number, w: number, h: number, item: ItemPdf): void {
  const { def, serie } = item
  const proj = serie.projecao
  const atual = numero(serie.historico[serie.historico.length - 1].r)
  const final = proj ? proj.previsto[proj.previsto.length - 1] : null

  doc.setDrawColor(225, 228, 235).setLineWidth(0.2).roundedRect(x, y, w, h, 1.5, 1.5, 'S')
  doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(40, 40, 40)
  doc.text(t(def.nome), x + 3, y + 5, { maxWidth: w - 40 })
  doc.setFont('helvetica', 'normal').setFontSize(6.5)
  let tx = x + w - 3
  if (final != null) {
    const cor = def.faixa ? COR_FAIXA[def.faixa(final)] : AZUL_PROJ
    doc.setTextColor(...cor)
    const s = `proj. ${fmtPdf(final, def.formato)}`
    doc.text(t(s), tx, y + 5, { align: 'right' })
    tx -= doc.getTextWidth(t(s)) + 3
  }
  if (atual != null) {
    doc.setTextColor(...(def.faixa ? COR_FAIXA[def.faixa(atual)] : [40, 40, 40] as [number, number, number]))
    doc.text(t(`atual ${fmtPdf(atual, def.formato)}`), tx, y + 5, { align: 'right' })
  }

  // área do gráfico
  const px = x + 14, py = y + 9, pw = w - 17, ph = h - 15
  const n = HORIZONTE * 2
  const real: (number | null)[] = serie.historico.map(hh => numero(hh.r))
  const ultimo = HORIZONTE - 1
  const todos: number[] = real.filter((v): v is number => v != null)
  if (proj) todos.push(...proj.minimo, ...proj.maximo, ...proj.previsto)
  if (todos.length === 0) return
  let min = Math.min(...todos), max = Math.max(...todos)
  if (min === max) { min -= Math.abs(min) * 0.1 || 1; max += Math.abs(max) * 0.1 || 1 }
  const folga = (max - min) * 0.08
  min -= folga; max += folga
  const X = (i: number) => px + (pw * i) / (n - 1)
  const Y = (v: number) => py + ph - ((v - min) / (max - min)) * ph

  // grade e eixo y
  doc.setFontSize(5.5).setTextColor(150, 150, 150).setDrawColor(240, 241, 245).setLineWidth(0.15)
  for (let k = 0; k <= 3; k++) {
    const v = min + ((max - min) * k) / 3
    doc.line(px, Y(v), px + pw, Y(v))
    doc.text(fmtPdf(v, def.formato), px - 1.5, Y(v) + 1, { align: 'right' })
  }
  // eixo x: um rótulo a cada 3 meses
  const rotulos = [...serie.historico.map(hh => hh.p.rotulo), ...serie.futuros.map(f => f.rotulo)]
  for (let i = 0; i < n; i += 3) doc.text(t(rotulos[i]), X(i), py + ph + 3.5, { align: 'center' })

  // faixa provável
  if (proj && real[ultimo] != null) {
    const sup: [number, number][] = [[X(ultimo), Y(real[ultimo]!)], ...proj.maximo.map((v, i) => [X(ultimo + 1 + i), Y(v)] as [number, number])]
    const inf: [number, number][] = [...proj.minimo.map((v, i) => [X(ultimo + 1 + i), Y(v)] as [number, number])].reverse()
    const pts = [...sup, ...inf]
    const deltas = pts.slice(1).map((pt, i) => [pt[0] - pts[i][0], pt[1] - pts[i][1]])
    doc.setFillColor(205, 225, 252)
    doc.lines(deltas, pts[0][0], pts[0][1], [1, 1], 'F', true)
  }

  // linha do mês de referência
  doc.setDrawColor(200, 200, 200).setLineWidth(0.2).setLineDashPattern([0.8, 0.8], 0)
  doc.line(X(ultimo), py, X(ultimo), py + ph)

  // projeção (tracejada)
  if (proj && real[ultimo] != null) {
    doc.setDrawColor(...AZUL_PROJ).setLineWidth(0.4).setLineDashPattern([1.2, 0.9], 0)
    let ax = X(ultimo), ay = Y(real[ultimo]!)
    proj.previsto.forEach((v, i) => {
      const bx = X(ultimo + 1 + i), by = Y(v)
      doc.line(ax, ay, bx, by)
      ax = bx; ay = by
    })
  }
  doc.setLineDashPattern([], 0)

  // realizado
  doc.setDrawColor(31, 41, 55).setFillColor(31, 41, 55).setLineWidth(0.45)
  for (let i = 1; i < real.length; i++) {
    if (real[i - 1] != null && real[i] != null) doc.line(X(i - 1), Y(real[i - 1]!), X(i), Y(real[i]!))
  }
  real.forEach((v, i) => { if (v != null) doc.circle(X(i), Y(v), 0.45, 'F') })
}

function graficosCategoria(doc: jsPDF, itens: ItemPdf[], y: number): void {
  const altura = doc.internal.pageSize.getHeight()
  const largura = doc.internal.pageSize.getWidth() - MARGEM * 2
  const colunas = 3, gap = 5
  const w = (largura - gap * (colunas - 1)) / colunas, h = 52
  const comGrafico = itens.filter(i =>
    i.pendentes.length === 0 && i.def.formato !== 'texto' && i.serie.historico.some(hh => numero(hh.r) != null))
  let col = 0
  y += 5
  for (const item of comGrafico) {
    if (col === 0 && y + h > altura - 12) { doc.addPage(); y = 27 }
    grafico(doc, MARGEM + col * (w + gap), y, w, h, item)
    col++
    if (col === colunas) { col = 0; y += h + gap }
  }
}

// ── metodologia ──────────────────────────────────────────────────────────────

function metodologia(doc: jsPDF, p: ParamsPdf): void {
  const body: RowInput[] = p.itens.map(({ def }) => {
    const cat = CATEGORIAS.find(c => c.id === def.categoria)
    const partes = [def.formula, '', def.interpretacao]
    if (def.faixaTexto) partes.push('', `Faixas: ${def.faixaTexto}`)
    return [
      { content: t(`${def.nome}\n${cat?.nome ?? ''}`), styles: { fontStyle: 'bold' } },
      { content: t(partes.join('\n')) },
    ]
  })
  autoTable(doc, {
    startY: 27,
    margin: { left: MARGEM, right: MARGEM, top: 27 },
    head: [['Indicador', t('Fórmula, interpretação e faixas de referência')]],
    body,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 1.8, lineColor: [225, 228, 235], lineWidth: 0.1 },
    headStyles: { fillColor: AZUL_ESCURO, textColor: [255, 255, 255] },
    columnStyles: { 0: { cellWidth: 55 } },
    rowPageBreak: 'avoid',
  })

  const refs = new Set<keyof typeof REFERENCIAS>()
  for (const { def } of p.itens) def.referencias.forEach(r => refs.add(r))
  refs.add('GARDNER'); refs.add('HYNDMAN')
  const largura = doc.internal.pageSize.getWidth() - MARGEM * 2
  const altura = doc.internal.pageSize.getHeight()
  let y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8

  const paragrafo = (titulo: string, linhas: string[]) => {
    if (y > altura - 30) { doc.addPage(); y = 27 }
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...AZUL_ESCURO).text(t(titulo), MARGEM, y)
    y += 5
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(50, 50, 50)
    for (const l of linhas) {
      const quebrado = doc.splitTextToSize(t(l), largura) as string[]
      if (y + quebrado.length * 3.5 > altura - 12) { doc.addPage(); y = 27 }
      doc.text(quebrado, MARGEM, y)
      y += quebrado.length * 3.5 + 1.5
    }
    y += 4
  }

  paragrafo('Projeção', [
    'Suavização exponencial de Holt com tendência amortecida (Gardner e McKenzie, 1985), ajustada sobre todo o histórico mensal contínuo até o mês de referência. Os parâmetros (alfa, beta, phi) são escolhidos pelo menor erro de previsão de um passo. A faixa provável (cerca de 95%) se alarga a cada mês projetado. São precisos pelo menos 6 meses seguidos com valor.',
    'É uma extrapolação estatística da tendência passada: não considera sazonalidade, eventos futuros nem decisões da empresa.',
  ])
  paragrafo('Referências', [...refs].map(r => `• ${REFERENCIAS[r]}`))
}

// ── documento ────────────────────────────────────────────────────────────────

export function gerarIndicadoresPdf(p: ParamsPdf): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  comCabecalho.clear()
  const porCategoria = CATEGORIAS
    .map(c => ({ c, itens: p.itens.filter(i => i.def.categoria === c.id) }))
    .filter((x): x is { c: Categoria; itens: ItemPdf[] } => x.itens.length > 0)

  porCategoria.forEach(({ c, itens }, idx) => {
    if (idx > 0) doc.addPage()
    let y = cabecalho(doc, p, 'Indicadores econômico-financeiros')
    if (idx === 0) {
      doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(90, 90, 90)
      const legenda = [
        ...p.notas,
        `Cores do realizado: ${Object.values(ROTULO_FAIXA).join(' / ')} (verde, amarelo, vermelho). Projeção em azul itálico. Valores em reais abreviados (mil, mi, bi).`,
      ]
      for (const l of legenda) {
        const q = doc.splitTextToSize(t(l), doc.internal.pageSize.getWidth() - MARGEM * 2) as string[]
        doc.text(q, MARGEM, y)
        y += q.length * 3.2
      }
      y += 3
    }
    doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...AZUL_ESCURO).text(t(c.nome), MARGEM, y)
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(110, 110, 110).text(t(c.descricao), MARGEM, y + 4.5)
    y = tabelaCategoria(doc, itens, y + 8)
    graficosCategoria(doc, itens, y)
  })

  doc.addPage()
  cabecalho(doc, p, 'Metodologia e referências')
  metodologia(doc, p)
  rodapes(doc, p)
  doc.save(p.nomeArquivo)
}
