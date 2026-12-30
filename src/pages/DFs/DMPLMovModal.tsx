import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { X, Plus, Trash2, ArrowUp, ArrowDown, Save, Wand2 } from 'lucide-react'
import { fmtMoeda, periodoLabel } from '../../lib/dfUtils'
import {
  ATIVIDADES_MOV, MAX_DESC_MOV, MAX_MOVS, SEM_COLUNA, ehZero, salvarMovsDMPL, validarMovs,
  type ColunaDMPL, type MovDMPL, type TrechoChave, type TrechoDMPL,
} from '../../lib/dmpl'
import { ROTULO_ATIVIDADE } from '../../lib/dfc'
import { fmtInput, parseValor } from './valorBR'
import { chaveMovsDMPL } from './useDMPL'

interface Props {
  chave: TrechoChave
  trecho: TrechoDMPL
  colunas: ColunaDMPL[]        // colunas da DMPL que aparecem (inclui "Sem coluna", que não aceita lançamento)
  onClose: () => void
}

interface LinhaEdit { id: number; descricao: string; valores: Record<number, string>; atividade: MovDMPL['atividade'] }

let proximoId = 1

export default function DMPLMovModal({ chave, trecho, colunas, onClose }: Props) {
  const qc = useQueryClient()
  const cols = useMemo(() => colunas.filter(c => c.id !== SEM_COLUNA), [colunas])
  const [linhas, setLinhas] = useState<LinhaEdit[]>(() => trecho.movs.map(m => ({
    id: proximoId++,
    descricao: m.descricao,
    valores: Object.fromEntries(cols.map(c => [c.id, fmtInput(m.valores[c.id] ?? 0)])),
    atividade: m.atividade ?? null,
  })))
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const numeros = linhas.map(l => Object.fromEntries(cols.map(c => [c.id, parseValor(l.valores[c.id] ?? '')])) as Record<number, number>)
  const invalido = numeros.some(v => Object.values(v).some(n => Number.isNaN(n)))
  const lancado = (col: number) => numeros.reduce((s, v) => s + (Number.isNaN(v[col]) ? 0 : v[col]), 0)
  const diferenca = (col: number) => Math.round(((trecho.aExplicar[col] ?? 0) - lancado(col)) * 100) / 100
  const fecha = cols.every(c => ehZero(diferenca(c.id)))
  const semNome = linhas.some(l => !l.descricao.trim())
  const semColuna = trecho.aExplicar[SEM_COLUNA] ?? 0
  const podeSalvar = !salvando && !invalido && !semNome && (linhas.length === 0 || fecha)

  const alterar = (id: number, f: (l: LinhaEdit) => LinhaEdit) => setLinhas(ls => ls.map(l => (l.id === id ? f(l) : l)))
  const mover = (i: number, d: -1 | 1) => setLinhas(ls => {
    const j = i + d
    if (j < 0 || j >= ls.length) return ls
    const c = [...ls]; [c[i], c[j]] = [c[j], c[i]]; return c
  })
  const novaLinha = (valores: Record<number, string> = {}) => {
    if (linhas.length >= MAX_MOVS) return
    setLinhas(ls => [...ls, { id: proximoId++, descricao: '', valores, atividade: null }])
  }
  const linhaComDiferenca = () => novaLinha(Object.fromEntries(cols.map(c => [c.id, fmtInput(diferenca(c.id))])))

  async function salvar() {
    const movs: MovDMPL[] = linhas.map((l, i) => ({ descricao: l.descricao.trim(), valores: numeros[i], atividade: l.atividade }))
    const msg = validarMovs(movs, new Set(cols.map(c => c.id)))
    if (msg) { setErro(msg); return }
    setSalvando(true)
    setErro('')
    try {
      await salvarMovsDMPL(chave, movs)
      await qc.invalidateQueries({ queryKey: chaveMovsDMPL(chave) })
      onClose()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao salvar as movimentações.')
    } finally {
      setSalvando(false)
    }
  }

  const th = 'px-2 py-2 text-xs font-semibold text-gray-500 text-right align-bottom'
  const periodo = `${periodoLabel(trecho.inicio)} → ${periodoLabel(trecho.fim)}`

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl mx-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h3 className="font-semibold text-gray-800">Movimentações do PL</h3>
            <p className="text-xs text-gray-500 mt-0.5">{periodo}. O resultado do exercício entra sozinho; aqui vai o resto da variação.</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="px-6 py-4 overflow-auto flex-1">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="px-2 py-2 text-xs font-semibold text-gray-500 text-left align-bottom">Movimentação</th>
                {cols.map(c => <th key={c.id} className={th}>{c.desc}</th>)}
                <th className="px-2 py-2 text-xs font-semibold text-gray-500 text-left align-bottom" title="Onde a movimentação entra na DFC">Efeito no caixa</th>
                <th className="w-24" />
              </tr>
            </thead>
            <tbody>
              {linhas.length === 0 && (
                <tr><td colSpan={cols.length + 3} className="text-center text-gray-400 py-6 text-sm">Nenhuma movimentação lançada.</td></tr>
              )}
              {linhas.map((l, i) => (
                <tr key={l.id} className="border-b border-gray-50">
                  <td className="px-2 py-1.5">
                    <input
                      value={l.descricao}
                      maxLength={MAX_DESC_MOV}
                      onChange={e => alterar(l.id, x => ({ ...x, descricao: e.target.value }))}
                      placeholder="ex.: Aumento de capital"
                      className={`w-full border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${l.descricao.trim() ? 'border-gray-300' : 'border-amber-300'}`}
                    />
                  </td>
                  {cols.map(c => {
                    const v = l.valores[c.id] ?? ''
                    const ruim = Number.isNaN(parseValor(v))
                    return (
                      <td key={c.id} className="px-2 py-1.5">
                        <input
                          value={v}
                          inputMode="decimal"
                          onChange={e => alterar(l.id, x => ({ ...x, valores: { ...x.valores, [c.id]: e.target.value } }))}
                          className={`w-full border rounded-lg px-2 py-1.5 text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 ${ruim ? 'border-red-400 bg-red-50' : 'border-gray-300'}`}
                        />
                      </td>
                    )
                  })}
                  <td className="px-2 py-1.5">
                    <select
                      value={l.atividade ?? ''}
                      onChange={e => alterar(l.id, x => ({ ...x, atividade: (e.target.value || null) as MovDMPL['atividade'] }))}
                      className={`border rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 ${l.atividade ? 'border-gray-300' : 'border-amber-300 text-gray-500'}`}
                    >
                      <option value="">— informar —</option>
                      {ATIVIDADES_MOV.map(a => <option key={a} value={a}>{ROTULO_ATIVIDADE[a]}</option>)}
                    </select>
                  </td>
                  <td className="px-1 py-1.5">
                    <div className="flex items-center justify-end gap-0.5">
                      <button onClick={() => mover(i, -1)} disabled={i === 0} className="p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30" title="Subir"><ArrowUp size={14} /></button>
                      <button onClick={() => mover(i, 1)} disabled={i === linhas.length - 1} className="p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30" title="Descer"><ArrowDown size={14} /></button>
                      <button onClick={() => setLinhas(ls => ls.filter(x => x.id !== l.id))} className="p-1 text-gray-400 hover:text-red-600" title="Excluir"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="text-xs">
              <tr className="border-t border-gray-200">
                <td className="px-2 py-1.5 text-gray-500">A explicar (variação − resultado)</td>
                {cols.map(c => <td key={c.id} className="px-2 py-1.5 text-right font-mono text-gray-700">{fmtMoeda(trecho.aExplicar[c.id] ?? 0)}</td>)}
                <td colSpan={2} />
              </tr>
              <tr>
                <td className="px-2 py-1.5 text-gray-500">Lançado</td>
                {cols.map(c => <td key={c.id} className="px-2 py-1.5 text-right font-mono text-gray-700">{fmtMoeda(lancado(c.id))}</td>)}
                <td colSpan={2} />
              </tr>
              <tr className="font-semibold">
                <td className="px-2 py-1.5 text-gray-700">Diferença</td>
                {cols.map(c => {
                  const d = diferenca(c.id)
                  return <td key={c.id} className={`px-2 py-1.5 text-right font-mono ${ehZero(d) ? 'text-emerald-700' : 'text-amber-700'}`}>{fmtMoeda(d)}</td>
                })}
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>

          <div className="flex flex-wrap gap-2 mt-4">
            <button onClick={() => novaLinha()} disabled={linhas.length >= MAX_MOVS} className="flex items-center gap-1.5 border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50">
              <Plus size={14} /> Nova movimentação
            </button>
            <button onClick={linhaComDiferenca} disabled={fecha || invalido || linhas.length >= MAX_MOVS} className="flex items-center gap-1.5 border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50" title="Cria uma linha com o que falta explicar em cada coluna">
              <Wand2 size={14} /> Nova linha com a diferença
            </button>
          </div>

          <div className="mt-4 space-y-1 text-xs text-gray-500">
            <p>Valores em reais, com o sinal do PL: positivo aumenta a coluna, negativo (ou entre parênteses) diminui.</p>
            <p>Efeito no caixa (para a DFC): distribuição paga e aumento de capital em dinheiro são financiamento; capitalização de reservas e reclassificações dentro do PL não têm efeito no caixa (a soma da linha deve ser zero).</p>
            <p>Só grava quando a diferença de todas as colunas é zero. Sem nenhuma linha, toda a variação sai como "Outras movimentações".</p>
            {!ehZero(semColuna) && (
              <p className="text-amber-700">Há {fmtMoeda(semColuna)} em itens do PL sem coluna na DMPL: isso não entra aqui e sai como "Outras movimentações" até o item ganhar uma coluna (tela BP/DRE).</p>
            )}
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
