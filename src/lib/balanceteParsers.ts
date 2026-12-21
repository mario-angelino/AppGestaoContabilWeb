import * as XLSX from 'xlsx'

// ── Tipos ──────────────────────────────────────────────────────────────────

export interface ParsedRow {
  conta: string
  reduzido: number
  descricao: string
  saldo_anterior: number
  val_debito: number
  val_credito: number
  saldo_atual: number
}

export interface ParseResult {
  mes: number | null
  ano: number | null
  rows: ParsedRow[]
}

/**
 * Formatos de balancete aceitos. Cada grupo empresarial escolhe os seus em
 * `grupo_empresarial.formatos_balancete`; vazio → `FORMATOS_PADRAO`.
 */
export type FormatoBalancete =
  | 'xls_padrao'
  | 'xlsx_accion'
  | 'csv_sienge'
  | 'csv_ajax'
  | 'txt_apollo'
  | 'xlsx_nbs'

export interface FormatoDef {
  titulo: string
  descricao: string
  botao: string
  accept: string
  estilo: 'solid' | 'outline'
  /** true: mês/ano vêm do arquivo; false: o usuário informa na importação. */
  periodoNoArquivo: boolean
  parser: (buf: ArrayBuffer) => ParseResult
}

// ── Helpers ────────────────────────────────────────────────────────────────

export function parseBR(s: string): number {
  return parseFloat(s.trim().replace(/\./g, '').replace(',', '.')) || 0
}

// Aplica sinal correto ao saldo conforme natureza da conta vs natureza do balancete.
// Conta 1 (Ativo): natureza devedora — D=positivo, C=negativo.
// Demais (2, 3, 4, 5, 6... — Passivo, PL, DRE): C=positivo, D=negativo.
export function aplicarSinal(saldo: number, conta: string, natureza: string): number {
  const primeiro = conta.trim().charAt(0)
  const nat = natureza.toUpperCase().trim()
  if (primeiro === '1') {
    return nat === 'D' ? Math.abs(saldo) : -Math.abs(saldo)
  }
  return nat === 'C' ? Math.abs(saldo) : -Math.abs(saldo)
}

/** Saldo com sinal D+/C− → convenção do app (Ativo D+, demais C+). */
function sinalDevedorParaApp(valor: number, conta: string): number {
  return conta.charAt(0) === '1' ? valor : -valor
}

const RE_CONTA = /^\d+(\.\d+)*$/

/** "1.1.1.1.01." (NBS) → "1.1.1.1.01"; devolve null se não for código de conta. */
function normalizarConta(raw: unknown): string | null {
  const s = String(raw ?? '').trim().replace(/\.+$/, '')
  return RE_CONTA.test(s) ? s : null
}

/**
 * Apollo e NBS não exportam conta reduzida. Usa os dígitos da conta
 * ("1.1.1.1.01.002" → 111101002): estável e igual nos dois sistemas.
 */
function reduzidoDaConta(conta: string): number {
  return Number(conta.replace(/\./g, ''))
}

function num(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  if (typeof v === 'string' && v.trim()) return parseBR(v)
  return 0
}

function normTexto(s: unknown): string {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
}

/** Garante que o reduzido sintético não colidiu (ex.: máscara de conta irregular). */
function validarReduzidosUnicos(rows: ParsedRow[]): void {
  const vistos = new Map<number, string>()
  for (const r of rows) {
    const outra = vistos.get(r.reduzido)
    if (outra !== undefined && outra !== r.conta) {
      throw new Error(`As contas "${outra}" e "${r.conta}" geram o mesmo código reduzido (${r.reduzido}). Verifique o arquivo.`)
    }
    vistos.set(r.reduzido, r.conta)
  }
}

// ── Grupo Ebisa: formatos com período no arquivo ───────────────────────────

function parseCSV(buf: ArrayBuffer): ParseResult {
  const text = new TextDecoder('windows-1252').decode(new Uint8Array(buf))
  const lines = text.split(/\r?\n/)

  let mes: number | null = null
  let ano: number | null = null

  // Period is on line index 4, field index 3: "01/01/2025 a 31/01/2025"
  if (lines[4]) {
    const fields = lines[4].split(';').map((f) => f.replace(/^"|"$/g, '').trim())
    const m = fields[3]?.match(/\d{2}\/(\d{2})\/(\d{4})/)
    if (m) { mes = parseInt(m[1], 10); ano = parseInt(m[2], 10) }
  }

  const rows: ParsedRow[] = []
  for (const line of lines.slice(7)) {
    if (!line.trim() || line.trim() === '""') continue
    const f = line.split(';').map((v) => v.replace(/^"|"$/g, '').trim())
    if (f.length < 8 || !f[0]) continue
    const reduzido = parseInt(f[1], 10)
    if (!f[0] || isNaN(reduzido)) continue
    const naturezaAnt = f[4]?.trim() ?? ''
    const naturezaAtual = f[8]?.trim() ?? ''
    const saldoAnt = parseBR(f[3])
    const saldoAtual = parseBR(f[7])
    rows.push({
      conta: f[0],
      reduzido,
      descricao: f[2] || '',
      saldo_anterior: naturezaAnt ? aplicarSinal(saldoAnt, f[0], naturezaAnt) : saldoAnt,
      val_debito: parseBR(f[5]),
      val_credito: parseBR(f[6]),
      saldo_atual: naturezaAtual ? aplicarSinal(saldoAtual, f[0], naturezaAtual) : saldoAtual,
    })
  }

  return { mes, ano, rows }
}

function parseCSVAjax(buf: ArrayBuffer): ParseResult {
  const text = new TextDecoder('windows-1252').decode(new Uint8Array(buf))
  const lines = text.split(/\r?\n/)

  let mes: number | null = null
  let ano: number | null = null

  // Period is on line index 2, field index 1: "01/01/2025 - 31/01/2025"
  if (lines[2]) {
    const fields = lines[2].split(';').map((f) => f.replace(/^"|"$/g, '').trim())
    const m = fields[1]?.match(/\d{2}\/(\d{2})\/(\d{4})/)
    if (m) { mes = parseInt(m[1], 10); ano = parseInt(m[2], 10) }
  }

  // Saldo field has the nature suffix merged into the value: "25.508.478,58d" or "259.011,50c"
  function parseSaldoAjax(raw: string): { value: number; natureza: string } {
    const s = raw.trim()
    const last = s.slice(-1).toLowerCase()
    if (last === 'd' || last === 'c') {
      return { value: parseBR(s.slice(0, -1)), natureza: last.toUpperCase() }
    }
    return { value: parseBR(s), natureza: '' }
  }

  const rows: ParsedRow[] = []
  for (const line of lines.slice(7)) {
    if (!line.trim()) continue
    const f = line.split(';').map((v) => v.replace(/^"|"$/g, '').trim())
    if (f.length < 13 || !f[0] || !f[1]) continue
    const reduzido = parseInt(f[0], 10)
    if (isNaN(reduzido)) continue
    const conta = f[1]
    const saldoAnt = parseSaldoAjax(f[6])
    const saldoAtual = parseSaldoAjax(f[12])
    rows.push({
      conta,
      reduzido,
      descricao: f[3] || '',
      saldo_anterior: saldoAnt.natureza ? aplicarSinal(saldoAnt.value, conta, saldoAnt.natureza) : saldoAnt.value,
      val_debito: parseBR(f[8]),
      val_credito: parseBR(f[10]),
      saldo_atual: saldoAtual.natureza ? aplicarSinal(saldoAtual.value, conta, saldoAtual.natureza) : saldoAtual.value,
    })
  }

  return { mes, ano, rows }
}

function parseXLS(buf: ArrayBuffer): ParseResult {
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' })
  const sheetName = wb.SheetNames.includes('Balancete') ? 'Balancete' : wb.SheetNames[0]
  const ws = wb.Sheets[sheetName]
  const data = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' }) as unknown[][]

  let mes: number | null = null
  let ano: number | null = null

  // Period on row index 2 (row 3), col index 1: "01/11/2025 - 30/11/2025"
  const periodoCell = String((data[2] as unknown[])?.[1] ?? '')
  const m = periodoCell.match(/\d{2}\/(\d{2})\/(\d{4})/)
  if (m) { mes = parseInt(m[1], 10); ano = parseInt(m[2], 10) }

  const rows: ParsedRow[] = []
  // Data rows start at index 7 (row 8 in spreadsheet)
  for (const row of data.slice(7) as unknown[][]) {
    const reduzido = Number(row[0])
    const conta = String(row[1] ?? '').trim()
    if (!conta || isNaN(reduzido) || reduzido === 0) continue
    // Accounts starting with "1" (Ativo) keep the sign; all others are inverted
    const sinal = conta.charAt(0) === '1' ? 1 : -1
    rows.push({
      conta,
      reduzido,
      descricao: String(row[3] ?? '').trim(),
      saldo_anterior: (Number(row[5]) || 0) * sinal,
      val_debito: Number(row[6]) || 0,
      val_credito: Number(row[7]) || 0,
      saldo_atual: (Number(row[9]) || 0) * sinal,
    })
  }

  return { mes, ano, rows }
}

function parseXLSAccion(buf: ArrayBuffer): ParseResult {
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' })
  const sheetName = wb.SheetNames.includes('Relatório') ? 'Relatório' : wb.SheetNames[0]
  const ws = wb.Sheets[sheetName]
  const data = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' }) as unknown[][]

  let mes: number | null = null
  let ano: number | null = null

  // Period on row 4, col 22: "01/01/2025 a 31/01/2025"
  const periodoCell = String((data[4] as unknown[])?.[22] ?? '')
  const m = periodoCell.match(/\d{2}\/(\d{2})\/(\d{4})/)
  if (m) { mes = parseInt(m[1], 10); ano = parseInt(m[2], 10) }

  const rows: ParsedRow[] = []
  for (const row of data.slice(7) as unknown[][]) {
    const conta = String(row[0] ?? '').trim()
    const reduzido = Number(row[3])
    if (!conta || isNaN(reduzido) || reduzido === 0) continue
    const naturezaAnt = String(row[12] ?? '').trim()
    const naturezaAtual = String(row[24] ?? '').trim()
    const saldoAnt = Number(row[10]) || 0
    const saldoAtual = Number(row[22]) || 0
    rows.push({
      conta,
      reduzido,
      descricao: String(row[4] ?? '').trim(),
      saldo_anterior: naturezaAnt ? aplicarSinal(saldoAnt, conta, naturezaAnt) : saldoAnt,
      val_debito: Number(row[13]) || 0,
      val_credito: Number(row[19]) || 0,
      saldo_atual: naturezaAtual ? aplicarSinal(saldoAtual, conta, naturezaAtual) : saldoAtual,
    })
  }

  return { mes, ano, rows }
}

// ── Grupo MC: formatos sem período/empresa no arquivo ──────────────────────

/**
 * TXT do Apollo (windows-1252, ";"):
 *   Nível;Conta;Desc. Conta;Saldo Anterior;Val. Débito;Val. Crédito;Saldo Período;Saldo Atual;
 * Saldos com sinal (devedor +, credor −); última linha "T;;Total;..." ignorada.
 * Sem reduzido, empresa ou período — período informado na importação.
 */
function parseTxtApollo(buf: ArrayBuffer): ParseResult {
  const text = new TextDecoder('windows-1252').decode(new Uint8Array(buf))
  const lines = text.split(/\r?\n/)

  const idxHeader = lines.findIndex((l) => {
    const n = normTexto(l)
    return n.includes('conta') && n.includes('saldo anterior') && n.includes('saldo atual')
  })
  if (idxHeader < 0) {
    throw new Error('Cabeçalho do Apollo não encontrado (Nível;Conta;Desc. Conta;Saldo Anterior;...). Confira se o arquivo é o balancete TXT do Apollo.')
  }

  const header = lines[idxHeader].split(';').map(normTexto)
  const col = (nome: string) => header.findIndex((h) => h === nome)
  const cConta = col('conta')
  const cDesc = col('desc. conta')
  const cAnt = col('saldo anterior')
  const cDeb = col('val. debito')
  const cCred = col('val. credito')
  const cAtual = col('saldo atual')
  if ([cConta, cDesc, cAnt, cDeb, cCred, cAtual].some((c) => c < 0)) {
    throw new Error('O cabeçalho do TXT não tem todas as colunas esperadas (Conta, Desc. Conta, Saldo Anterior, Val. Débito, Val. Crédito, Saldo Atual).')
  }

  const rows: ParsedRow[] = []
  for (const line of lines.slice(idxHeader + 1)) {
    if (!line.trim()) continue
    const f = line.split(';').map((v) => v.trim())
    const conta = normalizarConta(f[cConta])
    if (!conta) continue // linha de total ("T;;Total") ou lixo
    rows.push({
      conta,
      reduzido: reduzidoDaConta(conta),
      descricao: f[cDesc] ?? '',
      saldo_anterior: sinalDevedorParaApp(parseBR(f[cAnt] ?? ''), conta),
      val_debito: parseBR(f[cDeb] ?? ''),
      val_credito: parseBR(f[cCred] ?? ''),
      saldo_atual: sinalDevedorParaApp(parseBR(f[cAtual] ?? ''), conta),
    })
  }

  validarReduzidosUnicos(rows)
  return { mes: null, ano: null, rows }
}

/**
 * XLSX do NBS (aba "Balancete"): título, linha de cabeçalho
 *   Conta | Nome da Conta | ... | Saldo Anterior | D/C | ... | Devedor | Credor | Movimento do Mês | D/C | ... | Saldo Atual | D/C
 * Valores em módulo + coluna de natureza ao lado. Contas sintéticas terminam em "."
 * e as descrições vêm recuadas com espaços. Período informado na importação.
 */
function parseXlsxNbs(buf: ArrayBuffer): ParseResult {
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' })
  const ordem = [...wb.SheetNames].sort((a, b) => (a === 'Balancete' ? -1 : b === 'Balancete' ? 1 : 0))

  for (const nome of ordem) {
    const data = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nome], { header: 1, defval: null, raw: true }) as unknown[][]

    const idxHeader = data.findIndex((r) =>
      normTexto(r?.[0]) === 'conta' && r.some((c) => normTexto(c) === 'saldo atual'))
    if (idxHeader < 0) continue

    const header = data[idxHeader].map(normTexto)
    const col = (n: string) => header.findIndex((h) => h === n)
    const cDesc = col('nome da conta')
    const cAnt = col('saldo anterior')
    const cDeb = col('devedor')
    const cCred = col('credor')
    const cAtual = col('saldo atual')
    if ([cDesc, cAnt, cDeb, cCred, cAtual].some((c) => c < 0)) continue

    const rows: ParsedRow[] = []
    for (const r of data.slice(idxHeader + 1)) {
      const conta = normalizarConta(r?.[0])
      if (!conta) continue // rodapé (assinaturas, "CPF:") e linhas vazias
      const natAnt = String(r[cAnt + 1] ?? '').trim()
      const natAtual = String(r[cAtual + 1] ?? '').trim()
      const saldoAnt = num(r[cAnt])
      const saldoAtual = num(r[cAtual])
      rows.push({
        conta,
        reduzido: reduzidoDaConta(conta),
        descricao: String(r[cDesc] ?? '').trim(),
        saldo_anterior: natAnt ? aplicarSinal(saldoAnt, conta, natAnt) : sinalDevedorParaApp(saldoAnt, conta),
        val_debito: num(r[cDeb]),
        val_credito: num(r[cCred]),
        saldo_atual: natAtual ? aplicarSinal(saldoAtual, conta, natAtual) : sinalDevedorParaApp(saldoAtual, conta),
      })
    }

    validarReduzidosUnicos(rows)
    return { mes: null, ano: null, rows }
  }

  throw new Error('Cabeçalho do NBS não encontrado (Conta | Nome da Conta | Saldo Anterior | Devedor | Credor | Saldo Atual). Confira se o arquivo é o balancete Excel do NBS.')
}

// ── Registro de formatos ───────────────────────────────────────────────────

export const FORMATOS: Record<FormatoBalancete, FormatoDef> = {
  xls_padrao: {
    titulo: 'XLS / XLSX',
    descricao: 'Contas iniciadas com 1 (Ativo): sinal mantido conforme o arquivo. Contas 2 em diante (Passivo, PL, DRE): sinal invertido automaticamente.',
    botao: 'Selecionar XLS / XLSX',
    accept: '.xlsx,.xls',
    estilo: 'solid',
    periodoNoArquivo: true,
    parser: parseXLS,
  },
  xlsx_accion: {
    titulo: 'XLSX — ACCION',
    descricao: 'Planilha com aba Relatório, colunas em posições distintas. Sinal corrigido pela coluna de natureza (D/C): conta 1 → D=positivo; demais → C=positivo.',
    botao: 'Selecionar XLSX (ACCION)',
    accept: '.xlsx,.xls',
    estilo: 'solid',
    periodoNoArquivo: true,
    parser: parseXLSAccion,
  },
  csv_sienge: {
    titulo: 'CSV - SIENGE',
    descricao: 'Arquivo texto separado por ponto-e-vírgula, codificação windows-1252. Sinal corrigido pela coluna de natureza (D/C): conta 1 → D=positivo; demais → C=positivo.',
    botao: 'Selecionar CSV',
    accept: '.csv',
    estilo: 'outline',
    periodoNoArquivo: true,
    parser: parseCSV,
  },
  csv_ajax: {
    titulo: 'CSV — AJAX',
    descricao: 'Arquivo CSV da AJAX: separador ponto-e-vírgula, windows-1252. Saldo Anterior e Atual com sufixo d/c embutido no valor. Sinal corrigido pela natureza: conta 1 → d=positivo; demais → c=positivo.',
    botao: 'Selecionar CSV (AJAX)',
    accept: '.csv',
    estilo: 'outline',
    periodoNoArquivo: true,
    parser: parseCSVAjax,
  },
  txt_apollo: {
    titulo: 'TXT — APOLLO',
    descricao: 'Arquivo texto separado por ponto-e-vírgula, windows-1252. Saldos com sinal (devedor +, credor −): conta 1 mantém; demais invertem. Sem empresa e período no arquivo: informe o mês.',
    botao: 'Selecionar TXT (Apollo)',
    accept: '.txt,.csv',
    estilo: 'solid',
    periodoNoArquivo: false,
    parser: parseTxtApollo,
  },
  xlsx_nbs: {
    titulo: 'XLSX — NBS',
    descricao: 'Planilha do NBS (aba Balancete) com natureza D/C ao lado dos saldos: conta 1 → D=positivo; demais → C=positivo. Informe o mês na importação.',
    botao: 'Selecionar XLSX (NBS)',
    accept: '.xlsx,.xls',
    estilo: 'solid',
    periodoNoArquivo: false,
    parser: parseXlsxNbs,
  },
}

/** Formatos de quem não configurou `formatos_balancete` (comportamento original, Grupo Ebisa). */
export const FORMATOS_PADRAO: FormatoBalancete[] = ['xls_padrao', 'xlsx_accion', 'csv_sienge', 'csv_ajax']

/** Lista configurada no grupo → formatos válidos; chaves desconhecidas são ignoradas. */
export function resolverFormatos(config: string[] | null | undefined): FormatoBalancete[] {
  const validos = (config ?? []).filter((f): f is FormatoBalancete => Object.prototype.hasOwnProperty.call(FORMATOS, f))
  return validos.length > 0 ? validos : FORMATOS_PADRAO
}

// ── Ajuste ao plano de contas ──────────────────────────────────────────────

export interface PlanoChave {
  conta: string
  reduzido: number
  desc_conta: string
}

export interface AjustePlano {
  rows: ParsedRow[]
  /** contas do arquivo encontradas no plano */
  casadas: number
  /** contas do arquivo que não existem no plano (mantêm o reduzido sintético) */
  foraDoPlano: number
  /** linhas com código repetido no arquivo, realocadas para a conta certa pela descrição */
  recuperadas: { codigoArquivo: string; descricao: string; contaPlano: string }[]
  /** linhas com código repetido sem conta segura no plano (ficam com o código do arquivo) */
  repetidasSemAjuste: { codigoArquivo: string; descricao: string }[]
}

const soDigitos = (conta: string) => conta.replace(/\D/g, '')

/** Semelhança de Dice por bigramas (0–1), ignorando acentos, espaços e pontuação. */
function similaridade(a: string, b: string): number {
  const n = (s: string) => normTexto(s).replace(/[^a-z0-9]/g, '')
  const x = n(a)
  const y = n(b)
  if (!x || !y) return 0
  if (x === y) return 1
  const bigramas = (s: string) => {
    const m = new Map<string, number>()
    for (let k = 0; k < s.length - 1; k++) m.set(s.slice(k, k + 2), (m.get(s.slice(k, k + 2)) ?? 0) + 1)
    return m
  }
  const bx = bigramas(x)
  const by = bigramas(y)
  let inter = 0
  for (const [g, c] of bx) inter += Math.min(c, by.get(g) ?? 0)
  return (2 * inter) / (x.length - 1 + y.length - 1)
}

const SIMILARIDADE_MINIMA = 0.6

/**
 * Para formatos sem reduzido (Apollo, NBS): casa cada conta com o plano da vigência
 * pelos dígitos ("1.1.1.1.01.001" ≡ "111101001") e grava a conta e o reduzido
 * **exatamente como estão no plano** — a validação e as DFs cruzam por `conta` texto.
 *
 * O Apollo às vezes exporta duas contas com o mesmo código (ex.: "COFINS S/ VENDA DE
 * IMOVEIS" sai com o código da .004 em vez da .007). Nesse caso a linha mais parecida
 * com a descrição do plano fica com o código; as demais vão para a conta irmã (mesmo
 * pai) ausente do arquivo com descrição mais parecida (≥ SIMILARIDADE_MINIMA).
 *
 * Conta fora do plano segue a máscara do plano (sem pontos se o plano não usa pontos)
 * com o reduzido sintético. Saldos não são alterados.
 */
export function ajustarAoPlano(rows: ParsedRow[], plano: PlanoChave[]): AjustePlano {
  const porDigitos = new Map(plano.map((p) => [soDigitos(p.conta), p]))
  const planoSemPonto = plano.length > 0 && !plano.some((p) => p.conta.includes('.'))

  // destino (conta do plano) de cada linha, por índice
  const destino: (PlanoChave | null)[] = rows.map((r) => porDigitos.get(soDigitos(r.conta)) ?? null)
  const recuperadas: AjustePlano['recuperadas'] = []
  const repetidasSemAjuste: AjustePlano['repetidasSemAjuste'] = []

  // códigos repetidos no arquivo
  const grupos = new Map<string, number[]>()
  rows.forEach((r, i) => {
    const k = soDigitos(r.conta)
    grupos.set(k, [...(grupos.get(k) ?? []), i])
  })
  const usados = new Set(rows.map((r) => soDigitos(r.conta)))

  for (const [chave, idxs] of grupos) {
    if (idxs.length < 2) continue
    const dono = porDigitos.get(chave)
    // quem fica com o código: a linha mais parecida com a descrição do plano
    const ordenados = [...idxs].sort((a, b) =>
      dono ? similaridade(rows[b].descricao, dono.desc_conta) - similaridade(rows[a].descricao, dono.desc_conta) : 0)
    const conta = rows[idxs[0]].conta
    const prefixoPai = soDigitos(conta.includes('.') ? conta.slice(0, conta.lastIndexOf('.')) : '')

    for (const i of ordenados.slice(1)) {
      const candidatos = plano.filter((p) => {
        const d = soDigitos(p.conta)
        return d.length === chave.length && d.startsWith(prefixoPai) && !usados.has(d)
      })
      let melhor: PlanoChave | null = null
      let melhorNota = 0
      for (const c of candidatos) {
        const nota = similaridade(rows[i].descricao, c.desc_conta)
        if (nota > melhorNota) { melhor = c; melhorNota = nota }
      }
      if (melhor && melhorNota >= SIMILARIDADE_MINIMA) {
        destino[i] = melhor
        usados.add(soDigitos(melhor.conta))
        recuperadas.push({ codigoArquivo: rows[i].conta, descricao: rows[i].descricao, contaPlano: melhor.conta })
      } else {
        repetidasSemAjuste.push({ codigoArquivo: rows[i].conta, descricao: rows[i].descricao })
      }
    }
  }

  const mapeadas = rows.map((r, i) => {
    const p = destino[i]
    if (p) return { ...r, conta: p.conta, reduzido: p.reduzido }
    return planoSemPonto ? { ...r, conta: soDigitos(r.conta) } : r
  })

  // Linhas que ainda caem na mesma conta viram uma só, com os valores somados:
  // várias rotinas (notas, DFs) indexam o balancete por conta e ficariam só com a última.
  const porConta = new Map<string, ParsedRow>()
  for (const r of mapeadas) {
    const ja = porConta.get(r.conta)
    if (!ja) { porConta.set(r.conta, { ...r }); continue }
    ja.saldo_anterior += r.saldo_anterior
    ja.val_debito += r.val_debito
    ja.val_credito += r.val_credito
    ja.saldo_atual += r.saldo_atual
  }
  const out = [...porConta.values()]
  const contasPlano = new Set(plano.map((p) => p.conta))
  const casadas = out.filter((r) => contasPlano.has(r.conta)).length
  return { rows: out, casadas, foraDoPlano: out.length - casadas, recuperadas, repetidasSemAjuste }
}

// ── Conferências ───────────────────────────────────────────────────────────

/**
 * Σ dos saldos atuais das contas de 1º nível (sem ponto) na convenção devedora.
 * Balancete fechado → ~0. Retorna null se o arquivo não tiver contas de 1º nível.
 */
export function diferencaFechamento(rows: ParsedRow[]): number | null {
  const raizes = rows.filter((r) => !r.conta.includes('.'))
  if (raizes.length === 0) return null
  const soma = raizes.reduce((s, r) => s + sinalDevedorParaApp(r.saldo_atual, r.conta), 0)
  return Math.round(soma * 100) / 100 || 0 // evita -0
}

/**
 * O arquivo parece ser de outra empresa? Compara o nome do arquivo com a abreviação
 * e o código ERP da empresa da vigência. Só um alerta: os arquivos não trazem a empresa.
 */
export function arquivoPareceDaEmpresa(nomeArquivo: string, abreviacao: string, codErp: string | number | null): boolean {
  const base = normTexto(nomeArquivo.replace(/\.[^.]+$/, '')).replace(/[^a-z0-9]/g, '')
  const chaves = [abreviacao, codErp ?? '']
    .map((c) => normTexto(c).replace(/[^a-z0-9]/g, ''))
    .filter((c) => c.length >= 2)
  if (chaves.length === 0) return true
  return chaves.some((c) => base.includes(c))
}
