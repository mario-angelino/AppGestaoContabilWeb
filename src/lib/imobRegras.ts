/**
 * Classificação dos lançamentos do imobilizado (Fase 24).
 *
 * Ordem: estorno (com par) → transferência → contrapartida (quando a fonte informa)
 * → histórico → padrão pelo lado. O que não se resolve fica nulo ("a revisar").
 * Classificação manual (fl_tipo_manual) nunca é sobrescrita.
 */

export type TipoImob = 'ADICAO' | 'BAIXA' | 'TRANSFERENCIA' | 'DEPRECIACAO' | 'ESTORNO' | 'OUTROS'
export type NaturezaImob = 'CUSTO' | 'DEPRECIACAO'

export const TIPOS_IMOB: TipoImob[] = ['ADICAO', 'BAIXA', 'TRANSFERENCIA', 'DEPRECIACAO', 'ESTORNO', 'OUTROS']

export const ROTULO_TIPO: Record<TipoImob, string> = {
  ADICAO: 'Adição',
  BAIXA: 'Baixa',
  TRANSFERENCIA: 'Transferência',
  DEPRECIACAO: 'Depreciação do período',
  ESTORNO: 'Estorno',
  OUTROS: 'Outros',
}

/** Papel da conta de contrapartida, informado por quem chama (pelo plano de contas). */
export type PapelContrapartida = 'IMOB_CUSTO' | 'IMOB_DEPRECIACAO' | 'RESULTADO' | 'FINANCIAMENTO' | 'OUTRO'

export interface LancClassificavel {
  conta: string
  natureza: NaturezaImob
  data: string
  historico: string
  debito: number
  credito: number
  contrapartida: string | null
  tipo: TipoImob | null
  flSemCaixa: boolean
  flManual: boolean
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()

const RE_ESTORNO = /\bESTORN|\bCANCELAMENTO\b|\bCANCEL\./
const RE_TRANSF = /\bTRANSF(?!ORM)/
const RE_DEPREC = /DEPREC|DEPRC|EDPREC|AMORTIZ/
const RE_BAIXA = /\bBAIXA|\bVENDA\b|\bVENDIDO|\bSINISTRO|\bALIENA|\bDOACAO|\bPERDAS?\b|\bVALOR RESIDUAL|IMPRESTAV|\bSUCATA/
/** crédito no custo que desfaz a aquisição (nota substituída, devolução, abatimento) */
const RE_DESFAZ_AQUISICAO = /SUBSTITUI|\bDEVOLU|ABATIMENT|\bESTORN|\bCANCEL/
const RE_RATEIO = /\bRATEIO/
const RE_ADICAO = /\bCOMPRA\b|\bNF\b|\bNFS?E?\b|NOTA FISCAL|\bDIFAL\b|FORNECEDOR|\bAQUISI|\bIMOBILIZA|\bCPRA\b/

const valor = (l: LancClassificavel) => (l.debito > 0 ? l.debito : l.credito)
const ehDebito = (l: LancClassificavel) => l.debito > 0
const mesDe = (l: LancClassificavel) => l.data.slice(0, 7)

/**
 * Classifica em lugar. `papel` diz o que é a conta de contrapartida (só usado
 * quando há contrapartida). Devolve quantos ficaram a revisar.
 */
export function classificarImob(
  lancs: LancClassificavel[],
  papel: (conta: string) => PapelContrapartida = () => 'OUTRO',
): number {
  const livres = lancs.filter((l) => !l.flManual)
  for (const l of livres) { l.tipo = null; l.flSemCaixa = false }
  const H = new Map<LancClassificavel, string>()
  for (const l of livres) H.set(l, norm(l.historico))

  // 1. Estorno: histórico de estorno + lançamento oposto de mesmo valor na mesma conta e mês
  for (const l of livres) {
    if (l.tipo || !RE_ESTORNO.test(H.get(l)!)) continue
    const par = livres.find((o) => o !== l && !o.tipo && o.conta === l.conta && mesDe(o) === mesDe(l)
      && ehDebito(o) !== ehDebito(l) && Math.abs(valor(o) - valor(l)) < 0.005)
    if (par) { l.tipo = 'ESTORNO'; par.tipo = 'ESTORNO' }
  }

  // 2. Transferência pelo histórico (só sem contrapartida ou contra outra conta do imobilizado:
  //    "transf. p/ melhor apropriação" contra despesa não é transferência entre classes)
  const cpImob = (l: LancClassificavel) => {
    if (!l.contrapartida) return true
    const p = papel(l.contrapartida)
    return p === 'IMOB_CUSTO' || p === 'IMOB_DEPRECIACAO'
  }
  for (const l of livres) {
    if (!l.tipo && RE_TRANSF.test(H.get(l)!) && cpImob(l)) l.tipo = 'TRANSFERENCIA'
  }

  // 3. Transferência por par: mesma natureza, mesma data e valor, contas diferentes, lados opostos,
  //    sem sinal de compra/venda/depreciação no histórico
  const neutro = (l: LancClassificavel) => {
    const h = H.get(l)!
    return !RE_DEPREC.test(h) && !RE_BAIXA.test(h) && !/\bCOMPRA\b|FORNECEDOR/.test(h)
  }
  for (const l of livres) {
    if (l.tipo || !ehDebito(l) || !neutro(l)) continue
    const par = livres.find((o) => !o.tipo && !ehDebito(o) && o.natureza === l.natureza && o.conta !== l.conta
      && o.data === l.data && Math.abs(valor(o) - valor(l)) < 0.005 && neutro(o))
    if (par) { l.tipo = 'TRANSFERENCIA'; par.tipo = 'TRANSFERENCIA' }
  }

  // 4. Contrapartida (ECD; NBS às vezes)
  for (const l of livres) {
    if (l.tipo || !l.contrapartida) continue
    const p = papel(l.contrapartida)
    if (p === 'IMOB_CUSTO' || p === 'IMOB_DEPRECIACAO') {
      // mesma natureza: transferência entre classes; custo × depreciação acumulada: baixa
      l.tipo = (p === 'IMOB_CUSTO') === (l.natureza === 'CUSTO') ? 'TRANSFERENCIA' : 'BAIXA'
      continue
    }
    if (p === 'OUTRO' && RE_RATEIO.test(H.get(l)!) && l.natureza === 'CUSTO') {
      // imobilizado de consórcio (rateio contra a conta corrente do consórcio): a empresa lança
      // a parte dela direto no custo, inclusive a depreciação. Débito = adição; crédito = baixa.
      l.tipo = ehDebito(l) ? 'ADICAO' : 'BAIXA'
      continue
    }
    if (l.natureza === 'CUSTO') {
      if (ehDebito(l)) {
        if (p === 'RESULTADO') continue // débito no custo contra resultado: incomum, revisar
        l.tipo = 'ADICAO'
        if (p === 'FINANCIAMENTO') l.flSemCaixa = true
      } else if (p === 'RESULTADO') {
        // venda, perda, sinistro: baixa; reclassificação para despesa/custo: reduz as adições
        l.tipo = RE_BAIXA.test(H.get(l)!) ? 'BAIXA' : 'ADICAO'
      } else if (RE_DESFAZ_AQUISICAO.test(H.get(l)!)) {
        l.tipo = 'ADICAO' // contra fornecedor etc.: nota substituída/devolvida, reduz as adições
      }
    } else if (!ehDebito(l) && p === 'RESULTADO') {
      l.tipo = 'DEPRECIACAO'
    } else if (ehDebito(l) && p === 'RESULTADO') {
      l.tipo = RE_DEPREC.test(H.get(l)!) && !RE_BAIXA.test(H.get(l)!) ? 'ESTORNO' : 'BAIXA'
    }
  }

  // 5. Histórico e padrão pelo lado
  for (const l of livres) {
    if (l.tipo) continue
    const h = H.get(l)!
    if (l.natureza === 'CUSTO') {
      if (ehDebito(l)) {
        l.tipo = 'ADICAO' // débito no custo é aquisição (padrão)
      } else if (RE_BAIXA.test(h)) {
        l.tipo = 'BAIXA'
      } else if ((RE_ESTORNO.test(h) || /\bDEVOLU/.test(h) || RE_ADICAO.test(h)) && !RE_DEPREC.test(h)) {
        // estorno/devolução de aquisição sem par no mês, ou crédito de impostos na nota: reduz as adições
        l.tipo = 'ADICAO'
      }
    } else if (ehDebito(l)) {
      if (RE_BAIXA.test(h)) l.tipo = 'BAIXA'
      // estorno/ajuste de depreciação sem par no mês: reduz a depreciação do período
      else if (RE_DEPREC.test(h) || RE_ESTORNO.test(h)) l.tipo = 'DEPRECIACAO'
    } else if (RE_DEPREC.test(h) || !RE_BAIXA.test(h)) {
      l.tipo = 'DEPRECIACAO' // crédito na depreciação acumulada é a despesa do período (padrão)
    }
  }

  return lancs.filter((l) => !l.tipo).length
}
