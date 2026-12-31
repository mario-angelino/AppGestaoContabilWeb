import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  AreaChart, Area, LineChart, Line, ReferenceLine, CartesianGrid
} from 'recharts'
import {
  COR, EIXO_X, EIXO_Y, GRADE, MARGEM, SEPARADOR, PONTO, PONTO_ATIVO, CURSOR_BARRA, CURSOR_LINHA,
  CartaoGrafico, TooltipCartao, type ItemLegenda,
} from '../../components/graficos'
import { TrendingUp, TrendingDown, Building2, Landmark, PiggyBank, CheckCircle, Circle } from 'lucide-react'
import type { MonthData, ImportStatus, Empresa } from './useDashboard'
import { MES_ABREV } from './useDashboard'

interface OverviewData {
  monthData: MonthData[]
  importStatus: ImportStatus[]
  latestMes: number | null
  totalAtivo: number
  totalPassivo: number
  pl: number
  resultado: number
  hasData: boolean
}

function fmtBRL(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function fmtCompact(v: number): string {
  const abs = Math.abs(v)
  const sign = v < 0 ? '-' : ''
  if (abs >= 1e9) return sign + (abs / 1e9).toFixed(1).replace('.', ',') + ' Bi'
  if (abs >= 1e6) return sign + (abs / 1e6).toFixed(1).replace('.', ',') + ' M'
  if (abs >= 1e3) return sign + (abs / 1e3).toFixed(1).replace('.', ',') + ' K'
  return v.toFixed(0)
}

function KpiCard({ label, value, icon, positive }: { label: string; value: number; icon: React.ReactNode; positive?: boolean }) {
  const isNeg = value < 0
  return (
    <div className="bg-white rounded-2xl shadow-sm p-5 flex items-start gap-4">
      <div className="h-10 w-10 shrink-0 grid place-items-center rounded-xl bg-blue-50 text-blue-600 shadow-[inset_0_0_0_1px_var(--color-blue-100)]">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-gray-400">{label}</p>
        <p className={`mt-1 text-xl font-semibold tabular-nums truncate ${isNeg || positive === false ? 'text-red-600' : 'text-gray-900'}`}>
          {fmtBRL(value)}
        </p>
      </div>
    </div>
  )
}

const SERIES_BP: (ItemLegenda & { chave: string })[] = [
  { chave: 'AC', nome: 'Ativo circulante', cor: COR.laranja },
  { chave: 'ANC', nome: 'Ativo não circulante', cor: COR.agua },
  { chave: 'PC', nome: 'Passivo circulante', cor: COR.azul },
  { chave: 'PNC', nome: 'Passivo não circulante', cor: COR.amarelo },
  { chave: 'PL', nome: 'Patrimônio líquido', cor: COR.violeta },
  { chave: 'RESULTADO', nome: 'Resultado', cor: COR.verde },
]
const NOME_BP = Object.fromEntries(SERIES_BP.map(s => [s.chave, s.nome]))

interface OverviewProps {
  data: OverviewData
  selectedEmpresas: Empresa[]
  perEmpresaImportStatus: Map<number, Set<number>>
}

export default function OverviewMode({ data, selectedEmpresas, perEmpresaImportStatus }: OverviewProps) {
  const { monthData, importStatus, totalAtivo, totalPassivo, pl, resultado } = data

  const liquidezData = monthData.map(d => ({
    mesAbrev: d.mesAbrev,
    liquidez: d.PC > 0 ? parseFloat((d.AC / d.PC).toFixed(2)) : null,
    AC: d.AC,
    PC: d.PC,
  }))

  return (
    <div className="flex flex-col gap-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total do Ativo" value={totalAtivo} icon={<Building2 size={18} />} />
        <KpiCard label="Total do Passivo" value={totalPassivo} icon={<Landmark size={18} />} positive={false} />
        <KpiCard label="Patrimônio Líquido" value={pl + resultado} icon={<PiggyBank size={18} />} />
        <KpiCard
          label="Resultado do Período"
          value={resultado}
          icon={resultado >= 0 ? <TrendingUp size={18} /> : <TrendingDown size={18} />}
        />
      </div>

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Estrutura do Balanço: barra do ativo ao lado da barra do passivo + PL */}
        <CartaoGrafico titulo="Estrutura do Balanço Patrimonial" legenda={SERIES_BP}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={monthData} margin={MARGEM} barGap={4} barCategoryGap="22%">
              <CartesianGrid {...GRADE} />
              <XAxis dataKey="mesAbrev" {...EIXO_X} />
              <YAxis tickFormatter={fmtCompact} {...EIXO_Y} width={56} />
              <Tooltip
                cursor={CURSOR_BARRA}
                content={<TooltipCartao formatar={(v, k) => [NOME_BP[k] ?? k, fmtBRL(v)]} />}
              />
              {SERIES_BP.map(s => (
                <Bar
                  key={s.chave}
                  dataKey={s.chave}
                  name={s.nome}
                  stackId={s.chave === 'AC' || s.chave === 'ANC' ? 'ativo' : 'passivo'}
                  fill={s.cor}
                  maxBarSize={16}
                  radius={s.chave === 'ANC' || s.chave === 'RESULTADO' ? [5, 5, 0, 0] : 0}
                  {...SEPARADOR}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </CartaoGrafico>

        {/* Evolução do Resultado */}
        <CartaoGrafico titulo="Evolução do Resultado (DRE)" subtitulo="Resultado acumulado no ano, mês a mês">
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={monthData} margin={MARGEM}>
              <defs>
                <linearGradient id="gradRes" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COR.verde} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={COR.verde} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid {...GRADE} />
              <XAxis dataKey="mesAbrev" {...EIXO_X} />
              <YAxis tickFormatter={fmtCompact} {...EIXO_Y} width={56} />
              <Tooltip cursor={CURSOR_LINHA} content={<TooltipCartao formatar={v => ['Resultado', fmtBRL(v)]} />} />
              <ReferenceLine y={0} stroke="var(--color-gray-300)" />
              <Area
                type="monotone"
                dataKey="RESULTADO"
                name="Resultado"
                stroke={COR.verde}
                fill="url(#gradRes)"
                strokeWidth={2}
                dot={PONTO(COR.verde)}
                activeDot={PONTO_ATIVO(COR.verde)}
              />
            </AreaChart>
          </ResponsiveContainer>
        </CartaoGrafico>
      </div>

      {/* Charts row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Liquidez Corrente */}
        <CartaoGrafico titulo="Liquidez Corrente (AC / PC)" subtitulo="Acima de 1,00 indica folga no curto prazo">
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={liquidezData} margin={MARGEM}>
              <CartesianGrid {...GRADE} />
              <XAxis dataKey="mesAbrev" {...EIXO_X} />
              <YAxis {...EIXO_Y} width={40} tickFormatter={(v: number) => v.toFixed(1).replace('.', ',')} />
              <Tooltip
                cursor={CURSOR_LINHA}
                content={<TooltipCartao formatar={(v, k) => k === 'liquidez' ? ['Liquidez corrente', v.toFixed(2).replace('.', ',')] : null} />}
              />
              <ReferenceLine
                y={1}
                stroke="var(--color-gray-300)"
                strokeDasharray="4 4"
                label={{ value: '1,00', position: 'insideTopRight', fontSize: 10, fill: 'var(--color-gray-400)' }}
              />
              <Line
                type="monotone"
                dataKey="liquidez"
                name="liquidez"
                stroke={COR.laranja}
                strokeWidth={2}
                dot={PONTO(COR.laranja)}
                activeDot={PONTO_ATIVO(COR.laranja)}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </CartaoGrafico>

        {selectedEmpresas.length === 1 ? (
          /* Status de Importação — empresa única: grade de 12 meses */
          <div className="bg-white rounded-2xl shadow-sm p-5">
            <h3 className="text-sm font-semibold text-gray-800 mb-4">Status de Importação</h3>
            <div className="grid grid-cols-4 gap-2">
              {importStatus.map(s => (
                <div
                  key={s.mes}
                  className={`rounded-xl p-2 text-center border ${
                    s.imported ? 'bg-green-50 border-green-100' : 'bg-gray-50 border-gray-100'
                  }`}
                >
                  <div className="flex items-center justify-center mb-1">
                    {s.imported
                      ? <CheckCircle size={14} className="text-green-500" />
                      : <Circle size={14} className="text-gray-300" />
                    }
                  </div>
                  <p className={`text-xs font-medium ${s.imported ? 'text-green-700' : 'text-gray-400'}`}>
                    {s.mesAbrev}
                  </p>
                  {s.imported && s.dt_importacao && (
                    <p className="text-[10px] text-gray-400 mt-0.5 leading-tight">
                      {new Date(s.dt_importacao).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Cobertura de Importação — múltiplas empresas: matriz mês × empresa */
          <div className="bg-white rounded-2xl shadow-sm p-5 flex flex-col">
            <h3 className="text-sm font-semibold text-gray-800 mb-4">Cobertura de Importação</h3>
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="text-left px-2 py-1.5 text-gray-500 font-medium w-10">Mês</th>
                    {selectedEmpresas.map(e => (
                      <th key={e.id} className="text-center px-2 py-1.5 text-gray-500 font-medium whitespace-nowrap">
                        {e.abreviacao}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {MES_ABREV.map((label, i) => {
                    const mes = i + 1
                    return (
                      <tr key={mes} className="border-t border-gray-100">
                        <td className="px-2 py-1 text-gray-500 font-medium">{label}</td>
                        {selectedEmpresas.map(e => {
                          const ok = perEmpresaImportStatus.get(e.id)?.has(mes) ?? false
                          return (
                            <td key={e.id} className="px-2 py-1 text-center">
                              {ok
                                ? <CheckCircle size={13} className="text-green-500 mx-auto" />
                                : <Circle size={13} className="text-gray-300 mx-auto" />
                              }
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
