import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Perfil } from './usePerfil'

/** Chamadas à Edge Function `admin-usuarios` (supabase/functions/admin-usuarios, DATABASE.md §1-H). */

export interface UsuarioAdmin {
  id: string
  email: string | null
  nome: string | null
  tp_perfil: Perfil
  created_at: string | null
  grupos: number[]          // grupos do usuário que o chamador também tem
  grupos_outros: number     // vínculos em grupos que o chamador não vê
  bloqueado: boolean
  ultimo_acesso: string | null
  trocar_senha: boolean
}

export const SENHA_MIN = 10

async function chamar<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('admin-usuarios', { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => null)
      throw new Error(payload?.error ?? 'Falha na administração de usuários.')
    }
    throw new Error(
      'Não foi possível falar com a função admin-usuarios. Confira se ela foi publicada no Supabase.',
    )
  }
  return data as T
}

export const adminUsuarios = {
  listar: () => chamar<{ usuarios: UsuarioAdmin[] }>({ acao: 'listar' }).then((r) => r.usuarios),
  criar: (v: { email: string; nome: string; tp_perfil: Perfil; senha: string; grupos: number[] }) =>
    chamar<{ id: string }>({ acao: 'criar', ...v }),
  atualizar: (v: { id: string; nome: string; tp_perfil: Perfil; grupos: number[] }) =>
    chamar<{ ok: true }>({ acao: 'atualizar', ...v }),
  redefinirSenha: (id: string, senha: string) => chamar<{ ok: true }>({ acao: 'redefinir_senha', id, senha }),
  bloquear: (id: string) => chamar<{ ok: true }>({ acao: 'bloquear', id }),
  desbloquear: (id: string) => chamar<{ ok: true }>({ acao: 'desbloquear', id }),
}

/** Senha provisória legível (sem 0/O, 1/l/I), gerada com crypto. */
export function gerarSenhaProvisoria(tamanho = 12): string {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#%&*'
  const bytes = new Uint32Array(tamanho)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join('')
}
