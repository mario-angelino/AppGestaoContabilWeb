import { useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { GRUPOS_QUERY_KEY } from '../../contexts/GrupoContext'
import { FORMATOS, FORMATOS_PADRAO, resolverFormatos, type FormatoBalancete } from '../../lib/balanceteParsers'

interface GrupoAdmin {
  id: number
  nome: string
  nome_logo: string | null
  fl_ativo: boolean
  formatos_balancete: string[] | null
  empresa: { count: number }[]
  user_grupo: { count: number }[]
}

interface FormState {
  nome: string
  nome_logo: string
  fl_ativo: boolean
  formatos: FormatoBalancete[]
}

const QUERY_KEY = ['admin-grupos']
const TODOS_FORMATOS = Object.keys(FORMATOS) as FormatoBalancete[]
// nome de arquivo simples em public/assets/images (vai para a URL da logo)
const LOGO_RE = /^[\w.\- ]+\.(png|jpe?g|svg|webp)$/i

function mensagemErro(error: { code?: string; message: string }): string {
  if (error.code === '23505') return 'Já existe um grupo com este nome.'
  if (error.code === '23503')
    return 'O grupo tem empresas, planos ou outros cadastros vinculados. Desative-o em vez de excluir.'
  if (error.code === '42501') return 'Sem permissão: somente usuários internos administram grupos.'
  return error.message
}

function contagem(rel: { count: number }[] | undefined): number {
  return rel?.[0]?.count ?? 0
}

export default function Grupos(): JSX.Element {
  const qc = useQueryClient()
  const [modal, setModal] = useState<{ modo: 'add' } | { modo: 'edit'; grupo: GrupoAdmin } | null>(null)
  const [form, setForm] = useState<FormState>({ nome: '', nome_logo: '', fl_ativo: true, formatos: FORMATOS_PADRAO })
  const [formErro, setFormErro] = useState('')
  const [excluir, setExcluir] = useState<GrupoAdmin | null>(null)
  const [excluirErro, setExcluirErro] = useState('')

  const { data: grupos = [], isLoading, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('grupo_empresarial')
        .select('id, nome, nome_logo, fl_ativo, formatos_balancete, empresa(count), user_grupo(count)')
        .order('nome')
      if (error) throw error
      return data as unknown as GrupoAdmin[]
    },
  })

  const atualizarListas = () => {
    qc.invalidateQueries({ queryKey: QUERY_KEY })
    qc.invalidateQueries({ queryKey: GRUPOS_QUERY_KEY })
    qc.invalidateQueries({ queryKey: ['grupo_formatos_balancete'] })
  }

  const salvar = useMutation({
    mutationFn: async (f: FormState) => {
      const nome = f.nome.trim()
      const logo = f.nome_logo.trim()
      if (!nome) throw new Error('Informe o nome do grupo.')
      if (logo && !LOGO_RE.test(logo))
        throw new Error('Logo: informe só o nome do arquivo (ex.: LOGO_GRUPO.png), sem pastas.')
      if (f.formatos.length === 0) throw new Error('Marque ao menos um formato de balancete.')
      const formatos = TODOS_FORMATOS.filter((k) => f.formatos.includes(k)) // ordem do registro

      if (modal?.modo === 'edit') {
        const g = modal.grupo
        if (g.fl_ativo && !f.fl_ativo && grupos.filter((x) => x.fl_ativo).length === 1)
          throw new Error('Este é o único grupo ativo: não é possível desativá-lo.')
        const { data, error } = await supabase
          .from('grupo_empresarial')
          .update({ nome, nome_logo: logo || null, fl_ativo: f.fl_ativo, formatos_balancete: formatos })
          .eq('id', g.id)
          .select('id')
        if (error) throw new Error(mensagemErro(error))
        if (!data || data.length === 0) throw new Error('O grupo não foi alterado (sem permissão).')
      } else {
        const { error } = await supabase.rpc('fn_grupo_criar', {
          p_nome: nome,
          p_nome_logo: logo || undefined,
          p_formatos: formatos,
        })
        if (error) throw new Error(mensagemErro(error))
      }
    },
    onSuccess: () => {
      atualizarListas()
      setModal(null)
    },
    onError: (e) => setFormErro(e instanceof Error ? e.message : 'Erro ao salvar.'),
  })

  const remover = useMutation({
    mutationFn: async (id: number) => {
      // .select() devolve a linha apagada: lista vazia = a RLS barrou sem erro
      const { data, error } = await supabase.from('grupo_empresarial').delete().eq('id', id).select('id')
      if (error) throw new Error(mensagemErro(error))
      if (!data || data.length === 0) throw new Error('O grupo não foi excluído (sem permissão).')
    },
    onSuccess: () => {
      atualizarListas()
      setExcluir(null)
    },
    onError: (e) => setExcluirErro(e instanceof Error ? e.message : 'Erro ao excluir.'),
  })

  const abrirNovo = () => {
    setForm({ nome: '', nome_logo: '', fl_ativo: true, formatos: [...FORMATOS_PADRAO] })
    setFormErro('')
    setModal({ modo: 'add' })
  }

  const abrirEdicao = (g: GrupoAdmin) => {
    setForm({
      nome: g.nome,
      nome_logo: g.nome_logo ?? '',
      fl_ativo: g.fl_ativo,
      formatos: resolverFormatos(g.formatos_balancete),
    })
    setFormErro('')
    setModal({ modo: 'edit', grupo: g })
  }

  const alternarFormato = (k: FormatoBalancete) =>
    setForm((f) => ({
      ...f,
      formatos: f.formatos.includes(k) ? f.formatos.filter((x) => x !== k) : [...f.formatos, k],
    }))

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFormErro('')
    salvar.mutate(form)
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Grupos Empresariais</h2>
          <p className="text-sm text-gray-500 mt-1">
            Grupo novo já fica disponível para toda a equipe interna. Usuários dos clientes são
            vinculados na tela de usuários.
          </p>
        </div>
        <button
          onClick={abrirNovo}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus size={16} />
          Novo
        </button>
      </div>

      {error ? (
        <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">
          Erro ao carregar os grupos: {(error as Error).message}
        </p>
      ) : isLoading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      ) : grupos.length === 0 ? (
        <div className="text-center py-20 text-gray-400 text-sm">Nenhum grupo cadastrado.</div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                {['Nome', 'Formatos de balancete', 'Empresas', 'Usuários', 'Logo', 'Situação'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
                <th className="w-20 px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {grupos.map((g, i) => (
                <tr key={g.id} className={`hover:bg-gray-50 ${i < grupos.length - 1 ? 'border-b border-gray-50' : ''}`}>
                  <td className="px-4 py-3 font-semibold text-gray-800">{g.nome}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {resolverFormatos(g.formatos_balancete).map((k) => (
                        <span key={k} className="px-2 py-0.5 rounded text-xs bg-blue-50 text-blue-700">
                          {FORMATOS[k].titulo}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-700 tabular-nums">{contagem(g.empresa)}</td>
                  <td className="px-4 py-3 text-gray-700 tabular-nums">{contagem(g.user_grupo)}</td>
                  <td className="px-4 py-3">
                    {g.nome_logo ? (
                      <span className="font-mono text-xs text-gray-500">{g.nome_logo}</span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {g.fl_ativo ? (
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-700">Ativo</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-500">Inativo</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <button
                        onClick={() => abrirEdicao(g)}
                        className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Editar"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => {
                          setExcluirErro('')
                          setExcluir(g)
                        }}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Excluir"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Novo / editar */}
      {modal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg mx-4">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-semibold text-gray-800">
                {modal.modo === 'add' ? 'Novo grupo empresarial' : 'Editar grupo empresarial'}
              </h3>
              <button onClick={() => setModal(null)} className="text-gray-400 hover:text-gray-600" title="Fechar">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="grupo-nome" className="block text-sm font-medium text-gray-700 mb-1">
                  Nome<span className="text-red-500 ml-1">*</span>
                </label>
                <input
                  id="grupo-nome"
                  value={form.nome}
                  onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
                  required
                  maxLength={120}
                  placeholder="ex: Grupo Alfa"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label htmlFor="grupo-logo" className="block text-sm font-medium text-gray-700 mb-1">
                  Logo
                </label>
                <input
                  id="grupo-logo"
                  value={form.nome_logo}
                  onChange={(e) => setForm((f) => ({ ...f, nome_logo: e.target.value }))}
                  maxLength={120}
                  placeholder="ex: LOGO_GRUPO_ALFA.png"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">Nome do arquivo em public/assets/images (opcional).</p>
              </div>

              <fieldset>
                <legend className="block text-sm font-medium text-gray-700 mb-2">
                  Formatos de balancete<span className="text-red-500 ml-1">*</span>
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {TODOS_FORMATOS.map((k) => (
                    <label key={k} className="flex items-center gap-2 cursor-pointer select-none text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={form.formatos.includes(k)}
                        onChange={() => alternarFormato(k)}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      {FORMATOS[k].titulo}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-1">Formatos que aparecem no modal de importação de balancete do grupo.</p>
              </fieldset>

              {modal.modo === 'edit' && (
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.fl_ativo}
                    onChange={(e) => setForm((f) => ({ ...f, fl_ativo: e.target.checked }))}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium text-gray-700">Ativo (aparece no seletor de grupo)</span>
                </label>
              )}

              {formErro && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{formErro}</p>}

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="flex-1 border border-gray-300 text-gray-700 rounded-lg px-4 py-2 text-sm hover:bg-gray-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvar.isPending}
                  className="flex-1 bg-blue-600 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {salvar.isPending ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excluir */}
      {excluir && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm mx-4">
            <h3 className="font-semibold text-gray-800 mb-2">Excluir {excluir.nome}?</h3>
            <p className="text-sm text-gray-500 mb-4">
              {contagem(excluir.empresa) > 0
                ? `O grupo tem ${contagem(excluir.empresa)} empresa(s) e não pode ser excluído. Desative-o na edição.`
                : 'Os vínculos de usuários com este grupo também serão removidos. Esta ação não pode ser desfeita.'}
            </p>
            {excluirErro && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg mb-4">{excluirErro}</p>}
            <div className="flex gap-3">
              <button
                onClick={() => setExcluir(null)}
                className="flex-1 border border-gray-300 text-gray-700 rounded-lg px-4 py-2 text-sm hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => remover.mutate(excluir.id)}
                disabled={remover.isPending || contagem(excluir.empresa) > 0}
                className="flex-1 bg-red-600 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {remover.isPending ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
