// Mapa do imobilizado (Fase 24, docs/DATABASE.md §1-O): classes, contas e lançamentos.
import { supabase } from './supabase'
import type { NaturezaImob, TipoImob } from './imobRegras'

export interface ClasseImob {
  id: number
  desc: string
  indice: number
  /** % a.a.; nula = não deprecia */
  taxa: number | null
}

export async function fetchClassesImob(): Promise<ClasseImob[]> {
  const { data, error } = await supabase
    .from('class_imobilizado')
    .select('id, desc_imobilizado, indice, taxa_depreciacao')
    .order('indice')
    .order('id')
  if (error) throw error
  return (data ?? []).map(c => ({
    id: c.id,
    desc: c.desc_imobilizado,
    indice: c.indice,
    taxa: c.taxa_depreciacao == null ? null : Number(c.taxa_depreciacao),
  }))
}

/** Conta do imobilizado classificada num plano (chave por dígitos, como o razão). */
export interface ContaImob {
  conta: string
  digitos: string
  desc: string
  idClasse: number
  natureza: NaturezaImob
}

const LOTE = 1000

export async function fetchContasImob(planoId: number): Promise<ContaImob[]> {
  const todas: ContaImob[] = []
  for (let de = 0; ; de += LOTE) {
    const { data, error } = await supabase
      .from('plano_contas_itens')
      .select('conta, desc_conta, id_class_imobilizado, natureza_imob')
      .eq('id_plano_contas', planoId)
      .not('id_class_imobilizado', 'is', null)
      .order('conta')
      .range(de, de + LOTE - 1)
    if (error) throw error
    for (const c of data ?? []) {
      if (c.id_class_imobilizado == null || (c.natureza_imob !== 'CUSTO' && c.natureza_imob !== 'DEPRECIACAO')) continue
      todas.push({
        conta: c.conta,
        digitos: c.conta.replace(/\D/g, ''),
        desc: c.desc_conta,
        idClasse: c.id_class_imobilizado,
        natureza: c.natureza_imob,
      })
    }
    if ((data ?? []).length < LOTE) break
  }
  return todas
}

// ── Sugestão de classe e natureza pela descrição da conta ──────────────────

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()

/** Ordem importa: a primeira regra que casar vence. `chave` procura a classe pela descrição. */
const REGRAS_CLASSE: { re: RegExp; chave: string | null }[] = [
  // intangível e direito de uso não entram no mapa do imobilizado
  { re: /SOFTWARE|PROGRAMAS? DE COMPUTADOR|MARCAS?\b|PATENTE|CESSAO DE DIREITO|DIREITO DE USO|BANDEIRA|IMPAIRMENT/, chave: null },
  { re: /\bCONS\.|CONSORCIO|\bCSR\b/, chave: 'CONSORC' },
  { re: /TERRENO/, chave: 'TERRENO' },
  { re: /BENF/, chave: 'BENFEIT' },
  { re: /\bOBRAS?\b|CONSTRUC.*ANDAMENTO|EM ANDAMENTO/, chave: 'OBRA' },
  { re: /INFORMATIC|COMPUTADOR|PERIFERIC|\bTI\b/, chave: 'COMPUT' },
  { re: /VEIC|EMBARCA|AUTOMOV|CAMINH/, chave: 'VEIC' },
  { re: /FERRAMENT/, chave: 'FERRAMENT' },
  { re: /\bMOVE(IS|L)\b|UTENS/, chave: 'MOVE' },
  { re: /MAQUIN|EQUIPAMENTO/, chave: 'MAQUIN' },
  { re: /EDIF|INSTALAC|PREDIO|IMOVE|CASA\b/, chave: 'EDIF' },
]

const RE_REDUTORA = /\(\s*-\s*\)|DEPREC|DEPR\b|AMORTIZ|IMPAIRMENT/

/** `descPais`: descrições das contas sintéticas acima (a depreciação às vezes só aparece na mãe). */
export function sugerirNaturezaImob(desc: string, descPais: string[] = []): NaturezaImob {
  return [desc, ...descPais].some(d => RE_REDUTORA.test(norm(d))) ? 'DEPRECIACAO' : 'CUSTO'
}

export function sugerirClasseImob(desc: string, classes: ClasseImob[], descPais: string[] = []): ClasseImob | null {
  // conta-mãe de intangível ou direito de uso: fora do mapa
  if (descPais.some(p => REGRAS_CLASSE[0].re.test(norm(p)) || /INTANGIVE/.test(norm(p)))) return null
  const d = norm(desc)
  for (const r of REGRAS_CLASSE) {
    if (!r.re.test(d)) continue
    if (r.chave == null) return null
    const c = classes.find(x => norm(x.desc).includes(r.chave!))
    if (c) return c
  }
  return null
}

// ── Lançamentos gravados ───────────────────────────────────────────────────

export interface LancImob {
  id: number
  ano: number
  mes: number
  data: string
  conta: string
  historico: string
  debito: number
  credito: number
  contrapartida: string | null
  loteOrigem: string | null
  tipo: TipoImob | null
  flManual: boolean
  flSemCaixa: boolean
}

export interface ImportacaoRazao {
  id: number
  ano: number
  mes: number
  fonte: string
  arquivo: string
  qtd: number
  debito: number
  credito: number
  usuario: string | null
  data: string
}

export async function fetchImportacoesRazao(empresaId: number): Promise<ImportacaoRazao[]> {
  const { data, error } = await supabase
    .from('razao_importacao')
    .select('id, ano, mes, fonte, nome_arquivo, qtd_lancamentos, total_debito, total_credito, user_importacao, dt_importacao')
    .eq('empresa_id', empresaId)
    .order('ano', { ascending: false })
    .order('mes', { ascending: false })
  if (error) throw error
  return (data ?? []).map(i => ({
    id: i.id, ano: i.ano, mes: i.mes, fonte: i.fonte, arquivo: i.nome_arquivo,
    qtd: i.qtd_lancamentos, debito: Number(i.total_debito), credito: Number(i.total_credito),
    usuario: i.user_importacao, data: i.dt_importacao,
  }))
}

/** Lançamentos de uma empresa num intervalo de meses (inclusive), paginados. */
export async function fetchLancamentosImob(
  empresaId: number, de: { ano: number; mes: number }, ate: { ano: number; mes: number },
): Promise<LancImob[]> {
  const ini = `${de.ano}-${String(de.mes).padStart(2, '0')}-01`
  const fimMes = new Date(Date.UTC(ate.ano, ate.mes, 0)).getUTCDate()
  const fim = `${ate.ano}-${String(ate.mes).padStart(2, '0')}-${fimMes}`
  const todos: LancImob[] = []
  for (let off = 0; ; off += LOTE) {
    const { data, error } = await supabase
      .from('razao_lancamento')
      .select('id, ano, mes, data, conta, historico, debito, credito, contrapartida, lote_origem, tipo_imob, fl_tipo_manual, fl_sem_caixa')
      .eq('empresa_id', empresaId)
      .gte('data', ini)
      .lte('data', fim)
      .order('data')
      .order('id')
      .range(off, off + LOTE - 1)
    if (error) throw error
    for (const l of data ?? []) {
      todos.push({
        id: l.id, ano: l.ano, mes: l.mes, data: l.data, conta: l.conta, historico: l.historico,
        debito: Number(l.debito), credito: Number(l.credito),
        contrapartida: l.contrapartida, loteOrigem: l.lote_origem,
        tipo: (l.tipo_imob as TipoImob | null) ?? null,
        flManual: l.fl_tipo_manual, flSemCaixa: l.fl_sem_caixa,
      })
    }
    if ((data ?? []).length < LOTE) break
  }
  return todos
}

// ── Cálculo do mapa ────────────────────────────────────────────────────────
// Convenção: tudo no sinal do ativo (débito positivo). Custo: adições +, baixas −.
// Depreciação acumulada: saldos negativos; depreciação do período −, baixa +.

export type ColunaMapa = 'adicao' | 'baixa' | 'transf' | 'outros'

export interface MovMapa {
  ini: number
  adicao: number
  baixa: number
  transf: number
  outros: number
  fim: number
  /** fim − (ini + movimentos): o que o razão não explica */
  diferenca: number
}

export interface LinhaMapa {
  idClasse: number
  desc: string
  taxa: number | null
  custo: MovMapa
  dep: MovMapa
  contasCusto: string[]
  contasDep: string[]
}

export interface TrechoMapa {
  inicio: { ano: number; mes: number }
  fim: { ano: number; mes: number }
  linhas: LinhaMapa[]
  totalCusto: MovMapa
  totalDep: MovMapa
  /** meses do trecho sem razão importado (AAAA-MM) */
  mesesFaltando: string[]
  aRevisar: number
  /** valores para a DFC (positivos) */
  dfc: { aquisicao: number; aquisicaoSemCaixa: number; depreciacao: number; residualBaixado: number }
  completo: boolean
}

export interface PontoMapa {
  periodo: { ano: number; mes: number }
  /** saldo_atual por conta (como no balancete) */
  saldos: { conta: string; saldo_atual: number }[]
  contas: ContaImob[]
}

const r2 = (n: number) => Math.round(n * 100) / 100 || 0
const vazio = (): MovMapa => ({ ini: 0, adicao: 0, baixa: 0, transf: 0, outros: 0, fim: 0, diferenca: 0 })
const mesNum = (p: { ano: number; mes: number }) => p.ano * 100 + p.mes

export function colunaDoTipo(natureza: NaturezaImob, tipo: TipoImob | null): ColunaMapa {
  if (tipo === 'ADICAO' && natureza === 'CUSTO') return 'adicao'
  if (tipo === 'DEPRECIACAO' && natureza === 'DEPRECIACAO') return 'adicao'
  if (tipo === 'BAIXA') return 'baixa'
  if (tipo === 'TRANSFERENCIA') return 'transf'
  return 'outros'
}

/** Tipos de lançamento que compõem cada coluna (para o detalhamento). */
export function tiposDaColuna(natureza: NaturezaImob, col: ColunaMapa): (TipoImob | null)[] {
  return ([...TIPOS_TODOS, null] as (TipoImob | null)[]).filter(t => colunaDoTipo(natureza, t) === col)
}
const TIPOS_TODOS: TipoImob[] = ['ADICAO', 'BAIXA', 'TRANSFERENCIA', 'DEPRECIACAO', 'ESTORNO', 'OUTROS']

export function mesesEntre(inicio: { ano: number; mes: number }, fim: { ano: number; mes: number }): string[] {
  const out: string[] = []
  let a = inicio.ano, m = inicio.mes + 1
  if (m > 12) { m = 1; a++ }
  while (a * 100 + m <= mesNum(fim)) {
    out.push(`${a}-${String(m).padStart(2, '0')}`)
    if (++m > 12) { m = 1; a++ }
  }
  return out
}

export function calcularMapaImob(
  pontos: PontoMapa[], lancs: LancImob[], classes: ClasseImob[], mesesImportados: Set<string>,
): TrechoMapa[] {
  const trechos: TrechoMapa[] = []
  for (let t = 1; t < pontos.length; t++) {
    const pIni = pontos[t - 1], pFim = pontos[t]
    const linhas = new Map<number, LinhaMapa>()
    const linha = (idClasse: number) => {
      let l = linhas.get(idClasse)
      if (!l) {
        const c = classes.find(x => x.id === idClasse)
        l = { idClasse, desc: c?.desc ?? `Classe ${idClasse}`, taxa: c?.taxa ?? null, custo: vazio(), dep: vazio(), contasCusto: [], contasDep: [] }
        linhas.set(idClasse, l)
      }
      return l
    }
    const mov = (l: LinhaMapa, n: NaturezaImob) => (n === 'CUSTO' ? l.custo : l.dep)

    // contas: as do plano do fim (lançamentos e saldo final); o saldo inicial usa o plano do início
    const contasFim = new Map(pFim.contas.map(c => [c.digitos, c]))
    const contasIni = new Map(pIni.contas.map(c => [c.digitos, c]))
    for (const c of pFim.contas) {
      const l = linha(c.idClasse)
      ;(c.natureza === 'CUSTO' ? l.contasCusto : l.contasDep).push(c.digitos)
    }
    for (const s of pIni.saldos) {
      const c = contasIni.get(s.conta.replace(/\D/g, ''))
      if (c) mov(linha(c.idClasse), c.natureza).ini += Number(s.saldo_atual)
    }
    for (const s of pFim.saldos) {
      const c = contasFim.get(s.conta.replace(/\D/g, ''))
      if (c) mov(linha(c.idClasse), c.natureza).fim += Number(s.saldo_atual)
    }

    const meses = mesesEntre(pIni.periodo, pFim.periodo)
    const noTrecho = new Set(meses)
    let aRevisar = 0
    const dfc = { aquisicao: 0, aquisicaoSemCaixa: 0, depreciacao: 0, residualBaixado: 0 }
    for (const lc of lancs) {
      if (!noTrecho.has(lc.data.slice(0, 7))) continue
      const c = contasFim.get(lc.conta)
      if (!c) continue
      const v = lc.debito - lc.credito
      const col = colunaDoTipo(c.natureza, lc.tipo)
      mov(linha(c.idClasse), c.natureza)[col] += v
      if (lc.tipo == null) aRevisar++
      if (c.natureza === 'CUSTO' && lc.tipo === 'ADICAO') {
        if (lc.flSemCaixa) dfc.aquisicaoSemCaixa += v
        else dfc.aquisicao += v
      }
      if (c.natureza === 'DEPRECIACAO' && lc.tipo === 'DEPRECIACAO') dfc.depreciacao -= v
      if (lc.tipo === 'BAIXA') dfc.residualBaixado -= v
    }

    const fechar = (m: MovMapa) => {
      for (const k of Object.keys(m) as (keyof MovMapa)[]) m[k] = r2(m[k])
      m.diferenca = r2(m.fim - (m.ini + m.adicao + m.baixa + m.transf + m.outros))
    }
    const lista = [...linhas.values()]
      .filter(l => [l.custo, l.dep].some(m => m.ini || m.fim || m.adicao || m.baixa || m.transf || m.outros))
      .sort((a, b) => (classes.find(c => c.id === a.idClasse)?.indice ?? 0) - (classes.find(c => c.id === b.idClasse)?.indice ?? 0))
    const totalCusto = vazio(), totalDep = vazio()
    for (const l of lista) {
      fechar(l.custo); fechar(l.dep)
      for (const k of Object.keys(totalCusto) as (keyof MovMapa)[]) { totalCusto[k] += l.custo[k]; totalDep[k] += l.dep[k] }
    }
    fechar(totalCusto); fechar(totalDep)
    const mesesFaltando = meses.filter(m => !mesesImportados.has(m))
    trechos.push({
      inicio: pIni.periodo, fim: pFim.periodo, linhas: lista, totalCusto, totalDep, mesesFaltando, aRevisar,
      dfc: { aquisicao: r2(dfc.aquisicao), aquisicaoSemCaixa: r2(dfc.aquisicaoSemCaixa), depreciacao: r2(dfc.depreciacao), residualBaixado: r2(dfc.residualBaixado) },
      completo: mesesFaltando.length === 0 && aRevisar === 0 && totalCusto.diferenca === 0 && totalDep.diferenca === 0,
    })
  }
  return trechos
}
