// Preparação e gravação da importação de razão do imobilizado (Fase 24, DATABASE.md §1-O).
import { supabase } from '../../lib/supabase'
import { lerRazaoArquivos, agruparPorMes, ROTULO_FONTE, type ArquivoRazao, type FonteRazao, type LancRazao, type MovMensal } from '../../lib/razaoParsers'
import { classificarImob, type LancClassificavel, type NaturezaImob, type PapelContrapartida } from '../../lib/imobRegras'
import { fetchContasImob, type ContaImob } from '../../lib/imobilizado'
import { fetchContasDFC, fetchItensDFC, fetchPapeisDFC } from '../../lib/dfc'
import { isResultadoSg } from '../../lib/dfUtils'

const digitos = (s: string) => s.replace(/\D/g, '')
const arred = (n: number) => Math.round(n * 100) / 100
const TOLERANCIA = 0.01

export type StatusConferencia = 'ok' | 'diverge' | 'sem_balancete'

export interface DivergenciaConta {
  conta: string
  desc: string
  razaoD: number
  razaoC: number
  balD: number
  balC: number
}

export interface MesPreparado {
  ano: number
  mes: number
  planoId: number | null
  lancamentos: LancClassificavel[]
  debito: number
  credito: number
  aRevisar: number
  conferencia: StatusConferencia
  divergencias: DivergenciaConta[]
  /** ECD: a soma dos lançamentos difere do I155 do próprio arquivo */
  divergeEcd: boolean
  existente: { fonte: string; arquivo: string; data: string } | null
  manuaisPreservados: number
}

export interface Preparacao {
  fonte: FonteRazao
  arquivo: string
  meses: MesPreparado[]
  contasNoArquivo: number
  linhasInvalidas: number
  cnpjArquivo?: string
  /** contas do imobilizado do arquivo sem classe no plano (não importadas) */
  contasSemClasse: { conta: string; desc: string }[]
  /** Sienge (uma conta por arquivo): contas classificadas que não vieram em nenhum arquivo */
  contasAusentes: { conta: string; desc: string }[]
}

interface Vigencia { ano: number; planoId: number }

export interface LancPreparado extends LancClassificavel {
  loteOrigem: string | null
}

/** Chave para reaplicar a classificação manual na reimportação. */
const chaveManual = (l: { data: string; conta: string; debito: number; credito: number; historico: string }) =>
  [l.data, l.conta, l.debito.toFixed(2), l.credito.toFixed(2), l.historico].join('|')

/** Nome gravado na importação: o arquivo, ou "N arquivos (primeiro, ...)" quando são vários. */
export function nomeDosArquivos(arquivos: ArquivoRazao[]): string {
  if (arquivos.length === 1) return arquivos[0].nome
  return `${arquivos.length} arquivos (${arquivos.map(a => a.nome).join(', ')})`.slice(0, 255)
}

export async function prepararImportacao(
  empresaId: number, arquivos: ArquivoRazao[], cnpjEmpresa: string | null,
): Promise<Preparacao> {
  const nomeArquivo = nomeDosArquivos(arquivos)
  // 1. Vigências (plano de cada ano) e contas do imobilizado de cada plano
  const { data: vigs, error: eVig } = await supabase
    .from('plano_contas_vigencia').select('ano_vigencia, plano_contas_id').eq('empresa_id', empresaId)
  if (eVig) throw eVig
  const vigencias: Vigencia[] = (vigs ?? []).map(v => ({ ano: v.ano_vigencia, planoId: v.plano_contas_id }))
  if (!vigencias.length) throw new Error('A empresa não tem vigência de plano de contas.')
  const planos = [...new Set(vigencias.map(v => v.planoId))]
  const contasPorPlano = new Map<number, Map<string, ContaImob>>()
  for (const p of planos) {
    const cs = await fetchContasImob(p)
    contasPorPlano.set(p, new Map(cs.map(c => [c.digitos, c])))
  }
  const todasClassificadas = new Set<string>()
  for (const m of contasPorPlano.values()) for (const d of m.keys()) todasClassificadas.add(d)
  if (!todasClassificadas.size) {
    throw new Error('Nenhuma conta do imobilizado classificada no plano da empresa. Use a tela "Contas do Imobilizado" antes de importar.')
  }

  // 2. Leitura: só as contas classificadas em algum plano da empresa
  const lido = lerRazaoArquivos(arquivos, (c) => todasClassificadas.has(c))
  if (lido.cnpj && cnpjEmpresa && digitos(lido.cnpj) !== digitos(cnpjEmpresa)) {
    throw new Error(`O arquivo (${ROTULO_FONTE[lido.fonte]}) é do CNPJ ${lido.cnpj}, diferente do CNPJ da empresa selecionada.`)
  }

  // contas do arquivo com cara de imobilizado mas sem classe (aviso)
  const contasSemClasse: { conta: string; desc: string }[] = []
  for (const [conta, desc] of lido.contas) {
    if (todasClassificadas.has(conta)) continue
    if (/^1\.?2/.test(conta) && /IMOBILIZ|DEPREC|\(\s*-\s*\)\s*(EDIF|MAQ|MOV|VEIC|COMP|FERR|BENF)/i.test(desc) && conta.length > 6) {
      contasSemClasse.push({ conta, desc })
    }
  }

  // Sienge: cada arquivo traz as contas exportadas (mesmo sem movimento); a classificada que
  // não veio deixaria o mês incompleto (a importação substitui o mês inteiro)
  const contasAusentes: { conta: string; desc: string }[] = []
  if (lido.fonte === 'SIENGE' && lido.periodo) {
    const anos = new Set<number>()
    for (let a = Number(lido.periodo.ini.slice(0, 4)); a <= Number(lido.periodo.fim.slice(0, 4)); a++) anos.add(a)
    const vistas = new Set<string>()
    for (const v of vigencias) {
      if (!anos.has(v.ano)) continue
      for (const c of contasPorPlano.get(v.planoId)!.values()) {
        if (lido.contas.has(c.digitos) || vistas.has(c.digitos)) continue
        vistas.add(c.digitos)
        contasAusentes.push({ conta: c.conta, desc: c.desc })
      }
    }
  }

  // 3. Papel da contrapartida (só quando a fonte informa)
  const temContrapartida = lido.lancamentos.some(l => l.contrapartida)
  const papelPorPlano = new Map<number, (c: string) => PapelContrapartida>()
  if (temContrapartida) {
    const [itens, papeis] = await Promise.all([fetchItensDFC(), fetchPapeisDFC()])
    const siglaDe = new Map(papeis.map(p => [p.id, p.sigla]))
    const papelItem = new Map(itens.map(i => [i.id, i.idDfc]))
    for (const p of planos) {
      const imob = contasPorPlano.get(p)!
      const contas = await fetchContasDFC(p)
      const mapa = new Map<string, PapelContrapartida>()
      for (const c of contas) {
        const d = digitos(c.conta)
        const ci = imob.get(d)
        if (ci) { mapa.set(d, ci.natureza === 'CUSTO' ? 'IMOB_CUSTO' : 'IMOB_DEPRECIACAO'); continue }
        if (c.subgrupo && isResultadoSg(c.subgrupo)) { mapa.set(d, 'RESULTADO'); continue }
        const idDfc = c.idDfc ?? papelItem.get(c.idBpDre) ?? null
        mapa.set(d, idDfc != null && siglaDe.get(idDfc) === 'FINANCIAMENTO' ? 'FINANCIAMENTO' : 'OUTRO')
      }
      papelPorPlano.set(p, (c) => mapa.get(c) ?? 'OUTRO')
    }
  }

  // 4. Importações existentes e classificações manuais
  const { data: existentes, error: eExist } = await supabase
    .from('razao_importacao').select('id, ano, mes, fonte, nome_arquivo, dt_importacao').eq('empresa_id', empresaId)
  if (eExist) throw eExist
  const existenteDe = new Map((existentes ?? []).map(e => [`${e.ano}-${e.mes}`, e]))

  // 5. Por mês: classificar e conferir
  const meses: MesPreparado[] = []
  // meses sem movimento entre o primeiro e o último do arquivo (ou dentro do período do
  // relatório, quando a fonte informa) também são importados (vazios)
  const grupos = agruparPorMes(lido.lancamentos)
  const pIni = lido.periodo ? { ano: Number(lido.periodo.ini.slice(0, 4)), mes: Number(lido.periodo.ini.slice(5, 7)) } : null
  const pFim = lido.periodo ? { ano: Number(lido.periodo.fim.slice(0, 4)), mes: Number(lido.periodo.fim.slice(5, 7)) } : null
  if (grupos.length > 1 || pIni) {
    const cheio: typeof grupos = []
    const pri = pIni ?? grupos[0]
    const ult = pFim ?? grupos[grupos.length - 1]
    let a = pri.ano, mm = pri.mes
    while (a * 100 + mm <= ult.ano * 100 + ult.mes) {
      cheio.push(grupos.find(x => x.ano === a && x.mes === mm) ?? { ano: a, mes: mm, lancamentos: [], debito: 0, credito: 0 })
      if (++mm > 12) { mm = 1; a++ }
    }
    grupos.splice(0, grupos.length, ...cheio)
  }
  for (const g of grupos) {
    const planoId = vigencias.find(v => v.ano === g.ano)?.planoId ?? null
    const imob = planoId != null ? contasPorPlano.get(planoId)! : new Map<string, ContaImob>()
    const lancs: LancPreparado[] = g.lancamentos
      .filter(l => imob.has(l.conta))
      .map((l: LancRazao) => ({
        conta: l.conta, natureza: imob.get(l.conta)!.natureza as NaturezaImob, data: l.data,
        historico: l.historico, debito: l.debito, credito: l.credito, contrapartida: l.contrapartida,
        loteOrigem: l.loteOrigem, tipo: null, flSemCaixa: false, flManual: false,
      }))

    // reaplica a classificação manual da importação anterior do mês
    const ex = existenteDe.get(`${g.ano}-${g.mes}`)
    let preservados = 0
    if (ex) {
      const { data: manuais, error } = await supabase
        .from('razao_lancamento')
        .select('data, conta, debito, credito, historico, tipo_imob, fl_sem_caixa')
        .eq('id_razao_importacao', ex.id).eq('fl_tipo_manual', true)
      if (error) throw error
      const porChave = new Map<string, { tipo: string | null; semCaixa: boolean }[]>()
      for (const m of manuais ?? []) {
        const k = chaveManual({ ...m, debito: Number(m.debito), credito: Number(m.credito) })
        porChave.set(k, [...(porChave.get(k) ?? []), { tipo: m.tipo_imob, semCaixa: m.fl_sem_caixa }])
      }
      for (const l of lancs) {
        const fila = porChave.get(chaveManual(l))
        const m = fila?.shift()
        if (m) {
          l.tipo = m.tipo as LancClassificavel['tipo']
          l.flSemCaixa = m.semCaixa
          l.flManual = true
          preservados++
        }
      }
    }

    const aRevisar = classificarImob(lancs, planoId != null ? papelPorPlano.get(planoId) : undefined)
    const debito = arred(lancs.reduce((s, l) => s + l.debito, 0))
    const credito = arred(lancs.reduce((s, l) => s + l.credito, 0))

    const conf = planoId != null
      ? await conferirComBalancete(empresaId, g.ano, g.mes, imob, lancs)
      : { status: 'sem_balancete' as const, divergencias: [] }

    let divergeEcd = false
    if (lido.movimentoEcd) {
      const chave = `${g.ano}-${String(g.mes).padStart(2, '0')}`
      const soma = somarPorConta(lancs)
      for (const [k, mov] of lido.movimentoEcd as Map<string, MovMensal>) {
        if (!k.startsWith(chave + '|')) continue
        const conta = k.slice(8)
        if (!imob.has(conta)) continue
        const s = soma.get(conta) ?? { d: 0, c: 0 }
        if (Math.abs(s.d - mov.debito) > TOLERANCIA || Math.abs(s.c - mov.credito) > TOLERANCIA) { divergeEcd = true; break }
      }
    }

    meses.push({
      ano: g.ano, mes: g.mes, planoId, lancamentos: lancs, debito, credito, aRevisar,
      conferencia: conf.status, divergencias: conf.divergencias, divergeEcd,
      existente: ex ? { fonte: ex.fonte, arquivo: ex.nome_arquivo, data: ex.dt_importacao } : null,
      manuaisPreservados: preservados,
    })
  }

  return {
    fonte: lido.fonte, arquivo: nomeArquivo, meses, contasNoArquivo: lido.contas.size,
    linhasInvalidas: lido.linhasInvalidas, cnpjArquivo: lido.cnpj, contasSemClasse, contasAusentes,
  }
}

function somarPorConta(lancs: { conta: string; debito: number; credito: number }[]) {
  const m = new Map<string, { d: number; c: number }>()
  for (const l of lancs) {
    const s = m.get(l.conta) ?? { d: 0, c: 0 }
    s.d = arred(s.d + l.debito)
    s.c = arred(s.c + l.credito)
    m.set(l.conta, s)
  }
  return m
}

/** Débitos e créditos do mês por conta: razão × balancete do mesmo mês. */
export async function conferirComBalancete(
  empresaId: number, ano: number, mes: number, imob: Map<string, ContaImob>,
  lancs: { conta: string; debito: number; credito: number }[],
): Promise<{ status: StatusConferencia; divergencias: DivergenciaConta[] }> {
  const { data: bals, error } = await supabase
    .from('vw_empresas_balancetes_vigencia').select('balancete_id')
    .eq('empresa_id', empresaId).eq('ano', ano).eq('mes', mes)
  if (error) throw error
  const balId = bals?.find(b => b.balancete_id != null)?.balancete_id
  if (balId == null) return { status: 'sem_balancete', divergencias: [] }

  const contasPlano = [...imob.values()].map(c => c.conta)
  const bal = new Map<string, { d: number; c: number }>()
  for (let i = 0; i < contasPlano.length; i += 200) {
    const { data, error: e2 } = await supabase
      .from('balancete_itens').select('conta, val_debito, val_credito')
      .eq('balancete_id', balId).in('conta', contasPlano.slice(i, i + 200))
    if (e2) throw e2
    for (const r of data ?? []) bal.set(digitos(r.conta), { d: Math.abs(Number(r.val_debito)), c: Math.abs(Number(r.val_credito)) })
  }
  const raz = somarPorConta(lancs)
  const divergencias: DivergenciaConta[] = []
  for (const [d, c] of imob) {
    const r = raz.get(d) ?? { d: 0, c: 0 }
    const b = bal.get(d) ?? { d: 0, c: 0 }
    if (Math.abs(r.d - b.d) > TOLERANCIA || Math.abs(r.c - b.c) > TOLERANCIA) {
      divergencias.push({ conta: c.conta, desc: c.desc, razaoD: r.d, razaoC: r.c, balD: b.d, balC: b.c })
    }
  }
  return { status: divergencias.length ? 'diverge' : 'ok', divergencias }
}

/** Grava um mês (substitui o anterior) pela função do banco, numa transação. */
export async function gravarMes(
  empresaId: number, fonte: FonteRazao, arquivo: string, usuario: string | null, m: MesPreparado,
): Promise<void> {
  const itens = (m.lancamentos as LancPreparado[]).map(l => ({
    data: l.data, conta: l.conta, historico: l.historico, debito: l.debito, credito: l.credito,
    contrapartida: l.contrapartida, lote_origem: l.loteOrigem, tipo_imob: l.tipo,
    fl_tipo_manual: l.flManual, fl_sem_caixa: l.flSemCaixa,
  }))
  const { error } = await supabase.rpc('fn_razao_importar', {
    p_empresa_id: empresaId, p_ano: m.ano, p_mes: m.mes, p_fonte: fonte,
    p_arquivo: arquivo.slice(0, 255), p_usuario: usuario ?? '', p_itens: itens,
  })
  if (error) throw new Error(`${String(m.mes).padStart(2, '0')}/${m.ano}: ${error.message}`)
}
