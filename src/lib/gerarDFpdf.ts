import type { Escala } from './arredondamento'
import jsPDF from 'jspdf'
import { periodoLabel, type CalcDFResult } from './dfUtils'
import type { DFParams } from './dfData'
import { getLogoUrl } from './logoUtils'
import {
  COMPACTO_DF, DENSO_DF, PAGINA_DF, RODAPE_NE, altCompacto, montarDFs, nomeArquivoDF, notaValores, periodosDF, rotuloColuna,
  textosCapa, type BlocoDF, type DFImpressa, type ExtrasDF,
} from './dfLayout'

export type { DFParams }

async function loadBase64(url: string): Promise<string> {
  const resp = await fetch(url)
  const blob = await resp.blob()
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result as string)
    reader.readAsDataURL(blob)
  })
}

export async function addHeader(doc: jsPDF, params: DFParams, title: string): Promise<number> {
  const logoUrl = getLogoUrl(params.empresa.nome_logo)
  const pageW = doc.internal.pageSize.getWidth()
  const margin = 15
  let y = 15

  if (logoUrl) {
    const imgData = await loadBase64(logoUrl)
    doc.addImage(imgData, 'PNG', margin, y, 40, 15)
  } else {
    doc.setDrawColor(180)
    doc.setFillColor(240, 240, 240)
    doc.rect(margin, y, 40, 15, 'FD')
    doc.setFontSize(7)
    doc.setTextColor(160)
    doc.text('LOGO', margin + 20, y + 9, { align: 'center' })
  }
  y += 22

  doc.setFontSize(12)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(30, 30, 30)
  doc.text(params.empresa.razao_social, margin, y)
  y += 6

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(80, 80, 80)
  const vigenciaText = params.periodo1 && params.periodo1.anoVigencia !== params.periodo2.anoVigencia
    ? `Vigências: ${params.periodo1.anoVigencia} / ${params.periodo2.anoVigencia}`
    : `Vigência: ${params.periodo2.anoVigencia}`
  doc.text(vigenciaText, margin, y)
  y += 5

  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(20, 20, 120)
  doc.text(title, pageW / 2, y, { align: 'center' })

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(80, 80, 80)
  const periodoText = params.periodo1
    ? `${periodoLabel(params.periodo1)} a ${periodoLabel(params.periodo2)}`
    : periodoLabel(params.periodo2)
  doc.text(`Período: ${periodoText}`, pageW / 2, y + 5, { align: 'center' })
  y += 12

  const dataGeracao = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  doc.setFontSize(7)
  doc.setTextColor(150, 150, 150)
  doc.text(`Gerado em ${dataGeracao}`, pageW - margin, y - 2, { align: 'right' })

  doc.setDrawColor(180, 180, 200)
  doc.line(margin, y + 1, pageW - margin, y + 1)
  y += 7

  return y
}

// ── DRE no padrão do modelo (docs/.Modelo_DFs) ──────────────────────────────

const PT = 0.3528 // mm por ponto

/** Logo no canto superior direito, mantendo a proporção (máx. 42 × 16 mm). */
async function logoDireita(doc: jsPDF, params: DFParams, pageW: number, margem: number): Promise<void> {
  const url = getLogoUrl(params.empresa.nome_logo)
  if (!url) return
  try {
    const img = await loadBase64(url)
    const prop = doc.getImageProperties(img)
    let w = 42, h = (prop.height / prop.width) * w
    if (h > 16) { h = 16; w = (prop.width / prop.height) * h }
    doc.addImage(img, 'PNG', pageW - margem - w, 10, w, h)
  } catch {
    // sem logo: segue sem ele
  }
}

type TipoPagina = 'capa' | 'indice' | 'df'

const M = 20                      // margens laterais de 2 cm, como no modelo

/**
 * Desenha uma DF no `doc`: cada bloco começa numa página, com o cabeçalho do modelo.
 * Marca o tipo de cada página em `tipos` (para o rodapé) e devolve a página inicial.
 */
async function desenharDF(doc: jsPDF, params: DFParams, df: DFImpressa, escala: Escala,
  tipos: TipoPagina[], primeira: boolean): Promise<number> {
  const pageW = doc.internal.pageSize.getWidth()
  const util = pageW - M * 2
  const periodos = periodosDF(params)
  const recuoMm = [0, 5, 15]
  const g = PAGINA_DF

  // colunas do bloco: datas (BP, DRE, DRA; DFC: fins dos trechos) ou títulos próprios (DMPL)
  const geometria = (b: BlocoDF) => {
    const cab = b.cabecalhos ?? (b.datas ?? periodos).map(rotuloColuna)
    const n = cab.length
    const colEspaco = b.cabecalhos ? 2 : 3.5
    const colValor = b.cabecalhos ? (util - COMPACTO_DF.colTexto - colEspaco) / n : 28.2
    const colDesc = util - colEspaco - colValor * n
    const xValor = (i: number) => M + colDesc + colEspaco + colValor * i   // borda esquerda da coluna
    return {
      cab, n, colValor, colDesc, xValor, fonte: b.compacto || b.denso ? 10 : 12,
      altLinha: b.denso ? DENSO_DF.altLinha : g.altLinha, altEspaco: b.denso ? DENSO_DF.altEspaco : g.altEspaco,
      // linhas dos valores: no bloco denso ficam mais perto do texto, para não cortar a linha vizinha
      dTopo: b.denso ? 3.4 : (b.compacto ? 10 : 12) * PT + 0.6, dBase: b.denso ? [1.0, 1.6] : [1.8, 2.5],
    }
  }
  type Geo = ReturnType<typeof geometria>

  const novaPagina = async (bloco: BlocoDF, geo: Geo): Promise<number> => {
    if (!(primeira && tipos.length === 0)) doc.addPage()
    tipos.push('df')
    await logoDireita(doc, params, pageW, M)
    let y = 32
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(0, 0, 0)
    doc.text(params.empresa.razao_social.toUpperCase(), M, y, { maxWidth: util })
    y += 12 * PT * 1.25
    const linhasTitulo = doc.splitTextToSize(df.titulo, util) as string[]
    doc.text(linhasTitulo, M, y)
    y += linhasTitulo.length * 12 * PT * 1.2 + 1
    doc.setFont('helvetica', 'normal')
    doc.text(notaValores(escala), M, y)
    y += 3
    doc.setLineWidth(0.6).setDrawColor(0, 0, 0).line(M, y, pageW - M, y)
    y += 10
    if (bloco.rotulo) {
      doc.setFont('helvetica', 'bold').setFontSize(12)
      doc.text(bloco.rotulo, M, y)
      doc.setLineWidth(0.3).line(M, y + 0.8, M + doc.getTextWidth(bloco.rotulo), y + 0.8)
    }
    doc.setFont('helvetica', 'bold').setFontSize(9)
    doc.setLineWidth(0.25)
    if (bloco.cabecalhos) {
      // títulos quebrados na largura da coluna, alinhados por baixo, cada um sublinhado
      const lh = 3.6
      const quebras = geo.cab.map(c => doc.splitTextToSize(c, geo.colValor - 2) as string[])
      const maxLinhas = Math.max(...quebras.map(q => q.length))
      y += (maxLinhas - 1) * lh
      quebras.forEach((ls, i) => ls.forEach((t, k) =>
        doc.text(t, geo.xValor(i) + geo.colValor / 2, y - (ls.length - 1 - k) * lh, { align: 'center' })))
      for (let i = 0; i < geo.n; i++) doc.line(geo.xValor(i) + 0.8, y + 1.5, geo.xValor(i) + geo.colValor - 0.2, y + 1.5)
      return y + 9
    }
    // datas das colunas
    geo.cab.forEach((c, i) => doc.text(c, geo.xValor(i) + geo.colValor / 2, y, { align: 'center' }))
    doc.line(geo.xValor(0) + 1, y + 1.5, geo.xValor(geo.n - 1) + geo.colValor - 1, y + 1.5)
    return y + 13   // linha em branco depois das datas, como no Word
  }

  let inicio = 0
  for (const bloco of df.blocos) {
    const geo = geometria(bloco)
    const linhaValores = (y: number) => {
      for (let i = 0; i < geo.n; i++) doc.line(geo.xValor(i) + 0.8, y, geo.xValor(i) + geo.colValor - 0.2, y)
    }
    let y = await novaPagina(bloco, geo)
    if (!inicio) inicio = tipos.length
    for (const l of bloco.linhas) {
      const recuo = recuoMm[l.recuo ?? 0]
      doc.setFont('helvetica', l.negrito ? 'bold' : 'normal').setFontSize(geo.fonte)
      // no bloco compacto o texto quebra na coluna e a linha cresce; os valores vão na última linha
      const textos = bloco.compacto && !l.espaco ? doc.splitTextToSize(l.texto, geo.colDesc - recuo - 1) as string[] : [l.texto]
      const alt = l.espaco ? geo.altEspaco : bloco.compacto ? altCompacto(textos.length) : geo.altLinha
      if (y + (bloco.compacto ? alt - g.altLinha : 0) > g.limite) {
        y = await novaPagina(bloco, geo)
        doc.setFont('helvetica', l.negrito ? 'bold' : 'normal').setFontSize(geo.fonte)
      }
      if (l.espaco) { y += geo.altEspaco; continue }
      const passo = bloco.compacto ? COMPACTO_DF.altTexto : 0
      textos.forEach((t, k) => doc.text(t, M + recuo, y + k * passo, bloco.compacto ? {} : { maxWidth: geo.colDesc - recuo }))
      if (l.sublinhado && l.texto) {
        doc.setLineWidth(0.2)
        doc.line(M + recuo, y + 0.7, M + recuo + Math.min(doc.getTextWidth(l.texto), geo.colDesc - recuo), y + 0.7)
      }
      const yValor = y + (textos.length - 1) * passo
      l.valores.forEach((v, i) => { if (v) doc.text(v, geo.xValor(i) + geo.colValor - 1, yValor, { align: 'right' }) })
      doc.setLineWidth(0.25)
      if (l.topo) linhaValores(y - geo.dTopo)
      if (l.base === 'simples' || l.base === 'dupla') linhaValores(yValor + geo.dBase[0])
      if (l.base === 'dupla') linhaValores(yValor + geo.dBase[1])
      y += alt
    }
  }
  return inicio
}

/** Capa do conjunto, no padrão do modelo: logo, linha, chamada, razão social, data, linha. */
async function desenharCapa(doc: jsPDF, params: DFParams): Promise<void> {
  const pageW = doc.internal.pageSize.getWidth()
  const c = textosCapa(params)
  await logoDireita(doc, params, pageW, M)
  doc.setDrawColor(0, 0, 0).setLineWidth(0.7).line(M, 60, pageW - M, 60)
  doc.setFont('helvetica', 'normal').setFontSize(18).setTextColor(0, 0, 0)
  doc.text(c.chamada, M, 76)
  doc.setFont('helvetica', 'bold')
  const emp = doc.splitTextToSize(c.empresa, pageW - M * 2) as string[]
  doc.text(emp, M, 93)
  let y = 93 + emp.length * 18 * PT * 1.15 + 8
  doc.setFont('helvetica', 'normal')
  doc.text(c.data, M, y)
  y += 10
  doc.setLineWidth(0.7).line(M, y, pageW - M, y)
}

/** Índice ("Conteúdo") com a página inicial de cada DF. */
async function desenharIndice(doc: jsPDF, params: DFParams, itens: { nome: string; pagina: number }[]): Promise<void> {
  const pageW = doc.internal.pageSize.getWidth()
  await logoDireita(doc, params, pageW, M)
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(0, 0, 0)
  doc.text('Conteúdo', M, 45)
  doc.setFont('helvetica', 'normal')
  itens.forEach((it, i) => {
    const y = 75 + i * 15
    doc.text(it.nome, M + 2, y)
    doc.text(String(it.pagina), pageW - M, y, { align: 'right' })
  })
}

function rodapes(doc: jsPDF, tipos: TipoPagina[]): void {
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  tipos.forEach((t, idx) => {
    if (t === 'capa') return
    doc.setPage(idx + 1)
    doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(0, 0, 0)
    if (t === 'df') doc.text(RODAPE_NE, pageW / 2, pageH - 16, { align: 'center' })
    doc.text(String(idx + 1), pageW - M, pageH - 10, { align: 'right' })
  })
}

/**
 * Imprime as DFs escolhidas num PDF só. Com mais de uma, abre com capa e índice
 * e segue a ordem do modelo (BP, DRE, DRA, DMPL, DFC). A DMPL vem pronta em `extras`.
 */
export async function gerarDFsPdf(params: DFParams, dfs: CalcDFResult[], siglas: Iterable<string>, escala: Escala,
  extras: ExtrasDF = {}): Promise<void> {
  const lista = montarDFs(params, dfs, siglas, escala, extras)
  if (lista.length === 0) return
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const tipos: TipoPagina[] = []
  const conjunto = lista.length > 1
  if (conjunto) {
    await desenharCapa(doc, params); tipos.push('capa')
    doc.addPage(); tipos.push('indice')
  }
  const inicios: number[] = []
  for (const df of lista) inicios.push(await desenharDF(doc, params, df, escala, tipos, !conjunto))
  if (conjunto) {
    doc.setPage(2)
    await desenharIndice(doc, params, lista.map((df, i) => ({ nome: df.nome, pagina: inicios[i] })))
  }
  rodapes(doc, tipos)
  doc.save(nomeArquivoDF(conjunto ? 'DFs' : lista[0].sigla, params, 'pdf'))
}

