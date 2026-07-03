import { useMemo, useState } from 'react'
import { Printer, ClipboardCheck } from 'lucide-react'
import { type TipoDF } from '../../lib/dfData'
import { useDFsContext } from './DFsContext'
import DemonstracaoView from './DemonstracaoView'
import ImprimirModal from './ImprimirModal'
import CheckSaldosNEsModal from './CheckSaldosNEsModal'

const TIPOS: { value: TipoDF; label: string; disabled?: boolean }[] = [
  { value: 'DRE', label: 'DRE' },
  { value: 'BP', label: 'Balanço Patrimonial' },
  { value: 'DMPL', label: 'DMPL (em breve)', disabled: true },
  { value: 'DFC', label: 'DFC (em breve)', disabled: true },
]

export default function Demonstracoes() {
  const { params, resultado } = useDFsContext()
  const [tipo, setTipo] = useState<TipoDF>('DRE')
  const [showImprimir, setShowImprimir] = useState(false)
  const [showCheck, setShowCheck] = useState(false)

  const paramsComTipo = useMemo(
    () => (params ? { ...params, tipo } : null),
    [params, tipo],
  )

  if (!paramsComTipo || !resultado) {
    return (
      <p className="text-sm text-gray-400 text-center py-20">
        Selecione os filtros e clique em "Buscar" para visualizar a demonstração.
      </p>
    )
  }

  const { dfFinal, dfInicial } = resultado
  const canModal = tipo !== 'DMPL' && tipo !== 'DFC'

  return (
    <div>
      {/* Seletor de tipo + botões */}
      <div className="flex items-center gap-3 mb-6">
        <select
          value={tipo}
          onChange={e => setTipo(e.target.value as TipoDF)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          {TIPOS.map(t => (
            <option key={t.value} value={t.value} disabled={t.disabled}>{t.label}</option>
          ))}
        </select>

        <button
          onClick={() => setShowImprimir(true)}
          disabled={!canModal}
          className="flex items-center gap-2 border border-gray-300 text-gray-700 px-5 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Printer size={16} />
          Imprimir
        </button>

        <button
          onClick={() => setShowCheck(true)}
          disabled={tipo !== 'DRE' && tipo !== 'BP'}
          className="flex items-center gap-2 border border-gray-300 text-gray-700 px-5 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <ClipboardCheck size={16} />
          Check saldos NEs
        </button>
      </div>

      <DemonstracaoView
        tipo={tipo}
        params={paramsComTipo}
        dfFinal={dfFinal}
        dfInicial={dfInicial}
      />

      {showImprimir && canModal && (
        <ImprimirModal
          params={paramsComTipo}
          dfFinal={dfFinal}
          dfInicial={dfInicial}
          tipoAtual={tipo}
          onClose={() => setShowImprimir(false)}
        />
      )}

      {showCheck && (tipo === 'DRE' || tipo === 'BP') && (
        <CheckSaldosNEsModal
          params={paramsComTipo}
          dfFinal={dfFinal}
          dfInicial={dfInicial}
          tipoAtual={tipo}
          onClose={() => setShowCheck(false)}
        />
      )}
    </div>
  )
}
