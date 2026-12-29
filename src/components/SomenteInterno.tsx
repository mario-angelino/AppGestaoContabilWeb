import { Navigate, Outlet } from 'react-router-dom'
import { usePerfil } from '../lib/usePerfil'

/** Rotas só da equipe interna. Cliente volta para o Dashboard (a RLS barra a gravação de qualquer jeito). */
export default function SomenteInterno(): JSX.Element {
  const { isInterno, carregando } = usePerfil()

  if (carregando) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    )
  }
  return isInterno ? <Outlet /> : <Navigate to="/dashboard" replace />
}
