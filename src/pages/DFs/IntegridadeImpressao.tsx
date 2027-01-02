// Peças comuns dos modais de impressão das DFs e NEs: a escolha da escala dos valores e o
// relatório das divergências que bloqueiam a impressão (src/lib/integridadeImpressao.ts).
import { AlertTriangle } from 'lucide-react'
import type { Divergencia, Escala } from '../../lib/arredondamento'

const CHECK = 'w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500'

/** "Valores em R$ mil" e "Omitir centavos": um exclui o outro; nenhum = com centavos. */
export function OpcoesEscala({ escala, onChange }: { escala: Escala; onChange: (e: Escala) => void }) {
  return (
    <>
      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
        <input type="checkbox" checked={escala === 'mil'} onChange={e => onChange(e.target.checked ? 'mil' : 'centavos')} className={CHECK} />
        Valores em R$ mil
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
        <input type="checkbox" checked={escala === 'reais'} onChange={e => onChange(e.target.checked ? 'reais' : 'centavos')} className={CHECK} />
        Omitir centavos
      </label>
    </>
  )
}

const MAX = 40

/** Lista das divergências encontradas na conferência antes de gerar o arquivo. */
export function RelatorioDivergencias({ divergencias }: { divergencias: Divergencia[] }) {
  if (!divergencias.length) return null
  const arred = divergencias.filter(d => d.tipo !== 'origem').length
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
      <p className="flex items-center gap-1.5 font-semibold text-sm">
        <AlertTriangle size={15} />
        O arquivo não foi gerado: {divergencias.length} divergência(s) entre os valores
      </p>
      <p className="mt-1 text-red-700">
        {arred < divergencias.length
          ? 'Há saldos que já diferem antes do arredondamento: corrija a origem (classificação, nota ou balancete) e imprima de novo.'
          : 'A conferência dos totais não fechou depois do arredondamento.'}
      </p>
      <ul className="mt-2 max-h-56 overflow-y-auto space-y-1.5 pr-1">
        {divergencias.slice(0, MAX).map((d, i) => (
          <li key={i} className="leading-snug">
            <span className="font-medium">{d.onde}:</span> {d.detalhe}
          </li>
        ))}
      </ul>
      {divergencias.length > MAX && <p className="mt-1.5 text-red-700">e mais {divergencias.length - MAX}.</p>}
    </div>
  )
}
