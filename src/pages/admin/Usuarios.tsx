import { useMemo, useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, KeyRound, Lock, LockOpen, X, Copy, RefreshCw, Check } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useGrupo } from '../../contexts/GrupoContext'
import { usePerfil, ehPerfilInterno, PERFIL_LABEL, type Perfil } from '../../lib/usePerfil'
import { adminUsuarios, gerarSenhaProvisoria, SENHA_MIN, type UsuarioAdmin } from '../../lib/adminUsuarios'

const QUERY_KEY = ['admin-usuarios']
const inputCls =
  'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

interface FormState {
  nome: string
  email: string
  tp_perfil: Perfil
  senha: string
  grupos: number[]
}

type Modal =
  | { tipo: 'criar' }
  | { tipo: 'editar'; u: UsuarioAdmin }
  | { tipo: 'senha'; u: UsuarioAdmin }
  | { tipo: 'bloqueio'; u: UsuarioAdmin }
  | { tipo: 'credenciais'; email: string; senha: string }

function formatarData(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

function BotaoCopiar({ texto }: { texto: string }): JSX.Element {
  const [ok, setOk] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(texto).then(() => {
          setOk(true)
          setTimeout(() => setOk(false), 1500)
        })
      }}
      className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
      title="Copiar"
    >
      {ok ? <Check size={14} /> : <Copy size={14} />}
    </button>
  )
}

const PERFIL_BADGE: Record<Perfil, string> = {
  super_usuario: 'bg-purple-100 text-purple-700',
  usuario: 'bg-blue-100 text-blue-700',
  cliente: 'bg-gray-100 text-gray-600',
}

function Situacao({ u }: { u: UsuarioAdmin }): JSX.Element {
  if (u.bloqueado)
    return <span className="px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">Bloqueado</span>
  if (u.trocar_senha)
    return <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700">Senha provisória</span>
  return <span className="px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-700">Ativo</span>
}

export default function Usuarios(): JSX.Element {
  const qc = useQueryClient()
  const { user } = useAuth()
  const { grupos, grupoAtivo } = useGrupo()
  const { isSuper } = usePerfil()
  // usuario (interno comum) só administra clientes; a Edge Function aplica a mesma regra
  const podeAdministrar = (u: UsuarioAdmin) => isSuper || !ehPerfilInterno(u.tp_perfil)
  const [modal, setModal] = useState<Modal | null>(null)
  const [form, setForm] = useState<FormState>({ nome: '', email: '', tp_perfil: 'cliente', senha: '', grupos: [] })
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [filtroPerfil, setFiltroPerfil] = useState<'' | Perfil>('')
  const [soGrupoAtivo, setSoGrupoAtivo] = useState(false)

  const nomeGrupo = useMemo(() => new Map(grupos.map((g) => [g.id, g.nome])), [grupos])

  const { data: usuarios = [], isLoading, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: adminUsuarios.listar,
  })

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return usuarios.filter(
      (u) =>
        (!filtroPerfil || u.tp_perfil === filtroPerfil) &&
        (!soGrupoAtivo || (grupoAtivo != null && u.grupos.includes(grupoAtivo.id))) &&
        (!q || (u.nome ?? '').toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q)),
    )
  }, [usuarios, busca, filtroPerfil, soGrupoAtivo, grupoAtivo])

  const fechar = () => {
    setModal(null)
    setErro('')
  }
  const atualizar = () => qc.invalidateQueries({ queryKey: QUERY_KEY })

  const salvar = useMutation({
    mutationFn: async (f: FormState) => {
      const nome = f.nome.trim()
      if (!nome) throw new Error('Informe o nome.')
      if (modal?.tipo === 'editar') {
        await adminUsuarios.atualizar({ id: modal.u.id, nome, tp_perfil: f.tp_perfil, grupos: f.grupos })
        return null
      }
      const email = f.email.trim().toLowerCase()
      if (f.senha.length < SENHA_MIN) throw new Error(`A senha precisa ter ao menos ${SENHA_MIN} caracteres.`)
      if (f.tp_perfil === 'cliente' && f.grupos.length === 0)
        throw new Error('Marque ao menos um grupo para o usuário de cliente.')
      await adminUsuarios.criar({ email, nome, tp_perfil: f.tp_perfil, senha: f.senha, grupos: f.grupos })
      return { email, senha: f.senha }
    },
    onSuccess: (cred) => {
      atualizar()
      setErro('')
      setModal(cred ? { tipo: 'credenciais', ...cred } : null)
    },
    onError: (e) => setErro(e instanceof Error ? e.message : 'Erro ao salvar.'),
  })

  const redefinir = useMutation({
    mutationFn: async ({ u, senha }: { u: UsuarioAdmin; senha: string }) => {
      if (senha.length < SENHA_MIN) throw new Error(`A senha precisa ter ao menos ${SENHA_MIN} caracteres.`)
      await adminUsuarios.redefinirSenha(u.id, senha)
      return { email: u.email ?? '', senha }
    },
    onSuccess: (cred) => {
      atualizar()
      setErro('')
      setModal({ tipo: 'credenciais', ...cred })
    },
    onError: (e) => setErro(e instanceof Error ? e.message : 'Erro ao redefinir a senha.'),
  })

  const bloqueio = useMutation({
    mutationFn: async (u: UsuarioAdmin) =>
      u.bloqueado ? adminUsuarios.desbloquear(u.id) : adminUsuarios.bloquear(u.id),
    onSuccess: () => {
      atualizar()
      fechar()
    },
    onError: (e) => setErro(e instanceof Error ? e.message : 'Erro ao alterar o bloqueio.'),
  })

  const abrirCriar = () => {
    setForm({
      nome: '',
      email: '',
      tp_perfil: 'cliente',
      senha: gerarSenhaProvisoria(),
      grupos: grupoAtivo ? [grupoAtivo.id] : [],
    })
    setErro('')
    setModal({ tipo: 'criar' })
  }

  const abrirEditar = (u: UsuarioAdmin) => {
    setForm({ nome: u.nome ?? '', email: u.email ?? '', tp_perfil: u.tp_perfil, senha: '', grupos: [...u.grupos] })
    setErro('')
    setModal({ tipo: 'editar', u })
  }

  const abrirSenha = (u: UsuarioAdmin) => {
    setForm((f) => ({ ...f, senha: gerarSenhaProvisoria() }))
    setErro('')
    setModal({ tipo: 'senha', u })
  }

  const alternarGrupo = (id: number) =>
    setForm((f) => ({
      ...f,
      grupos: f.grupos.includes(id) ? f.grupos.filter((g) => g !== id) : [...f.grupos, id],
    }))

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    salvar.mutate(form)
  }

  const campoSenha = (
    <div>
      <label htmlFor="usr-senha" className="block text-sm font-medium text-gray-700 mb-1">
        Senha provisória<span className="text-red-500 ml-1">*</span>
      </label>
      <div className="flex items-center gap-1">
        <input
          id="usr-senha"
          value={form.senha}
          onChange={(e) => setForm((f) => ({ ...f, senha: e.target.value }))}
          minLength={SENHA_MIN}
          maxLength={72}
          required
          autoComplete="off"
          className={`${inputCls} font-mono`}
        />
        <button
          type="button"
          onClick={() => setForm((f) => ({ ...f, senha: gerarSenhaProvisoria() }))}
          className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
          title="Gerar outra"
        >
          <RefreshCw size={14} />
        </button>
      </div>
      <p className="text-xs text-gray-500 mt-1">O usuário é obrigado a trocá-la no primeiro acesso.</p>
    </div>
  )

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Usuários</h2>
          <p className="text-sm text-gray-500 mt-1">
            Super usuário cadastra internos e clientes; usuário interno cadastra clientes. Cliente só
            consulta, nos grupos marcados.
          </p>
        </div>
        <button
          onClick={abrirCriar}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus size={16} />
          Novo
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome ou e-mail"
          aria-label="Buscar por nome ou e-mail"
          className={`${inputCls} max-w-xs`}
        />
        <select
          value={filtroPerfil}
          onChange={(e) => setFiltroPerfil(e.target.value as '' | Perfil)}
          aria-label="Filtrar por perfil"
          className={`${inputCls} max-w-[10rem]`}
        >
          <option value="">Todos os perfis</option>
          {(Object.keys(PERFIL_LABEL) as Perfil[]).map((p) => (
            <option key={p} value={p}>
              {PERFIL_LABEL[p]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={soGrupoAtivo}
            onChange={(e) => setSoGrupoAtivo(e.target.checked)}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          Só do grupo {grupoAtivo?.nome}
        </label>
      </div>

      {error ? (
        <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{(error as Error).message}</p>
      ) : isLoading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      ) : filtrados.length === 0 ? (
        <div className="text-center py-20 text-gray-400 text-sm">Nenhum usuário encontrado.</div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                {['Nome', 'E-mail', 'Perfil', 'Grupos', 'Último acesso', 'Situação'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
                <th className="w-28 px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtrados.map((u, i) => (
                <tr key={u.id} className={`hover:bg-gray-50 ${i < filtrados.length - 1 ? 'border-b border-gray-50' : ''}`}>
                  <td className="px-4 py-3 font-semibold text-gray-800">
                    {u.nome || <span className="text-gray-400 font-normal">—</span>}
                    {u.id === user?.id && <span className="ml-2 text-xs font-normal text-gray-400">(você)</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap ${PERFIL_BADGE[u.tp_perfil] ?? PERFIL_BADGE.cliente}`}>
                      {PERFIL_LABEL[u.tp_perfil] ?? u.tp_perfil}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.grupos.map((g) => (
                        <span key={g} className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-700">
                          {nomeGrupo.get(g) ?? `#${g}`}
                        </span>
                      ))}
                      {u.grupos_outros > 0 && (
                        <span className="px-2 py-0.5 rounded text-xs text-gray-400">+{u.grupos_outros} sem acesso</span>
                      )}
                      {u.grupos.length === 0 && u.grupos_outros === 0 && (
                        <span className="text-xs text-amber-600">nenhum</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs tabular-nums">{formatarData(u.ultimo_acesso)}</td>
                  <td className="px-4 py-3">
                    <Situacao u={u} />
                  </td>
                  <td className="px-4 py-3">
                    {podeAdministrar(u) && (
                    <div className="flex items-center gap-1 justify-end">
                      <button
                        onClick={() => abrirEditar(u)}
                        className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Editar"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => abrirSenha(u)}
                        className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Redefinir senha"
                      >
                        <KeyRound size={14} />
                      </button>
                      {u.id !== user?.id && (
                        <button
                          onClick={() => {
                            setErro('')
                            setModal({ tipo: 'bloqueio', u })
                          }}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title={u.bloqueado ? 'Desbloquear' : 'Bloquear'}
                        >
                          {u.bloqueado ? <LockOpen size={14} /> : <Lock size={14} />}
                        </button>
                      )}
                    </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Criar / editar */}
      {(modal?.tipo === 'criar' || modal?.tipo === 'editar') && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-semibold text-gray-800">{modal.tipo === 'criar' ? 'Novo usuário' : 'Editar usuário'}</h3>
              <button onClick={fechar} className="text-gray-400 hover:text-gray-600" title="Fechar">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label htmlFor="usr-nome" className="block text-sm font-medium text-gray-700 mb-1">
                  Nome<span className="text-red-500 ml-1">*</span>
                </label>
                <input
                  id="usr-nome"
                  value={form.nome}
                  onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
                  required
                  maxLength={120}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="usr-email" className="block text-sm font-medium text-gray-700 mb-1">
                  E-mail<span className="text-red-500 ml-1">*</span>
                </label>
                <input
                  id="usr-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  required
                  maxLength={254}
                  disabled={modal.tipo === 'editar'}
                  className={`${inputCls} disabled:bg-gray-50 disabled:text-gray-500`}
                />
              </div>
              <div>
                <label htmlFor="usr-perfil" className="block text-sm font-medium text-gray-700 mb-1">
                  Perfil
                </label>
                <select
                  id="usr-perfil"
                  value={form.tp_perfil}
                  onChange={(e) => setForm((f) => ({ ...f, tp_perfil: e.target.value as Perfil }))}
                  disabled={modal.tipo === 'editar' && modal.u.id === user?.id}
                  className={`${inputCls} disabled:bg-gray-50`}
                >
                  <option value="cliente">Cliente (só consulta)</option>
                  {isSuper && <option value="usuario">Usuário interno (equipe Carrera)</option>}
                  {isSuper && <option value="super_usuario">Super usuário (cadastra internos)</option>}
                </select>
              </div>

              {modal.tipo === 'criar' && ehPerfilInterno(form.tp_perfil) ? (
                <p className="text-xs text-gray-500 bg-gray-50 px-3 py-2 rounded-lg">
                  Usuário interno recebe acesso a todos os grupos que você tem.
                </p>
              ) : (
                <fieldset>
                  <legend className="block text-sm font-medium text-gray-700 mb-2">Grupos com acesso</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {grupos.map((g) => (
                      <label key={g.id} className="flex items-center gap-2 cursor-pointer select-none text-sm text-gray-700">
                        <input
                          type="checkbox"
                          checked={form.grupos.includes(g.id)}
                          onChange={() => alternarGrupo(g.id)}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        {g.nome}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              {modal.tipo === 'criar' && campoSenha}

              {erro && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{erro}</p>}

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={fechar}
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

      {/* Redefinir senha */}
      {modal?.tipo === 'senha' && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setErro('')
              redefinir.mutate({ u: modal.u, senha: form.senha })
            }}
            className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md mx-4 space-y-4"
          >
            <h3 className="font-semibold text-gray-800">Redefinir senha de {modal.u.nome || modal.u.email}</h3>
            {campoSenha}
            {erro && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{erro}</p>}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={fechar}
                className="flex-1 border border-gray-300 text-gray-700 rounded-lg px-4 py-2 text-sm hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={redefinir.isPending}
                className="flex-1 bg-blue-600 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {redefinir.isPending ? 'Salvando...' : 'Redefinir'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bloquear / desbloquear */}
      {modal?.tipo === 'bloqueio' && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm mx-4">
            <h3 className="font-semibold text-gray-800 mb-2">
              {modal.u.bloqueado ? 'Desbloquear' : 'Bloquear'} {modal.u.nome || modal.u.email}?
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              {modal.u.bloqueado
                ? 'O usuário volta a conseguir entrar no app.'
                : 'O usuário não consegue mais entrar. Uma sessão já aberta dura até expirar (cerca de 1 hora).'}
            </p>
            {erro && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg mb-4">{erro}</p>}
            <div className="flex gap-3">
              <button
                onClick={fechar}
                className="flex-1 border border-gray-300 text-gray-700 rounded-lg px-4 py-2 text-sm hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => bloqueio.mutate(modal.u)}
                disabled={bloqueio.isPending}
                className={`flex-1 text-white rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50 transition-colors ${
                  modal.u.bloqueado ? 'bg-blue-600 hover:bg-blue-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {bloqueio.isPending ? 'Salvando...' : modal.u.bloqueado ? 'Desbloquear' : 'Bloquear'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credenciais para repassar */}
      {modal?.tipo === 'credenciais' && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md mx-4">
            <h3 className="font-semibold text-gray-800 mb-2">Acesso pronto</h3>
            <p className="text-sm text-gray-500 mb-4">
              Repasse ao usuário por um canal seguro. A senha não será mostrada de novo; no primeiro
              acesso ele cria a própria senha.
            </p>
            <dl className="space-y-2 text-sm bg-gray-50 rounded-lg px-4 py-3 mb-4">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-gray-500">E-mail</dt>
                <dd className="flex items-center gap-1 font-mono text-gray-800">
                  {modal.email} <BotaoCopiar texto={modal.email} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-gray-500">Senha</dt>
                <dd className="flex items-center gap-1 font-mono text-gray-800">
                  {modal.senha} <BotaoCopiar texto={modal.senha} />
                </dd>
              </div>
            </dl>
            <button
              onClick={fechar}
              className="w-full bg-blue-600 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
