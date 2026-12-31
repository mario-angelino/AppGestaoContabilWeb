import { Outlet, NavLink } from 'react-router-dom'
import { Search, TrendingUp, StickyNote } from 'lucide-react'
import { TOPO_FIXO, TITULO, SUBTITULO, CARTAO_FILTROS, ABAS, classeAba } from '../../components/pagina'
import { DFsProvider, useDFsContext } from './DFsContext'
import NotaFiltro from './NotaFiltro'

function DFsHeader() {
  const { setParams, params, buscando, handleBuscar } = useDFsContext()

  return (
    <div className={TOPO_FIXO}>
      {/* Título */}
      <div>
        <h1 className={TITULO}>Relatórios</h1>
        <p className={SUBTITULO}>
          Selecione empresa e períodos, depois navegue entre Demonstrações e Notas Explicativas
        </p>
      </div>

      {/* Filtro + Buscar */}
      <div className={CARTAO_FILTROS}>
        <NotaFiltro onChange={setParams} />
        <div className="pt-1">
          <button
            onClick={handleBuscar}
            disabled={!params || buscando}
            className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {buscando ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Buscando…
              </>
            ) : (
              <>
                <Search size={16} />
                Buscar
              </>
            )}
          </button>
        </div>
      </div>

      {/* Abas */}
      <div className={ABAS}>
        <NavLink
          to="/dfs/demonstracoes"
          className={({ isActive }) => classeAba(isActive)}
        >
          <TrendingUp size={15} />
          Demonstrações
        </NavLink>
        <NavLink
          to="/dfs/notas-explicativas"
          className={({ isActive }) => classeAba(isActive)}
        >
          <StickyNote size={15} />
          Notas Explicativas
        </NavLink>
      </div>
    </div>
  )
}

export default function DFsLayout() {
  return (
    <DFsProvider>
      <div className="flex-1 flex flex-col">
        <DFsHeader />
        <div className="flex-1 px-8 pb-8 overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </DFsProvider>
  )
}
