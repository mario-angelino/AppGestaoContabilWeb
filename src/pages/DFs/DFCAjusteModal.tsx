import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { X, Plus, Trash2, ArrowUp, ArrowDown, Save } from 'lucide-react'
import { fmtMoeda, periodoLabel } from '../../lib/dfUtils'
import { ehZero, type TrechoChave } from '../../lib/dmpl'
import { MAX_AJUSTES, MAX_DESC_AJUSTE, salvarAjustesDFC, validarAjustes, type AjusteDFC } from '../../lib/dfc'
import { fmtInput, parseValor } from './valorBR'
import { chaveAjustesDFC } from './useDFC'

interface Props {
  chave: TrechoChave
  ajustes: AjusteDFC[]
  onClose: () => void
}

type Campo = 'operacional' | 'investimento' | 'financiamento'
const CAMPOS: [Campo, string][] = [['operacional', 'Operacional'], ['investimento', 'Investimento'], ['financiamento', 'Financiamento']]

interface LinhaEdit { id: number; descricao: string; valores: Record<Campo, string> }

let proximoId = 1

/**
 * Reclassificações da DFC num trecho: o que a classificação não resolve (ex.: máquina comprada
 * por FINAME, paga direto pelo banco ao fornecedor). Cada linha soma zero nas três atividades.
 */
export default function DFCAjusteModal({ chave, ajustes, onClose }: Props) {
  const qc = useQueryClient()
  const [linhas, setLinhas] = useState<LinhaEdit[]>(() => ajustes.map(a => ({
    id: proximoId++,
    descricao: a.descricao,
    valores: { operacional: fmtInput(a.operacional), investimento: fmtInput(a.investimento), financiamento: fmtInput(a.financiamento) },
  })))
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const numeros = linhas.map(l => ({
    operacional: parseValor(l.valores.operacional),
    investimento: parseValor(l.valores.investimento),
    financiamento: parseValor(l.valores.financiamento),
  }))
  const invalido = numeros.some(v => Object.values(v).some(n => Number.isNaN(n)))
  const somaLinha = (i: number) => Math.round((numeros[i].operacional + numeros[i].investimento + numeros[i].financiamento) * 100) / 100
  const naoFecha = linhas.some((_, i) => !Number.isNaN(somaLinha(i)) && !ehZero(somaLinha(i)))
  const semNome = linhas.some(l => !l.descricao.trim())
  const podeSalvar = !salvando && !invalido && !semNome && !naoFecha

  const alterar = (id: number, f: (l: LinhaEdit) => LinhaEdit) => setLinhas(ls => ls.map(l => (l.id === id ? f(l) : l)))
  const mover = (i: number, d: -1 | 1) => setLinhas(ls => {
    const j = i + d
    if (j < 0 || j >= ls.length) return ls
    const c = [...ls]; [c[i], c[j]] = [c[j], c[i]]; return c
  })
  const novaLinha = () => {
    if (linhas.length >= MAX_AJUSTES) return
    setLinhas(ls => [...ls, { id: proximoId++, descricao: '', valores: { operacional: '', investimento: '', financiamento: '' } }])
  }

  async function salvar() {
    const ajs: AjusteDFC[] = linhas.map((l, i) => ({ descricao: l.descricao.trim(), ...numeros[i] }))
    const msg = validarAjustes(ajs)
    if (msg) { setErro(msg); return }
    setSalvando(true)
    setErro('')
    try {
      await salvarAjustesDFC(chave, ajs)
      await qc.invalidateQueries({ queryKey: chaveAjustesDFC(chave) })
      onClose()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao salvar os ajustes.')
    } finally {
      setSalvando(false)
    }
  }

  const th = 'px-2 py-2 text-xs font-semibold text-gray-500 text-right align-bottom'

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl mx-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h3 className="font-semibold text-gray-800">Ajustes da DFC</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {periodoLabel(chave.inicio)} → {periodoLabel(chave.fim)}. Reclassificações entre atividades que não passaram pelo caixa.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="px-6 py-4 overflow-auto flex-1">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="px-2 py-2 text-xs font-semibold text-gray-500 text-left align-bottom">Ajuste</th>
                {CAMPOS.map(([c, rot]) => <th key={c} className={th}>{rot}</th>)}
                <th className={th}>Soma</th>
                <th className="w-24" />
              </tr>
            </thead>
            <tbody>
              {linhas.length === 0 && (
                <tr><td colSpan={6} className="text-center text-gray-400 py-6 text-sm">Nenhum ajuste lançado.</td></tr>
              )}
              {linhas.map((l, i) => {
                const soma = somaLinha(i)
                return (
                  <tr key={l.id} className="border-b border-gray-50">
                    <td className="px-2 py-1.5">
                      <input
                        value={l.descricao}
                        maxLength={MAX_DESC_AJUSTE}
                        onChange={e => alterar(l.id, x => ({ ...x, descricao: e.target.value }))}
                        placeholder="ex.: Imobilizado adquirido por FINAME"
                        className={`w-full border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${l.descricao.trim() ? 'border-gray-300' : 'border-amber-300'}`}
                      />
                    </td>
                    {CAMPOS.map(([c]) => {
                      const v = l.valores[c]
                      const ruim = Number.isNaN(parseValor(v))
                      return (
                        <td key={c} className="px-2 py-1.5 w-36">
                          <input
                            value={v}
                            inputMode="decimal"
                            onChange={e => alterar(l.id, x => ({ ...x, valores: { ...x.valores, [c]: e.target.value } }))}
                            className={`w-full border rounded-lg px-2 py-1.5 text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 ${ruim ? 'border-red-400 bg-red-50' : 'border-gray-300'}`}
                          />
                        </td>
                      )
                    })}
                    <td className={`px-2 py-1.5 text-right font-mono text-xs ${Number.isNaN(soma) ? 'text-gray-400' : ehZero(soma) ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {Number.isNaN(soma) ? '—' : fmtMoeda(soma)}
                    </td>
                    <td className="px-1 py-1.5">
                      <div className="flex items-center justify-end gap-0.5">
                        <button onClick={() => mover(i, -1)} disabled={i === 0} className="p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30" title="Subir"><ArrowUp size={14} /></button>
                        <button onClick={() => mover(i, 1)} disabled={i === linhas.length - 1} className="p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30" title="Descer"><ArrowDown size={14} /></button>
                        <button onClick={() => setLinhas(ls => ls.filter(x => x.id !== l.id))} className="p-1 text-gray-400 hover:text-red-600" title="Excluir"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          <button onClick={novaLinha} disabled={linhas.length >= MAX_AJUSTES} className="mt-4 flex items-center gap-1.5 border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50">
            <Plus size={14} /> Novo ajuste
          </button>

          <div className="mt-4 space-y-1 text-xs text-gray-500">
            <p>Valores em reais, com o sinal do caixa: positivo soma na atividade, negativo (ou entre parênteses) diminui.</p>
            <p>Exemplo: máquina de 100 comprada por FINAME, paga pelo banco direto ao fornecedor: investimento 100 e financiamento (100). A soma de cada linha precisa ser zero.</p>
          </div>
          {erro && <p className="mt-3 text-sm text-red-600">{erro}</p>}
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3">
          <button onClick={onClose} className="border border-gray-300 text-gray-700 rounded-lg px-4 py-2 text-sm hover:bg-gray-50">Cancelar</button>
          <button
            onClick={salvar}
            disabled={!podeSalvar}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save size={16} /> {salvando ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>
  )
}
