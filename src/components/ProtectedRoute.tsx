import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import TrocarSenha from '../pages/TrocarSenha'

export default function ProtectedRoute(): JSX.Element {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />
  // senha provisória (criada ou redefinida por um interno): troca antes de usar o app
  if (user.user_metadata?.trocar_senha === true) return <TrocarSenha />
  return <Outlet />
}
