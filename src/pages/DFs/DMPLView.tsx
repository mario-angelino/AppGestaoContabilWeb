import { useState } from 'react'
import { AlertTriangle, ListPlus } from 'lucide-react'
import { fmtMoeda, periodoLabel } from '../../lib/dfUtils'
import { linhasDMPL, totalLinha, type DMPLResult, type TrechoChave } from '../../lib/dmpl'
import DMPLMovModal from './DMPLMovModal'

interface Props {
  dmpl: DMPLResult | null
  trechos: TrechoChave[]
  carregando: boolean
  erro: unknown
  podeEditar: boolean
}

export default function DMPLView({ dmpl, trechos, carregando, erro, podeEditar }: Props) {
  const [editando, setEditando] = useState<number | null>(null)

  if (erro) {
    return <p className="text-sm text-red-600 py-10 text-center">Erro ao montar a DMPL: {erro instanceof Error ? erro.message : String(erro)}</p>
  }
  if (carregando || !dmpl) {
    return (
      <div className="flex items-center justify-center py-16 gap-2 text-sm text-gray-400">
        <div className="w-4 h-4 border-2 border-gray-300 border-t-blue-500 rounded-full animate-spin" />
        Montando a DMPL…
      </div>
    )
  }

  const cols = dmpl.colunas
  const linhas = linhasDMPL(dmpl)
  const th = 'px-3 py-2 text-xs font-semibold text-gray-500 text-right align-bottom'
  const td = 'px-3 py-1.5 text-right font-mono'

  return (
    <div className="space-y-3">
      <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700">
        DMPL — Demonstração da Mutação do Patrimônio Líquido
      </h4>

      {dmpl.avisos.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 space-y-1">
          {dmpl.avisos.map(a => (
            <p key={a} className="flex items-start gap-2 text-xs text-amber-800">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" /> {a}
            </p>
          ))}
        </div>
      )}

      {podeEditar && dmpl.trechos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {dmpl.trechos.map((t, i) => (
            <button
              key={i}
              onClick={() => setEditando(i)}
              className="flex items-center gap-1.5 border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-gray-50"
            >
              <ListPlus size={14} />
              Movimentações {periodoLabel(t.inicio)} → {periodoLabel(t.fim)}
              {t.temOutras && <span className="w-2 h-2 rounded-full bg-amber-500" title="Há variação não explicada" />}
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left align-bottom">Descrição</th>
              {cols.map(c => <th key={c.id} className={th}>{c.desc}</th>)}
              <th className={th}>Total do PL</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, i) => {
              const saldo = l.tipo === 'saldo'
              const outras = l.tipo === 'outras'
              const cls = saldo ? 'font-semibold text-gray-900' : outras ? 'text-amber-700 italic' : 'text-gray-700'
              return (
                <tr key={i} className={saldo ? 'bg-blue-50 border-y border-blue-100' : 'border-b border-gray-50'}>
                  <td className={`px-3 py-1.5 ${cls} ${saldo ? '' : 'pl-6'}`}>{l.texto}</td>
                  {cols.map(c => <td key={c.id} className={`${td} ${cls}`}>{fmtMoeda(l.valores[c.id] ?? 0)}</td>)}
                  <td className={`${td} ${cls} font-semibold`}>{fmtMoeda(totalLinha(l.valores, cols))}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {editando != null && dmpl.trechos[editando] && trechos[editando] && (
        <DMPLMovModal
          chave={trechos[editando]}
          trecho={dmpl.trechos[editando]}
          colunas={cols}
          onClose={() => setEditando(null)}
        />
      )}
    </div>
  )
}
