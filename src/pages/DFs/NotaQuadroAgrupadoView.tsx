import { fmtMoeda, periodoLabel, type QuadroAgrupadoRender } from '../../lib/dfUtils'
import { type DFParams } from '../../lib/dfData'

interface Props {
  agrupado: QuadroAgrupadoRender
  params: DFParams
}

const CELL_H = 'h-[0.6cm]'
const SPACER_W = 'w-4'

export default function NotaQuadroAgrupadoView({ agrupado, params }: Props) {
  const hasDual = !!params.periodo1
  const labelFinal = periodoLabel(params.periodo2)
  const labelInicial = params.periodo1 ? periodoLabel(params.periodo1) : ''

  return (
    <div className="space-y-3">
      <table className="w-full text-sm">
        {hasDual && (
          <thead>
            <tr>
              <th></th>
              <th className={`text-right text-xs font-semibold text-gray-400 uppercase tracking-wide border-b-2 border-gray-300 pb-1 ${CELL_H}`}>{labelInicial}</th>
              <th className={SPACER_W}></th>
              <th className={`text-right text-xs font-semibold text-gray-400 uppercase tracking-wide border-b-2 border-gray-300 pb-1 ${CELL_H}`}>{labelFinal}</th>
            </tr>
          </thead>
        )}
        <tbody>
          {agrupado.linhas.map(linha => {
            const rowKey = linha.isWrapper ? `w${linha.idNotaWrapper}` : `i${linha.idClassNotaExplicativa}`
            return (
              <tr key={rowKey} className={`border-b border-gray-50 ${linha.isWrapper ? 'text-indigo-700' : 'text-gray-700'}`}>
                <td className={`py-1.5 pl-3 ${CELL_H}`}>{linha.desc_ne}</td>
                {hasDual && (
                  <>
                    <td className={`py-1.5 text-right font-mono ${CELL_H}`}>{fmtMoeda(linha.saldoInicial ?? 0)}</td>
                    <td className={SPACER_W}></td>
                  </>
                )}
                <td className={`py-1.5 text-right font-mono ${CELL_H}`}>{fmtMoeda(linha.saldoFinal)}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-gray-200 bg-gray-50">
            <td className={`py-1.5 pl-3 text-xs font-semibold text-gray-500 ${CELL_H}`}>Total</td>
            {hasDual && (
              <>
                <td className={`py-1.5 text-right font-mono font-semibold text-gray-700 text-sm ${CELL_H}`}>{fmtMoeda(agrupado.totalInicial ?? 0)}</td>
                <td className={SPACER_W}></td>
              </>
            )}
            <td className={`py-1.5 text-right font-mono font-semibold text-gray-700 text-sm ${CELL_H}`}>{fmtMoeda(agrupado.totalFinal)}</td>
          </tr>
        </tfoot>
      </table>

      {/* Segregação (circulante/não circulante ou ativo/passivo) */}
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
        <table className="w-full text-sm">
          <tbody>
            {agrupado.rodape.map((r, i) => (
              <tr key={i} className={r.isTotal ? 'border-t border-gray-300' : ''}>
                <td className={`py-1 font-semibold ${r.isTotal ? 'text-gray-700' : 'text-gray-600'} ${CELL_H}`}>{r.label}</td>
                {hasDual && (
                  <>
                    <td className={`py-1 text-right font-mono font-semibold ${r.isTotal ? 'text-gray-800' : 'text-gray-700'} ${CELL_H}`}>{fmtMoeda(r.inicial ?? 0)}</td>
                    <td className={SPACER_W}></td>
                  </>
                )}
                <td className={`py-1 text-right font-mono font-semibold ${r.isTotal ? 'text-gray-800' : 'text-gray-700'} ${CELL_H}`}>{fmtMoeda(r.final)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
