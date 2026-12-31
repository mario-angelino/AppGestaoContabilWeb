import { useState, useEffect, Fragment } from 'react'
import { X, ClipboardCheck, CheckCircle, AlertTriangle, Minus } from 'lucide-react'
import { fmtMoeda, periodoLabel, calcSaldoNE, type CalcDFResult, type PlanoItem, type NotaWrapper } from '../../lib/dfUtils'
import { fetchBalanceteItens, fetchPlanoItens, type DFParams } from '../../lib/dfData'
import {
  fetchNotasExplicativasBpDre,
  fetchNotaItens,
  fetchWrappersSelecionadosBatch,
  fetchNotaWrappersByIds,
  type NotaExplicativaBpDre,
  type NotaExplicativaBpDreItem,
} from '../../lib/notasExplicativasData'

type StatusCheck = 'ok' | 'divergencia' | 'sem_nota'

interface DrillDownItem {
  conta: string
  reduzido: number
  descNe: string | null
  saldo: number
}

interface CheckRow {
  id: number
  desc: string
  neItemIdsFinal: number[]
  neItemIdsInicial: number[]
  saldoDfFinal: number
  saldoNeFinal: number | null
  diffFinal: number | null
  saldoDfInicial?: number
  saldoNeInicial?: number | null
  diffInicial?: number | null
  status: StatusCheck
}

interface CheckGroup {
  sigla: string
  desc: string | null
  sgId?: number
  rows: CheckRow[]
}

interface RawData {
  bItemsFinal: { conta: string; saldo_atual: number }[]
  bItemsInicial: { conta: string; saldo_atual: number }[]
  planoItensFinal: PlanoItem[]
  planoItensInicial: PlanoItem[]
}

interface ActiveDetail {
  groupSigla: string
  rowId: number
  tipo: 'df' | 'ne'
  periodo: 'final' | 'inicial'
}

interface CheckSaldosNEsModalProps {
  params: DFParams
  dfFinal: CalcDFResult
  dfInicial?: CalcDFResult
  tipoAtual: 'DRE' | 'BP'
  onClose: () => void
}

/**
 * Constrói um mapa notaId → [class_nota_explicativa ids] combinando itens diretos
 * da nota_explicativa_bp_dre_itens com os operandos dos wrappers vinculados.
 * Os wrappers são apenas estrutura de exibição — seus IDs de NE entram no cálculo.
 */
function buildNotaNeIdsMap(
  notaItens: NotaExplicativaBpDreItem[],
  wrapperLinks: { id_nota_explicativa_bp_dre: number; id_nota_wrapper: number }[],
  wrappers: NotaWrapper[],
): Map<number, number[]> {
  const map = new Map<number, number[]>()

  const get = (notaId: number): number[] => {
    if (!map.has(notaId)) map.set(notaId, [])
    return map.get(notaId)!
  }

  for (const item of notaItens) {
    get(item.id_nota_explicativa_bp_dre).push(item.id_class_nota_explicativa)
  }

  const wrapperById = new Map(wrappers.map(w => [w.id, w]))
  for (const link of wrapperLinks) {
    const wrapper = wrapperById.get(link.id_nota_wrapper)
    if (!wrapper) continue
    const arr = get(link.id_nota_explicativa_bp_dre)
    for (const op of wrapper.operandos) {
      if (!arr.includes(op.idClassNotaExplicativa)) {
        arr.push(op.idClassNotaExplicativa)
      }
    }
  }

  return map
}

function rowStatus(
  saldoNeFinal: number | null,
  diffFinal: number | null,
  saldoNeInicial: number | null | undefined,
  diffInicial: number | null | undefined,
  hasInicial: boolean,
): StatusCheck {
  const hasFinal = saldoNeFinal !== null
  const hasInicio = hasInicial && saldoNeInicial !== undefined && saldoNeInicial !== null
  if (!hasFinal && !hasInicio) return 'sem_nota'
  const finalOk = !hasFinal || (diffFinal !== null && diffFinal < 0.01)
  const inicioOk = !hasInicio || (diffInicial !== null && (diffInicial as number) < 0.01)
  return finalOk && inicioOk ? 'ok' : 'divergencia'
}

function buildGrupos(
  tipoAtual: 'DRE' | 'BP',
  dfFinal: CalcDFResult,
  dfInicial: CalcDFResult | undefined,
  hasInicial: boolean,
  notasFinais: NotaExplicativaBpDre[],
  notasIniciais: NotaExplicativaBpDre[],
  notaNeIdsMap: Map<number, number[]>,
  planoItensFinal: PlanoItem[],
  bItemsFinal: { conta: string; saldo_atual: number }[],
  planoItensInicial: PlanoItem[],
  bItemsInicial: { conta: string; saldo_atual: number }[],
): CheckGroup[] {
  function makeRow(
    itemId: number,
    itemDesc: string,
    saldoDfFinal: number,
    saldoDfInicial: number | undefined,
    sgId?: number,
  ): CheckRow {
    const notaFinal = notasFinais.find(n => n.id_class_bp_dre === itemId && n.tipo === 'quadro')
    let saldoNeFinal: number | null = null
    let diffFinal: number | null = null
    let neItemIdsFinal: number[] = []

    if (notaFinal) {
      const neIds = notaNeIdsMap.get(notaFinal.id) ?? []
      neItemIdsFinal = neIds
      if (neIds.length > 0) {
        saldoNeFinal = calcSaldoNE(itemId, neIds, planoItensFinal, bItemsFinal, sgId)
        diffFinal = Math.abs(saldoDfFinal - saldoNeFinal)
      }
    }

    let saldoNeInicial: number | null | undefined = undefined
    let diffInicial: number | null | undefined = undefined
    let neItemIdsInicial: number[] = []

    if (hasInicial && saldoDfInicial !== undefined) {
      const notaInicial = notasIniciais.find(n => n.id_class_bp_dre === itemId && n.tipo === 'quadro')
      if (notaInicial) {
        const neIds = notaNeIdsMap.get(notaInicial.id) ?? []
        neItemIdsInicial = neIds
        if (neIds.length > 0) {
          saldoNeInicial = calcSaldoNE(itemId, neIds, planoItensInicial, bItemsInicial, sgId)
          diffInicial = Math.abs(saldoDfInicial - saldoNeInicial)
        } else {
          saldoNeInicial = null
          diffInicial = null
        }
      } else {
        saldoNeInicial = null
        diffInicial = null
      }
    }

    return {
      id: itemId,
      desc: itemDesc,
      neItemIdsFinal,
      neItemIdsInicial,
      saldoDfFinal,
      saldoNeFinal,
      diffFinal,
      ...(hasInicial ? { saldoDfInicial: saldoDfInicial ?? 0, saldoNeInicial, diffInicial } : {}),
      status: rowStatus(saldoNeFinal, diffFinal, saldoNeInicial, diffInicial, hasInicial),
    }
  }

  if (tipoAtual === 'DRE') {
    const inicialItems = dfInicial?.gruposResultado.flatMap(g => g.itens) ?? []
    const rows = dfFinal.gruposResultado
      .flatMap(g => g.itens)
      .filter(item => !item.isCalculada)
      .map(item =>
        makeRow(
          item.id,
          item.desc_bp_dre,
          item.saldo,
          hasInicial ? (inicialItems.find(i => i.id === item.id)?.saldo ?? 0) : undefined,
        )
      )
    return [{ sigla: 'RESULTADO', desc: 'Demonstração do Resultado', rows }]
  }

  return dfFinal.gruposBP.map(grupo => {
    const grupoInicial = dfInicial?.gruposBP.find(g => g.subgrupo.id === grupo.subgrupo.id)
    const rows = grupo.itens
      .filter(item => !item.isCalculada)
      .map(item =>
        makeRow(
          item.id,
          item.desc_bp_dre,
          item.saldo,
          hasInicial ? (grupoInicial?.itens.find(i => i.id === item.id)?.saldo ?? 0) : undefined,
          grupo.subgrupo.id,
        )
      )
    return { sigla: grupo.subgrupo.sigla_subgrupo, desc: grupo.subgrupo.desc_subgrupo, sgId: grupo.subgrupo.id, rows }
  })
}

function computeDrillDown(
  tipo: 'df' | 'ne',
  bpDreId: number,
  neItemIds: number[],
  planoItens: PlanoItem[],
  bItems: { conta: string; saldo_atual: number }[],
  sgId?: number,
): DrillDownItem[] {
  const bMap = new Map(bItems.map(b => [b.conta, b.saldo_atual]))
  const neSet = new Set(neItemIds)
  const items: DrillDownItem[] = []
  for (const pi of planoItens) {
    if (pi.id_class_bp_dre !== bpDreId) continue
    if (sgId !== undefined && pi.id_class_subgrupo !== sgId) continue
    if (tipo === 'ne' && (pi.id_class_nota_explicativa == null || !neSet.has(pi.id_class_nota_explicativa))) continue
    const saldo = bMap.get(pi.conta) ?? 0
    if (saldo === 0) continue
    items.push({ conta: pi.conta, reduzido: pi.reduzido, descNe: pi.class_nota_explicativa?.desc_ne ?? null, saldo })
  }
  return items.sort((a, b) => a.conta.localeCompare(b.conta))
}

function DiffCell({ diff }: { diff: number | null }) {
  if (diff === null) return <span className="text-gray-300">—</span>
  if (diff < 0.01) return <span className="text-gray-400">0,00</span>
  return <span className="text-amber-700 font-semibold">{fmtMoeda(diff)}</span>
}

function StatusIcon({ status }: { status: StatusCheck }) {
  if (status === 'ok') return <CheckCircle size={15} className="text-green-600 mx-auto" />
  if (status === 'divergencia') return <AlertTriangle size={15} className="text-amber-600 mx-auto" />
  return <Minus size={15} className="text-gray-300 mx-auto" />
}

function DrillDownPanel({ items }: { items: DrillDownItem[] }) {
  const total = items.reduce((acc, i) => acc + i.saldo, 0)
  if (items.length === 0) {
    return (
      <div className="bg-blue-50 border-t border-blue-100 px-7 py-2 text-xs text-gray-400 italic">
        Nenhuma conta com saldo neste período.
      </div>
    )
  }
  return (
    <div className="bg-blue-50 border-t border-blue-100 px-4 py-2">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-gray-500">
            <th className="text-left pb-1 font-medium pl-3">Conta</th>
            <th className="text-left pb-1 font-medium">Reduzido</th>
            <th className="text-left pb-1 font-medium">Classif. NE</th>
            <th className="text-right pb-1 font-medium pr-3">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {items.map(item => (
            <tr key={item.conta} className="border-t border-blue-100">
              <td className="py-0.5 font-mono pl-3">{item.conta}</td>
              <td className="py-0.5">{item.reduzido}</td>
              <td className="py-0.5 text-gray-600">{item.descNe ?? <span className="text-gray-300">—</span>}</td>
              <td className="py-0.5 text-right font-mono pr-3">{fmtMoeda(item.saldo)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-blue-200">
            <td colSpan={3} className="pt-1 font-semibold text-gray-500 pl-3">Total</td>
            <td className="pt-1 text-right font-mono font-semibold pr-3">{fmtMoeda(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

export default function CheckSaldosNEsModal({ params, dfFinal, dfInicial, tipoAtual, onClose }: CheckSaldosNEsModalProps) {
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [grupos, setGrupos] = useState<CheckGroup[]>([])
  const [totais, setTotais] = useState({ ok: 0, divergencia: 0, semNota: 0 })
  const [rawData, setRawData] = useState<RawData | null>(null)
  const [activeDetail, setActiveDetail] = useState<ActiveDetail | null>(null)

  const hasInicial = !!dfInicial && !!params.periodo1
  const labelFinal = periodoLabel(params.periodo2)
  const labelInicial = params.periodo1 ? periodoLabel(params.periodo1) : ''
  const numCols = hasInicial ? 8 : 5

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const { empresa, periodo2, periodo1 } = params

        const [notasFinais, bItemsFinal, planoItensFinal] = await Promise.all([
          fetchNotasExplicativasBpDre(empresa.id, periodo2.ano, periodo2.mes),
          fetchBalanceteItens(periodo2.balanceteId),
          fetchPlanoItens(periodo2.planoContasId),
        ])

        let notasIniciais: NotaExplicativaBpDre[] = []
        let bItemsInicial: { conta: string; saldo_atual: number }[] = []
        let planoItensInicial: PlanoItem[] = planoItensFinal

        if (hasInicial && periodo1) {
          const [ni, bi, pi] = await Promise.all([
            fetchNotasExplicativasBpDre(empresa.id, periodo1.ano, periodo1.mes),
            fetchBalanceteItens(periodo1.balanceteId),
            periodo1.planoContasId !== periodo2.planoContasId
              ? fetchPlanoItens(periodo1.planoContasId)
              : Promise.resolve(planoItensFinal),
          ])
          notasIniciais = ni
          bItemsInicial = bi
          planoItensInicial = pi
        }

        const allNotaIds = [
          ...notasFinais.map(n => n.id),
          ...notasIniciais.map(n => n.id),
        ]

        // Busca itens diretos e wrappers em paralelo
        const [notaItens, wrapperLinks] = await Promise.all([
          fetchNotaItens(allNotaIds),
          fetchWrappersSelecionadosBatch(allNotaIds),
        ])

        // Busca os wrappers necessários (com operandos) para extrair os IDs de NE
        const neededWrapperIds = [...new Set(wrapperLinks.map(l => l.id_nota_wrapper))]
        const wrappers = await fetchNotaWrappersByIds(neededWrapperIds)

        // Combina itens diretos + operandos de wrappers num único mapa notaId → neIds
        const notaNeIdsMap = buildNotaNeIdsMap(notaItens, wrapperLinks, wrappers)

        if (cancelled) return

        const computed = buildGrupos(
          tipoAtual, dfFinal, dfInicial, hasInicial,
          notasFinais, notasIniciais, notaNeIdsMap,
          planoItensFinal, bItemsFinal,
          planoItensInicial, bItemsInicial,
        )

        let ok = 0, divergencia = 0, semNota = 0
        for (const g of computed) {
          for (const r of g.rows) {
            if (r.status === 'ok') ok++
            else if (r.status === 'divergencia') divergencia++
            else semNota++
          }
        }

        setGrupos(computed)
        setTotais({ ok, divergencia, semNota })
        setRawData({ bItemsFinal, bItemsInicial, planoItensFinal, planoItensInicial })
      } catch (e) {
        if (!cancelled) setErro(String(e))
      } finally {
        if (!cancelled) setCarregando(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [])

  function handleDetailToggle(groupSigla: string, rowId: number, tipo: 'df' | 'ne', periodo: 'final' | 'inicial') {
    setActiveDetail(prev => {
      if (
        prev?.groupSigla === groupSigla &&
        prev?.rowId === rowId &&
        prev?.tipo === tipo &&
        prev?.periodo === periodo
      ) return null
      return { groupSigla, rowId, tipo, periodo }
    })
  }

  function getDetailItems(g: CheckGroup, row: CheckRow, tipo: 'df' | 'ne', periodo: 'final' | 'inicial'): DrillDownItem[] {
    if (!rawData) return []
    const isInicial = periodo === 'inicial'
    const planoItens = isInicial ? rawData.planoItensInicial : rawData.planoItensFinal
    const bItems = isInicial ? rawData.bItemsInicial : rawData.bItemsFinal
    const neItemIds = tipo === 'ne' ? (isInicial ? row.neItemIdsInicial : row.neItemIdsFinal) : []
    return computeDrillDown(tipo, row.id, neItemIds, planoItens, bItems, g.sgId)
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck size={18} className="text-blue-600" />
            <h3 className="font-semibold text-gray-800">Check de saldos — {tipoAtual}</h3>
            <span className="text-sm text-gray-400 ml-1">
              {params.empresa.abreviacao}
              {hasInicial ? ` · ${labelInicial} → ${labelFinal}` : ` · ${labelFinal}`}
            </span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto">
          {carregando && (
            <div className="flex items-center justify-center py-20 gap-3">
              <div className="w-5 h-5 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
              <span className="text-sm text-gray-500">Calculando…</span>
            </div>
          )}

          {erro && (
            <div className="px-6 py-10 text-center text-sm text-red-600">{erro}</div>
          )}

          {!carregando && !erro && (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white shadow-[0_1px_0_0_var(--color-gray-200)] z-10">
                <tr>
                  <th className="text-left py-2.5 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wide w-[35%]">
                    Descrição
                  </th>
                  <th className="text-right py-2.5 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {hasInicial ? `DF ${labelFinal}` : 'Saldo DF'}
                  </th>
                  <th className="text-right py-2.5 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {hasInicial ? `NE ${labelFinal}` : 'Total NE'}
                  </th>
                  <th className="text-right py-2.5 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {hasInicial ? `Dif. ${labelFinal}` : 'Dif.'}
                  </th>
                  {hasInicial && (
                    <>
                      <th className="text-right py-2.5 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                        DF {labelInicial}
                      </th>
                      <th className="text-right py-2.5 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                        NE {labelInicial}
                      </th>
                      <th className="text-right py-2.5 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                        Dif. {labelInicial}
                      </th>
                    </>
                  )}
                  <th className="py-2.5 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wide text-center w-16">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {grupos.map(g => (
                  <Fragment key={g.sigla}>
                    <tr className="bg-gray-50 border-t border-gray-200">
                      <td colSpan={numCols} className="py-2 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                        {g.sigla}{g.desc ? ` — ${g.desc}` : ''}
                      </td>
                    </tr>
                    {g.rows.length === 0 && (
                      <tr>
                        <td colSpan={numCols} className="py-3 px-6 text-xs text-gray-400 italic">
                          Nenhum item neste grupo.
                        </td>
                      </tr>
                    )}
                    {g.rows.map(row => {
                      const isActive = (tipo: 'df' | 'ne', periodo: 'final' | 'inicial') =>
                        activeDetail?.groupSigla === g.sigla &&
                        activeDetail?.rowId === row.id &&
                        activeDetail?.tipo === tipo &&
                        activeDetail?.periodo === periodo

                      const activeCombo = (['df', 'ne'] as const).flatMap(t =>
                        (['final', 'inicial'] as const).map(p => ({ tipo: t, periodo: p }))
                      ).find(tp => isActive(tp.tipo, tp.periodo))

                      const detailItems = activeCombo
                        ? getDetailItems(g, row, activeCombo.tipo, activeCombo.periodo)
                        : null

                      const btnClass = (active: boolean) =>
                        `hover:underline hover:text-blue-600 transition-colors${active ? ' text-blue-600 underline' : ''}`

                      return (
                        <Fragment key={`${g.sigla}-${row.id}`}>
                          <tr className="border-b border-gray-50 hover:bg-gray-50/50">
                            <td className="py-2 px-4 pl-7 text-gray-700">{row.desc}</td>
                            <td className="py-2 px-3 text-right font-mono text-gray-700">
                              <button
                                onClick={() => handleDetailToggle(g.sigla, row.id, 'df', 'final')}
                                className={btnClass(isActive('df', 'final'))}
                              >
                                {fmtMoeda(row.saldoDfFinal)}
                              </button>
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-gray-600">
                              {row.saldoNeFinal !== null ? (
                                <button
                                  onClick={() => handleDetailToggle(g.sigla, row.id, 'ne', 'final')}
                                  className={btnClass(isActive('ne', 'final'))}
                                >
                                  {fmtMoeda(row.saldoNeFinal)}
                                </button>
                              ) : <span className="text-gray-300">—</span>}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              <DiffCell diff={row.diffFinal} />
                            </td>
                            {hasInicial && (
                              <>
                                <td className="py-2 px-3 text-right font-mono text-gray-700">
                                  {row.saldoDfInicial !== undefined ? (
                                    <button
                                      onClick={() => handleDetailToggle(g.sigla, row.id, 'df', 'inicial')}
                                      className={btnClass(isActive('df', 'inicial'))}
                                    >
                                      {fmtMoeda(row.saldoDfInicial)}
                                    </button>
                                  ) : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-gray-600">
                                  {row.saldoNeInicial !== undefined && row.saldoNeInicial !== null ? (
                                    <button
                                      onClick={() => handleDetailToggle(g.sigla, row.id, 'ne', 'inicial')}
                                      className={btnClass(isActive('ne', 'inicial'))}
                                    >
                                      {fmtMoeda(row.saldoNeInicial)}
                                    </button>
                                  ) : <span className="text-gray-300">—</span>}
                                </td>
                                <td className="py-2 px-3 text-right font-mono">
                                  <DiffCell diff={row.diffInicial ?? null} />
                                </td>
                              </>
                            )}
                            <td className="py-2 px-4">
                              <StatusIcon status={row.status} />
                            </td>
                          </tr>
                          {detailItems && (
                            <tr>
                              <td colSpan={numCols} className="p-0">
                                <DrillDownPanel items={detailItems} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        {!carregando && !erro && (
          <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-5 text-xs">
              <span className="flex items-center gap-1.5 text-green-700">
                <CheckCircle size={13} />
                {totais.ok} ok
              </span>
              <span className="flex items-center gap-1.5 text-amber-700">
                <AlertTriangle size={13} />
                {totais.divergencia} divergência{totais.divergencia !== 1 ? 's' : ''}
              </span>
              <span className="flex items-center gap-1.5 text-gray-400">
                <Minus size={13} />
                {totais.semNota} sem NE
              </span>
            </div>
            <button
              onClick={onClose}
              className="border border-gray-300 text-gray-700 rounded-lg px-4 py-2 text-sm hover:bg-gray-50 transition-colors"
            >
              Fechar
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
