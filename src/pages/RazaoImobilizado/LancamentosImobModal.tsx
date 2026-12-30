// Lançamentos do imobilizado de um período, com reclassificação manual (Fase 24).
import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Search, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { usePerfil } from '../../lib/usePerfil'
import { fmtMoeda } from '../../lib/dfUtils'
import { fetchLancamentosImob, type LancImob } from '../../lib/imobilizado'
import { ROTULO_TIPO, TIPOS_IMOB, type TipoImob } from '../../lib/imobRegras'
import { normalizar } from '../ContasIndicadores/sugestao'

interface Props {
  empresaId: number
  titulo: string
  de: { ano: number; mes: number }
  ate: { ano: number; mes: number }
  /** só estas contas (dígitos); omitido = todas */
  contas?: Set<string>
  /** descrição das contas (dígitos → descrição) */
  descricoes?: Map<string, string>
  /** só este tipo ('REVISAR' = sem tipo) */
  tipo?: TipoImob | 'REVISAR'
  onClose: () => void
}

const MAX_LINHAS = 1000

export default function LancamentosImobModal({ empresaId, titulo, de, ate, contas, descricoes, tipo, onClose }: Props): JSX.Element {
  const qc = useQueryClient()
  const { isInterno } = usePerfil()
  const [busca, setBusca] = useState('')
  const [soTipo, setSoTipo] = useState<TipoImob | 'REVISAR' | ''>(tipo ?? '')
  const [salvando, setSalvando] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const chave = ['imob_lancamentos', empresaId, de.ano, de.mes, ate.ano, ate.mes]
  const { data = [], isLoading, error } = useQuery({
    queryKey: chave,
    queryFn: () => fetchLancamentosImob(empresaId, de, ate),
  })

  const termo = normalizar(busca)
  const filtrados = useMemo(() => data.filter(l => {
    if (contas && !contas.has(l.conta)) return false
    if (soTipo === 'REVISAR' && l.tipo != null) return false
    if (soTipo && soTipo !== 'REVISAR' && l.tipo !== soTipo) return false
    if (termo && !normalizar(`${l.conta} ${descricoes?.get(l.conta) ?? ''} ${l.historico}`).includes(termo)) return false
    return true
  }), [data, contas, soTipo, termo, descricoes])
  const visiveis = filtrados.slice(0, MAX_LINHAS)
  const totD = filtrados.reduce((s, l) => s + l.debito, 0)
  const totC = filtrados.reduce((s, l) => s + l.credito, 0)

  async function alterar(l: LancImob, patch: { tipo_imob?: TipoImob | null; fl_sem_caixa?: boolean }) {
    setSalvando(l.id)
    setErro(null)
    const { data: upd, error: e } = await supabase
      .from('razao_lancamento')
      .update({ ...patch, fl_tipo_manual: true })
      .eq('id', l.id)
      .select('id')
    setSalvando(null)
    if (e) { setErro(e.message); return }
    if (!upd?.length) { setErro('Sem permissão para alterar o lançamento.'); return }
    await qc.invalidateQueries({ queryKey: ['imob_lancamentos'] })
  }

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-6">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-6xl max-h-full flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Lançamentos do imobilizado — {titulo}</h3>
            <p className="text-xs text-gray-500">
              {filtrados.length} lançamentos · D {fmtMoeda(totD)} · C {fmtMoeda(totC)}
              {isInterno && ' · trocar o tipo grava a classificação como manual (mantida na reimportação)'}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-5 py-2 border-b border-gray-100">
          <select
            value={soTipo}
            onChange={e => setSoTipo(e.target.value as TipoImob | 'REVISAR' | '')}
            className="text-xs border border-gray-300 rounded-lg px-2 py-1"
          >
            <option value="">Todos os tipos</option>
            <option value="REVISAR">A revisar</option>
            {TIPOS_IMOB.map(t => <option key={t} value={t}>{ROTULO_TIPO[t]}</option>)}
          </select>
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={busca}
              onChange={e => setBusca(e.target.value.slice(0, 100))}
              placeholder="Buscar conta ou histórico"
              className="text-xs border border-gray-300 rounded-lg pl-7 pr-2 py-1 w-64"
            />
          </div>
          {erro && <span className="text-xs text-red-700">{erro}</span>}
        </div>
        <div className="flex-1 overflow-auto">
          {isLoading ? (
            <div className="flex items-center justify-center h-40 text-gray-500"><Loader2 className="animate-spin mr-2" size={18} /> Carregando...</div>
          ) : error ? (
            <p className="p-5 text-sm text-red-700">Erro: {(error as Error).message}</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-gray-50 text-gray-500 text-left sticky top-0">
                <tr>
                  <th className="px-3 py-1.5 font-medium">Data</th>
                  <th className="px-3 py-1.5 font-medium">Conta</th>
                  <th className="px-3 py-1.5 font-medium">Histórico</th>
                  <th className="px-3 py-1.5 font-medium text-right">Débito</th>
                  <th className="px-3 py-1.5 font-medium text-right">Crédito</th>
                  <th className="px-3 py-1.5 font-medium">Contrapartida</th>
                  <th className="px-3 py-1.5 font-medium w-44">Tipo</th>
                  <th className="px-3 py-1.5 font-medium" title="Adição sem desembolso (FINAME, permuta): a DFC não a trata como saída de caixa">Sem caixa</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map(l => (
                  <tr key={l.id} className="border-t border-gray-100 hover:bg-gray-50 align-top">
                    <td className="px-3 py-1 whitespace-nowrap">{l.data.split('-').reverse().join('/')}</td>
                    <td className="px-3 py-1">
                      <span className="font-mono">{l.conta}</span>
                      {descricoes?.get(l.conta) && <span className="block text-gray-400">{descricoes.get(l.conta)}</span>}
                    </td>
                    <td className="px-3 py-1 text-gray-700">{l.historico}</td>
                    <td className="px-3 py-1 text-right tabular-nums">{l.debito ? fmtMoeda(l.debito) : ''}</td>
                    <td className="px-3 py-1 text-right tabular-nums">{l.credito ? fmtMoeda(l.credito) : ''}</td>
                    <td className="px-3 py-1 font-mono text-gray-500">{l.contrapartida ?? ''}</td>
                    <td className="px-3 py-1">
                      <select
                        value={l.tipo ?? ''}
                        disabled={!isInterno || salvando === l.id}
                        onChange={e => alterar(l, { tipo_imob: (e.target.value || null) as TipoImob | null })}
                        className={`text-xs border rounded px-1.5 py-0.5 w-full ${l.tipo == null ? 'border-amber-400 bg-amber-50 text-amber-800' : l.flManual ? 'border-blue-300 bg-blue-50' : 'border-gray-200'}`}
                      >
                        <option value="">— a revisar —</option>
                        {TIPOS_IMOB.map(t => <option key={t} value={t}>{ROTULO_TIPO[t]}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-1 text-center">
                      {l.tipo === 'ADICAO' && (
                        <input
                          type="checkbox" checked={l.flSemCaixa} disabled={!isInterno || salvando === l.id}
                          onChange={e => alterar(l, { fl_sem_caixa: e.target.checked })}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {filtrados.length > visiveis.length && (
            <p className="px-5 py-2 text-xs text-gray-500">Mostrando {visiveis.length} de {filtrados.length}. Use a busca ou o filtro de tipo.</p>
          )}
        </div>
      </div>
    </div>
  )
}
