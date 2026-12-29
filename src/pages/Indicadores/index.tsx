import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Gauge, Info, Loader2, X, AlertTriangle, FileDown } from 'lucide-react'
import {
  ComposedChart, Line, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid,
} from 'recharts'
import { useEmpresasAcessiveis, useAvailableYears, MES_ABREV } from '../Dashboard/useDashboard'
import { useIndicadoresData } from './useIndicadores'
import { montarBase, ROTULO_BASE, CAMPO_MOEDA, type Base } from './base'
import {
  CATEGORIAS, INDICADORES, REFERENCIAS, kanitzFatores,
  type CategoriaId, type Faixa, type IndicadorDef,
} from './catalogo'
import {
  HORIZONTE, fmtIndice, fmtMoeda, fmtNumero, formatar, montarSerie, numero, type Serie,
} from './serie'

const COR_FAIXA: Record<Faixa, { dot: string; texto: string; rotulo: string }> = {
  bom: { dot: 'bg-emerald-500', texto: 'text-emerald-700', rotulo: 'Bom' },
  atencao: { dot: 'bg-amber-400', texto: 'text-amber-700', rotulo: 'Atenção' },
  ruim: { dot: 'bg-red-500', texto: 'text-red-700', rotulo: 'Ruim' },
}

// ── página ───────────────────────────────────────────────────────────────────

export default function Indicadores(): JSX.Element {
  const [params, setParams] = useSearchParams()
  const { data: empresas = [], isLoading: loadingEmpresas } = useEmpresasAcessiveis()
  const allEmpresaIds = useMemo(() => empresas.map(e => e.id), [empresas])
  const { data: anos = [] } = useAvailableYears(allEmpresaIds)
  const currentYear = new Date().getFullYear()

  // filtros da URL (valores malformados caem no padrão)
  const anoParam = Number.parseInt(params.get('ano') ?? '', 10)
  const ano = Number.isInteger(anoParam) && anos.includes(anoParam) ? anoParam : (anos[0] ?? currentYear)
  const catParam = params.get('cat')
  const cat: CategoriaId = CATEGORIAS.find(c => c.id === catParam)?.id ?? CATEGORIAS[0].id
  const selecionadas = (params.get('empresas') ?? '')
    .split(',').map(Number).filter(id => Number.isInteger(id) && allEmpresaIds.includes(id))
  const empresaIds = selecionadas.length > 0 ? selecionadas : allEmpresaIds

  const data = useIndicadoresData(ano, anos, empresaIds)

  const mesesComDados = data.meses.filter(m => data.totais.get(ano)?.has(m.mes))
  const mesParam = Number.parseInt(params.get('mes') ?? '', 10)
  const ultimoCompleto = [...mesesComDados].reverse().find(m => m.completo)?.mes
  const mes = mesesComDados.some(m => m.mes === mesParam)
    ? mesParam
    : (ultimoCompleto ?? mesesComDados[mesesComDados.length - 1]?.mes ?? null)
  const mesInfo = mesesComDados.find(m => m.mes === mes)
  const anoMin = data.totais.size > 0 ? Math.min(...data.totais.keys()) : ano

  const [aberto, setAberto] = useState<IndicadorDef | null>(null)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [erroPdf, setErroPdf] = useState<string | null>(null)

  function setParam(chave: string, valor: string | null) {
    const next = new URLSearchParams(params)
    if (valor == null) next.delete(chave)
    else next.set(chave, valor)
    setParams(next, { replace: true })
  }
  function toggleEmpresa(id: number) {
    const atual = selecionadas.includes(id) ? selecionadas.filter(x => x !== id) : [...selecionadas, id]
    setParam('empresas', atual.length === 0 || atual.length === allEmpresaIds.length ? null : atual.join(','))
  }

  const defs = useMemo(() => INDICADORES.filter(d => d.categoria === cat), [cat])
  const series = useMemo(() => {
    const m = new Map<string, Serie>()
    if (mes == null) return m
    for (const d of defs) m.set(d.id, montarSerie(d, data.totais, ano, mes, anoMin))
    return m
  }, [defs, data.totais, ano, mes, anoMin])
  const temAnualizado = [...series.values()].some(s => s.historico.some(h => h.anualizado && h.r))
  const categoria = CATEGORIAS.find(c => c.id === cat)!

  /** Todos os indicadores de todas as categorias, com os mesmos filtros da tela. */
  async function exportarPdf() {
    if (mes == null) return
    setGerandoPdf(true)
    setErroPdf(null)
    try {
      const itens = INDICADORES.map(def => ({
        def,
        serie: montarSerie(def, data.totais, ano, mes, anoMin),
        pendentes: def.papeis.filter(p => !data.papeisMapeados.has(p)),
      }))
      const empSel = empresas.filter(e => empresaIds.includes(e.id))
      const empresasTexto = empSel.length === 1
        ? empSel[0].razao_social
        : `Empresas (saldos somados): ${empSel.map(e => e.abreviacao).join(', ')}`
      const notas = ['Receitas, custos e lucro sempre em 12 meses móveis.']
      if (itens.some(i => i.serie.historico.some(h => h.anualizado && h.r)))
        notas.push('* Mês sem o balancete do ano anterior: usa o acumulado no ano anualizado (× 12 ÷ meses).')
      if (empSel.length > 1) notas.push('Com mais de uma empresa, os saldos são somados sem eliminar as operações entre elas.')
      if (mesInfo && !mesInfo.completo) notas.push(`Nem todas as empresas selecionadas têm balancete de ${MES_ABREV[mes - 1]}/${ano}.`)
      const sufixo = empSel.length === 1 ? empSel[0].abreviacao : 'consolidado'
      const { gerarIndicadoresPdf } = await import('./gerarPdf')
      gerarIndicadoresPdf({
        empresasTexto,
        referencia: `${MES_ABREV[mes - 1]}/${ano}`,
        notas,
        itens,
        nomeArquivo: `Indicadores_${sufixo.replace(/[^\w-]+/g, '_')}_${ano}-${String(mes).padStart(2, '0')}.pdf`,
      })
    } catch (e) {
      setErroPdf(e instanceof Error ? e.message : 'Falha ao gerar o PDF.')
    } finally {
      setGerandoPdf(false)
    }
  }

  if (loadingEmpresas) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500">
        <Loader2 className="animate-spin mr-2" size={20} /> Carregando...
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Título e filtros */}
      <div className="flex-shrink-0 border-b border-gray-200 bg-white">
        <div className="px-8 pt-5 pb-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Gauge size={22} className="text-blue-600" />
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Indicadores</h1>
              <p className="text-sm text-gray-500 mt-0.5">Últimos 12 meses e projeção dos 12 seguintes pela tendência histórica</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-gray-500 font-medium">Ano</span>
              <select
                value={ano}
                onChange={e => { const next = new URLSearchParams(params); next.set('ano', e.target.value); next.delete('mes'); setParams(next, { replace: true }) }}
                className="text-sm border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {anos.length === 0 && <option value={currentYear}>{currentYear}</option>}
                {anos.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-gray-500 font-medium">Mês de referência</span>
              <select
                value={mes ?? ''}
                onChange={e => setParam('mes', e.target.value || null)}
                disabled={mesesComDados.length === 0}
                className="text-sm border border-gray-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
              >
                {mesesComDados.length === 0 && <option value="">—</option>}
                {mesesComDados.map(m => (
                  <option key={m.mes} value={m.mes}>{MES_ABREV[m.mes - 1]}{m.completo ? '' : ' (parcial)'}</option>
                ))}
              </select>
            </div>
            <button
              onClick={exportarPdf}
              disabled={mes == null || data.isLoading || gerandoPdf}
              className="flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              title="Exporta todos os indicadores, de todas as categorias, com os filtros atuais"
            >
              {gerandoPdf ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
              Exportar PDF
            </button>
          </div>
        </div>
        {erroPdf && <p className="px-8 pb-3 text-xs text-red-700">Erro ao gerar o PDF: {erroPdf}</p>}

        {empresas.length > 1 && (
          <div className="px-8 pb-4 flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-gray-500 font-medium">Empresa</span>
            <button
              onClick={() => setParam('empresas', null)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${selecionadas.length === 0 ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
            >
              Todas
            </button>
            {empresas.map(e => (
              <button
                key={e.id}
                onClick={() => toggleEmpresa(e.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${selecionadas.includes(e.id) ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                {e.abreviacao}
              </button>
            ))}
          </div>
        )}

        {/* Abas por categoria (mesmo estilo das DFs) */}
        <div className="flex px-8 overflow-x-auto">
          {CATEGORIAS.map(c => (
            <button
              key={c.id}
              onClick={() => setParam('cat', c.id === CATEGORIAS[0].id ? null : c.id)}
              className={`whitespace-nowrap px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                c.id === cat
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {c.nome}
            </button>
          ))}
        </div>
      </div>

      {/* Conteúdo */}
      <div className="flex-1 overflow-y-auto bg-gray-50 px-8 py-6">
        {data.isLoading ? (
          <div className="flex items-center justify-center h-48 text-gray-500">
            <Loader2 className="animate-spin mr-2" size={20} /> Carregando dados...
          </div>
        ) : data.error ? (
          <div className="max-w-xl mx-auto bg-red-50 text-red-700 text-sm rounded-lg px-4 py-3">
            Erro ao carregar os indicadores: {data.error.message}
          </div>
        ) : mes == null ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <Gauge size={48} className="mb-3 text-gray-300" />
            <p className="text-sm font-medium">Nenhum balancete importado para {ano}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="text-xs text-gray-500 space-y-1">
              <p>{categoria.descricao} Receitas, custos e lucro sempre em 12 meses móveis.</p>
              {temAnualizado && (
                <p>* Mês sem o balancete do ano anterior: usa o acumulado no ano anualizado (× 12 ÷ meses).</p>
              )}
              {empresaIds.length > 1 && (
                <p>Com mais de uma empresa, os saldos são somados sem eliminar as operações entre elas.</p>
              )}
              {mesInfo && !mesInfo.completo && (
                <p className="text-amber-700 flex items-center gap-1">
                  <AlertTriangle size={12} /> Nem todas as empresas selecionadas têm balancete de {MES_ABREV[mes - 1]}/{ano}.
                </p>
              )}
            </div>

            {defs.map(def => (
              <PainelIndicador
                key={def.id}
                def={def}
                serie={series.get(def.id)!}
                pendentes={def.papeis.filter(p => !data.papeisMapeados.has(p))}
                onInfo={() => setAberto(def)}
              />
            ))}
          </div>
        )}
      </div>

      {aberto && mes != null && (
        <ModalIndicador
          def={aberto}
          base={montarBase(data.totais, ano, mes)}
          serie={series.get(aberto.id) ?? montarSerie(aberto, data.totais, ano, mes, anoMin)}
          pendentes={aberto.papeis.filter(p => !data.papeisMapeados.has(p))}
          onClose={() => setAberto(null)}
        />
      )}
    </div>
  )
}

// ── painel de um indicador ───────────────────────────────────────────────────

function PainelIndicador({ def, serie, pendentes, onInfo }: {
  def: IndicadorDef
  serie: Serie
  pendentes: string[]
  onInfo: () => void
}): JSX.Element {
  const atual = serie.historico[serie.historico.length - 1]
  const r = atual?.r ?? null
  const valorAtual = numero(r)
  const faixa = valorAtual != null && def.faixa ? def.faixa(valorAtual) : null
  const proj = serie.projecao
  const finalProj = proj ? proj.previsto[proj.previsto.length - 1] : null
  const faixaProj = finalProj != null && def.faixa ? def.faixa(finalProj) : null

  const dadosGrafico = useMemo(() => {
    const hist = serie.historico.map((h, i) => {
      const v = numero(h.r)
      const ultimo = i === serie.historico.length - 1
      return {
        rotulo: h.p.rotulo,
        real: v,
        // liga a linha da projeção ao último valor realizado
        prev: ultimo && proj ? v : null,
        banda: ultimo && proj && v != null ? [v, v] as [number, number] : null,
      }
    })
    const fut = proj ? serie.futuros.map((p, i) => ({
      rotulo: p.rotulo, real: null, prev: proj.previsto[i], banda: [proj.minimo[i], proj.maximo[i]] as [number, number],
    })) : []
    return [...hist, ...fut]
  }, [serie, proj])

  return (
    <div className="bg-white rounded-xl shadow-sm p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-gray-800">{def.nome}</h3>
            <button onClick={onInfo} className="text-gray-300 hover:text-blue-600" title="Fórmula, interpretação, projeção e referências">
              <Info size={15} />
            </button>
          </div>
          <p className="text-xs text-gray-400 mt-0.5 font-mono">{def.formula.split('\n')[0]}</p>
        </div>

        {pendentes.length === 0 && r && (
          <div className="flex items-start gap-6 text-right">
            <div>
              <p className="text-xs text-gray-400">{atual.p.rotulo}</p>
              <p className="text-xl font-semibold text-gray-900">{formatar(r, def.formato)}</p>
              {faixa && <FaixaTag faixa={faixa} />}
            </div>
            {proj && finalProj != null && (
              <div>
                <p className="text-xs text-gray-400">Projeção {serie.futuros[serie.futuros.length - 1].rotulo}</p>
                <p className="text-xl font-semibold text-blue-700">{formatar({ valor: finalProj }, def.formato)}</p>
                {faixaProj && <FaixaTag faixa={faixaProj} />}
              </div>
            )}
          </div>
        )}
      </div>

      {pendentes.length > 0 ? (
        <p className="mt-3 text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
          Classificação pendente: falta ligar itens de BP/DRE ao papel {pendentes.join(', ')} (tela BP/DRE).
        </p>
      ) : (
        <>
          {r && 'erro' in r && <p className="mt-2 text-xs text-gray-400">{atual.p.rotulo}: {r.erro}</p>}

          {def.formato !== 'texto' && dadosGrafico.some(d => d.real != null) && (
            <div className="h-44 mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dadosGrafico} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
                  <CartesianGrid stroke="#f3f4f6" vertical={false} />
                  <XAxis dataKey="rotulo" tick={{ fontSize: 10, fill: '#9ca3af' }} interval={1} />
                  <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} width={64} domain={['auto', 'auto']}
                    tickFormatter={(v: number) => fmtNumero(v, def.formato)} />
                  <Tooltip
                    formatter={(v, nome) => {
                      if (Array.isArray(v)) return [`${fmtNumero(Number(v[0]), def.formato)} a ${fmtNumero(Number(v[1]), def.formato)}`, 'Faixa provável']
                      return [typeof v === 'number' ? fmtNumero(v, def.formato) : '—', nome === 'real' ? 'Realizado' : 'Projeção']
                    }}
                    labelStyle={{ fontSize: 11 }} contentStyle={{ fontSize: 11 }}
                  />
                  {proj && <ReferenceLine x={serie.historico[serie.historico.length - 1].p.rotulo} stroke="#d1d5db" strokeDasharray="3 3" />}
                  <Area dataKey="banda" stroke="none" fill="#bfdbfe" fillOpacity={0.5} isAnimationActive={false} connectNulls />
                  <Line dataKey="real" stroke="#1f2937" strokeWidth={2} dot={{ r: 2 }} connectNulls isAnimationActive={false} />
                  <Line dataKey="prev" stroke="#2563eb" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Tabela mês a mês */}
          <div className="mt-3 overflow-x-auto">
            <table className="text-xs w-full border-collapse">
              <thead>
                <tr className="text-gray-400">
                  <th colSpan={HORIZONTE} className="text-left font-medium pb-1">Realizado</th>
                  <th colSpan={HORIZONTE} className="text-left font-medium pb-1 pl-2 border-l border-gray-200">
                    Projeção {proj ? '' : <span className="font-normal">— {serie.motivoSemProjecao}</span>}
                  </th>
                </tr>
                <tr className="text-gray-500">
                  {serie.historico.map(h => <th key={h.p.rotulo} className="font-medium px-1.5 py-1 text-right whitespace-nowrap">{h.p.rotulo}</th>)}
                  {serie.futuros.map((p, i) => (
                    <th key={p.rotulo} className={`font-medium px-1.5 py-1 text-right whitespace-nowrap text-blue-500 ${i === 0 ? 'pl-2 border-l border-gray-200' : ''}`}>{p.rotulo}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {serie.historico.map(h => {
                    const v = numero(h.r)
                    const f = v != null && def.faixa ? def.faixa(v) : null
                    return (
                      <td key={h.p.rotulo} className={`px-1.5 py-1 text-right whitespace-nowrap font-mono ${f ? COR_FAIXA[f].texto : 'text-gray-700'}`}
                        title={h.r && 'erro' in h.r ? h.r.erro : undefined}>
                        {v == null ? '—' : fmtNumero(v, def.formato)}{v != null && h.anualizado ? '*' : ''}
                      </td>
                    )
                  })}
                  {serie.futuros.map((p, i) => {
                    const v = proj ? proj.previsto[i] : null
                    return (
                      <td key={p.rotulo} className={`px-1.5 py-1 text-right whitespace-nowrap font-mono italic text-blue-700 bg-blue-50/50 ${i === 0 ? 'pl-2 border-l border-gray-200' : ''}`}>
                        {v == null ? '—' : fmtNumero(v, def.formato)}
                      </td>
                    )
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function FaixaTag({ faixa }: { faixa: Faixa }): JSX.Element {
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${COR_FAIXA[faixa].texto}`}>
      <span className={`w-2 h-2 rounded-full ${COR_FAIXA[faixa].dot}`} />
      {COR_FAIXA[faixa].rotulo}
    </span>
  )
}

// ── modal ────────────────────────────────────────────────────────────────────

function ModalIndicador({ def, base, serie, pendentes, onClose }: {
  def: IndicadorDef
  base: Base | null
  serie: Serie
  pendentes: string[]
  onClose: () => void
}): JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const r = base ? def.calcular(base) : null
  const kanitz = def.id === 'kanitz' && base ? kanitzFatores(base) : null
  const categoria = CATEGORIAS.find(c => c.id === def.categoria)
  const proj = serie.projecao

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <p className="text-xs text-gray-400">{categoria?.nome}</p>
            <h3 className="font-semibold text-gray-800">{def.nome}</h3>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm">
          {r && pendentes.length === 0 && (
            <p className="text-gray-700">
              Valor em {serie.historico[serie.historico.length - 1].p.rotulo}: <span className="font-semibold">{formatar(r, def.formato)}</span>
              {'erro' in r && <span className="text-gray-500"> ({r.erro})</span>}
            </p>
          )}
          {pendentes.length > 0 && (
            <p className="text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
              Classificação pendente: ligue itens de BP/DRE ao papel {pendentes.join(', ')} na tela BP/DRE.
            </p>
          )}

          <Secao titulo="Fórmula">
            <p className="bg-gray-50 rounded-lg px-3 py-2 font-mono text-xs text-gray-800 whitespace-pre-line">{def.formula}</p>
          </Secao>

          <Secao titulo="Como interpretar"><p className="text-gray-700">{def.interpretacao}</p></Secao>

          {def.faixaTexto && <Secao titulo="Faixas de referência"><p className="text-gray-700">{def.faixaTexto}</p></Secao>}

          {base && pendentes.length === 0 && (
            <Secao titulo="Valores usados">
              <table className="w-full text-xs">
                <tbody>
                  {def.campos.map(c => {
                    const v = base[c]
                    return (
                      <tr key={c} className="border-b border-gray-50">
                        <td className="py-1 text-gray-600">{ROTULO_BASE[c]}</td>
                        <td className="py-1 text-right font-mono text-gray-800">
                          {v == null ? 'sem dados' : typeof v === 'boolean' ? (v ? 'sim' : 'não') : CAMPO_MOEDA(c) ? fmtMoeda.format(v) : v}
                        </td>
                      </tr>
                    )
                  })}
                  {kanitz && typeof kanitz !== 'string' && kanitz.x.map((x, i) => (
                    <tr key={`x${i}`} className="border-b border-gray-50">
                      <td className="py-1 text-gray-600">X{i + 1}</td>
                      <td className="py-1 text-right font-mono text-gray-800">{fmtIndice.format(x)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {base.anualizado && (
                <p className="text-xs text-gray-500 mt-1">Sem o balancete do ano anterior: receitas, custos e lucro são o acumulado no ano anualizado.</p>
              )}
            </Secao>
          )}

          <Secao titulo="Projeção">
            <p className="text-gray-700">
              Suavização exponencial de Holt com tendência amortecida, ajustada sobre todo o histórico mensal disponível
              até o mês de referência. É uma extrapolação estatística da tendência passada: não considera sazonalidade,
              eventos futuros nem decisões da empresa. A área azul do gráfico é a faixa provável (cerca de 95%), que se
              alarga a cada mês projetado.
            </p>
            {proj ? (
              <p className="text-xs text-gray-500 mt-1">
                Ajuste com {proj.pontos} meses · α = {proj.alpha} · β = {proj.beta} · φ = {proj.phi}
              </p>
            ) : (
              <p className="text-xs text-gray-500 mt-1">{serie.motivoSemProjecao}</p>
            )}
          </Secao>

          <Secao titulo="Referências">
            <ul className="list-disc pl-5 text-gray-600 space-y-0.5">
              {def.referencias.map(ref => <li key={ref}>{REFERENCIAS[ref]}</li>)}
              {def.formato !== 'texto' && <li>{REFERENCIAS.GARDNER}</li>}
              {def.formato !== 'texto' && <li>{REFERENCIAS.HYNDMAN}</li>}
            </ul>
          </Secao>
        </div>
      </div>
    </div>
  )
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }): JSX.Element {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{titulo}</p>
      {children}
    </div>
  )
}
