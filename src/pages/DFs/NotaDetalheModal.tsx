// Detalhamento de uma linha do quadro da nota (Fase 25): sub-linhas nomeadas com as contas
// que compõem o saldo da linha. Só grava quando todas as contas com saldo estão distribuídas.
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { fmtMoeda, periodoLabel } from '../../lib/dfUtils'
import type { DFParams } from '../../lib/dfData'
import {
  calcularDetalhe, contasDaLinha, salvarDetalhe,
  type CtxDetalhe, type DetalheGravado, type DetalheItem, type LinhaDetalhavel,
} from '../../lib/notaDetalhe'

interface Props {
  idNota: number
  linha: LinhaDetalhavel
  descLinha: string
  ctx: CtxDetalhe
  params: DFParams
  existente?: DetalheGravado
  onClose: () => void
  onSaved: () => void
}

interface ItemEdit extends DetalheItem { key: number }
let proximaChave = 1

async function fetchDescricoes(planos: number[], contas: string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>()
  for (let i = 0; i < contas.length; i += 200) {
    const { data, error } = await supabase
      .from('plano_contas_itens').select('conta, desc_conta')
      .in('id_plano_contas', planos).in('conta', contas.slice(i, i + 200))
    if (error) throw error
    for (const c of data ?? []) if (!m.has(c.conta.replace(/\D/g, ''))) m.set(c.conta.replace(/\D/g, ''), c.desc_conta)
  }
  return m
}

export default function NotaDetalheModal({ idNota, linha, descLinha, ctx, params, existente, onClose, onSaved }: Props) {
  const candidatas = useMemo(() => contasDaLinha(linha, ctx), [linha, ctx])
  const temInicial = !!params.periodo1
  const planos = [...new Set([params.periodo2.planoContasId, ...(params.periodo1 ? [params.periodo1.planoContasId] : [])])]
  const contasPlano = [...new Set(candidatas.map(c => c.conta))]
  const { data: descricoes = new Map<string, string>() } = useQuery({
    queryKey: ['nota_detalhe_desc', planos.join(','), contasPlano.join(',')],
    queryFn: () => fetchDescricoes(planos, contasPlano),
  })

  const [titulo, setTitulo] = useState(existente?.titulo ?? descLinha)
  const [itens, setItens] = useState<ItemEdit[]>(() => (existente?.itens ?? []).map(i => ({ ...i, key: proximaChave++ })))
  const [mostrarZeradas, setMostrarZeradas] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const res = calcularDetalhe(itens, candidatas)
  const porDig = new Map(candidatas.map(c => [c.digitos, c]))
  const usadas = new Set(itens.flatMap(i => i.contas))
  const livres = candidatas.filter(c => !usadas.has(c.digitos) && (mostrarZeradas || c.final !== 0 || c.inicial !== 0))
  const linhaF = candidatas.reduce((s, c) => s + c.final, 0)
  const linhaI = candidatas.reduce((s, c) => s + c.inicial, 0)
  const difF = Math.round((linhaF - res.totalFinal) * 100) / 100
  const difI = Math.round((linhaI - res.totalInicial) * 100) / 100
  const desc = (d: string) => descricoes.get(d) ?? ''

  function mover(digitos: string, destino: string) {
    if (!destino) return
    setItens(prev => {
      const sem = prev.map(i => ({ ...i, contas: i.contas.filter(c => c !== digitos) }))
      if (destino === 'novo') return [...sem, { key: proximaChave++, descricao: desc(digitos).slice(0, 120), contas: [digitos] }]
      return sem.map(i => (String(i.key) === destino ? { ...i, contas: [...i.contas, digitos] } : i))
    })
  }
  const tirar = (key: number, digitos: string) =>
    setItens(prev => prev.map(i => (i.key === key ? { ...i, contas: i.contas.filter(c => c !== digitos) } : i)))
  const renomear = (key: number, v: string) => setItens(prev => prev.map(i => (i.key === key ? { ...i, descricao: v.slice(0, 120) } : i)))
  const remover = (key: number) => setItens(prev => prev.filter(i => i.key !== key))

  async function gravar(lista: DetalheItem[]) {
    setSalvando(true)
    setErro(null)
    try {
      await salvarDetalhe(idNota, linha, titulo || descLinha, lista)
      onSaved()
      onClose()
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    } finally {
      setSalvando(false)
    }
  }

  const valores = (f: number, i: number, cls = '') => (
    <>
      {temInicial && <td className={`px-2 py-1 text-right font-mono tabular-nums ${cls}`}>{fmtMoeda(i)}</td>}
      <td className={`px-2 py-1 text-right font-mono tabular-nums ${cls}`}>{fmtMoeda(f)}</td>
    </>
  )
  const cab = (
    <>
      {temInicial && <th className="px-2 py-1 text-right font-medium w-32">{periodoLabel(params.periodo1!)}</th>}
      <th className="px-2 py-1 text-right font-medium w-32">{periodoLabel(params.periodo2)}</th>
    </>
  )
  const podeGravar = res.fecha && !!titulo.trim() && !salvando
  const motivo = !itens.length ? 'Inclua ao menos uma sub-linha.'
    : itens.some(i => !i.descricao.trim()) ? 'Dê nome a todas as sub-linhas.'
    : itens.some(i => !i.contas.length) ? 'Há sub-linha sem conta.'
    : res.semItem.length ? `${res.semItem.length} ${res.semItem.length === 1 ? 'conta com saldo ainda não distribuída' : 'contas com saldo ainda não distribuídas'}.`
    : ''

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-6">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-full flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Detalhe da linha "{descLinha}"</h3>
            <p className="text-xs text-gray-500">Distribua as contas da linha em sub-linhas nomeadas. Só grava quando o total fecha nos dois períodos.</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-auto px-5 py-4 space-y-5">
          <label className="flex items-center gap-3 text-sm">
            <span className="text-gray-600 shrink-0">Título do detalhe</span>
            <input
              value={titulo}
              onChange={e => setTitulo(e.target.value.slice(0, 120))}
              className="flex-1 border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          {/* sub-linhas */}
          <div className="space-y-3">
            {itens.map(it => {
              const r = res.itens[itens.indexOf(it)]
              return (
                <div key={it.key} className="border border-gray-200 rounded-lg">
                  <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 rounded-t-lg">
                    <input
                      value={it.descricao}
                      onChange={e => renomear(it.key, e.target.value)}
                      placeholder="Nome da sub-linha (ex.: Bradesco)"
                      className="flex-1 border border-gray-300 rounded-md px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button onClick={() => remover(it.key)} title="Excluir a sub-linha" className="text-gray-400 hover:text-red-600"><Trash2 size={14} /></button>
                  </div>
                  <table className="w-full text-xs">
                    <tbody>
                      {it.contas.map(d => {
                        const c = porDig.get(d)
                        return (
                          <tr key={d} className="border-t border-gray-100">
                            <td className="px-3 py-1"><span className="font-mono">{c?.conta ?? d}</span> <span className="text-gray-500">{desc(d)}</span>{!c && <span className="text-amber-700"> (não compõe mais a linha)</span>}</td>
                            {valores(c?.final ?? 0, c?.inicial ?? 0)}
                            <td className="px-2 w-6"><button onClick={() => tirar(it.key, d)} className="text-gray-300 hover:text-red-600" title="Tirar da sub-linha"><X size={13} /></button></td>
                          </tr>
                        )
                      })}
                      <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
                        <td className="px-3 py-1 text-gray-600">Total da sub-linha</td>
                        {valores(r?.final ?? 0, r?.inicial ?? 0)}
                        <td />
                      </tr>
                    </tbody>
                  </table>
                </div>
              )
            })}
            <button
              onClick={() => setItens(prev => [...prev, { key: proximaChave++, descricao: '', contas: [] }])}
              className="flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800"
            >
              <Plus size={14} /> Nova sub-linha
            </button>
          </div>

          {/* contas ainda não distribuídas */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Contas não distribuídas</p>
              <label className="flex items-center gap-1.5 text-xs text-gray-500">
                <input type="checkbox" checked={mostrarZeradas} onChange={e => setMostrarZeradas(e.target.checked)} />
                mostrar contas sem saldo
              </label>
            </div>
            {livres.length === 0 ? (
              <p className="text-xs text-gray-400 py-2">Todas as contas com saldo estão em alguma sub-linha.</p>
            ) : (
              <table className="w-full text-xs border border-gray-200 rounded-lg">
                <thead className="bg-gray-50 text-gray-500">
                  <tr>
                    <th className="px-3 py-1 text-left font-medium">Conta</th>
                    {cab}
                    <th className="px-2 py-1 text-left font-medium w-48">Mover para</th>
                  </tr>
                </thead>
                <tbody>
                  {livres.map(c => (
                    <tr key={c.digitos} className="border-t border-gray-100">
                      <td className="px-3 py-1"><span className="font-mono">{c.conta}</span> <span className="text-gray-500">{desc(c.digitos)}</span></td>
                      {valores(c.final, c.inicial)}
                      <td className="px-2 py-1">
                        <select
                          value=""
                          onChange={e => mover(c.digitos, e.target.value)}
                          className="w-full border border-gray-300 rounded px-1.5 py-0.5 text-xs"
                        >
                          <option value="">—</option>
                          {itens.map(i => <option key={i.key} value={i.key}>{i.descricao || '(sem nome)'}</option>)}
                          <option value="novo">+ nova sub-linha</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* conferência */}
          <table className="w-full text-sm">
            <thead className="text-xs text-gray-500">
              <tr><th />{cab}</tr>
            </thead>
            <tbody>
              <tr><td className="px-2 py-1 text-gray-600">Saldo da linha no quadro</td>{valores(linhaF, linhaI)}</tr>
              <tr><td className="px-2 py-1 text-gray-600">Total do detalhe</td>{valores(res.totalFinal, res.totalInicial)}</tr>
              <tr className="font-semibold">
                <td className="px-2 py-1">Diferença</td>
                {valores(difF, difI, difF || difI ? 'text-red-600' : 'text-gray-400')}
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex items-center gap-3 px-5 py-3 border-t border-gray-200">
          {erro ? <span className="text-xs text-red-700 flex-1">{erro}</span>
            : <span className="text-xs text-red-600 flex-1">{motivo}</span>}
          {existente && (
            <button
              onClick={() => gravar([])}
              disabled={salvando}
              className="text-sm text-red-600 hover:text-red-800 px-3 py-2 disabled:opacity-50"
            >
              Excluir detalhe
            </button>
          )}
          <button onClick={onClose} className="text-sm text-gray-600 hover:text-gray-800 px-3 py-2">Cancelar</button>
          <button
            onClick={() => gravar(itens.map(({ descricao, contas }) => ({ descricao, contas })))}
            disabled={!podeGravar}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {salvando && <Loader2 size={14} className="animate-spin" />} Gravar detalhe
          </button>
        </div>
      </div>
    </div>
  )
}
