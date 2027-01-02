import type { Escala } from './arredondamento'
import {
  Document,
  Header,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  ImageRun,
  WidthType,
  AlignmentType,
  ShadingType,
  BorderStyle,
  Footer,
  PageNumber,
  VerticalAlign, LineRuleType,
} from 'docx'
import type { CalcDFResult } from './dfUtils'
import type { DFParams } from './dfData'
import { getLogoUrl } from './logoUtils'
import {
  COMPACTO_DF, RODAPE_NE, montarDFs, nomeArquivoDF, notaValores, paginasDF, periodosDF, rotuloColuna, textosCapa,
  type BlocoDF, type Borda, type ExtrasDF, type PeriodoCol,
} from './dfLayout'

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

async function loadArrayBuffer(url: string): Promise<ArrayBuffer> {
  const resp = await fetch(url)
  return resp.arrayBuffer()
}

const MESES_PT = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro']

export function dataExtenso(mes: number, ano: number): string {
  const ultimoDia = new Date(ano, mes, 0).getDate()
  return `${ultimoDia} de ${MESES_PT[mes - 1]} de ${ano}`
}

export async function buildPageHeader(params: DFParams): Promise<Header | undefined> {
  const logoUrl = getLogoUrl(params.empresa.nome_logo)
  if (!logoUrl) return undefined
  const imgData = await loadArrayBuffer(logoUrl)
  return new Header({
    children: [new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [new ImageRun({ type: 'png', data: imgData, transformation: { width: 148, height: 56 } })],
    })],
  })
}

export function buildDocxBodyHeader(params: DFParams, titulo: string, escala: Escala = 'reais'): Paragraph[] {
  const notaValores = escala === 'mil' ? '(valores expressos em R$ mil)' : '(valores expressos em R$)'
  return [
    new Paragraph({
      children: [new TextRun({ text: params.empresa.razao_social.toUpperCase(), bold: true, size: 24, font: 'Arial' })],
    }),
    new Paragraph({
      alignment: AlignmentType.BOTH,
      children: [new TextRun({ text: titulo, bold: true, size: 22, font: 'Arial' })],
    }),
    new Paragraph({
      alignment: AlignmentType.BOTH,
      children: [new TextRun({ text: notaValores, size: 22, font: 'Arial' })],
    }),
    new Paragraph({
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000' } },
      children: [],
    }),
    new Paragraph({ text: '' }),
  ]
}

export function cell(text: string, opts: { bold?: boolean; align?: typeof AlignmentType.RIGHT; shading?: string; italics?: boolean; color?: string; colSpan?: number; size?: number; font?: string; width?: number } = {}): TableCell {
  return new TableCell({
    width: opts.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    columnSpan: opts.colSpan,
    shading: opts.shading ? { type: ShadingType.SOLID, color: opts.shading, fill: opts.shading } : undefined,
    children: [new Paragraph({
      alignment: opts.align,
      children: [new TextRun({ text, bold: opts.bold, italics: opts.italics, color: opts.color, size: opts.size ?? 18, font: opts.font })],
    })],
  })
}

// ── DFs no padrão do modelo (docs/.Modelo_DFs); linhas vêm de dfLayout.ts ──

const F_DF = 'Arial'
const SZ_DF = 24          // 12 pt
const SZ_DATA = 18        // 9 pt
const LARGURA_UTIL = 9638 // A4 − margens de 2 cm
const COL_VALOR = 1600
const COL_ESPACO = 200
const RECUO_DXA = [0, 284, 851]
const SEM_BORDA = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const LINHA = { style: BorderStyle.SINGLE, size: 4, color: '000000' }
const LINHA_DUPLA = { style: BorderStyle.DOUBLE, size: 4, color: '000000' }

function celulaDF(texto: string, largura: number, o: {
  negrito?: boolean; sublinhado?: boolean; direita?: boolean; centro?: boolean; recuo?: number; tamanho?: number
  topo?: boolean; base?: Borda; meia?: boolean; embaixo?: boolean; denso?: boolean
} = {}): TableCell {
  return new TableCell({
    width: { size: largura, type: WidthType.DXA },
    verticalAlign: o.embaixo ? VerticalAlign.BOTTOM : undefined,
    borders: {
      top: o.topo ? LINHA : SEM_BORDA,
      bottom: o.base === 'dupla' ? LINHA_DUPLA : o.base === 'simples' ? LINHA : SEM_BORDA,
      left: SEM_BORDA,
      right: SEM_BORDA,
    },
    margins: { left: 60, right: 60 },
    children: [new Paragraph({
      alignment: o.direita ? AlignmentType.RIGHT : o.centro ? AlignmentType.CENTER : AlignmentType.LEFT,
      indent: o.recuo ? { left: o.recuo } : undefined,
      // denso (DFC): altura exata de 12,5 pt por linha, como no PDF
      spacing: o.meia ? { before: 0, after: 0, line: o.denso ? 120 : 160 }
        : o.denso ? { before: 0, after: 0, line: 250, lineRule: LineRuleType.EXACT } : { before: 45, after: 45 },
      children: texto ? [new TextRun({
        text: texto, bold: o.negrito, underline: o.sublinhado ? {} : undefined, font: F_DF, size: o.tamanho ?? SZ_DF,
      })] : [],
    })],
  })
}

/** Cabeçalho do corpo no padrão do modelo: razão social, título, unidade e a linha grossa. */
function cabecalhoModelo(params: DFParams, titulo: string, escala: Escala, novaPagina: boolean): Paragraph[] {
  const run = (text: string, bold = false) => new TextRun({ text, bold, font: F_DF, size: SZ_DF })
  return [
    new Paragraph({ pageBreakBefore: novaPagina, children: [run(params.empresa.razao_social.toUpperCase(), true)] }),
    new Paragraph({ spacing: { before: 60 }, children: [run(titulo, true)] }),
    new Paragraph({
      spacing: { before: 60, after: 360 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: '000000', space: 4 } },
      children: [run(notaValores(escala))],
    }),
  ]
}

function rodapeModelo(): Footer {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: RODAPE_NE, font: F_DF, size: 22 })],
      }),
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new TextRun({ children: [PageNumber.CURRENT], font: F_DF, size: 22 })],
      }),
    ],
  })
}

const SZ_COMPACTO = 20                                   // 10 pt
const COL_TEXTO_COMPACTO = Math.round(COMPACTO_DF.colTexto * 56.7)   // mm → dxa
const COL_ESPACO_COMPACTO = 113

function tabelaDF(bloco: BlocoDF, periodos: PeriodoCol[]): Table {
  const cab = bloco.cabecalhos ?? (bloco.datas ?? periodos).map(rotuloColuna)
  const n = cab.length
  const espaco = bloco.cabecalhos ? COL_ESPACO_COMPACTO : COL_ESPACO
  const colValor = bloco.cabecalhos ? Math.floor((LARGURA_UTIL - COL_TEXTO_COMPACTO - espaco) / n) : COL_VALOR
  const colDesc = LARGURA_UTIL - espaco - colValor * n
  const larguras = [colDesc, espaco, ...cab.map(() => colValor)]
  const tamanho = bloco.compacto || bloco.denso ? SZ_COMPACTO : SZ_DF
  const denso = bloco.denso
  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        celulaDF(bloco.rotulo, colDesc, { negrito: true, sublinhado: true, embaixo: true }),
        celulaDF('', espaco),
        ...cab.map(c => celulaDF(c, colValor, { negrito: true, centro: true, tamanho: SZ_DATA, base: 'simples', embaixo: true })),
      ],
    }),
    new TableRow({ children: larguras.map(w => celulaDF('', w, { meia: bloco.denso, denso: bloco.denso })) }),
  ]
  for (const l of bloco.linhas) {
    rows.push(new TableRow({
      cantSplit: true,
      children: [
        celulaDF(l.texto, colDesc, { negrito: l.negrito, sublinhado: l.sublinhado, recuo: RECUO_DXA[l.recuo ?? 0], meia: l.espaco, tamanho, denso }),
        celulaDF('', espaco, { meia: l.espaco, denso }),
        ...l.valores.map(v => celulaDF(v, colValor, {
          negrito: l.negrito, direita: true, topo: l.topo, base: l.base, meia: l.espaco, tamanho, embaixo: bloco.compacto, denso,
        })),
      ],
    }))
  }
  return new Table({
    width: { size: LARGURA_UTIL, type: WidthType.DXA },
    columnWidths: larguras,
    borders: {
      top: SEM_BORDA, bottom: SEM_BORDA, left: SEM_BORDA, right: SEM_BORDA,
      insideHorizontal: SEM_BORDA, insideVertical: SEM_BORDA,
    },
    rows,
  })
}

const PAGINA_A4 = { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1134, right: 1134, header: 709, footer: 295 } }

function rodapeSoNumero(): Footer {
  return new Footer({
    children: [new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [new TextRun({ children: [PageNumber.CURRENT], font: F_DF, size: 22 })],
    })],
  })
}

/** Capa no padrão do modelo: linha, chamada, razão social em negrito, data, linha (Arial 18). */
function capaModelo(params: DFParams): Paragraph[] {
  const c = textosCapa(params)
  const run = (text: string, bold = false) => new TextRun({ text, bold, font: F_DF, size: 36 })
  const linha = { style: BorderStyle.SINGLE, size: 18, color: '000000', space: 12 }
  return [
    new Paragraph({ spacing: { before: 1800, after: 240 }, border: { bottom: linha }, children: [] }),
    new Paragraph({ spacing: { before: 120, after: 360 }, children: [run(c.chamada)] }),
    new Paragraph({ spacing: { after: 360 }, children: [run(c.empresa, true)] }),
    new Paragraph({ spacing: { after: 120 }, border: { bottom: linha }, children: [run(c.data)] }),
  ]
}

/** Índice ("Conteúdo"): nome da DF à esquerda, página à direita. */
function indiceModelo(itens: { nome: string; pagina: number }[]): (Paragraph | Table)[] {
  const run = (text: string, bold = false) => new TextRun({ text, bold, font: F_DF, size: SZ_DF })
  const larg = [LARGURA_UTIL - 800, 800]
  const cel = (texto: string, w: number, direita = false) => new TableCell({
    width: { size: w, type: WidthType.DXA },
    borders: { top: SEM_BORDA, bottom: SEM_BORDA, left: SEM_BORDA, right: SEM_BORDA },
    children: [new Paragraph({ alignment: direita ? AlignmentType.RIGHT : AlignmentType.LEFT, spacing: { before: 180, after: 180 }, children: [run(texto)] })],
  })
  return [
    new Paragraph({ spacing: { before: 600, after: 900 }, children: [run('Conteúdo', true)] }),
    new Table({
      width: { size: LARGURA_UTIL, type: WidthType.DXA },
      columnWidths: larg,
      borders: { top: SEM_BORDA, bottom: SEM_BORDA, left: SEM_BORDA, right: SEM_BORDA, insideHorizontal: SEM_BORDA, insideVertical: SEM_BORDA },
      rows: itens.map(it => new TableRow({ children: [cel(it.nome, larg[0]), cel(String(it.pagina), larg[1], true)] })),
    }),
  ]
}

/** Linhas que o título ocupa no PDF (≈ 85 caracteres por linha em Arial 12 negrito na largura útil). */
const linhasDoTitulo = (t: string) => Math.max(1, Math.ceil(t.length / 85))

/**
 * Imprime as DFs escolhidas num Word só. Com mais de uma, abre com capa e índice
 * e segue a ordem do modelo (BP, DRE, DRA, DMPL, DFC). As páginas do índice são
 * calculadas pela mesma regra de quebra do PDF.
 */
export async function gerarDFsDocx(params: DFParams, dfs: CalcDFResult[], siglas: Iterable<string>, escala: Escala,
  extras: ExtrasDF = {}): Promise<void> {
  const lista = montarDFs(params, dfs, siglas, escala, extras)
  if (lista.length === 0) return
  const conjunto = lista.length > 1
  const periodos = periodosDF(params)
  const pageHeader = await buildPageHeader(params)
  const headers = pageHeader ? { default: pageHeader } : undefined

  const corpo = lista.flatMap((df, d) => df.blocos.flatMap((b, i) => [
    ...cabecalhoModelo(params, df.titulo, escala, d > 0 || i > 0),
    tabelaDF(b, periodos),
  ]))
  const secaoDFs = { properties: { page: PAGINA_A4 }, headers, footers: { default: rodapeModelo() }, children: corpo }

  let sections
  if (conjunto) {
    let pagina = 3
    const itens = lista.map(df => {
      const it = { nome: df.nome, pagina }
      pagina += paginasDF(df, linhasDoTitulo(df.titulo))
      return it
    })
    sections = [
      { properties: { page: PAGINA_A4 }, headers, footers: { default: new Footer({ children: [] }) }, children: capaModelo(params) },
      { properties: { page: PAGINA_A4 }, headers, footers: { default: rodapeSoNumero() }, children: indiceModelo(itens) },
      secaoDFs,
    ]
  } else {
    sections = [secaoDFs]
  }

  const doc = new Document({ styles: { default: { document: { run: { font: F_DF, size: SZ_DF } } } }, sections })
  downloadBlob(await Packer.toBlob(doc), nomeArquivoDF(conjunto ? 'DFs' : lista[0].sigla, params, 'docx'))
}

