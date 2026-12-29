import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { useAuth } from '../contexts/AuthContext'

/** `users.tp_perfil` (DATABASE.md §1-G/§1-H). super_usuario e usuario são a equipe interna. */
export type Perfil = 'super_usuario' | 'usuario' | 'cliente'

export const PERFIL_LABEL: Record<Perfil, string> = {
  super_usuario: 'Super usuário',
  usuario: 'Usuário interno',
  cliente: 'Cliente',
}

export function ehPerfilInterno(p: Perfil | null | undefined): boolean {
  return p === 'super_usuario' || p === 'usuario'
}

function normalizar(v: unknown): Perfil {
  return v === 'super_usuario' || v === 'usuario' ? v : 'cliente'
}

/**
 * Perfil do usuário logado. Serve só para a interface (menu, rotas, botões): quem barra a
 * gravação é a RLS, e quem barra o cadastro de usuários é a Edge Function admin-usuarios.
 * Valor desconhecido (ou falha na leitura) é tratado como cliente.
 */
export function usePerfil(): {
  perfil: Perfil | null
  isInterno: boolean
  isSuper: boolean
  carregando: boolean
} {
  const { user } = useAuth()
  const { data, isLoading } = useQuery({
    queryKey: ['perfil-usuario', user?.id],
    enabled: !!user,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Perfil> => {
      const { data, error } = await supabase
        .from('users')
        .select('tp_perfil')
        .eq('id', user!.id)
        .maybeSingle()
      if (error) throw error
      return normalizar(data?.tp_perfil)
    },
  })
  const perfil = data ?? null
  return {
    perfil,
    isInterno: ehPerfilInterno(perfil),
    isSuper: perfil === 'super_usuario',
    carregando: !!user && isLoading,
  }
}
