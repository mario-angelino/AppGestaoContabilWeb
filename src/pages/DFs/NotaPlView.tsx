import { useQuery } from '@tanstack/react-query'
import { fmtMoeda } from '../../lib/dfUtils'
import type { DFParams, BalanceteItem } from '../../lib/dfData'
import {
  computeDadosNotaPl, fetchSubnotasPl,
  type DadosNotaPl, type NotaPlSubnota,
} from '../../lib/notasPlData'
import RichTextEditor from '../../components/RichTextEditor'

interface Props {
  idNota: number
  params: DFParams
  bItemsFinal: BalanceteItem[]
}

export function fmtQuotas(v: number): string {
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
}
export function fmtPercent(v: number): string {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const difCls = (v: number) => (Math.abs(v) > 0.005 ? 'text-red-600' : 'text-gray-400')

/** `conferencia` mostra a caixa de conferência abaixo da tabela (só no editor). */
export function TabelaCapital({ dados, conferencia = false }: { dados: DadosNotaPl; conferencia?: boolean }) {
  const { rows, totalQuotas, totalPercentual, totalValor } = dados
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-gray-500 border-b border-gray-200">
              <th className="text-left font-medium px-2 py-1.5">Sócio</th>
              <th className="text-right font-medium px-2 py-1.5">Quotas</th>
              <th className="text-right font-medium px-2 py-1.5">%</th>
              <th className="text-right font-medium px-2 py-1.5">Valor (R$)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.idLinha} className="border-b border-gray-50 text-gray-800">
                <td className="px-2 py-1.5">{r.desc}</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtQuotas(r.quotas)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtPercent(r.percentual)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtMoeda(r.valor)}</td>
              </tr>
            ))}
            {rows.length > 0 && (
              <tr className="border-t border-gray-200 font-semibold text-gray-800">
                <td className="px-2 py-1.5">Total</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtQuotas(totalQuotas)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtPercent(totalPercentual)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtMoeda(totalValor)}</td>
              </tr>
            )}
          </tbody>
        </table>
        {rows.length === 0 && <p className="text-xs text-gray-400 py-2">Nenhuma conta do PL selecionada.</p>}
      </div>

      {conferencia && rows.length > 0 && (
        <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 text-xs space-y-1">
          <p className="font-semibold text-gray-500 uppercase tracking-wide">Conferência</p>
          <div className="flex justify-between text-gray-600">
            <span>Soma das contas selecionadas</span>
            <span className="font-mono">{fmtMoeda(dados.conferencia.soma)}</span>
          </div>
          <div className="flex justify-between text-gray-600">
            <span>Referência{dados.conferencia.refDesc ? ` (${dados.conferencia.refDesc})` : ''}</span>
            <span className="font-mono">{fmtMoeda(dados.conferencia.referencia)}</span>
          </div>
          <div className="flex justify-between font-semibold">
            <span className="text-gray-700">Diferença</span>
            <span className={`font-mono ${difCls(dados.conferencia.diff)}`}>{fmtMoeda(dados.conferencia.diff)}</span>
          </div>
        </div>
      )}
    </div>
  )
}

function tituloSubnota(sn: NotaPlSubnota): string {
  return sn.titulo || (sn.tipo === 'capital_social' ? 'Capital social' : 'Sub-nota')
}

function SubnotaSecaoView({ sn, dados }: { sn: NotaPlSubnota; dados: DadosNotaPl }) {
  return (
    <section className="space-y-3">
      <h3 className="text-base font-semibold text-gray-900">{tituloSubnota(sn)}</h3>
      {sn.texto_antes && <RichTextEditor value={sn.texto_antes} editable={false} />}
      {sn.tipo === 'capital_social' && <TabelaCapital dados={dados} />}
      {sn.texto_depois && <RichTextEditor value={sn.texto_depois} editable={false} />}
    </section>
  )
}

export default function NotaPlView({ idNota, params, bItemsFinal }: Props) {
  const { data: subnotas = [] } = useQuery({ queryKey: ['nota_pl_subnotas', idNota], queryFn: () => fetchSubnotasPl(idNota) })

  const { data: dados, isLoading, isError } = useQuery({
    queryKey: ['nota_pl_dados', idNota],
    queryFn: () => computeDadosNotaPl(idNota, params.periodo2.planoContasId, bItemsFinal),
  })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
      </div>
    )
  }
  if (isError || !dados) {
    return <p className="text-sm text-red-600">Erro ao calcular os dados da nota de patrimônio líquido.</p>
  }

  const subCap = subnotas.find(s => s.tipo === 'capital_social')
  const textos = subnotas.filter(s => s.tipo === 'texto')
  const ordenadas = [subCap, ...textos].filter((s): s is NotaPlSubnota => !!s)

  return (
    <div className="space-y-8">
      {ordenadas.map(sn => <SubnotaSecaoView key={sn.id} sn={sn} dados={dados} />)}
    </div>
  )
}
