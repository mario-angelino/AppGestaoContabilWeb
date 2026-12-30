// Contas nos indicadores (Fase 22-C, docs/DATABASE.md §1-K)
//
// Marca as contas de resultado com um papel de nível 2 (depreciação, despesas financeiras,
// deduções da receita). A tela sugere pela descrição; só grava o que o usuário confirmar.
// Somente usuário interno (rota dentro de SomenteInterno; a RLS de plano_contas_itens barra o cliente).
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Search, Tags, Wand2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useGrupoId } from '../../contexts/GrupoContext'
import { montarConjuntosBpDre, useBpDreLinks } from '../Dashboard/useDashboard'
import { normalizar, sugerirPapel, type PapelNivel2 } from './sugestao'

interface Plano { id: number; nome: string }
interface ItemBpDre { id: number; desc_bp_dre: string; id_class_indicador: number | null }
interface Papel { id: number; sigla_indicador: string; desc_indicador: string; nivel: number }
interface Conta {
  id: number
  conta: string
  reduzido: number
  desc_conta: string
  id_class_bp_dre: number
  id_class_indicador: number | null
}

type Filtro = 'sugestoes' | 'marcadas' | 'todas'

const ROTULO: Record<PapelNivel2, string> = {
  DEPRECIACAO_AMORT: 'Depreciação e amortização',
  DESP_FINANCEIRA: 'Despesa financeira',
  DEDUCAO_RECEITA: 'Dedução da receita',
}
const COR: Record<PapelNivel2, string> = {
  DEPRECIACAO_AMORT: 'bg-violet-100 text-violet-700',
  DESP_FINANCEIRA: 'bg-rose-100 text-rose-700',
  DEDUCAO_RECEITA: 'bg-amber-100 text-amber-800',
}
const LOTE = 1000

export default function ContasIndicadores(): JSX.Element {
  const idGrupo = useGrupoId()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [filtro, setFiltro] = useState<Filtro>('sugestoes')
  const [busca, setBusca] = useState('')
  const [confirmarLote, setConfirmarLote] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const { data: planos = [], isLoading: loadingPlanos } = useQuery({
    queryKey: ['ci_planos', idGrupo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('plano_contas').select('id, nome').eq('id_grupo_empresarial', idGrupo).order('nome')
      if (error) throw error
      return data as Plano[]
    },
  })
  const planoParam = Number.parseInt(params.get('plano') ?? '', 10)
  const plano = planos.find(p => p.id === planoParam) ?? planos[0] ?? null

  const links = useBpDreLinks()
  const { data: itens = [] } = useQuery({
    queryKey: ['ci_bp_dre'],
    queryFn: async () => {
      const { data, error } = await supabase.from('class_bp_dre').select('id, desc_bp_dre, id_class_indicador')
      if (error) throw error
      return data as ItemBpDre[]
    },
  })
  const { data: papeis = [] } = useQuery({
    queryKey: ['class_indicador', 'todos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('class_indicador').select('id, sigla_indicador, desc_indicador, nivel')
      if (error) throw error
      return data as Papel[]
    },
  })

  const dreIds = useMemo(() => [...montarConjuntosBpDre(links.data ?? []).dreSet], [links.data])
  const itemMap = useMemo(() => new Map(itens.map(i => [i.id, i])), [itens])
  const papelMap = useMemo(() => new Map(papeis.map(p => [p.id, p])), [papeis])
  const nivel2 = useMemo(() => papeis.filter(p => p.nivel === 2), [papeis])
  const idDaSigla = useMemo(() => new Map(nivel2.map(p => [p.sigla_indicador as PapelNivel2, p.id])), [nivel2])

  const contasKey = ['ci_contas', plano?.id, dreIds.join()]
  const { data: contas = [], isLoading: loadingContas, error: erroContas } = useQuery({
    queryKey: contasKey,
    enabled: plano != null && dreIds.length > 0,
    queryFn: async () => {
      const todas: Conta[] = []
      for (let de = 0; ; de += LOTE) {
        const { data, error } = await supabase
          .from('plano_contas_itens')
          .select('id, conta, reduzido, desc_conta, id_class_bp_dre, id_class_indicador')
          .eq('id_plano_contas', plano!.id)
          .in('id_class_bp_dre', dreIds)
          .order('conta')
          .range(de, de + LOTE - 1)
        if (error) throw error
        todas.push(...(data as Conta[]))
        if ((data ?? []).length < LOTE) break
      }
      return todas
    },
  })

  // linha = conta + papel do item + marcação atual + sugestão
  const linhas = useMemo(() => contas.map(c => {
    const item = itemMap.get(c.id_class_bp_dre)
    const papelItem = item?.id_class_indicador != null ? papelMap.get(item.id_class_indicador)?.sigla_indicador ?? null : null
    const atual = c.id_class_indicador != null ? (papelMap.get(c.id_class_indicador)?.sigla_indicador as PapelNivel2 | undefined) ?? null : null
    const sugestao = sugerirPapel(c.desc_conta, papelItem)
    return { c, item, papelItem, atual, sugestao, pendente: sugestao != null && sugestao !== atual }
  }), [contas, itemMap, papelMap])

  const termo = normalizar(busca)
  const visiveis = linhas.filter(l => {
    if (filtro === 'sugestoes' && !l.pendente) return false
    if (filtro === 'marcadas' && l.atual == null) return false
    if (termo && !normalizar(`${l.c.conta} ${l.c.desc_conta} ${l.item?.desc_bp_dre ?? ''}`).includes(termo)) return false
    return true
  })
  const aAceitar = visiveis.filter(l => l.pendente)
  const contagem = {
    sugestoes: linhas.filter(l => l.pendente).length,
    marcadas: linhas.filter(l => l.atual != null).length,
    todas: linhas.length,
  }

  function trocarPlano(id: string) {
    const next = new URLSearchParams(params)
    next.set('plano', id)
    setParams(next, { replace: true })
    setConfirmarLote(false)
  }

  /** Grava a marcação (ou a remove, com `null`) num conjunto de contas, agrupando por papel. */
  async function gravar(alteracoes: { id: number; sigla: PapelNivel2 | null }[]) {
    if (alteracoes.length === 0) return
    setSalvando(true)
    setErro(null)
    setAviso(null)
    try {
      const porPapel = new Map<PapelNivel2 | null, number[]>()
      for (const a of alteracoes) {
        if (a.sigla != null && !idDaSigla.has(a.sigla)) throw new Error(`Papel ${a.sigla} não encontrado no catálogo.`)
        porPapel.set(a.sigla, [...(porPapel.get(a.sigla) ?? []), a.id])
      }
      let gravadas = 0
      for (const [sigla, ids] of porPapel) {
        for (let i = 0; i < ids.length; i += 200) {
          const parte = ids.slice(i, i + 200)
          const { data, error } = await supabase
            .from('plano_contas_itens')
            .update({ id_class_indicador: sigla == null ? null : idDaSigla.get(sigla)! })
            .in('id', parte)
            .eq('id_plano_contas', plano!.id)
            .select('id')
          if (error) throw error
          gravadas += (data ?? []).length
        }
      }
      if (gravadas < alteracoes.length) {
        setErro(`Só ${gravadas} de ${alteracoes.length} contas foram gravadas: sem permissão para alterar as demais.`)
      } else {
        setAviso(`${gravadas} ${gravadas === 1 ? 'conta gravada' : 'contas gravadas'}.`)
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao gravar.')
    } finally {
      setSalvando(false)
      setConfirmarLote(false)
      await queryClient.invalidateQueries({ queryKey: ['ci_contas'] })
      // os indicadores passam a usar a marcação nova
      queryClient.invalidateQueries({ queryKey: ['ind_contas'] })
    }
  }

  if (loadingPlanos) {
    return <div className="flex items-center justify-center h-full text-gray-500"><Loader2 className="animate-spin mr-2" size={20} /> Carregando...</div>
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-shrink-0 border-b border-gray-200 bg-white px-8 pt-5 pb-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Tags size={22} className="text-blue-600" />
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Contas nos indicadores</h1>
              <p className="text-sm text-gray-500 mt-0.5">
                Marque as contas de resultado que os indicadores precisam separar: depreciação, despesas financeiras e deduções da receita
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-gray-500 font-medium">Plano de contas</span>
            <select
              value={plano?.id ?? ''}
              onChange={e => trocarPlano(e.target.value)}
              disabled={planos.length === 0}
              className="text-sm border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {planos.length === 0 && <option value="">—</option>}
              {planos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {([
            ['sugestoes', 'Sugestões a revisar'],
            ['marcadas', 'Marcadas'],
            ['todas', 'Todas as contas de resultado'],
          ] as [Filtro, string][]).map(([f, rotulo]) => (
            <button
              key={f}
              onClick={() => { setFiltro(f); setConfirmarLote(false) }}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${filtro === f ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
            >
              {rotulo} ({contagem[f]})
            </button>
          ))}
          <div className="relative ml-auto">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={busca}
              onChange={e => setBusca(e.target.value.slice(0, 100))}
              placeholder="Buscar conta ou descrição"
              className="text-sm border border-gray-300 rounded-lg pl-8 pr-2 py-1 w-64 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {aAceitar.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 bg-blue-50 rounded-lg px-3 py-2 text-sm">
            <Wand2 size={15} className="text-blue-600" />
            {confirmarLote ? (
              <>
                <span className="text-blue-900">Aplicar a sugestão em {aAceitar.length} {aAceitar.length === 1 ? 'conta' : 'contas'} da lista?</span>
                <button
                  onClick={() => gravar(aAceitar.map(l => ({ id: l.c.id, sigla: l.sugestao })))}
                  disabled={salvando}
                  className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  {salvando ? 'Gravando...' : 'Sim, aplicar'}
                </button>
                <button onClick={() => setConfirmarLote(false)} className="px-3 py-1 rounded-lg text-xs text-gray-600 hover:bg-white">Cancelar</button>
              </>
            ) : (
              <>
                <span className="text-blue-900">{aAceitar.length} {aAceitar.length === 1 ? 'sugestão' : 'sugestões'} na lista. Confira antes de aceitar.</span>
                <button onClick={() => setConfirmarLote(true)} className="px-3 py-1 rounded-lg bg-white text-blue-700 text-xs font-medium border border-blue-200 hover:bg-blue-100">
                  Aceitar todas da lista
                </button>
              </>
            )}
          </div>
        )}
        {erro && <p className="text-xs text-red-700">{erro}</p>}
        {aviso && <p className="text-xs text-emerald-700">{aviso}</p>}
      </div>

      <div className="flex-1 overflow-auto bg-gray-50 px-8 py-4">
        {planos.length === 0 ? (
          <p className="text-sm text-gray-500">Nenhum plano de contas neste grupo.</p>
        ) : loadingContas || links.isLoading ? (
          <div className="flex items-center justify-center h-48 text-gray-500"><Loader2 className="animate-spin mr-2" size={20} /> Carregando contas...</div>
        ) : erroContas ? (
          <p className="text-sm text-red-700">Erro ao carregar as contas: {(erroContas as Error).message}</p>
        ) : visiveis.length === 0 ? (
          <p className="text-sm text-gray-500">
            {filtro === 'sugestoes' ? 'Nenhuma sugestão pendente neste plano.' : 'Nenhuma conta encontrada.'}
          </p>
        ) : (
          <table className="w-full text-sm bg-white rounded-xl shadow-sm overflow-hidden">
            <thead className="bg-gray-100 text-xs text-gray-500 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Conta</th>
                <th className="px-3 py-2 font-medium">Descrição</th>
                <th className="px-3 py-2 font-medium">Item de BP/DRE</th>
                <th className="px-3 py-2 font-medium">Sugestão</th>
                <th className="px-3 py-2 font-medium w-64">Marcação</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map(l => (
                <tr key={l.c.id} className="border-t border-gray-100 hover:bg-gray-50">
                  <td className="px-3 py-1.5 font-mono text-xs text-gray-600 whitespace-nowrap">{l.c.conta}</td>
                  <td className="px-3 py-1.5 text-gray-800">{l.c.desc_conta}</td>
                  <td className="px-3 py-1.5 text-xs text-gray-500">{l.item?.desc_bp_dre ?? '—'}</td>
                  <td className="px-3 py-1.5">
                    {l.pendente && l.sugestao ? (
                      <button
                        onClick={() => gravar([{ id: l.c.id, sigla: l.sugestao }])}
                        disabled={salvando}
                        title="Aceitar a sugestão"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${COR[l.sugestao]} hover:ring-2 hover:ring-blue-300 disabled:opacity-50`}
                      >
                        <Check size={12} /> {ROTULO[l.sugestao]}
                      </button>
                    ) : l.sugestao && l.sugestao === l.atual ? (
                      <span className="text-xs text-gray-400">igual à marcação</span>
                    ) : null}
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-1">
                      <select
                        value={l.atual ?? ''}
                        disabled={salvando}
                        onChange={e => gravar([{ id: l.c.id, sigla: (e.target.value || null) as PapelNivel2 | null }])}
                        className={`text-xs border rounded-lg px-2 py-1 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 ${l.atual ? `${COR[l.atual]} border-transparent` : 'border-gray-300 text-gray-500'}`}
                      >
                        <option value="">— sem marcação —</option>
                        {nivel2.map(p => (
                          <option key={p.id} value={p.sigla_indicador}>{ROTULO[p.sigla_indicador as PapelNivel2] ?? p.desc_indicador}</option>
                        ))}
                      </select>
                      {l.atual && (
                        <button onClick={() => gravar([{ id: l.c.id, sigla: null }])} disabled={salvando} title="Remover a marcação" className="text-gray-300 hover:text-red-600">
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
