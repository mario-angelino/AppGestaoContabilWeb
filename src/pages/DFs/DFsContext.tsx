import { createContext, useContext, useState, useEffect, type ReactNode } from 'react'
import { calcularDF, type CalcDFResult, type PlanoItem } from '../../lib/dfUtils'
import {
  fetchBalanceteItens, fetchPlanoItens, fetchLinks, fetchCamposCalculados,
  type DFParams, type BalanceteItem,
} from '../../lib/dfData'
import { useGrupoId } from '../../contexts/GrupoContext'

export interface DFsSharedData {
  params: DFParams
  bItemsFinal: BalanceteItem[]
  planoItensFinal: PlanoItem[]
  bItemsInicial: BalanceteItem[]
  planoItensInicial: PlanoItem[]
  dfFinal: CalcDFResult
  dfInicial: CalcDFResult
}

interface DFsContextType {
  params: DFParams | null
  setParams: (p: DFParams | null) => void
  resultado: DFsSharedData | null
  buscando: boolean
  handleBuscar: () => Promise<void>
}

const DFsContext = createContext<DFsContextType | null>(null)

export function useDFsContext(): DFsContextType {
  const ctx = useContext(DFsContext)
  if (!ctx) throw new Error('useDFsContext deve ser usado dentro de DFsProvider')
  return ctx
}

export function DFsProvider({ children }: { children: ReactNode }) {
  const [params, setParamsState] = useState<DFParams | null>(null)
  const [resultado, setResultado] = useState<DFsSharedData | null>(null)
  const [buscando, setBuscando] = useState(false)
  const idGrupo = useGrupoId()

  useEffect(() => {
    setResultado(null)
  }, [params])

  function setParams(p: DFParams | null) {
    setParamsState(p)
  }

  async function handleBuscar() {
    if (!params?.periodo1) return
    setBuscando(true)
    try {
      const [links, camposCalculados] = await Promise.all([fetchLinks(), fetchCamposCalculados(idGrupo)])

      const [bItemsFinal, planoItensFinal] = await Promise.all([
        fetchBalanceteItens(params.periodo2.balanceteId),
        fetchPlanoItens(params.periodo2.planoContasId),
      ])

      const periodo1 = params.periodo1
      const [bItemsInicial, planoItensInicial] = await Promise.all([
        fetchBalanceteItens(periodo1.balanceteId),
        periodo1.planoContasId === params.periodo2.planoContasId
          ? Promise.resolve(planoItensFinal)
          : fetchPlanoItens(periodo1.planoContasId),
      ])

      const dfFinal = calcularDF(bItemsFinal, planoItensFinal, links, camposCalculados)
      const dfInicial = calcularDF(bItemsInicial, planoItensInicial, links, camposCalculados)

      setResultado({ params, bItemsFinal, planoItensFinal, bItemsInicial, planoItensInicial, dfFinal, dfInicial })
    } finally {
      setBuscando(false)
    }
  }

  return (
    <DFsContext.Provider value={{ params, setParams, resultado, buscando, handleBuscar }}>
      {children}
    </DFsContext.Provider>
  )
}
