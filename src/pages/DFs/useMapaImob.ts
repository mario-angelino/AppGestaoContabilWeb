import { useQuery } from '@tanstack/react-query'
import type { DFParams } from '../../lib/dfData'
import { chaveMapaNota, montarMapaNota } from '../../lib/mapaImobNota'

/**
 * Mapa do imobilizado da nota "Imobilizado" (Fase 24). A chave começa com 'imob_lancamentos':
 * reclassificar ou importar razão (que invalidam esse prefixo) refaz o mapa.
 */
export function useMapaImob(params: DFParams | null, ativo: boolean) {
  const q = useQuery({
    queryKey: params ? chaveMapaNota(params) : ['imob_lancamentos', 'mapa_nota', null],
    enabled: ativo && !!params,
    queryFn: () => montarMapaNota(params!),
  })
  return {
    trecho: q.data?.trecho ?? null,
    descricoes: q.data?.descricoes ?? new Map<string, string>(),
    semContas: q.data?.semContas ?? false,
    semInicio: q.data?.semInicio ?? false,
    carregando: q.isLoading,
    erro: q.error,
  }
}
