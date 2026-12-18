import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import { useActivePlan } from './ActivePlanContext'

export interface GrupoEmpresarial {
  id: number
  nome: string
  nome_logo: string | null
}

interface GrupoContextType {
  grupos: GrupoEmpresarial[]
  grupoAtivo: GrupoEmpresarial | null
  setGrupoAtivo: (id: number) => void
  carregando: boolean
  erro: string | null
}

const GrupoContext = createContext<GrupoContextType | undefined>(undefined)

const STORAGE_KEY = 'grupoAtivoId'
export const GRUPOS_QUERY_KEY = ['grupos-empresariais']

function loadStoredId(): number | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  const n = raw ? Number(raw) : NaN
  return Number.isInteger(n) ? n : null
}

/**
 * Grupo empresarial ativo. A lista vem de `grupo_empresarial` — a RLS já devolve
 * só os grupos do usuário (`user_grupo`). O id escolhido persiste em localStorage.
 * Trocar de grupo limpa o plano ativo e o cache de dados (tudo é por grupo).
 */
export function GrupoProvider({ children }: { children: React.ReactNode }): JSX.Element {
  const { user } = useAuth()
  const { setActivePlan } = useActivePlan()
  const queryClient = useQueryClient()
  const [storedId, setStoredId] = useState<number | null>(loadStoredId)

  const { data: grupos = [], isLoading, error } = useQuery({
    queryKey: [...GRUPOS_QUERY_KEY, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('grupo_empresarial')
        .select('id, nome, nome_logo')
        .eq('fl_ativo', true)
        .order('nome')
      if (error) throw error
      return data as GrupoEmpresarial[]
    },
  })

  const grupoAtivo = useMemo(
    () => grupos.find((g) => g.id === storedId) ?? grupos[0] ?? null,
    [grupos, storedId],
  )

  // id salvo inválido (grupo removido/sem acesso): grava o que de fato ficou ativo
  useEffect(() => {
    if (grupoAtivo && grupoAtivo.id !== storedId) {
      setStoredId(grupoAtivo.id)
      localStorage.setItem(STORAGE_KEY, String(grupoAtivo.id))
    }
  }, [grupoAtivo, storedId])

  const setGrupoAtivo = (id: number) => {
    if (id === grupoAtivo?.id) return
    localStorage.setItem(STORAGE_KEY, String(id))
    setStoredId(id)
    setActivePlan(null)
    // descarta dados do grupo anterior (mantém só a lista de grupos)
    queryClient.removeQueries({
      predicate: (q) => q.queryKey[0] !== GRUPOS_QUERY_KEY[0],
    })
  }

  return (
    <GrupoContext.Provider
      value={{
        grupos,
        grupoAtivo,
        setGrupoAtivo,
        carregando: isLoading,
        erro: error ? (error as Error).message : null,
      }}
    >
      {children}
    </GrupoContext.Provider>
  )
}

export function useGrupo(): GrupoContextType {
  const context = useContext(GrupoContext)
  if (!context) throw new Error('useGrupo deve ser usado dentro de GrupoProvider')
  return context
}

/**
 * Id do grupo ativo para telas dentro do Layout. O Layout só renderiza as páginas
 * quando há grupo ativo, então aqui ele é sempre definido.
 */
export function useGrupoId(): number {
  const { grupoAtivo } = useGrupo()
  if (!grupoAtivo) throw new Error('useGrupoId chamado sem grupo ativo')
  return grupoAtivo.id
}
