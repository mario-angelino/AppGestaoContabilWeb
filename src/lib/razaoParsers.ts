import * as XLSX from 'xlsx'

/**
 * Leitura de razão contábil para o mapa do imobilizado (Fase 24).
 *
 * Fontes:
 * - APOLLO: CSV/TXT ";" windows-1252 (Grupo MC). Sem contrapartida.
 * - NBS:    XLSX "Razão Por Conta" (MCDI). Contrapartida às vezes (reduzido).
 * - ECD:    SPED Contábil (I050/I200/I250/I155). Contrapartida sempre.
 * - SIENGE: "Livro Razão" CSV ou XLSX (Grupo Ebisa), uma conta por arquivo (ou várias em
 *           blocos "Conta:"). Contrapartida quando é única, com a conta completa.
 *
 * O arquivo pode ser o razão completo: só os lançamentos das contas aceitas pelo
 * filtro são guardados (o resto é descartado aqui, no navegador).
 */

export type FonteRazao = 'APOLLO' | 'NBS' | 'ECD' | 'SIENGE'

export const ROTULO_FONTE: Record<FonteRazao, string> = {
  APOLLO: 'Razão Apollo (CSV)',
  NBS: 'Razão NBS (XLSX)',
  ECD: 'ECD — SPED Contábil (TXT)',
  SIENGE: 'Razão Sienge (CSV/XLSX)',
}

export interface LancRazao {
  /** AAAA-MM-DD */
  data: string
  /** só dígitos */
  conta: string
  historico: string
  debito: number
  credito: number
  /** conta (só dígitos) da contrapartida principal, quando a fonte informa */
  contrapartida: string | null
  /** lote/número do lançamento na origem, quando a fonte informa */
  loteOrigem: string | null
}

export interface MovMensal {
  debito: number
  credito: number
}

export interface RazaoLido {
  fonte: FonteRazao
  lancamentos: LancRazao[]
  /** descrição das contas encontradas no arquivo (todas, não só as filtradas) */
  contas: Map<string, string>
  /** ECD: débitos e créditos do mês por conta (I155), chave `AAAA-MM|conta` */
  movimentoEcd?: Map<string, MovMensal>
  /** ECD e Sienge: CNPJ do arquivo */
  cnpj?: string
  /** Sienge: período do relatório (AAAA-MM-DD); meses sem lançamento dentro dele também são importados */
  periodo?: { ini: string; fim: string }
  /** linhas descartadas por estarem malformadas (amostra para o aviso) */
  linhasInvalidas: number
}

export type FiltroConta = (contaDigitos: string) => boolean

/** Limite de segurança de lançamentos guardados por arquivo (após o filtro). */
export const MAX_LANCAMENTOS_ARQUIVO = 200_000

// ── Helpers ────────────────────────────────────────────────────────────────

const soDigitos = (s: string) => s.replace(/\D/g, '')

function decodificar(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** "30.000,00 D", "0,00", "1.234,5" → número (sempre positivo; o lado vem da coluna). */
function numBR(s: string): number {
  const t = s.replace(/[^\d,.-]/g, '')
  if (!t) return 0
  const n = parseFloat(t.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? Math.abs(n) : NaN
}

/** Número do XLSX: aceita number, "4,004.00" (US) ou "4.004,00" (BR). */
function numFlex(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.abs(v) : NaN
  const s = String(v ?? '').trim()
  if (!s) return 0
  const ultVirg = s.lastIndexOf(',')
  const ultPonto = s.lastIndexOf('.')
  const limpo = ultVirg > ultPonto
    ? s.replace(/\./g, '').replace(',', '.')
    : s.replace(/,/g, '')
  const n = parseFloat(limpo.replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? Math.abs(n) : NaN
}

const arred = (n: number) => Math.round(n * 100) / 100

function dataISO(a: number, m: number, d: number): string | null {
  if (!(a >= 1990 && a <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null
  const dt = new Date(Date.UTC(a, m - 1, d))
  if (dt.getUTCMonth() !== m - 1) return null
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** "5/01/2026", "05/01/26" → ISO */
function dataDMA(s: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s.trim())
  if (!m) return null
  let a = Number(m[3])
  if (m[3].length === 2) a += 2000
  return dataISO(a, Number(m[2]), Number(m[1]))
}

/** "02012025" (ECD) → ISO */
function dataDDMMAAAA(s: string): string | null {
  if (!/^\d{8}$/.test(s)) return null
  return dataISO(Number(s.slice(4)), Number(s.slice(2, 4)), Number(s.slice(0, 2)))
}

function limitarHistorico(s: string): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, 1000)
}

function guardar(lista: LancRazao[], l: LancRazao) {
  if (lista.length >= MAX_LANCAMENTOS_ARQUIVO) {
    throw new Error(`O arquivo tem mais de ${MAX_LANCAMENTOS_ARQUIVO.toLocaleString('pt-BR')} lançamentos de imobilizado. Divida o arquivo por período.`)
  }
  lista.push(l)
}

// ── Detecção ───────────────────────────────────────────────────────────────

const ehTituloSienge = (v: unknown) => /^livro raz[aã]o$/i.test(String(v ?? '').trim())

/** Detecta pelo conteúdo. Para planilha, devolve também as linhas da primeira aba. */
function detectar(nome: string, buf: ArrayBuffer): { fonte: FonteRazao | null; rows?: unknown[][] } {
  const ext = nome.toLowerCase().split('.').pop() ?? ''
  if (ext === 'xlsx' || ext === 'xls') {
    const wb = XLSX.read(buf, { type: 'array' })
    const ws = wb.Sheets[wb.SheetNames[0]]
    if (!ws) throw new Error('Planilha vazia.')
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null })
    const sienge = rows.slice(0, 5).some((r) => ehTituloSienge(r[0]))
    return { fonte: sienge ? 'SIENGE' : 'NBS', rows }
  }
  const inicio = new TextDecoder('windows-1252').decode(new Uint8Array(buf.slice(0, 2000))).replace(/^\uFEFF/, '')
  if (inicio.startsWith('|0000|LECD|')) return { fonte: 'ECD' }
  if (/^C[oó]d\.Conta Contabil;Nome Conta Contabil;Data Lan/i.test(inicio)) return { fonte: 'APOLLO' }
  if (/^"?Livro Raz/i.test(inicio)) return { fonte: 'SIENGE' }
  return { fonte: null }
}

export function lerRazao(buf: ArrayBuffer, nome: string, filtro: FiltroConta): RazaoLido {
  const { fonte, rows } = detectar(nome, buf)
  if (!fonte) {
    throw new Error(`${nome}: formato de razão não reconhecido. Aceitos: razão Apollo (CSV/TXT), razão NBS (XLSX), razão Sienge (CSV/XLSX) e ECD (TXT do SPED).`)
  }
  if (fonte === 'APOLLO') return lerApollo(buf, filtro)
  if (fonte === 'NBS') return lerNbs(rows!, filtro)
  if (fonte === 'SIENGE') return lerSienge(rows ?? lerCsvAspas(decodificar(buf)), filtro)
  return lerEcd(buf, filtro)
}

export interface ArquivoRazao { nome: string; buf: ArrayBuffer }

/**
 * Vários arquivos da mesma fonte numa leitura só (o Sienge exporta uma conta por arquivo).
 * Recusa fontes misturadas e a mesma conta no mesmo mês em dois arquivos (somaria em dobro).
 */
export function lerRazaoArquivos(arquivos: ArquivoRazao[], filtro: FiltroConta): RazaoLido {
  if (!arquivos.length) throw new Error('Nenhum arquivo selecionado.')
  if (arquivos.length === 1) return lerRazao(arquivos[0].buf, arquivos[0].nome, filtro)
  const lidos = arquivos.map((a) => ({ nome: a.nome, r: lerRazao(a.buf, a.nome, filtro) }))
  const fonte = lidos[0].r.fonte
  const outra = lidos.find((l) => l.r.fonte !== fonte)
  if (outra) throw new Error(`Os arquivos são de fontes diferentes (${ROTULO_FONTE[fonte]} e ${ROTULO_FONTE[outra.r.fonte]} em ${outra.nome}). Importe uma fonte por vez.`)
  const cnpjs = new Set(lidos.map((l) => l.r.cnpj && soDigitos(l.r.cnpj)).filter(Boolean))
  if (cnpjs.size > 1) throw new Error('Os arquivos são de CNPJs diferentes.')

  const dono = new Map<string, string>() // conta|AAAA-MM → arquivo
  const lancamentos: LancRazao[] = []
  const contas = new Map<string, string>()
  const movimentoEcd = new Map<string, MovMensal>()
  let invalidas = 0
  let ini: string | undefined, fim: string | undefined
  for (const { nome, r } of lidos) {
    const chaves = new Set(r.lancamentos.map((l) => `${l.conta}|${l.data.slice(0, 7)}`))
    for (const k of chaves) {
      const outro = dono.get(k)
      if (outro) {
        const [conta, mes] = k.split('|')
        throw new Error(`A conta ${conta} tem lançamentos de ${mes.slice(5)}/${mes.slice(0, 4)} em dois arquivos (${outro} e ${nome}).`)
      }
      dono.set(k, nome)
    }
    for (const l of r.lancamentos) guardar(lancamentos, l)
    for (const [c, d] of r.contas) if (!contas.has(c)) contas.set(c, d)
    for (const [k, m] of r.movimentoEcd ?? []) movimentoEcd.set(k, m)
    invalidas += r.linhasInvalidas
    if (r.periodo) {
      if (!ini || r.periodo.ini < ini) ini = r.periodo.ini
      if (!fim || r.periodo.fim > fim) fim = r.periodo.fim
    }
  }
  return {
    fonte, lancamentos, contas, linhasInvalidas: invalidas,
    movimentoEcd: movimentoEcd.size ? movimentoEcd : undefined,
    cnpj: lidos.find((l) => l.r.cnpj)?.r.cnpj,
    periodo: ini && fim ? { ini, fim } : undefined,
  }
}

// ── Apollo (CSV ";") ───────────────────────────────────────────────────────
// Cód.Conta Contabil;Nome Conta Contabil;Data Lançamento;Historico;Débito;Crédito;Saldo;
// Linha de saldo inicial: débito e crédito vazios. Linha ";;;;;;;" separa contas.
// O histórico pode conter ";": as 3 primeiras e as 3 últimas colunas são fixas.

function lerApollo(buf: ArrayBuffer, filtro: FiltroConta): RazaoLido {
  const texto = decodificar(buf)
  // histórico com quebra de linha: a continuação não começa com código de conta nem ";"
  const brutas = texto.split(/\r?\n/)
  const linhas: string[] = []
  for (let i = 1; i < brutas.length; i++) {
    const b = brutas[i]
    if (!b) continue
    if (/^\s*[\d.]+;/.test(b) || b.startsWith(';') || !linhas.length) linhas.push(b)
    else linhas[linhas.length - 1] += ' ' + b
  }
  const lancamentos: LancRazao[] = []
  const contas = new Map<string, string>()
  let invalidas = 0

  for (const linha of linhas) {
    if (linha.startsWith(';')) continue
    const p = linha.split(';')
    if (p[p.length - 1] === '') p.pop()
    if (p.length < 7) { invalidas++; continue }
    const conta = soDigitos(p[0])
    if (!conta) { invalidas++; continue }
    if (!contas.has(conta)) contas.set(conta, p[1].trim())
    const deb = p[p.length - 3].trim()
    const cred = p[p.length - 2].trim()
    if (!deb && !cred) continue // saldo inicial
    if (!filtro(conta)) continue
    const data = dataDMA(p[2])
    const debito = numBR(deb)
    const credito = numBR(cred)
    if (!data || Number.isNaN(debito) || Number.isNaN(credito)) { invalidas++; continue }
    if (debito === 0 && credito === 0) continue
    guardar(lancamentos, {
      data, conta,
      historico: limitarHistorico(p.slice(3, p.length - 3).join(';').replace(/^\s*-\s*/, '')),
      debito: arred(debito), credito: arred(credito),
      contrapartida: null, loteOrigem: null,
    })
  }
  return { fonte: 'APOLLO', lancamentos: compactar(lancamentos), contas, linhasInvalidas: invalidas }
}

// ── NBS (XLSX "Razão Por Conta") ───────────────────────────────────────────
// Cabeçalho: Data | Emp. | CC | Histórico | C/Partida | Lote | Lanç. | Débito | Crédito | Saldo | D/C
// Bloco por conta: "Conta: " | "121410002-MAQUINAS E EQUIPAMENTOS" | "Código Reduzido: " | 352

function lerNbs(rows: unknown[][], filtro: FiltroConta): RazaoLido {
  const norm = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  const hIdx = rows.findIndex((r) => r.some((c) => norm(c) === 'data') && r.some((c) => norm(c) === 'historico'))
  if (hIdx < 0) throw new Error('Cabeçalho do razão NBS não encontrado (Data / Histórico / Débito / Crédito).')
  const h = rows[hIdx].map(norm)
  const col = (nome: string) => h.indexOf(nome)
  const cData = col('data'), cHist = col('historico'), cCp = col('c/partida'), cLote = col('lote')
  const cDeb = col('debito'), cCred = col('credito')
  if ([cData, cHist, cDeb, cCred].some((c) => c < 0)) {
    throw new Error('Colunas do razão NBS incompletas (Data / Histórico / Débito / Crédito).')
  }

  const lancamentos: LancRazao[] = []
  const contas = new Map<string, string>()
  const reduzidoParaConta = new Map<string, string>()
  const pendentesCp: { l: LancRazao; red: string }[] = []
  let contaAtual: string | null = null
  let guardaAtual = false
  let invalidas = 0

  for (let i = hIdx + 1; i < rows.length; i++) {
    const r = rows[i]
    const c0 = norm(r[0])
    if (c0.startsWith('conta')) {
      // "Conta: " seguido de "121410002-DESCRICAO" em alguma célula; reduzido após "Código Reduzido"
      const cel = r.find((c, k) => k > 0 && /^\d+\s*-/.test(String(c ?? '').trim()))
      const m = cel ? /^(\d+)\s*-\s*(.*)$/.exec(String(cel).trim()) : null
      if (!m) { contaAtual = null; guardaAtual = false; continue }
      contaAtual = m[1]
      contas.set(contaAtual, m[2].trim())
      const kRed = r.findIndex((c) => norm(c).startsWith('codigo reduzido'))
      const red = kRed >= 0 ? r.slice(kRed + 1).find((c) => c !== null && String(c).trim() !== '') : null
      if (red !== null && red !== undefined) reduzidoParaConta.set(String(red).trim(), contaAtual)
      guardaAtual = filtro(contaAtual)
      continue
    }
    if (!contaAtual || !guardaAtual) continue
    const vData = r[cData]
    let data: string | null = null
    if (typeof vData === 'number') {
      const d = XLSX.SSF.parse_date_code(vData)
      data = d ? dataISO(d.y, d.m, d.d) : null
    } else if (typeof vData === 'string') {
      data = dataDMA(vData)
    }
    if (!data) continue // SALDO ANTERIOR / SALDO ATUAL / linhas em branco
    const debito = numFlex(r[cDeb])
    const credito = numFlex(r[cCred])
    if (Number.isNaN(debito) || Number.isNaN(credito)) { invalidas++; continue }
    if (debito === 0 && credito === 0) continue
    const l: LancRazao = {
      data, conta: contaAtual,
      historico: limitarHistorico(String(r[cHist] ?? '').replace(/^Valor Ref\.:\s*/i, '')),
      debito: arred(debito), credito: arred(credito),
      contrapartida: null,
      loteOrigem: cLote >= 0 && r[cLote] !== null ? String(r[cLote]).trim().slice(0, 60) || null : null,
    }
    guardar(lancamentos, l)
    const cp = cCp >= 0 ? String(r[cCp] ?? '').trim() : ''
    const red = /^(\d+)-\d*$/.exec(cp)?.[1]
    if (red) pendentesCp.push({ l, red })
  }
  // contrapartida: reduzido → conta, quando a conta aparece no próprio arquivo
  for (const { l, red } of pendentesCp) l.contrapartida = reduzidoParaConta.get(red) ?? null

  return { fonte: 'NBS', lancamentos: compactar(lancamentos), contas, linhasInvalidas: invalidas }
}

// ── Sienge ("Livro Razão", CSV ou XLSX) ───────────────────────────────────
// "Empresa:" | "1 - EBISA ..." ; "CNPJ:" | "15.137.680/0001-67" ; "Período:" | "01/01/2025 à 31/12/2025"
// "Conta:" | "1.2.80.10.001 - 5607 - MAQUINAS E EQUIPAMENTOS"
// Data | Lote | Lanç | Título | Histórico | Contra partida | Débito | Crédito | Saldo | D/C
// "Saldo Anterior" | valor | D/C   (sem data: ignorada)
// Contra partida: "(2.1.10.10.001) FORNECEDOR OBRAS PROPRIAS", ou vazia quando há várias.

/** CSV ";" com aspas (campo entre aspas pode ter ";", aspas dobradas e quebra de linha). */
function lerCsvAspas(texto: string): unknown[][] {
  const rows: unknown[][] = []
  let row: string[] = []
  let campo = ''
  let aspas = false
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i]
    if (aspas) {
      if (ch === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++ } else aspas = false
      } else campo += ch
    } else if (ch === '"') aspas = true
    else if (ch === ';') { row.push(campo); campo = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++
      row.push(campo); rows.push(row); row = []; campo = ''
    } else campo += ch
  }
  if (campo || row.length) { row.push(campo); rows.push(row) }
  return rows
}

function lerSienge(rows: unknown[][], filtro: FiltroConta): RazaoLido {
  const norm = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  const txt = (v: unknown) => String(v ?? '').trim()
  const lancamentos: LancRazao[] = []
  const contas = new Map<string, string>()
  let cnpj: string | undefined
  let periodo: { ini: string; fim: string } | undefined
  let invalidas = 0
  let contaAtual: string | null = null
  let guardaAtual = false
  let col: Record<'data' | 'lote' | 'lanc' | 'hist' | 'cp' | 'deb' | 'cred', number> | null = null

  for (const r of rows) {
    const c0 = norm(r[0])
    if (!c0) continue
    if (c0 === 'cnpj:') { cnpj = cnpj ?? (txt(r[1]) || undefined); continue }
    if (c0 === 'periodo:') {
      const m = /(\d{1,2}\/\d{1,2}\/\d{4})\D+(\d{1,2}\/\d{1,2}\/\d{4})/.exec(txt(r[1]))
      const ini = m && dataDMA(m[1]), fim = m && dataDMA(m[2])
      if (ini && fim && ini <= fim && !periodo) periodo = { ini, fim }
      continue
    }
    if (c0 === 'conta:') {
      // "1.2.80.10.001 - 5607 - DESCRICAO" (o reduzido pode faltar)
      const m = /^([\d.]+)\s*-\s*(?:\d+\s*-\s*)?(.*)$/.exec(txt(r[1]))
      contaAtual = m ? soDigitos(m[1]) || null : null
      if (!contaAtual) { invalidas++; guardaAtual = false; continue }
      contas.set(contaAtual, m![2].trim())
      guardaAtual = filtro(contaAtual)
      continue
    }
    if (c0 === 'data') {
      const h = r.map(norm)
      const k = (...nomes: string[]) => h.findIndex((x) => nomes.includes(x))
      const c = { data: 0, lote: k('lote'), lanc: k('lanc', 'lanc.', 'lancamento'), hist: k('historico'),
        cp: k('contra partida', 'contrapartida'), deb: k('debito'), cred: k('credito') }
      if (c.hist < 0 || c.deb < 0 || c.cred < 0) throw new Error('Colunas do razão Sienge incompletas (Data / Histórico / Débito / Crédito).')
      col = c
      continue
    }
    if (!col || !contaAtual || !guardaAtual) continue
    const vData = r[col.data]
    let data: string | null = null
    if (typeof vData === 'number') {
      const d = XLSX.SSF.parse_date_code(vData)
      data = d ? dataISO(d.y, d.m, d.d) : null
    } else data = dataDMA(txt(vData))
    if (!data) continue // Saldo Anterior, totais, cabeçalho de página
    const debito = numFlex(r[col.deb])
    const credito = numFlex(r[col.cred])
    if (Number.isNaN(debito) || Number.isNaN(credito)) { invalidas++; continue }
    if (debito === 0 && credito === 0) continue
    const cp = col.cp >= 0 ? /^\(\s*([\d.]+)\s*\)/.exec(txt(r[col.cp])) : null
    const lote = col.lote >= 0 ? txt(r[col.lote]) : ''
    const lanc = col.lanc >= 0 ? txt(r[col.lanc]) : ''
    guardar(lancamentos, {
      data, conta: contaAtual,
      historico: limitarHistorico(txt(r[col.hist])),
      debito: arred(debito), credito: arred(credito),
      contrapartida: cp ? soDigitos(cp[1]) || null : null,
      loteOrigem: [lote, lanc].filter(Boolean).join('/').slice(0, 60) || null,
    })
  }
  if (!contas.size) throw new Error('Nenhuma conta ("Conta:") encontrada no razão Sienge.')
  return { fonte: 'SIENGE', lancamentos, contas, cnpj, periodo, linhasInvalidas: invalidas }
}

// ── ECD (SPED Contábil) ────────────────────────────────────────────────────
// |0000|LECD|DT_INI|DT_FIN|NOME|CNPJ|...
// |I050|DT_ALT|COD_NAT|IND_CTA|NIVEL|COD_CTA|COD_CTA_SUP|CTA|
// |I155|COD_CTA|COD_CCUS|VL_SLD_INI|IND_INI|VL_DEB|VL_CRED|VL_SLD_FIN|IND_FIN|   (dentro de I150 = mês)
// |I150|DT_INI|DT_FIN|
// |I200|NUM_LCTO|DT_LCTO|VL_LCTO|IND_LCTO|DT_LCTO_EXT|   (IND_LCTO "E" = encerramento)
// |I250|COD_CTA|COD_CCUS|VL_DC|IND_DC|NUM_ARQ|COD_HIST_PAD|HIST|COD_PART|

interface PartidaEcd { conta: string; valor: number; lado: 'D' | 'C'; hist: string }

function lerEcd(buf: ArrayBuffer, filtro: FiltroConta): RazaoLido {
  const texto = decodificar(buf)
  const lancamentos: LancRazao[] = []
  const contas = new Map<string, string>()
  const movimentoEcd = new Map<string, MovMensal>()
  let cnpj: string | undefined
  let invalidas = 0

  let mesI150: string | null = null
  let numLcto = ''
  let dataLcto: string | null = null
  let encerramento = false
  let partidas: PartidaEcd[] = []

  const fecharLancamento = () => {
    if (!partidas.length || !dataLcto || encerramento) { partidas = []; return }
    const nossas = partidas.filter((p) => filtro(p.conta))
    if (nossas.length) {
      for (const p of nossas) {
        // contrapartida principal: a maior partida do lado oposto
        let cp: PartidaEcd | null = null
        for (const o of partidas) {
          if (o.lado !== p.lado && (!cp || o.valor > cp.valor)) cp = o
        }
        guardar(lancamentos, {
          data: dataLcto, conta: p.conta, historico: limitarHistorico(p.hist),
          debito: p.lado === 'D' ? p.valor : 0,
          credito: p.lado === 'C' ? p.valor : 0,
          contrapartida: cp?.conta ?? null,
          loteOrigem: numLcto.slice(0, 60) || null,
        })
      }
    }
    partidas = []
  }

  let ini = 0
  while (ini < texto.length) {
    let fim = texto.indexOf('\n', ini)
    if (fim < 0) fim = texto.length
    const linha = texto.charCodeAt(fim - 1) === 13 ? texto.slice(ini, fim - 1) : texto.slice(ini, fim)
    ini = fim + 1
    if (linha.charCodeAt(0) !== 124 /* | */) continue
    const reg = linha.slice(1, 5)
    if (reg === 'I250') {
      const p = linha.split('|')
      const conta = soDigitos(p[2] ?? '')
      const valor = numBR(p[4] ?? '')
      const lado = p[5]
      if (!conta || Number.isNaN(valor) || (lado !== 'D' && lado !== 'C')) { invalidas++; continue }
      if (valor > 0) partidas.push({ conta, valor: arred(valor), lado, hist: p[8] ?? '' })
    } else if (reg === 'I200') {
      fecharLancamento()
      const p = linha.split('|')
      numLcto = p[2] ?? ''
      dataLcto = dataDDMMAAAA(p[3] ?? '')
      encerramento = p[5] === 'E'
      if (!dataLcto) invalidas++
    } else if (reg === 'I155') {
      if (!mesI150) continue
      const p = linha.split('|')
      const conta = soDigitos(p[2] ?? '')
      if (!conta || !filtro(conta)) continue
      const chave = `${mesI150}|${conta}`
      const atual = movimentoEcd.get(chave) ?? { debito: 0, credito: 0 }
      const d = numBR(p[6] ?? ''), c = numBR(p[7] ?? '')
      if (Number.isNaN(d) || Number.isNaN(c)) { invalidas++; continue }
      atual.debito = arred(atual.debito + d)
      atual.credito = arred(atual.credito + c)
      movimentoEcd.set(chave, atual)
    } else if (reg === 'I150') {
      const p = linha.split('|')
      const d = dataDDMMAAAA(p[2] ?? '')
      mesI150 = d ? d.slice(0, 7) : null
    } else if (reg === 'I050') {
      const p = linha.split('|')
      const conta = soDigitos(p[6] ?? '')
      if (conta) contas.set(conta, (p[8] ?? '').trim())
    } else if (reg === '0000') {
      const p = linha.split('|')
      cnpj = p[6]
    } else if (reg === 'I990' || reg === '9999') {
      fecharLancamento()
    }
  }
  fecharLancamento()

  return { fonte: 'ECD', lancamentos: compactar(lancamentos), contas, movimentoEcd, cnpj, linhasInvalidas: invalidas }
}

// ── Compactação ────────────────────────────────────────────────────────────
// O NBS gera uma linha de depreciação por patrimônio ("Deprec. Mes 06/2026, Pat.3158"),
// milhares por mês. Linhas da mesma conta, data, lado e lote, com o mesmo histórico
// sem o número do patrimônio, viram uma só (soma), com a quantidade no histórico.

const RE_PATRIMONIO = /,?\s*\bPat(?:rim[oô]nio)?\.?\s*:?\s*\d+\s*/gi

function compactar(lancs: LancRazao[]): LancRazao[] {
  const grupos = new Map<string, { l: LancRazao; n: number }>()
  const saida: LancRazao[] = []
  for (const l of lancs) {
    const base = l.historico.replace(RE_PATRIMONIO, ' ').replace(/\s+/g, ' ').trim()
    if (base === l.historico) { saida.push(l); continue } // sem patrimônio: mantém
    const chave = [l.conta, l.data, l.debito > 0 ? 'D' : 'C', l.loteOrigem ?? '', l.contrapartida ?? '', base].join('|')
    const g = grupos.get(chave)
    if (g) {
      g.l.debito = arred(g.l.debito + l.debito)
      g.l.credito = arred(g.l.credito + l.credito)
      g.n++
    } else {
      const novo = { ...l, historico: base }
      grupos.set(chave, { l: novo, n: 1 })
      saida.push(novo)
    }
  }
  for (const { l, n } of grupos.values()) {
    if (n > 1) l.historico = limitarHistorico(`${l.historico} (${n} patrimônios)`)
  }
  return saida
}

// ── Agrupamento por mês ────────────────────────────────────────────────────

export interface MesRazao {
  ano: number
  mes: number
  lancamentos: LancRazao[]
  debito: number
  credito: number
}

export function agruparPorMes(lancs: LancRazao[]): MesRazao[] {
  const mapa = new Map<string, MesRazao>()
  for (const l of lancs) {
    const chave = l.data.slice(0, 7)
    let m = mapa.get(chave)
    if (!m) {
      m = { ano: Number(chave.slice(0, 4)), mes: Number(chave.slice(5, 7)), lancamentos: [], debito: 0, credito: 0 }
      mapa.set(chave, m)
    }
    m.lancamentos.push(l)
    m.debito = arred(m.debito + l.debito)
    m.credito = arred(m.credito + l.credito)
  }
  return [...mapa.values()].sort((a, b) => a.ano - b.ano || a.mes - b.mes)
}
