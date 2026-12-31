import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { APP_NAME } from '../lib/appConfig'
import { SENHA_MIN } from '../lib/adminUsuarios'

/**
 * Troca obrigatória da senha provisória (user_metadata.trocar_senha, posto pela Edge Function
 * admin-usuarios ao criar o usuário ou redefinir a senha). Ao salvar, o Auth dispara
 * USER_UPDATED, o AuthContext recebe o usuário sem a marca e o app segue.
 */
export default function TrocarSenha(): JSX.Element {
  const { user, signOut } = useAuth()
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    if (senha.length < SENHA_MIN) return setErro(`A senha precisa ter ao menos ${SENHA_MIN} caracteres.`)
    if (senha.length > 72) return setErro('A senha pode ter no máximo 72 caracteres.')
    if (senha !== confirma) return setErro('As senhas não conferem.')
    setSalvando(true)
    const { error } = await supabase.auth.updateUser({ password: senha, data: { trocar_senha: false } })
    setSalvando(false)
    if (error) {
      setErro(
        /different|same/i.test(error.message)
          ? 'A nova senha precisa ser diferente da senha provisória.'
          : 'Não foi possível trocar a senha. Tente de novo.',
      )
    }
  }

  return (
    <div className="min-h-screen bg-fundo flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-gray-100 p-10 w-full max-w-sm shadow-xl">
        <div className="mb-6 text-center">
          <h1 className="text-xl font-bold text-gray-900">{APP_NAME}</h1>
          <p className="text-sm text-gray-500 mt-2">
            Primeiro acesso de <span className="font-medium text-gray-700">{user?.email}</span>: crie a
            sua senha para continuar.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="nova-senha" className="block text-sm font-medium text-gray-700 mb-1">
              Nova senha
            </label>
            <input
              id="nova-senha"
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoComplete="new-password"
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-gray-500 mt-1">Mínimo de {SENHA_MIN} caracteres.</p>
          </div>
          <div>
            <label htmlFor="confirma-senha" className="block text-sm font-medium text-gray-700 mb-1">
              Confirme a nova senha
            </label>
            <input
              id="confirma-senha"
              type="password"
              value={confirma}
              onChange={(e) => setConfirma(e.target.value)}
              autoComplete="new-password"
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {erro && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{erro}</p>}

          <button
            type="submit"
            disabled={salvando}
            className="w-full bg-blue-600 text-white rounded-lg px-4 py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {salvando ? 'Salvando...' : 'Salvar senha e entrar'}
          </button>
          <button
            type="button"
            onClick={signOut}
            className="w-full text-sm text-gray-500 hover:text-gray-700"
          >
            Sair
          </button>
        </form>
      </div>
    </div>
  )
}
