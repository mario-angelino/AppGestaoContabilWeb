import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import { useGrupo } from '../contexts/GrupoContext'

function GrupoGate(): JSX.Element {
  const { grupoAtivo, carregando, erro } = useGrupo()

  if (carregando) {
    return <p className="p-8 text-sm text-gray-500">Carregando grupos empresariais...</p>
  }
  if (erro) {
    return (
      <p className="m-8 text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">
        Erro ao carregar os grupos empresariais: {erro}
      </p>
    )
  }
  if (!grupoAtivo) {
    return (
      <div className="m-8 max-w-lg text-sm text-gray-700 bg-amber-50 border border-amber-200 px-4 py-3 rounded-lg">
        Seu usuário não tem acesso a nenhum grupo empresarial. Peça ao administrador para
        liberar o acesso.
      </div>
    )
  }
  // key: trocar de grupo remonta as páginas, descartando estado local do grupo anterior
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      }
    >
      <Outlet key={grupoAtivo.id} />
    </Suspense>
  )
}

export default function Layout(): JSX.Element {
  const { pathname } = useLocation()
  // Grid page needs to control its own scroll internally
  const isGridPage = pathname.includes('/itens')

  return (
    <div className="flex h-screen bg-gray-100 overflow-hidden">
      <Sidebar />
      <main
        className={`flex-1 flex flex-col ${
          isGridPage ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
      >
        <GrupoGate />
      </main>
    </div>
  )
}
