import { lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './contexts/AuthContext'
import { ActivePlanProvider } from './contexts/ActivePlanContext'
import { GrupoProvider } from './contexts/GrupoContext'
import ProtectedRoute from './components/ProtectedRoute'
import SomenteInterno from './components/SomenteInterno'
import Layout from './components/Layout'
import Login from './pages/Login'

// Páginas carregadas sob demanda: cada tela baixa só o seu código (xlsx, docx, PDF e o
// editor de texto ficam fora do carregamento inicial). O Suspense fica no Layout.
const Grupos = lazy(() => import('./pages/admin/Grupos'))
const Usuarios = lazy(() => import('./pages/admin/Usuarios'))
const PlanoContas = lazy(() => import('./pages/PlanoContas'))
const ItensPlano = lazy(() => import('./pages/ItensPlano'))
const Vigencias = lazy(() => import('./pages/Vigencias'))
const Empresas = lazy(() => import('./pages/Empresas'))
const ClassGrupo = lazy(() => import('./pages/crud/ClassGrupo'))
const ClassSubgrupo = lazy(() => import('./pages/crud/ClassSubgrupo'))
const ClassBpDre = lazy(() => import('./pages/crud/ClassBpDre'))
const ClassNotaExplicativa = lazy(() => import('./pages/crud/ClassNotaExplicativa'))
const ClassPapelTrabalho = lazy(() => import('./pages/crud/ClassPapelTrabalho'))
const ClassDmpl = lazy(() => import('./pages/crud/ClassDmpl'))
const ContasIndicadores = lazy(() => import('./pages/ContasIndicadores'))
const ContasDFC = lazy(() => import('./pages/ContasDFC'))
const ClassImobilizado = lazy(() => import('./pages/crud/ClassImobilizado'))
const ContasImobilizado = lazy(() => import('./pages/ContasImobilizado'))
const RazaoImobilizado = lazy(() => import('./pages/RazaoImobilizado'))
const Balancetes = lazy(() => import('./pages/Balancetes'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Indicadores = lazy(() => import('./pages/Indicadores'))
const DFsLayout = lazy(() => import('./pages/DFs/DFsLayout'))
const Demonstracoes = lazy(() => import('./pages/DFs/Demonstracoes'))
const NotasExplicativas = lazy(() => import('./pages/DFs/NotasExplicativas'))

const queryClient = new QueryClient()

function App(): JSX.Element {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ActivePlanProvider>
          <GrupoProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                  <Route index element={<Navigate to="/dashboard" replace />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/indicadores" element={<Indicadores />} />
                  <Route path="/dfs" element={<DFsLayout />}>
                    <Route index element={<Navigate to="demonstracoes" replace />} />
                    <Route path="demonstracoes" element={<Demonstracoes />} />
                    <Route path="notas-explicativas" element={<NotasExplicativas />} />
                  </Route>
                  {/* Telas de cadastro, importação e administração: só equipe interna */}
                  <Route element={<SomenteInterno />}>
                    <Route path="/planos" element={<PlanoContas />} />
                    <Route path="/planos/:id/itens" element={<ItensPlano />} />
                    <Route path="/balancetes" element={<Balancetes />} />
                    <Route path="/razao-imobilizado" element={<RazaoImobilizado />} />
                    <Route path="/vigencias" element={<Vigencias />} />
                    <Route path="/empresas" element={<Empresas />} />
                    <Route path="/crud/grupo" element={<ClassGrupo />} />
                    <Route path="/crud/subgrupo" element={<ClassSubgrupo />} />
                    <Route path="/crud/bpdre" element={<ClassBpDre />} />
                    <Route path="/crud/nota-explicativa" element={<ClassNotaExplicativa />} />
                    <Route path="/crud/papel-trabalho" element={<ClassPapelTrabalho />} />
                    <Route path="/crud/dmpl" element={<ClassDmpl />} />
                    <Route path="/crud/contas-indicadores" element={<ContasIndicadores />} />
                    <Route path="/crud/contas-dfc" element={<ContasDFC />} />
                    <Route path="/crud/imobilizado" element={<ClassImobilizado />} />
                    <Route path="/crud/contas-imobilizado" element={<ContasImobilizado />} />
                    <Route path="/admin/grupos" element={<Grupos />} />
                    <Route path="/admin/usuarios" element={<Usuarios />} />
                  </Route>
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
          </GrupoProvider>
        </ActivePlanProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export default App
