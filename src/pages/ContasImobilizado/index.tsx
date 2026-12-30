// Contas do imobilizado (Fase 24, docs/DATABASE.md §1-O)
//
// Classe (linha do mapa e da nota) e natureza (custo ou depreciação acumulada) de cada conta do
// imobilizado. Lista as contas dos itens de BP com papel "Imobilizado e intangível" na DFC e as
// já classificadas. A tela sugere pela descrição; só grava o que o usuário confirmar.
// Somente usuário interno (rota dentro de SomenteInterno; a RLS de plano_contas_itens barra o cliente).
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Search, Warehouse, Wand2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useGrupoId } from '../../contexts/GrupoContext'
import { fetchItensDFC, fetchPapeisDFC } from '../../lib/dfc'
import { fetchClassesImob, sugerirClasseImob, sugerirNaturezaImob, type ClasseImob } from '../../lib/imobilizado'
import type { NaturezaImob } from '../../lib/imobRegras'
import { normalizar } from '../ContasIndicadores/sugestao'

interface Plano { id: number; nome: string }
interface Conta {
  id: number
  conta: string
  desc_conta: string
  id_class_bp_dre: number | null
  id_class_imobilizado: number | null
  natureza_imob: string | null
}

type Filtro = 'pendentes' | 'sugestoes' | 'todas'

const LOTE = 1000
const MAX_LINHAS = 400

const ROTULO_NAT: Record<NaturezaImob, string> = { CUSTO: 'Custo', DEPRECIACAO: 'Depreciação acumulada' }
const COR_NAT: Record<NaturezaImob, string> = {
  CUSTO: 'bg-sky-100 text-sky-800',
  DEPRECIACAO: 'bg-amber-100 text-amber-800',
}

export default function ContasImobilizado(): JSX.Element {
  const idGrupo = useGrupoId()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [filtro, setFiltro] = useState<Filtro>('pendentes')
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

  const { data: classes = [] } = useQuery({ queryKey: ['class_imobilizado'], queryFn: fetchClassesImob })
  const { data: itens = [] } = useQuery({ queryKey: ['class_bp_dre', 'dfc_itens'], queryFn: fetchItensDFC })
  const { data: papeis = [] } = useQuery({ queryKey: ['class_dfc'], queryFn: fetchPapeisDFC })

  /** Itens de BP do imobilizado: papel INV_IMOBILIZADO na DFC. */
  const itensImob = useMemo(() => {
    const idPapel = papeis.find(p => p.sigla === 'INV_IMOBILIZADO')?.id
    return new Map(itens.filter(i => idPapel != null && i.idDfc === idPapel).map(i => [i.id, i.desc]))
  }, [itens, papeis])
  const classeMap = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes])

  const { data: contas = [], isLoading: loadingContas, error: erroContas } = useQuery({
    queryKey: ['imob_contas_plano', plano?.id, [...itensImob.keys()].join(',')],
    enabled: plano != null && itensImob.size > 0,
    queryFn: async () => {
      const ids = [...itensImob.keys()]
      const todas: Conta[] = []
      for (let de = 0; ; de += LOTE) {
        const { data, error } = await supabase
          .from('plano_contas_itens')
          .select('id, conta, desc_conta, id_class_bp_dre, id_class_imobilizado, natureza_imob')
          .eq('id_plano_contas', plano!.id)
          .or(`id_class_bp_dre.in.(${ids.join(',')}),id_class_imobilizado.not.is.null`)
          .order('conta')
          .range(de, de + LOTE - 1)
        if (error) throw error
        todas.push(...(data as Conta[]))
        if ((data ?? []).length < LOTE) break
      }
      return todas
    },
  })

  // contas sintéticas (sem item de BP/DRE): a natureza "depreciação" às vezes só aparece na mãe
  const { data: sinteticas = [] } = useQuery({
    queryKey: ['imob_sinteticas', plano?.id],
    enabled: plano != null,
    queryFn: async () => {
      const todas: { conta: string; desc_conta: string }[] = []
      for (let de = 0; ; de += LOTE) {
        const { data, error } = await supabase
          .from('plano_contas_itens').select('conta, desc_conta')
          .eq('id_plano_contas', plano!.id).is('id_class_bp_dre', null)
          .order('conta').range(de, de + LOTE - 1)
        if (error) throw error
        todas.push(...(data ?? []))
        if ((data ?? []).length < LOTE) break
      }
      return todas.map(s => ({ dig: s.conta.replace(/\D/g, ''), desc: s.desc_conta })).filter(s => s.dig)
    },
  })
  const descPais = (conta: string) => {
    const d = conta.replace(/\D/g, '')
    return sinteticas.filter(s => s.dig.length < d.length && d.startsWith(s.dig))
      .sort((a, b) => b.dig.length - a.dig.length).slice(0, 2).map(s => s.desc)
  }

  const linhas = useMemo(() => contas.map(c => {
    const classe = c.id_class_imobilizado != null ? classeMap.get(c.id_class_imobilizado) ?? null : null
    const natureza: NaturezaImob | null = (c.natureza_imob === 'CUSTO' || c.natureza_imob === 'DEPRECIACAO') ? c.natureza_imob as NaturezaImob : null
    const pais = descPais(c.conta)
    const sugClasse = sugerirClasseImob(c.desc_conta, classes, pais)
    const sugNat = sugerirNaturezaImob(c.desc_conta, pais)
    const pendente = sugClasse != null && (sugClasse.id !== classe?.id || sugNat !== natureza)
    return { c, classe, natureza, sugClasse, sugNat, pendente, item: c.id_class_bp_dre != null ? itensImob.get(c.id_class_bp_dre) : undefined }
  }), [contas, classeMap, classes, itensImob, sinteticas]) // eslint-disable-line react-hooks/exhaustive-deps

  const termo = normalizar(busca)
  const filtradas = linhas.filter(l => {
    if (filtro === 'pendentes' && l.classe != null) return false
    if (filtro === 'sugestoes' && !l.pendente) return false
    if (termo && !normalizar(`${l.c.conta} ${l.c.desc_conta}`).includes(termo)) return false
    return true
  })
  const visiveis = filtradas.slice(0, MAX_LINHAS)
  const aAceitar = filtradas.filter(l => l.pendente)
  const contagem = {
    pendentes: linhas.filter(l => l.classe == null).length,
    sugestoes: linhas.filter(l => l.pendente).length,
    todas: linhas.length,
  }

  function trocarPlano(id: string) {
    const next = new URLSearchParams(params)
    next.set('plano', id)
    setParams(next, { replace: true })
    setConfirmarLote(false)
  }

  /** Grava classe + natureza (ou limpa as duas, com classe nula), agrupando por par. */
  async function gravar(alteracoes: { id: number; idClasse: number | null; natureza: NaturezaImob | null }[]) {
    if (alteracoes.length === 0) return
    setSalvando(true)
    setErro(null)
    setAviso(null)
    try {
      const grupos = new Map<string, { idClasse: number | null; natureza: NaturezaImob | null; ids: number[] }>()
      for (const a of alteracoes) {
        if (a.idClasse != null && !classeMap.has(a.idClasse)) throw new Error('Classe não encontrada.')
        const nat = a.idClasse == null ? null : a.natureza ?? 'CUSTO'
        const k = `${a.idClasse}|${nat}`
        const g = grupos.get(k) ?? { idClasse: a.idClasse, natureza: nat, ids: [] }
        g.ids.push(a.id)
        grupos.set(k, g)
      }
      let gravadas = 0
      for (const g of grupos.values()) {
        for (let i = 0; i < g.ids.length; i += 200) {
          const { data, error } = await supabase
            .from('plano_contas_itens')
            .update({ id_class_imobilizado: g.idClasse, natureza_imob: g.natureza })
            .in('id', g.ids.slice(i, i + 200))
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
      await queryClient.invalidateQueries({ queryKey: ['imob_contas_plano'] })
      queryClient.invalidateQueries({ queryKey: ['imob_contas'] })
      queryClient.invalidateQueries({ queryKey: ['imob_lancamentos', 'mapa_nota'] })
    }
  }

  const chipClasse = (c: ClasseImob, n: NaturezaImob) => (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${COR_NAT[n]}`}>
      {c.desc} · {n === 'CUSTO' ? 'custo' : 'depreciação'}
    </span>
  )

  if (loadingPlanos) {
    return <div className="flex items-center justify-center h-full text-gray-500"><Loader2 className="animate-spin mr-2" size={20} /> Carregando...</div>
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-shrink-0 border-b border-gray-200 bg-white px-8 pt-5 pb-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Warehouse size={22} className="text-blue-600" />
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Contas do imobilizado</h1>
              <p className="text-sm text-gray-500 mt-0.5">
                Classe e natureza de cada conta: definem as linhas do mapa do imobilizado e da nota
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
            ['pendentes', 'Sem classe'],
            ['sugestoes', 'Sugestões a revisar'],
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
                  onClick={() => gravar(aAceitar.map(l => ({ id: l.c.id, idClasse: l.sugClasse!.id, natureza: l.sugNat })))}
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
        ) : itensImob.size === 0 && papeis.length > 0 ? (
          <p className="text-sm text-gray-500">Nenhum item de BP com o papel "Imobilizado e intangível" na DFC (tela BP/DRE).</p>
        ) : loadingContas ? (
          <div className="flex items-center justify-center h-48 text-gray-500"><Loader2 className="animate-spin mr-2" size={20} /> Carregando contas...</div>
        ) : erroContas ? (
          <p className="text-sm text-red-700">Erro ao carregar as contas: {(erroContas as Error).message}</p>
        ) : visiveis.length === 0 ? (
          <p className="text-sm text-gray-500">
            {filtro === 'pendentes' ? 'Todas as contas do imobilizado têm classe.' : filtro === 'sugestoes' ? 'Nenhuma sugestão pendente neste plano.' : 'Nenhuma conta encontrada.'}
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
                  <th className="px-3 py-2 font-medium">Sugestão</th>
                  <th className="px-3 py-2 font-medium w-64">Classe</th>
                  <th className="px-3 py-2 font-medium w-48">Natureza</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map(l => (
                  <tr key={l.c.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-3 py-1.5 font-mono text-xs text-gray-600 whitespace-nowrap">{l.c.conta}</td>
                    <td className="px-3 py-1.5 text-gray-800">
                      {l.c.desc_conta}
                      {l.item && <span className="block text-xs text-gray-400">{l.item}</span>}
                    </td>
                    <td className="px-3 py-1.5">
                      {l.pendente && l.sugClasse ? (
                        <button
                          onClick={() => gravar([{ id: l.c.id, idClasse: l.sugClasse!.id, natureza: l.sugNat }])}
                          disabled={salvando}
                          title="Aceitar a sugestão"
                          className="inline-flex items-center gap-1 hover:ring-2 hover:ring-blue-300 rounded-full disabled:opacity-50"
                        >
                          <Check size={12} className="text-blue-600" /> {chipClasse(l.sugClasse, l.sugNat)}
                        </button>
                      ) : null}
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-1">
                        <select
                          value={l.classe?.id ?? ''}
                          disabled={salvando}
                          onChange={e => {
                            const id = e.target.value ? Number(e.target.value) : null
                            gravar([{ id: l.c.id, idClasse: id, natureza: l.natureza ?? l.sugNat }])
                          }}
                          className={`text-xs border rounded-lg px-2 py-1 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 ${l.classe ? 'border-gray-300 text-gray-800' : 'border-gray-300 text-gray-400'}`}
                        >
                          <option value="">— fora do mapa —</option>
                          {classes.map(c => <option key={c.id} value={c.id}>{c.desc}</option>)}
                        </select>
                        {l.classe && (
                          <button onClick={() => gravar([{ id: l.c.id, idClasse: null, natureza: null }])} disabled={salvando} title="Tirar do mapa" className="text-gray-300 hover:text-red-600">
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <select
                        value={l.natureza ?? ''}
                        disabled={salvando || !l.classe}
                        onChange={e => gravar([{ id: l.c.id, idClasse: l.classe!.id, natureza: e.target.value as NaturezaImob }])}
                        className={`text-xs border rounded-lg px-2 py-1 w-full focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 ${l.natureza ? `${COR_NAT[l.natureza]} border-transparent` : 'border-gray-300 text-gray-400'}`}
                      >
                        {!l.natureza && <option value="">—</option>}
                        {(['CUSTO', 'DEPRECIACAO'] as NaturezaImob[]).map(n => <option key={n} value={n}>{ROTULO_NAT[n]}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  )
}
