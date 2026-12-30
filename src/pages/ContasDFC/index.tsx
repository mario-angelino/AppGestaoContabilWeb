// Contas na DFC (Fase 23, docs/DATABASE.md §1-N)
//
// Exceções por conta ao papel do item de BP/DRE na DFC (nível 2): é aqui que entram as
// diferenças entre grupos (rateio de consórcio dentro de "Empréstimos", dividendos dentro de
// "Outras obrigações", valor residual de bens baixados no resultado...). A tela sugere pela
// descrição; só grava o que o usuário confirmar.
// Somente usuário interno (rota dentro de SomenteInterno; a RLS de plano_contas_itens barra o cliente).
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Search, Banknote, Wand2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useGrupoId } from '../../contexts/GrupoContext'
import { isAtivoSg, type SubgrupoVal } from '../../lib/dfUtils'
import { fetchItensDFC, fetchPapeisDFC, type PapelDFC } from '../../lib/dfc'
import { montarConjuntosBpDre, useBpDreLinks } from '../Dashboard/useDashboard'
import { normalizar } from '../ContasIndicadores/sugestao'
import { sugerirPapelDFC } from './sugestao'

interface Plano { id: number; nome: string }
interface Conta {
  id: number
  conta: string
  desc_conta: string
  id_class_bp_dre: number
  id_class_dfc: number | null
  class_subgrupo: SubgrupoVal | null
}

type Filtro = 'sugestoes' | 'excecoes' | 'todas'

/** Papéis oferecidos na conta: o de "outros ajustes sem caixa" ainda não tem contrapartida no cálculo. */
const FORA_DA_TELA = new Set(['AJ_NAO_CAIXA'])
const LOTE = 1000
const MAX_LINHAS = 400

const COR_ATIVIDADE: Record<PapelDFC['atividade'], string> = {
  CAIXA: 'bg-emerald-100 text-emerald-800',
  OPERACIONAL: 'bg-gray-100 text-gray-700',
  INVESTIMENTO: 'bg-violet-100 text-violet-700',
  FINANCIAMENTO: 'bg-amber-100 text-amber-800',
  MISTA: 'bg-sky-100 text-sky-700',
}

export default function ContasDFC(): JSX.Element {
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
  const { data: itens = [] } = useQuery({ queryKey: ['class_bp_dre', 'dfc_itens'], queryFn: fetchItensDFC })
  const { data: papeis = [] } = useQuery({ queryKey: ['class_dfc'], queryFn: fetchPapeisDFC })

  const { dreSet, plSet } = useMemo(() => montarConjuntosBpDre(links.data ?? []), [links.data])
  const itemMap = useMemo(() => new Map(itens.map(i => [i.id, i])), [itens])
  const papelMap = useMemo(() => new Map(papeis.map(p => [p.id, p])), [papeis])
  const idDaSigla = useMemo(() => new Map(papeis.map(p => [p.sigla, p.id])), [papeis])
  const opcoes = useMemo(() => ({
    bp: papeis.filter(p => p.uso === 'bp' && !FORA_DA_TELA.has(p.sigla)),
    dre: papeis.filter(p => p.uso === 'dre' && !FORA_DA_TELA.has(p.sigla)),
  }), [papeis])

  const { data: contas = [], isLoading: loadingContas, error: erroContas } = useQuery({
    queryKey: ['cd_contas', plano?.id],
    enabled: plano != null,
    queryFn: async () => {
      const todas: Conta[] = []
      for (let de = 0; ; de += LOTE) {
        const { data, error } = await supabase
          .from('plano_contas_itens')
          .select('id, conta, desc_conta, id_class_bp_dre, id_class_dfc, class_subgrupo(id, sigla_subgrupo, desc_subgrupo)')
          .eq('id_plano_contas', plano!.id)
          .not('id_class_bp_dre', 'is', null)
          .order('conta')
          .range(de, de + LOTE - 1)
        if (error) throw error
        todas.push(...(data as unknown as Conta[]))
        if ((data ?? []).length < LOTE) break
      }
      return todas
    },
  })

  // linha = conta + papel do item + exceção + sugestão (PL fica de fora: entra pela DMPL)
  const linhas = useMemo(() => contas
    .filter(c => !plSet.has(c.id_class_bp_dre) && (dreSet.has(c.id_class_bp_dre) || c.class_subgrupo != null))
    .map(c => {
      const item = itemMap.get(c.id_class_bp_dre)
      const resultado = dreSet.has(c.id_class_bp_dre)
      const ativo = !resultado && c.class_subgrupo != null && isAtivoSg(c.class_subgrupo)
      const papelItem = item?.idDfc != null ? papelMap.get(item.idDfc) ?? null : null
      const papelConta = c.id_class_dfc != null ? papelMap.get(c.id_class_dfc) ?? null : null
      const efetivo = papelConta ?? (resultado ? null : papelItem)
      const sugestao = sugerirPapelDFC({ descricao: c.desc_conta, resultado, ativo, papelEfetivo: efetivo?.sigla ?? null })
      return { c, item, resultado, ativo, papelItem, papelConta, sugestao, pendente: sugestao != null && sugestao !== papelConta?.sigla }
    }), [contas, plSet, dreSet, itemMap, papelMap])

  const termo = normalizar(busca)
  const filtradas = linhas.filter(l => {
    if (filtro === 'sugestoes' && !l.pendente) return false
    if (filtro === 'excecoes' && l.papelConta == null) return false
    if (termo && !normalizar(`${l.c.conta} ${l.c.desc_conta} ${l.item?.desc ?? ''}`).includes(termo)) return false
    return true
  })
  const visiveis = filtradas.slice(0, MAX_LINHAS)
  const aAceitar = filtradas.filter(l => l.pendente)
  const contagem = {
    sugestoes: linhas.filter(l => l.pendente).length,
    excecoes: linhas.filter(l => l.papelConta != null).length,
    todas: linhas.length,
  }

  function trocarPlano(id: string) {
    const next = new URLSearchParams(params)
    next.set('plano', id)
    setParams(next, { replace: true })
    setConfirmarLote(false)
  }

  /** Grava a exceção (ou a remove, com `null`) num conjunto de contas, agrupando por papel. */
  async function gravar(alteracoes: { id: number; sigla: string | null }[]) {
    if (alteracoes.length === 0) return
    setSalvando(true)
    setErro(null)
    setAviso(null)
    try {
      const porPapel = new Map<string | null, number[]>()
      for (const a of alteracoes) {
        if (a.sigla != null && !idDaSigla.has(a.sigla)) throw new Error(`Papel ${a.sigla} não encontrado no catálogo.`)
        porPapel.set(a.sigla, [...(porPapel.get(a.sigla) ?? []), a.id])
      }
      let gravadas = 0
      for (const [sigla, ids] of porPapel) {
        for (let i = 0; i < ids.length; i += 200) {
          const { data, error } = await supabase
            .from('plano_contas_itens')
            .update({ id_class_dfc: sigla == null ? null : idDaSigla.get(sigla)! })
            .in('id', ids.slice(i, i + 200))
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
      await queryClient.invalidateQueries({ queryKey: ['cd_contas'] })
      // a DFC passa a usar a classificação nova
      queryClient.invalidateQueries({ queryKey: ['dfc_contas'] })
    }
  }

  const rotulo = (p: PapelDFC | null | undefined) => p?.desc ?? '—'
  const chip = (p: PapelDFC) => `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${COR_ATIVIDADE[p.atividade]}`

  if (loadingPlanos) {
    return <div className="flex items-center justify-center h-full text-gray-500"><Loader2 className="animate-spin mr-2" size={20} /> Carregando...</div>
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-shrink-0 border-b border-gray-200 bg-white px-8 pt-5 pb-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Banknote size={22} className="text-blue-600" />
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Contas na DFC</h1>
              <p className="text-sm text-gray-500 mt-0.5">
                Exceções ao papel do item de BP/DRE: a conta que entra numa atividade diferente da do seu item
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
            ['excecoes', 'Exceções marcadas'],
            ['todas', 'Todas as contas'],
          ] as [Filtro, string][]).map(([f, nome]) => (
            <button
              key={f}
              onClick={() => { setFiltro(f); setConfirmarLote(false) }}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${filtro === f ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
            >
              {nome} ({contagem[f]})
            </button>
          ))}
          <div className="relative ml-auto">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={busca}
              onChange={e => setBusca(e.target.value.slice(0, 100))}
              placeholder="Buscar conta, descrição ou item"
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
            {filtro === 'sugestoes' ? 'Nenhuma sugestão pendente neste plano.' : filtro === 'excecoes' ? 'Nenhuma exceção marcada neste plano.' : 'Nenhuma conta encontrada.'}
          </p>
        ) : (
          <>
            {filtradas.length > visiveis.length && (
              <p className="text-xs text-gray-500 mb-2">Mostrando {visiveis.length} de {filtradas.length} contas. Use a busca para achar as demais.</p>
            )}
            <table className="w-full text-sm bg-white rounded-xl shadow-sm overflow-hidden">
              <thead className="bg-gray-100 text-xs text-gray-500 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Conta</th>
                  <th className="px-3 py-2 font-medium">Descrição</th>
                  <th className="px-3 py-2 font-medium">Item de BP/DRE (papel do item)</th>
                  <th className="px-3 py-2 font-medium">Sugestão</th>
                  <th className="px-3 py-2 font-medium w-72">Exceção na conta</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map(l => {
                  const sug = l.sugestao ? papeis.find(p => p.sigla === l.sugestao) : undefined
                  const lista = l.resultado ? opcoes.dre : opcoes.bp
                  return (
                    <tr key={l.c.id} className="border-t border-gray-100 hover:bg-gray-50">
                      <td className="px-3 py-1.5 font-mono text-xs text-gray-600 whitespace-nowrap">{l.c.conta}</td>
                      <td className="px-3 py-1.5 text-gray-800">{l.c.desc_conta}</td>
                      <td className="px-3 py-1.5 text-xs text-gray-500">
                        {l.item?.desc ?? '—'}
                        <span className="text-gray-400"> · {l.resultado ? 'resultado' : l.ativo ? 'ativo' : 'passivo'}</span>
                        {!l.resultado && <span className="block text-gray-400">{rotulo(l.papelItem)}</span>}
                      </td>
                      <td className="px-3 py-1.5">
                        {l.pendente && sug ? (
                          <button
                            onClick={() => gravar([{ id: l.c.id, sigla: sug.sigla }])}
                            disabled={salvando}
                            title="Aceitar a sugestão"
                            className={`${chip(sug)} gap-1 hover:ring-2 hover:ring-blue-300 disabled:opacity-50`}
                          >
                            <Check size={12} /> {sug.desc}
                          </button>
                        ) : null}
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="flex items-center gap-1">
                          <select
                            value={l.papelConta?.sigla ?? ''}
                            disabled={salvando}
                            onChange={e => gravar([{ id: l.c.id, sigla: e.target.value || null }])}
                            className={`text-xs border rounded-lg px-2 py-1 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 ${l.papelConta ? `${COR_ATIVIDADE[l.papelConta.atividade]} border-transparent` : 'border-gray-300 text-gray-500'}`}
                          >
                            <option value="">{l.resultado ? '— sem ajuste —' : '— papel do item —'}</option>
                            {lista.map(p => <option key={p.id} value={p.sigla}>{p.desc}</option>)}
                            {l.papelConta && !lista.some(p => p.id === l.papelConta!.id) && (
                              <option value={l.papelConta.sigla}>{l.papelConta.desc}</option>
                            )}
                          </select>
                          {l.papelConta && (
                            <button onClick={() => gravar([{ id: l.c.id, sigla: null }])} disabled={salvando} title="Remover a exceção" className="text-gray-300 hover:text-red-600">
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  )
}
