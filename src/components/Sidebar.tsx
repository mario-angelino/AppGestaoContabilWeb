import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen, Calendar, Building2, Layers, BarChart2, FileText, Briefcase, LogOut, FolderTree,
  Scale, LayoutDashboard, TrendingUp, Network, Users, Gauge, Tags, Columns3, Banknote,
  Warehouse, Boxes, BookText, ChevronDown, PanelLeftClose, PanelLeftOpen, Search, FolderOpen,
  PieChart, Wrench, ListTree, ShieldCheck, Calculator,
} from 'lucide-react'
import { usePerfil } from '../lib/usePerfil'
import { useAuth } from '../contexts/AuthContext'
import { useActivePlan } from '../contexts/ActivePlanContext'
import { useGrupo } from '../contexts/GrupoContext'
import { APP_NAME } from '../lib/appConfig'
import SeloAmbiente from './SeloAmbiente'
import SeletorTema from './SeletorTema'

// ── Estrutura do menu ────────────────────────────────────────────────────────
// Item novo: acrescente na seção certa. `interno` = só a equipe interna vê (o cliente só consulta).

interface Item {
  to: string
  label: string
  icon: React.ReactNode
  end?: boolean
}
interface Secao {
  id: string
  label: string
  icon: React.ReactNode
  interno?: boolean
  itens: Item[]
}

const I = 16
const DASHBOARD: Item = { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={I} />, end: true }
const SECOES: Secao[] = [
  {
    id: 'principal', label: 'Principal', icon: <FolderOpen size={I} />, interno: true,
    itens: [
      { to: '/planos', label: 'Planos de Contas', icon: <BookOpen size={I} /> },
      { to: '/balancetes', label: 'Balancetes', icon: <Scale size={I} />, end: true },
      { to: '/razao-imobilizado', label: 'Razão do Imobilizado', icon: <BookText size={I} />, end: true },
    ],
  },
  {
    id: 'relatorios', label: 'Relatórios', icon: <PieChart size={I} />,
    itens: [
      { to: '/dfs', label: 'Relatórios', icon: <TrendingUp size={I} /> },
      { to: '/indicadores', label: 'Indicadores', icon: <Gauge size={I} />, end: true },
    ],
  },
  {
    id: 'auxiliar', label: 'Auxiliar', icon: <Wrench size={I} />, interno: true,
    itens: [
      { to: '/vigencias', label: 'Vigências', icon: <Calendar size={I} />, end: true },
      { to: '/empresas', label: 'Empresas', icon: <Building2 size={I} />, end: true },
    ],
  },
  {
    id: 'classificacoes', label: 'Classificações', icon: <ListTree size={I} />, interno: true,
    itens: [
      { to: '/crud/grupo', label: 'Grupo', icon: <Layers size={I} />, end: true },
      { to: '/crud/subgrupo', label: 'Subgrupo', icon: <FolderTree size={I} />, end: true },
      { to: '/crud/bpdre', label: 'BP/DRE', icon: <BarChart2 size={I} />, end: true },
      { to: '/crud/nota-explicativa', label: 'Nota Explicativa', icon: <FileText size={I} />, end: true },
      { to: '/crud/papel-trabalho', label: 'Papel de Trabalho', icon: <Briefcase size={I} />, end: true },
      { to: '/crud/dmpl', label: 'Colunas da DMPL', icon: <Columns3 size={I} />, end: true },
      { to: '/crud/contas-indicadores', label: 'Contas nos Indicadores', icon: <Tags size={I} />, end: true },
      { to: '/crud/contas-dfc', label: 'Contas na DFC', icon: <Banknote size={I} />, end: true },
      { to: '/crud/imobilizado', label: 'Classes do Imobilizado', icon: <Boxes size={I} />, end: true },
      { to: '/crud/contas-imobilizado', label: 'Contas do Imobilizado', icon: <Warehouse size={I} />, end: true },
    ],
  },
  {
    id: 'administracao', label: 'Administração', icon: <ShieldCheck size={I} />, interno: true,
    itens: [
      { to: '/admin/grupos', label: 'Grupos Empresariais', icon: <Network size={I} />, end: true },
      { to: '/admin/usuarios', label: 'Usuários', icon: <Users size={I} />, end: true },
    ],
  },
]

// ── Preferências guardadas no navegador ──────────────────────────────────────

const CHAVE_RECOLHIDO = 'menu.recolhido'
const CHAVE_ABERTAS = 'menu.secoesAbertas'

function lerAbertas(): Set<string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CHAVE_ABERTAS) ?? '[]')
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const rotaAtiva = (pathname: string, it: Item) =>
  it.end ? pathname === it.to : pathname === it.to || pathname.startsWith(it.to + '/')

const ROTULO = 'text-[10px] font-medium tracking-[0.14em] uppercase text-gray-400'
const CAMPO =
  'w-full h-9 bg-gray-50 border border-gray-200 rounded-lg text-[13px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-orange-500/50'

// ── Peças ────────────────────────────────────────────────────────────────────

function LinkMenu({ item, recolhido, sub }: { item: Item; recolhido: boolean; sub?: boolean }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      title={recolhido ? item.label : undefined}
      className={({ isActive }) =>
        `relative flex items-center gap-2.5 rounded-lg text-[13px] transition-colors duration-150 ${
          recolhido ? 'justify-center h-9 w-9 mx-auto' : `h-8 ${sub ? 'pl-9 pr-3' : 'px-3'}`
        } ${
          isActive
            ? 'bg-gray-100 text-gray-900 font-medium shadow-[inset_0_0_0_1px_var(--color-gray-200)]'
            : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span
              aria-hidden
              className={`absolute top-1/2 -translate-y-1/2 h-4 w-[3px] rounded-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.7)] ${
                recolhido ? '-left-[10px]' : '-left-3'
              }`}
            />
          )}
          {(recolhido || !sub) && <span className="shrink-0">{item.icon}</span>}
          {!recolhido && <span className="truncate">{item.label}</span>}
        </>
      )}
    </NavLink>
  )
}

// ── Menu ─────────────────────────────────────────────────────────────────────

export default function Sidebar(): JSX.Element {
  const { user, signOut } = useAuth()
  const { activePlan } = useActivePlan()
  const { grupos, grupoAtivo, setGrupoAtivo } = useGrupo()
  const { isInterno } = usePerfil()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const [recolhido, setRecolhido] = useState(() => localStorage.getItem(CHAVE_RECOLHIDO) === '1')
  const [abertas, setAbertas] = useState<Set<string>>(lerAbertas)
  const [busca, setBusca] = useState('')
  const buscaRef = useRef<HTMLInputElement>(null)

  const secoes = useMemo(() => SECOES.filter((s) => !s.interno || isInterno), [isInterno])

  // a seção da tela aberta abre sozinha (ex.: quem chega por um link)
  useEffect(() => {
    const atual = secoes.find((s) => s.itens.some((it) => rotaAtiva(pathname, it)))
    if (atual) setAbertas((a) => (a.has(atual.id) ? a : new Set(a).add(atual.id)))
  }, [pathname, secoes])

  useEffect(() => localStorage.setItem(CHAVE_ABERTAS, JSON.stringify([...abertas])), [abertas])
  useEffect(() => localStorage.setItem(CHAVE_RECOLHIDO, recolhido ? '1' : '0'), [recolhido])

  const focarBusca = () => {
    setRecolhido(false)
    requestAnimationFrame(() => buscaRef.current?.focus())
  }

  // Ctrl+K (ou ⌘K) procura no menu
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        focarBusca()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const termo = semAcento(busca.trim())
  const filtradas = useMemo(
    () =>
      termo
        ? secoes
            .map((s) => ({
              ...s,
              itens: semAcento(s.label).includes(termo)
                ? s.itens
                : s.itens.filter((it) => semAcento(it.label).includes(termo)),
            }))
            .filter((s) => s.itens.length > 0)
        : secoes,
    [secoes, termo],
  )
  const dashboardVisivel = !termo || semAcento(DASHBOARD.label).includes(termo)

  const alternar = (id: string) =>
    setAbertas((a) => {
      const n = new Set(a)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const handleTrocarGrupo = (id: number) => {
    if (id === grupoAtivo?.id) return
    setGrupoAtivo(id)
    // a tela atual pode estar mostrando um registro do grupo anterior (ex.: itens de um plano)
    navigate('/dashboard')
  }

  const iniciais = (user?.email ?? '?').slice(0, 2).toUpperCase()

  return (
    <div className="h-screen p-3 pr-0 shrink-0">
      <aside
        aria-label="Menu principal"
        className={`relative h-full flex flex-col rounded-2xl text-gray-600 overflow-hidden
          bg-white border border-gray-200/70 shadow-sm
          transition-[width] duration-200 ease-out motion-reduce:transition-none
          ${recolhido ? 'w-[68px]' : 'w-64'}`}
      >
        {/* Cabeçalho */}
        <div className={`relative flex items-center gap-2.5 pt-4 pb-3 ${recolhido ? 'flex-col px-2' : 'px-4'}`}>
          <div className="h-8 w-8 shrink-0 rounded-lg bg-gray-900 text-gray-50 grid place-items-center shadow-[0_2px_6px_rgb(0_0_0/0.25)]">
            <Calculator size={16} strokeWidth={2.25} />
          </div>
          {!recolhido && (
            <h1 className="flex-1 min-w-0 text-[13px] font-semibold text-gray-900 leading-tight">{APP_NAME}</h1>
          )}
          <SeloAmbiente />
          <button
            type="button"
            onClick={() => setRecolhido((r) => !r)}
            className="h-7 w-7 shrink-0 grid place-items-center rounded-md border border-gray-200 text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
            title={recolhido ? 'Abrir menu' : 'Recolher menu'}
            aria-label={recolhido ? 'Abrir menu' : 'Recolher menu'}
            aria-expanded={!recolhido}
          >
            {recolhido ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
          </button>
        </div>

        {/* Grupo empresarial + busca */}
        {recolhido ? (
          <div className="px-2 pb-2">
            <button
              type="button"
              onClick={focarBusca}
              className="h-9 w-9 mx-auto grid place-items-center rounded-lg bg-gray-50 border border-gray-200 text-gray-400 hover:text-gray-900 transition-colors"
              title={`Buscar no menu (Ctrl K)${grupoAtivo ? ` · ${grupoAtivo.nome}` : ''}`}
              aria-label="Buscar no menu"
            >
              <Search size={15} />
            </button>
          </div>
        ) : (
          <div className="relative px-3 space-y-2 pb-2">
            {grupos.length > 0 && (
              <div>
                <label htmlFor="grupo-ativo" className={`block px-1 pb-1 ${ROTULO}`}>
                  Grupo empresarial
                </label>
                <select
                  id="grupo-ativo"
                  value={grupoAtivo?.id ?? ''}
                  onChange={(e) => handleTrocarGrupo(Number(e.target.value))}
                  className={`${CAMPO} px-2.5`}
                >
                  {grupos.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden />
              <input
                ref={buscaRef}
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setBusca('')}
                placeholder="Buscar no menu"
                aria-label="Buscar no menu"
                maxLength={60}
                className={`${CAMPO} pl-8 pr-14 placeholder:text-gray-400`}
              />
              <kbd className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[10px] font-sans text-gray-400">
                Ctrl K
              </kbd>
            </div>
          </div>
        )}

        {/* Navegação */}
        <nav
          className={`relative flex-1 overflow-y-auto overflow-x-hidden pb-3 [scrollbar-width:thin] [scrollbar-color:var(--color-gray-200)_transparent] ${
            recolhido ? 'px-2' : 'px-3'
          }`}
        >
          {!recolhido && <p className={`px-1 pt-3 pb-1.5 ${ROTULO}`}>Menu</p>}
          {dashboardVisivel && <LinkMenu item={DASHBOARD} recolhido={recolhido} />}

          {filtradas.map((s) => {
            if (recolhido) {
              return (
                <div key={s.id} className="mt-2 pt-2 border-t border-gray-100 space-y-0.5">
                  {s.itens.map((it) => (
                    <LinkMenu key={it.to} item={it} recolhido />
                  ))}
                </div>
              )
            }
            const aberta = termo !== '' || abertas.has(s.id)
            const temAtivo = s.itens.some((it) => rotaAtiva(pathname, it))
            const painel = `menu-secao-${s.id}`
            return (
              <div key={s.id} className="mt-0.5">
                <button
                  type="button"
                  onClick={() => alternar(s.id)}
                  aria-expanded={aberta}
                  aria-controls={painel}
                  className={`w-full h-8 flex items-center gap-2.5 px-3 rounded-lg text-[13px] transition-colors duration-150 hover:bg-gray-100 ${
                    aberta ? 'text-gray-900' : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  <span className="shrink-0">{s.icon}</span>
                  <span className="flex-1 text-left truncate">{s.label}</span>
                  {!aberta && temAtivo && (
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-500" title="A tela aberta está aqui" />
                  )}
                  <span className="text-[11px] tabular-nums text-gray-400">{s.itens.length}</span>
                  <ChevronDown
                    size={14}
                    aria-hidden
                    className={`shrink-0 text-gray-400 transition-transform duration-200 motion-reduce:transition-none ${
                      aberta ? '' : '-rotate-90'
                    }`}
                  />
                </button>
                <div
                  id={painel}
                  className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
                    aberta ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  }`}
                >
                  {/* fechada: some do Tab e do leitor de tela (inert) */}
                  <div className="overflow-hidden" ref={(el) => el?.toggleAttribute('inert', !aberta)}>
                    <div className="relative py-0.5 space-y-0.5 before:absolute before:left-[19px] before:top-1 before:bottom-1 before:w-px before:bg-gray-200">
                      {s.itens.map((it) => (
                        <LinkMenu key={it.to} item={it} recolhido={false} sub />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}

          {termo && !dashboardVisivel && filtradas.length === 0 && (
            <p className="px-3 py-4 text-[12px] text-gray-500">Nada encontrado para “{busca}”.</p>
          )}
        </nav>

        {/* Plano ativo */}
        {isInterno && activePlan && !recolhido && (
          <div className="mx-3 mb-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200">
            <p className={ROTULO}>Plano ativo</p>
            <p className="mt-0.5 text-[12px] text-gray-800 truncate" title={activePlan.nome}>
              {activePlan.nome}
            </p>
          </div>
        )}

        {/* Usuário */}
        <div className="border-t border-gray-100 p-2 space-y-2">
          <div className={`flex items-center ${recolhido ? 'justify-center' : 'justify-between px-2 pt-1'}`}>
            {!recolhido && <span className={ROTULO}>Tema</span>}
            <SeletorTema compacto={recolhido} />
          </div>
          <div
            className={`flex items-center gap-2.5 rounded-xl ${
              recolhido ? 'flex-col' : 'px-2 py-1.5 bg-gray-50 border border-gray-100'
            }`}
          >
            <div className="relative shrink-0" title={user?.email ?? ''}>
              <div className="h-8 w-8 rounded-full bg-gray-800 grid place-items-center text-[11px] font-semibold text-gray-50">
                {iniciais}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" aria-hidden />
            </div>
            {!recolhido && (
              <div className="flex-1 min-w-0">
                <p className="text-[12px] text-gray-800 truncate" title={user?.email ?? ''}>
                  {user?.email}
                </p>
                <p className="text-[11px] text-gray-400">{isInterno ? 'Equipe interna' : 'Cliente'}</p>
              </div>
            )}
            <button
              type="button"
              onClick={signOut}
              className="h-8 w-8 shrink-0 grid place-items-center rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
              title="Sair"
              aria-label="Sair"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}
