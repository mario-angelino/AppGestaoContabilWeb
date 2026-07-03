import { Outlet, NavLink } from 'react-router-dom'
import { FileBarChart, Search, TrendingUp, StickyNote } from 'lucide-react'
import { DFsProvider, useDFsContext } from './DFsContext'
import NotaFiltro from './NotaFiltro'

function DFsHeader() {
  const { setParams, params, buscando, handleBuscar } = useDFsContext()

  return (
    <div className="border-b border-gray-200">
      {/* Título */}
      <div className="px-8 py-6 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <FileBarChart size={22} className="text-blue-600" />
          <div>
            <h1 className="text-lg font-semibold text-gray-900">Relatórios</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Selecione empresa e períodos, depois navegue entre Demonstrações e Notas Explicativas
            </p>
          </div>
        </div>
      </div>

      {/* Filtro + Buscar */}
      <div className="px-8 py-5 border-b border-gray-200">
        <NotaFiltro onChange={setParams} />
        <div className="mt-4">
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
      <div className="flex px-8">
        <NavLink
          to="/dfs/demonstracoes"
          className={({ isActive }) =>
            `flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
              isActive
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`
          }
        >
          <TrendingUp size={15} />
          Demonstrações
        </NavLink>
        <NavLink
          to="/dfs/notas-explicativas"
          className={({ isActive }) =>
            `flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
              isActive
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`
          }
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
        <div className="flex-1 px-8 py-6 overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </DFsProvider>
  )
}
