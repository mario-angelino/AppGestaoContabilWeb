/**
 * Padrão das páginas (modelo: topo do Dashboard + listagem de Planos de Contas).
 *
 *   <div className={PAGINA}>                       // ou PAGINA_FIXA + TOPO_FIXO + CORPO_FIXO
 *     <CabecalhoPagina titulo="…" subtitulo="…" acoes={<botões>} />
 *     <CartaoFiltros>                              // só se a página tem seletores
 *       <CampoFiltro rotulo="Empresa"><select className={SELECT_FILTRO}>…</select></CampoFiltro>
 *       <CampoFiltro rotulo="Mostrar"><button className={classePilula(ativa)}>…</button></CampoFiltro>
 *     </CartaoFiltros>
 *     <div className={CARTAO_TABELA}><table className={TABELA}>…<th className={TH}>…</table></div>
 *     // vazio / carregando / "selecione algo": <AvisoVazio> e <Carregando>, também em cartão
 *   </div>
 *
 * Regras: título e subtitulo sobre o fundo, ações à direita do título; TODO seletor fica no
 * cartão de filtros (nunca na linha do título); conteúdo em cartões arredondados.
 */
import type { ReactNode } from 'react'

export const PAGINA = 'p-8 space-y-5'
export const PAGINA_FIXA = 'flex flex-col h-full overflow-hidden'
export const TOPO_FIXO = 'flex-shrink-0 px-8 pt-8 pb-4 space-y-4'
export const CORPO_FIXO = 'flex-1 overflow-auto px-8 pb-8'

export const TITULO = 'text-xl font-bold text-gray-800'
export const SUBTITULO = 'text-sm text-gray-500 mt-0.5'

export const CARTAO = 'bg-white rounded-xl shadow-sm'
export const CARTAO_FILTROS = `${CARTAO} px-5 py-4 space-y-3`
export const CARTAO_TABELA = `${CARTAO} overflow-hidden`

// listagem
export const TABELA = 'w-full text-sm'
export const TR_CABECALHO = 'border-b border-gray-100 bg-gray-50'
export const TH = 'text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide'
export const TR = 'border-b border-gray-50 last:border-b-0 hover:bg-gray-50'
export const TD = 'px-4 py-3'

// controles
export const SELECT_FILTRO =
  'text-sm bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50'
export const BOTAO_PRIMARIO =
  'flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors'
export const BOTAO_SECUNDARIO =
  'flex items-center gap-2 bg-white border border-gray-200 shadow-sm text-gray-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 transition-colors'

export function classePilula(ativa: boolean): string {
  return `px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
    ativa ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
  }`
}

/** Abas em pílula (como o seletor "Monthly/Yearly" das referências). */
export const ABAS = `inline-flex max-w-full overflow-x-auto gap-1 p-1 ${CARTAO}`
export function classeAba(ativa: boolean): string {
  return `inline-flex items-center gap-2 whitespace-nowrap px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
    ativa ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'
  }`
}

// ── Componentes ──────────────────────────────────────────────────────────────

export function CabecalhoPagina({
  titulo, subtitulo, acoes, antes,
}: {
  titulo: ReactNode
  subtitulo?: ReactNode
  acoes?: ReactNode
  /** acima do título (ex.: link de voltar) */
  antes?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {antes}
        <h2 className={`${TITULO} truncate`}>{titulo}</h2>
        {subtitulo && <p className={SUBTITULO}>{subtitulo}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2 shrink-0">{acoes}</div>}
    </div>
  )
}

/** Cartão logo abaixo do título com os seletores da página, numa linha (quebra se faltar espaço). */
export function CartaoFiltros({ children, rodape }: { children: ReactNode; rodape?: ReactNode }) {
  return (
    <div className={CARTAO_FILTROS}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">{children}</div>
      {rodape}
    </div>
  )
}

export function CampoFiltro({
  rotulo, children, className = '',
}: {
  rotulo: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <span className="text-xs text-gray-500 font-medium">{rotulo}</span>
      {children}
    </div>
  )
}

export function AvisoVazio({ icone, children }: { icone?: ReactNode; children: ReactNode }) {
  return (
    <div className={`${CARTAO} flex flex-col items-center justify-center gap-3 py-16 px-6 text-center`}>
      {icone && <span className="text-gray-300">{icone}</span>}
      <div className="text-sm text-gray-400">{children}</div>
    </div>
  )
}

export function Carregando() {
  return (
    <div className={`${CARTAO} flex items-center justify-center py-16`}>
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
    </div>
  )
}
