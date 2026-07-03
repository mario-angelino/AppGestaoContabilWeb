import { useQuery } from '@tanstack/react-query'
import { fmtMoeda } from '../../lib/dfUtils'
import type { DFParams, BalanceteItem } from '../../lib/dfData'
import {
  computeDadosNotaInvest, fetchSubnotas, fetchWrappers,
  aplicarWrappersInfo, aplicarWrappersMov,
  type DadosNotaInvest, type NotaInvestSubnota,
  type InfoDisplayRow, type MovDisplayRow,
} from '../../lib/notasInvestData'
import RichTextEditor from '../../components/RichTextEditor'

interface Props {
  idNota: number
  params: DFParams
  bItemsInicial: BalanceteItem[]
  bItemsFinal: BalanceteItem[]
}

function num(v: number) {
  return <span className="font-mono">{fmtMoeda(v)}</span>
}

export function TabelaInfo({ rows }: { rows: InfoDisplayRow[] }) {
  const tot = rows.reduce(
    (a, r) => ({ ativo: a.ativo + r.ativo, passivo: a.passivo + r.passivo, pl: a.pl + r.pl, receita: a.receita + r.receitaLiquida, resultado: a.resultado + r.resultado }),
    { ativo: 0, passivo: 0, pl: 0, receita: 0, resultado: 0 },
  )
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="text-gray-500 border-b border-gray-200">
            <th className="text-left font-medium px-2 py-1.5">Investida</th>
            <th className="text-right font-medium px-2 py-1.5">Ativo</th>
            <th className="text-right font-medium px-2 py-1.5">Passivo</th>
            <th className="text-right font-medium px-2 py-1.5">PL</th>
            <th className="text-right font-medium px-2 py-1.5">Receita Líquida</th>
            <th className="text-right font-medium px-2 py-1.5">Resultado</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.key} className={`border-b border-gray-50 ${r.isWrapper ? 'text-indigo-700 font-medium' : 'text-gray-800'}`}>
              <td className="px-2 py-1.5">{r.nome}</td>
              <td className="px-2 py-1.5 text-right">{num(r.ativo)}</td>
              <td className="px-2 py-1.5 text-right">{num(r.passivo)}</td>
              <td className="px-2 py-1.5 text-right">{num(r.pl)}</td>
              <td className="px-2 py-1.5 text-right">{num(r.receitaLiquida)}</td>
              <td className="px-2 py-1.5 text-right">{num(r.resultado)}</td>
            </tr>
          ))}
          {rows.length > 0 && (
            <tr className="border-t border-gray-200 font-semibold text-gray-800">
              <td className="px-2 py-1.5">Total</td>
              <td className="px-2 py-1.5 text-right">{num(tot.ativo)}</td>
              <td className="px-2 py-1.5 text-right">{num(tot.passivo)}</td>
              <td className="px-2 py-1.5 text-right">{num(tot.pl)}</td>
              <td className="px-2 py-1.5 text-right">{num(tot.receita)}</td>
              <td className="px-2 py-1.5 text-right">{num(tot.resultado)}</td>
            </tr>
          )}
        </tbody>
      </table>
      {rows.length === 0 && <p className="text-xs text-gray-400 py-2">Nenhuma investida adicionada.</p>}
    </div>
  )
}

const saldoCalculado = (r: MovDisplayRow) => r.saldoInicial + r.dividendos + r.ajuste + r.equivalencia

/** `conferencia` adiciona as colunas "Saldo calculado" e "Dif." (só no quadro de montagem). */
export function TabelaMov({ rows, conferencia = false }: { rows: MovDisplayRow[]; conferencia?: boolean }) {
  const tot = rows.reduce(
    (a, r) => ({ ini: a.ini + r.saldoInicial, div: a.div + r.dividendos, aj: a.aj + r.ajuste, eq: a.eq + r.equivalencia, fim: a.fim + r.saldoFinal }),
    { ini: 0, div: 0, aj: 0, eq: 0, fim: 0 },
  )
  const totCalc = tot.ini + tot.div + tot.aj + tot.eq
  const totDif = totCalc - tot.fim
  const difCls = (v: number) => (Math.abs(v) > 0.005 ? 'text-red-600' : 'text-gray-400')

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="text-gray-500 border-b border-gray-200">
            <th className="text-left font-medium px-2 py-1.5">Investida</th>
            <th className="text-right font-medium px-2 py-1.5">Saldo inicial</th>
            <th className="text-right font-medium px-2 py-1.5">Dividendos deliberados</th>
            <th className="text-right font-medium px-2 py-1.5">Ajuste de Saldo</th>
            <th className="text-right font-medium px-2 py-1.5">Equivalência Patrimonial</th>
            {conferencia && <th className="text-right font-medium px-2 py-1.5">Saldo calculado</th>}
            <th className="text-right font-medium px-2 py-1.5">Saldo final</th>
            {conferencia && <th className="text-right font-medium px-2 py-1.5">Dif.</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const calc = saldoCalculado(r)
            const dif = calc - r.saldoFinal
            return (
              <tr key={r.key} className={`border-b border-gray-50 ${r.isWrapper ? 'text-indigo-700 font-medium' : 'text-gray-800'}`}>
                <td className="px-2 py-1.5">{r.nome}</td>
                <td className="px-2 py-1.5 text-right">{num(r.saldoInicial)}</td>
                <td className="px-2 py-1.5 text-right">{num(r.dividendos)}</td>
                <td className="px-2 py-1.5 text-right">{num(r.ajuste)}</td>
                <td className="px-2 py-1.5 text-right">{num(r.equivalencia)}</td>
                {conferencia && <td className="px-2 py-1.5 text-right">{num(calc)}</td>}
                <td className="px-2 py-1.5 text-right">{num(r.saldoFinal)}</td>
                {conferencia && <td className={`px-2 py-1.5 text-right ${difCls(dif)}`}>{num(dif)}</td>}
              </tr>
            )
          })}
          {rows.length > 0 && (
            <tr className="border-t border-gray-200 font-semibold text-gray-800">
              <td className="px-2 py-1.5">Total</td>
              <td className="px-2 py-1.5 text-right">{num(tot.ini)}</td>
              <td className="px-2 py-1.5 text-right">{num(tot.div)}</td>
              <td className="px-2 py-1.5 text-right">{num(tot.aj)}</td>
              <td className="px-2 py-1.5 text-right">{num(tot.eq)}</td>
              {conferencia && <td className="px-2 py-1.5 text-right">{num(totCalc)}</td>}
              <td className="px-2 py-1.5 text-right">{num(tot.fim)}</td>
              {conferencia && <td className={`px-2 py-1.5 text-right ${difCls(totDif)}`}>{num(totDif)}</td>}
            </tr>
          )}
        </tbody>
      </table>
      {rows.length === 0 && <p className="text-xs text-gray-400 py-2">Nenhuma investida adicionada.</p>}
    </div>
  )
}

function tituloSubnota(sn: NotaInvestSubnota): string {
  return sn.titulo || (sn.tipo === 'informacao_investidas' ? 'Informação das investidas' : sn.tipo === 'movimentacao' ? 'Movimentação dos investimentos' : 'Sub-nota')
}

function SubnotaSecaoView({ sn, dados }: { sn: NotaInvestSubnota; dados: DadosNotaInvest }) {
  const { data: wrappers = [] } = useQuery({
    queryKey: ['nota_invest_wrappers', sn.id],
    queryFn: () => fetchWrappers(sn.id),
    enabled: sn.tipo !== 'texto',
  })
  return (
    <section className="space-y-3">
      <h3 className="text-base font-semibold text-gray-900">{tituloSubnota(sn)}</h3>
      {sn.texto_antes && <RichTextEditor value={sn.texto_antes} editable={false} />}
      {sn.tipo === 'informacao_investidas' && <TabelaInfo rows={aplicarWrappersInfo(dados.infoRows, wrappers)} />}
      {sn.tipo === 'movimentacao' && <TabelaMov rows={aplicarWrappersMov(dados.movRows, wrappers)} />}
      {sn.texto_depois && <RichTextEditor value={sn.texto_depois} editable={false} />}
    </section>
  )
}

export default function NotaInvestView({ idNota, params, bItemsInicial, bItemsFinal }: Props) {
  const { data: subnotas = [] } = useQuery({ queryKey: ['nota_invest_subnotas', idNota], queryFn: () => fetchSubnotas(idNota) })

  const { data: dados, isLoading, isError } = useQuery({
    queryKey: ['nota_invest_dados', idNota],
    queryFn: () => computeDadosNotaInvest(
      idNota,
      { ano: params.periodo1!.ano, mes: params.periodo1!.mes },
      { ano: params.periodo2.ano, mes: params.periodo2.mes },
      bItemsInicial,
      bItemsFinal,
    ),
    enabled: !!params.periodo1,
  })

  if (!params.periodo1) {
    return <p className="text-sm text-amber-600">Selecione um período inicial para gerar a movimentação dos investimentos.</p>
  }
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
      </div>
    )
  }
  if (isError || !dados) {
    return <p className="text-sm text-red-600">Erro ao calcular os dados da nota de investimentos.</p>
  }

  // dedup defensivo: 1 seção por tipo calculado (Informação → Movimentação), depois textos
  const subInfo = subnotas.find(s => s.tipo === 'informacao_investidas')
  const subMov = subnotas.find(s => s.tipo === 'movimentacao')
  const textos = subnotas.filter(s => s.tipo === 'texto')
  const ordenadas = [subInfo, subMov, ...textos].filter((s): s is NotaInvestSubnota => !!s)

  return (
    <div className="space-y-8">
      {ordenadas.map(sn => <SubnotaSecaoView key={sn.id} sn={sn} dados={dados} />)}
    </div>
  )
}
