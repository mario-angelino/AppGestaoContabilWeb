import { useState } from 'react'
import { ListTree } from 'lucide-react'
import { fmtMoeda, isAtivoSg, periodoLabel, descComSinal, type NotaQuadro, type NotaQuadroLinha, type NotaWrapper } from '../../lib/dfUtils'
import { type DFParams } from '../../lib/dfData'
import NotaItemDetalheModal from './NotaItemDetalheModal'
import NotaWrapperDetalheModal from './NotaWrapperDetalheModal'

interface NotaQuadroViewProps {
  quadro: NotaQuadro
  params: DFParams
  wrappers?: NotaWrapper[]
  /** botão "detalhar" nas linhas que podem ser abertas em sub-linhas (Fase 25) */
  onDetalhar?: (linha: NotaQuadroLinha) => void
  podeDetalhar?: (linha: NotaQuadroLinha) => boolean
}

interface Detalhe {
  idClassNotaExplicativa: number
  idClassSubgrupo: number
  desc: string
  balanceteId: number
  planoContasId: number
}

interface WrapperDetalhe {
  wrapper: NotaWrapper
  idClassSubgrupo: number
  periodoLabel: string
  balanceteId: number
  planoContasId: number
}

const CELL_H = 'h-[0.6cm]'
const SPACER_W = 'w-4'

export default function NotaQuadroView({ quadro, params, wrappers = [], onDetalhar, podeDetalhar }: NotaQuadroViewProps) {
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null)
  const [wrapperDetalhe, setWrapperDetalhe] = useState<WrapperDetalhe | null>(null)
  const hasDual = !!params.periodo1

  function openWrapperDetalhe(idNotaWrapper: number, balanceteId: number, planoContasId: number, pLabel: string) {
    const wrapper = wrappers.find(v => v.id === idNotaWrapper)
    if (!wrapper) return
    setWrapperDetalhe({ wrapper, idClassSubgrupo: quadro.subgrupo.id, periodoLabel: pLabel, balanceteId, planoContasId })
  }
  const labelFinal = periodoLabel(params.periodo2)
  const labelInicial = params.periodo1 ? periodoLabel(params.periodo1) : ''

  return (
    <div>
      <table className="w-full text-sm">
        {hasDual && (
          <thead>
            <tr>
              <th></th>
              <th className={`text-right text-xs font-semibold text-gray-400 uppercase tracking-wide border-b-2 border-gray-300 pb-1 ${CELL_H}`}>
                {labelInicial}
              </th>
              <th className={SPACER_W}></th>
              <th className={`text-right text-xs font-semibold text-gray-400 uppercase tracking-wide border-b-2 border-gray-300 pb-1 ${CELL_H}`}>
                {labelFinal}
              </th>
            </tr>
          </thead>
        )}
        <tbody>
          {quadro.linhas.map((linha, idx) => {
            if (linha.isBlank) {
              return <tr key={`b${idx}`}><td className={CELL_H} colSpan={hasDual ? 4 : 2}></td></tr>
            }
            if (linha.isCalculado) {
              return (
                <tr key={`c${linha.idNotaCampo}`} className="border-b border-gray-100">
                  <td className={`py-1.5 pl-3 font-semibold text-gray-800 ${CELL_H}`}>{linha.desc_ne}</td>
                  {hasDual && (
                    <>
                      <td className={`py-1.5 text-right font-mono font-semibold text-gray-800 ${CELL_H}`}>{fmtMoeda(linha.saldoInicial ?? 0)}</td>
                      <td className={SPACER_W}></td>
                    </>
                  )}
                  <td className={`py-1.5 text-right font-mono font-semibold text-gray-800 ${CELL_H}`}>{fmtMoeda(linha.saldoFinal)}</td>
                </tr>
              )
            }
            const rowKey = linha.isWrapper ? `w${linha.idNotaWrapper}`
              : linha.idClassBpDre != null ? `b${linha.idClassBpDre}`
              : `i${linha.idClassNotaExplicativa}`
            return (
              <tr key={`${rowKey}-${idx}`} className="border-b border-gray-50">
                <td className={`py-1.5 text-gray-700 pl-3 ${CELL_H}`}>
                  {descComSinal(linha)}
                  {onDetalhar && podeDetalhar?.(linha) && (
                    <button
                      onClick={() => onDetalhar(linha)}
                      className="ml-2 align-middle text-gray-300 hover:text-blue-600"
                      title="Incluir ou editar o detalhe desta linha"
                    >
                      <ListTree size={14} />
                    </button>
                  )}
                </td>
                {hasDual && (
                  <>
                    <td className={`py-1.5 text-right font-mono ${CELL_H}`}>
                      {params.periodo1 && linha.idClassNotaExplicativa != null ? (
                        <button
                          className="text-gray-700 hover:text-blue-700 hover:underline"
                          onClick={() => setDetalhe({
                            idClassNotaExplicativa: linha.idClassNotaExplicativa!,
                            idClassSubgrupo: quadro.subgrupo.id,
                            desc: linha.desc_ne,
                            balanceteId: params.periodo1!.balanceteId,
                            planoContasId: params.periodo1!.planoContasId,
                          })}
                        >
                          {fmtMoeda(linha.saldoInicial ?? 0)}
                        </button>
                      ) : params.periodo1 && linha.isWrapper && linha.idNotaWrapper != null ? (
                        <button
                          className="text-gray-700 hover:text-blue-700 hover:underline"
                          onClick={() => openWrapperDetalhe(linha.idNotaWrapper!, params.periodo1!.balanceteId, params.periodo1!.planoContasId, periodoLabel(params.periodo1!))}
                        >
                          {fmtMoeda(linha.saldoInicial ?? 0)}
                        </button>
                      ) : fmtMoeda(linha.saldoInicial ?? 0)}
                    </td>
                    <td className={SPACER_W}></td>
                  </>
                )}
                <td className={`py-1.5 text-right font-mono ${CELL_H}`}>
                  {linha.idClassNotaExplicativa != null ? (
                    <button
                      className="text-gray-700 hover:text-blue-700 hover:underline"
                      onClick={() => setDetalhe({
                        idClassNotaExplicativa: linha.idClassNotaExplicativa!,
                        idClassSubgrupo: quadro.subgrupo.id,
                        desc: linha.desc_ne,
                        balanceteId: params.periodo2.balanceteId,
                        planoContasId: params.periodo2.planoContasId,
                      })}
                    >
                      {fmtMoeda(linha.saldoFinal)}
                    </button>
                  ) : linha.idNotaWrapper != null ? (
                    <button
                      className="text-gray-700 hover:text-blue-700 hover:underline"
                      onClick={() => openWrapperDetalhe(linha.idNotaWrapper!, params.periodo2.balanceteId, params.periodo2.planoContasId, periodoLabel(params.periodo2))}
                    >
                      {fmtMoeda(linha.saldoFinal)}
                    </button>
                  ) : fmtMoeda(linha.saldoFinal)}
                </td>
              </tr>
            )
          })}
        </tbody>
        {!quadro.ocultarSubtotal && (
          <tfoot>
            <tr className="border-t border-gray-200 bg-gray-50">
              <td className={`py-1.5 pl-3 text-xs font-semibold text-gray-500 ${CELL_H}`}>
                {quadro.rotuloSubtotal ?? `Subtotal ${quadro.subgrupo.sigla_subgrupo}`}
              </td>
              {hasDual && (
                <>
                  <td className={`py-1.5 text-right font-mono font-semibold text-gray-700 text-sm ${CELL_H}`}>
                    {fmtMoeda(quadro.subtotalInicial ?? 0)}
                  </td>
                  <td className={SPACER_W}></td>
                </>
              )}
              <td className={`py-1.5 text-right font-mono font-semibold text-gray-700 text-sm ${CELL_H}`}>
                {fmtMoeda(quadro.subtotalFinal)}
              </td>
            </tr>
          </tfoot>
        )}
      </table>

      {detalhe && (
        <NotaItemDetalheModal
          idClassNotaExplicativa={detalhe.idClassNotaExplicativa}
          idClassSubgrupo={detalhe.idClassSubgrupo}
          desc={detalhe.desc}
          balanceteId={detalhe.balanceteId}
          planoContasId={detalhe.planoContasId}
          onClose={() => setDetalhe(null)}
        />
      )}

      {wrapperDetalhe && (
        <NotaWrapperDetalheModal
          wrapper={wrapperDetalhe.wrapper}
          idClassSubgrupo={wrapperDetalhe.idClassSubgrupo}
          periodoLabel={wrapperDetalhe.periodoLabel}
          balanceteId={wrapperDetalhe.balanceteId}
          planoContasId={wrapperDetalhe.planoContasId}
          onClose={() => setWrapperDetalhe(null)}
        />
      )}
    </div>
  )
}

interface ResumoAtivoPassivoProps {
  quadros: NotaQuadro[]
  params: DFParams
}

export function ResumoAtivoPassivo({ quadros, params }: ResumoAtivoPassivoProps) {
  const hasDual = !!params.periodo1
  const labelFinal = periodoLabel(params.periodo2)
  const labelInicial = params.periodo1 ? periodoLabel(params.periodo1) : ''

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

  const temAtivo = ativoFinal !== 0 || ativoInicial !== 0
  const temPassivo = passivoFinal !== 0 || passivoInicial !== 0
  if (!temAtivo || !temPassivo) return null

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
      <table className="w-full text-sm">
        {hasDual && (
          <thead>
            <tr>
              <th></th>
              <th className={`text-right text-xs font-semibold text-gray-400 uppercase tracking-wide border-b-2 border-gray-300 pb-1 ${CELL_H}`}>
                {labelInicial}
              </th>
              <th className={SPACER_W}></th>
              <th className={`text-right text-xs font-semibold text-gray-400 uppercase tracking-wide border-b-2 border-gray-300 pb-1 ${CELL_H}`}>
                {labelFinal}
              </th>
            </tr>
          </thead>
        )}
        <tbody>
          <tr>
            <td className={`py-1 font-semibold text-gray-600 ${CELL_H}`}>ATIVO</td>
            {hasDual && (
              <>
                <td className={`py-1 text-right font-mono font-semibold text-gray-700 ${CELL_H}`}>{fmtMoeda(ativoInicial)}</td>
                <td className={SPACER_W}></td>
              </>
            )}
            <td className={`py-1 text-right font-mono font-semibold text-gray-700 ${CELL_H}`}>{fmtMoeda(ativoFinal)}</td>
          </tr>
          <tr>
            <td className={`py-1 font-semibold text-gray-600 ${CELL_H}`}>PASSIVO</td>
            {hasDual && (
              <>
                <td className={`py-1 text-right font-mono font-semibold text-gray-700 ${CELL_H}`}>{fmtMoeda(passivoInicial)}</td>
                <td className={SPACER_W}></td>
              </>
            )}
            <td className={`py-1 text-right font-mono font-semibold text-gray-700 ${CELL_H}`}>{fmtMoeda(passivoFinal)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
