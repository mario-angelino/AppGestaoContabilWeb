import { useState } from 'react'
import { AlertTriangle, ListPlus } from 'lucide-react'
import { fmtMoeda, periodoLabel } from '../../lib/dfUtils'
import { apresentacaoDFC, type AjusteDFC, type DFCResult } from '../../lib/dfc'
import type { TrechoChave } from '../../lib/dmpl'
import DFCAjusteModal from './DFCAjusteModal'

interface Props {
  dfc: DFCResult | null
  trechos: TrechoChave[]
  /** ajustes gravados de cada trecho (para abrir o modal com eles) */
  ajustes: AjusteDFC[][]
  carregando: boolean
  erro: unknown
  podeEditar: boolean
}

export default function DFCView({ dfc, trechos, ajustes, carregando, erro, podeEditar }: Props) {
  const [editando, setEditando] = useState<number | null>(null)

  if (erro) {
    return <p className="text-sm text-red-600 py-10 text-center">Erro ao montar a DFC: {erro instanceof Error ? erro.message : String(erro)}</p>
  }
  if (carregando || !dfc) {
    return (
      <div className="flex items-center justify-center py-16 gap-2 text-sm text-gray-400">
        <div className="w-4 h-4 border-2 border-gray-300 border-t-blue-500 rounded-full animate-spin" />
        Montando a DFC…
      </div>
    )
  }

  const linhas = apresentacaoDFC(dfc)
  const th = 'px-3 py-2 text-xs font-semibold text-gray-500 text-right align-bottom'
  const td = 'px-3 py-1.5 text-right font-mono'

  return (
    <div className="space-y-3">
      <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700">DFC — Demonstração do Fluxo de Caixa</h4>

      {dfc.avisos.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 space-y-1">
          {dfc.avisos.map(a => (
            <p key={a} className="flex items-start gap-2 text-xs text-amber-800">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" /> {a}
            </p>
          ))}
        </div>
      )}

      {podeEditar && dfc.trechos.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {dfc.trechos.map((t, i) => (
            <button
              key={i}
              onClick={() => setEditando(i)}
              className="flex items-center gap-1.5 border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-gray-50"
            >
              <ListPlus size={14} />
              Ajustes {periodoLabel(t.inicio)} → {periodoLabel(t.fim)}
              {(ajustes[i]?.length ?? 0) > 0 && <span className="text-gray-400">({ajustes[i].length})</span>}
            </button>
          ))}
          <span className="text-xs text-gray-400">O efeito no caixa das movimentações do PL é informado na DMPL.</span>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left align-bottom">Descrição</th>
              {dfc.trechos.map((t, i) => <th key={i} className={`${th} w-40`}>{periodoLabel(t.fim)}</th>)}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, i) => {
              if (l.tipo === 'espaco') return <tr key={i}><td colSpan={dfc.trechos.length + 1} className="h-3" /></tr>
              if (l.tipo === 'titulo') {
                return (
                  <tr key={i}>
                    <td colSpan={dfc.trechos.length + 1} className="px-3 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{l.texto}</td>
                  </tr>
                )
              }
              const forte = l.tipo === 'total' || l.tipo === 'subtotal' || l.tipo === 'final'
              const dif = l.tipo === 'diferenca'
              const cls = dif ? 'text-red-700 font-semibold' : forte ? 'font-semibold text-gray-900' : 'text-gray-700'
              const fundo = l.tipo === 'total' || l.tipo === 'final' ? 'bg-blue-50 border-y border-blue-100' : dif ? 'bg-red-50' : 'border-b border-gray-50'
              return (
                <tr key={i} className={fundo}>
                  <td className={`px-3 py-1.5 ${cls} ${l.tipo === 'item' ? 'pl-8' : ''}`}>{l.texto || (l.tipo === 'subtotal' ? 'Resultado ajustado' : '')}</td>
                  {l.valores.map((v, k) => <td key={k} className={`${td} ${cls}`}>{fmtMoeda(v)}</td>)}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {editando != null && trechos[editando] && (
        <DFCAjusteModal
          chave={trechos[editando]}
          ajustes={ajustes[editando] ?? []}
          onClose={() => setEditando(null)}
        />
      )}
    </div>
  )
}
