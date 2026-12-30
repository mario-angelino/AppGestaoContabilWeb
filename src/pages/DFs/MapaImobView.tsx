import { useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { fmtMoeda, periodoLabel } from '../../lib/dfUtils'
import { tiposDaColuna, type ColunaMapa, type LinhaMapa, type MovMapa, type TrechoMapa } from '../../lib/imobilizado'
import type { NaturezaImob, TipoImob } from '../../lib/imobRegras'
import LancamentosImobModal from '../RazaoImobilizado/LancamentosImobModal'

interface Props {
  trecho: TrechoMapa | null
  empresaId: number | null
  descricoes: Map<string, string>
  carregando: boolean
  erro: unknown
  semContas: boolean
  semInicio: boolean
}

interface Detalhe {
  titulo: string
  trecho: TrechoMapa
  contas: Set<string>
  tipo?: TipoImob | 'REVISAR'
}

const COLS: { col: ColunaMapa; custo: string; dep: string }[] = [
  { col: 'adicao', custo: 'Adições', dep: 'Depreciação' },
  { col: 'baixa', custo: 'Baixas', dep: 'Baixas' },
  { col: 'transf', custo: 'Transf.', dep: 'Transf.' },
  { col: 'outros', custo: 'Outros', dep: 'Outros' },
]

/** Primeiro mês do trecho (o seguinte ao ponto inicial). */
const mesSeguinte = (p: { ano: number; mes: number }) => (p.mes === 12 ? { ano: p.ano + 1, mes: 1 } : { ano: p.ano, mes: p.mes + 1 })

export default function MapaImobView({ trecho, empresaId, descricoes, carregando, erro, semContas, semInicio }: Props) {
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null)

  if (erro) {
    return <p className="text-sm text-red-600 py-10 text-center">Erro ao montar o mapa do imobilizado: {erro instanceof Error ? erro.message : String(erro)}</p>
  }
  if (semContas) {
    return (
      <p className="text-sm text-gray-500 py-10 text-center">
        Nenhuma conta do imobilizado classificada no plano desta empresa. Use a tela "Contas do Imobilizado".
      </p>
    )
  }
  if (semInicio) {
    return <p className="text-sm text-gray-500 py-10 text-center">O mapa precisa de um ponto de partida: escolha o período inicial no filtro (ou importe o balancete de dezembro do ano anterior).</p>
  }
  if (carregando || !trecho) {
    return (
      <div className="flex items-center justify-center py-16 gap-2 text-sm text-gray-400">
        <div className="w-4 h-4 border-2 border-gray-300 border-t-blue-500 rounded-full animate-spin" />
        Montando o mapa do imobilizado…
      </div>
    )
  }

  const th = 'px-2 py-2 text-xs font-semibold text-gray-500 text-right align-bottom whitespace-nowrap'
  const td = 'px-2 py-1 text-right font-mono tabular-nums'

  function abrir(t: TrechoMapa, l: LinhaMapa | null, nat: NaturezaImob, col: ColunaMapa) {
    const contas = new Set(l ? (nat === 'CUSTO' ? l.contasCusto : l.contasDep) : t.linhas.flatMap(x => (nat === 'CUSTO' ? x.contasCusto : x.contasDep)))
    const tipos = tiposDaColuna(nat, col)
    setDetalhe({
      titulo: `${l?.desc ?? 'Todas as classes'} · ${nat === 'CUSTO' ? 'custo' : 'depreciação'} · ${COLS.find(c => c.col === col)![nat === 'CUSTO' ? 'custo' : 'dep']} · ${periodoLabel(t.inicio)} → ${periodoLabel(t.fim)}`,
      trecho: t,
      contas,
      tipo: tipos.length === 1 ? (tipos[0] ?? 'REVISAR') : undefined,
    })
  }

  function tabela(t: TrechoMapa, nat: NaturezaImob) {
    const tot = nat === 'CUSTO' ? t.totalCusto : t.totalDep
    const linhas = t.linhas.filter(l => {
      const m = nat === 'CUSTO' ? l.custo : l.dep
      return m.ini || m.fim || m.adicao || m.baixa || m.transf || m.outros
    })
    const temOutros = linhas.some(l => (nat === 'CUSTO' ? l.custo : l.dep).outros !== 0)
    const temDif = tot.diferenca !== 0 || linhas.some(l => (nat === 'CUSTO' ? l.custo : l.dep).diferenca !== 0)
    const cols = COLS.filter(c => c.col !== 'outros' || temOutros)
    const celula = (m: MovMapa, l: LinhaMapa | null, col: ColunaMapa, forte: boolean) => (
      <td key={col} className={`${td} ${forte ? 'font-semibold' : ''}`}>
        {m[col] !== 0 && empresaId != null ? (
          <button onClick={() => abrir(t, l, nat, col)} className="hover:underline hover:text-blue-700" title="Ver os lançamentos">
            {fmtMoeda(m[col])}
          </button>
        ) : fmtMoeda(m[col])}
      </td>
    )
    return (
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-2 py-2 text-xs font-semibold text-gray-500 text-left align-bottom">{nat === 'CUSTO' ? 'Custo' : 'Depreciação acumulada'}</th>
            <th className={th}>Saldo {periodoLabel(t.inicio)}</th>
            {cols.map(c => <th key={c.col} className={th}>{nat === 'CUSTO' ? c.custo : c.dep}</th>)}
            <th className={th}>Saldo {periodoLabel(t.fim)}</th>
            {temDif && <th className={`${th} text-red-600`}>Diferença</th>}
          </tr>
        </thead>
        <tbody>
          {linhas.map(l => {
            const m = nat === 'CUSTO' ? l.custo : l.dep
            return (
              <tr key={l.idClasse} className="border-b border-gray-50">
                <td className="px-2 py-1 text-gray-700">{l.desc}</td>
                <td className={td}>{fmtMoeda(m.ini)}</td>
                {cols.map(c => celula(m, l, c.col, false))}
                <td className={td}>{fmtMoeda(m.fim)}</td>
                {temDif && <td className={`${td} ${m.diferenca ? 'text-red-700 font-semibold' : 'text-gray-300'}`}>{fmtMoeda(m.diferenca)}</td>}
              </tr>
            )
          })}
          <tr className="bg-blue-50 border-y border-blue-100">
            <td className="px-2 py-1 font-semibold text-gray-900">Total</td>
            <td className={`${td} font-semibold`}>{fmtMoeda(tot.ini)}</td>
            {cols.map(c => celula(tot, null, c.col, true))}
            <td className={`${td} font-semibold`}>{fmtMoeda(tot.fim)}</td>
            {temDif && <td className={`${td} font-semibold ${tot.diferenca ? 'text-red-700' : 'text-gray-300'}`}>{fmtMoeda(tot.diferenca)}</td>}
          </tr>
        </tbody>
      </table>
    )
  }

  return (
    <div className="space-y-8">
      {[trecho].map((t, i) => {
        const avisos: string[] = []
        if (t.mesesFaltando.length) {
          avisos.push(`Sem razão importado em ${t.mesesFaltando.length} ${t.mesesFaltando.length === 1 ? 'mês' : 'meses'}: ${t.mesesFaltando.map(m => m.split('-').reverse().join('/')).join(', ')} (tela "Razão do Imobilizado").`)
        }
        if (t.aRevisar) avisos.push(`${t.aRevisar} ${t.aRevisar === 1 ? 'lançamento' : 'lançamentos'} a revisar (entram em "Outros").`)
        if (t.totalCusto.diferenca || t.totalDep.diferenca) {
          avisos.push('O razão não explica toda a variação dos saldos do balancete (coluna Diferença): falta mês, conta sem classe ou razão diferente do balancete.')
        }
        return (
          <section key={i} className="space-y-3">
            <div className="flex items-center gap-2">
              <h5 className="text-sm font-semibold text-gray-800">{periodoLabel(t.inicio)} → {periodoLabel(t.fim)}</h5>
              {t.completo && <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 size={13} /> fecha com o balancete</span>}
              {t.aRevisar > 0 && empresaId != null && (
                <button
                  onClick={() => setDetalhe({ titulo: `a revisar · ${periodoLabel(t.inicio)} → ${periodoLabel(t.fim)}`, trecho: t, contas: new Set(t.linhas.flatMap(l => [...l.contasCusto, ...l.contasDep])), tipo: 'REVISAR' })}
                  className="text-xs text-amber-700 hover:underline"
                >
                  revisar lançamentos
                </button>
              )}
            </div>
            {avisos.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 space-y-1">
                {avisos.map(a => (
                  <p key={a} className="flex items-start gap-2 text-xs text-amber-800"><AlertTriangle size={14} className="shrink-0 mt-0.5" /> {a}</p>
                ))}
              </div>
            )}
            <div className="overflow-x-auto space-y-4">
              {tabela(t, 'CUSTO')}
              {tabela(t, 'DEPRECIACAO')}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              {[
                ['Imobilizado líquido', fmtMoeda(t.totalCusto.fim + t.totalDep.fim)],
                ['Aquisições (com caixa)', fmtMoeda(t.dfc.aquisicao)],
                ['Depreciação do período', fmtMoeda(t.dfc.depreciacao)],
                ['Valor residual baixado', fmtMoeda(t.dfc.residualBaixado)],
              ].map(([r, v]) => (
                <div key={r} className="bg-white border border-gray-200 rounded-lg px-3 py-2">
                  <p className="text-gray-500">{r}</p>
                  <p className="font-mono font-semibold text-gray-900">{v}</p>
                </div>
              ))}
            </div>
            {t.dfc.aquisicaoSemCaixa !== 0 && (
              <p className="text-xs text-gray-500">Adições sem desembolso (FINAME, permuta): {fmtMoeda(t.dfc.aquisicaoSemCaixa)}.</p>
            )}
          </section>
        )
      })}

      {detalhe && empresaId != null && (
        <LancamentosImobModal
          empresaId={empresaId}
          titulo={detalhe.titulo}
          de={mesSeguinte(detalhe.trecho.inicio)}
          ate={detalhe.trecho.fim}
          contas={detalhe.contas}
          descricoes={descricoes}
          tipo={detalhe.tipo}
          onClose={() => setDetalhe(null)}
        />
      )}
    </div>
  )
}
