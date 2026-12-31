/**
 * Peças comuns dos gráficos (Recharts) no visual do app: cartão arredondado, legenda em
 * pílulas no cabeçalho, tooltip em cartão, eixos discretos e grade só horizontal.
 * Cores das séries: COR (variáveis --g-* do index.css, trocam sozinhas no tema escuro).
 */
import type { ReactNode } from 'react'

export const COR = {
  laranja: 'var(--g-laranja)',
  agua: 'var(--g-agua)',
  azul: 'var(--g-azul)',
  amarelo: 'var(--g-amarelo)',
  violeta: 'var(--g-violeta)',
  verde: 'var(--g-verde)',
  vermelho: 'var(--g-vermelho)',
} as const

// ── Props prontos para espalhar nos componentes do Recharts ──────────────────
const TICK = { fontSize: 11, fill: 'var(--color-gray-400)' }
export const EIXO_X = { tickLine: false, axisLine: false, tick: TICK, tickMargin: 8 } as const
export const EIXO_Y = { tickLine: false, axisLine: false, tick: TICK, tickMargin: 6 } as const
export const GRADE = { vertical: false, stroke: 'var(--color-gray-100)' } as const
export const GRADE_VERTICAL = { horizontal: false, stroke: 'var(--color-gray-100)' } as const
export const MARGEM = { top: 8, right: 8, left: 0, bottom: 0 }
/** 2px da cor do cartão entre segmentos e barras vizinhas */
export const SEPARADOR = { stroke: 'var(--color-white)', strokeWidth: 2 } as const
export const PONTO = (cor: string) => ({ r: 3, fill: cor, stroke: 'var(--color-white)', strokeWidth: 2 })
export const PONTO_ATIVO = (cor: string) => ({ r: 5, fill: cor, stroke: 'var(--color-white)', strokeWidth: 2 })
export const CURSOR_BARRA = { fill: 'var(--color-gray-100)', opacity: 0.7, radius: 6 }
export const CURSOR_LINHA = { stroke: 'var(--color-gray-300)', strokeWidth: 1, strokeDasharray: '3 3' }

// ── Cartão ───────────────────────────────────────────────────────────────────
export interface ItemLegenda {
  nome: string
  cor: string
  tipo?: 'barra' | 'linha'
}

export function Legenda({ itens }: { itens: ItemLegenda[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {itens.map((it) => (
        <li key={it.nome} className="flex items-center gap-1.5 text-[11px] text-gray-500">
          <span
            aria-hidden
            className={it.tipo === 'linha' ? 'h-[3px] w-3.5 rounded-full' : 'h-2.5 w-2.5 rounded-[3px]'}
            style={{ backgroundColor: it.cor }}
          />
          {it.nome}
        </li>
      ))}
    </ul>
  )
}

export function CartaoGrafico({
  titulo, subtitulo, legenda, acao, children, className = '',
}: {
  titulo: string
  subtitulo?: string
  legenda?: ItemLegenda[]
  acao?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`bg-white rounded-2xl shadow-sm p-5 flex flex-col ${className}`}>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-gray-800">{titulo}</h3>
          {subtitulo && <p className="text-xs text-gray-400 mt-0.5">{subtitulo}</p>}
        </div>
        {acao}
        {legenda && legenda.length > 1 && <Legenda itens={legenda} />}
      </header>
      {children}
    </section>
  )
}

// ── Tooltip ──────────────────────────────────────────────────────────────────
interface LinhaPayload {
  name?: string | number
  dataKey?: string | number
  value?: unknown
  color?: string
  fill?: string
  stroke?: string
  payload?: Record<string, unknown>
}

/**
 * Conteúdo de tooltip em cartão. `formatar` devolve [rótulo, valor] de cada série (ou null
 * para esconder). Uso: <Tooltip content={<TooltipCartao formatar={...} />} cursor={…} />
 */
export function TooltipCartao({
  active, payload, label, formatar, formatarFaixa, corDaLinha,
}: {
  active?: boolean
  payload?: LinhaPayload[]
  label?: string | number
  formatar: (valor: number, chave: string) => [string, string] | null
  /** séries de faixa (Area com [mín, máx]) */
  formatarFaixa?: (min: number, max: number, chave: string) => [string, string] | null
  corDaLinha?: (p: LinhaPayload) => string | undefined
}) {
  if (!active || !payload?.length) return null
  const ehFaixa = (v: unknown): v is [number, number] =>
    Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number'
  const linhas = payload
    .filter((p) => typeof p.value === 'number' || (formatarFaixa && ehFaixa(p.value)))
    .map((p) => {
      const chave = String(p.dataKey ?? p.name ?? '')
      const f = ehFaixa(p.value)
        ? formatarFaixa!(p.value[0], p.value[1], chave)
        : formatar(p.value as number, chave)
      return f && { rotulo: f[0], valor: f[1], cor: corDaLinha?.(p) ?? p.color ?? p.fill ?? p.stroke }
    })
    .filter((x): x is { rotulo: string; valor: string; cor: string | undefined } => !!x)
  if (!linhas.length) return null
  return (
    <div className="rounded-xl bg-white border border-gray-100 shadow-lg px-3 py-2 text-xs min-w-[160px]">
      {label != null && label !== '' && <p className="font-semibold text-gray-800 mb-1.5">{label}</p>}
      <ul className="space-y-1">
        {linhas.map((l) => (
          <li key={l.rotulo} className="flex items-center gap-2">
            <span aria-hidden className="h-2 w-2 rounded-[3px] shrink-0" style={{ backgroundColor: l.cor }} />
            <span className="text-gray-500 flex-1">{l.rotulo}</span>
            <span className="font-medium tabular-nums text-gray-800">{l.valor}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
