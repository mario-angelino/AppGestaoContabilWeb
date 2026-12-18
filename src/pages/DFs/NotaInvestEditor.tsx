import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, X } from 'lucide-react'
import { calcSaldoInvestimento, fmtMoeda, type PlanoItem } from '../../lib/dfUtils'
import type { DFParams, BalanceteItem } from '../../lib/dfData'
import type { NotaExplicativaBpDre } from '../../lib/notasExplicativasData'
import {
  fetchInvestidasDisponiveis, fetchInvestidas, addInvestida, removeInvestida,
  fetchContas, setContas,
  fetchValoresMensais, upsertValorMensal,
  fetchSubnotas, ensureSubnotasCalculadas, addSubnotaTexto, saveSubnotaCampos, removeSubnota,
  fetchWrappers, addWrapper, updateWrapperDescricao, removeWrapper, setWrapperInvestidas,
  computeDadosNotaInvest, aplicarWrappersInfo, aplicarWrappersMov,
  ROTULO_VALOR_MENSAL,
  type LadoInvest, type TipoValorMensal, type NotaInvestSubnota, type NotaInvestInvestida,
  type DadosNotaInvest, type NotaInvestWrapper,
} from '../../lib/notasInvestData'
import RichTextEditor from '../../components/RichTextEditor'
import { useGrupoId } from '../../contexts/GrupoContext'
import NotaInvestView, { TabelaInfo, TabelaMov } from './NotaInvestView'

const MESES_LBL = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const TIPOS_VAR: TipoValorMensal[] = ['dividendos', 'ajuste', 'equivalencia']

function parseNum(s: string): number {
  const cleaned = s.replace(/\s/g, '').replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '')
  const n = parseFloat(cleaned)
  return isNaN(n) ? 0 : n
}

function mesesIntervalo(p1: { ano: number; mes: number }, p2: { ano: number; mes: number }): { ano: number; mes: number }[] {
  const res: { ano: number; mes: number }[] = []
  let y = p1.ano
  let m = p1.mes + 1
  if (m > 12) { m = 1; y++ }
  while (y * 100 + m <= p2.ano * 100 + p2.mes) {
    res.push({ ano: y, mes: m })
    m++
    if (m > 12) { m = 1; y++ }
  }
  return res
}

interface Props {
  nota: NotaExplicativaBpDre
  params: DFParams
  planoItensFinal: PlanoItem[]
  bItemsFinal: BalanceteItem[]
  bItemsInicial?: BalanceteItem[]
}

export default function NotaInvestEditor({ nota, params, planoItensFinal, bItemsFinal, bItemsInicial }: Props) {
  const qc = useQueryClient()
  const idNota = nota.id
  const idGrupo = useGrupoId()

  const { data: disponiveis = [] } = useQuery({ queryKey: ['investidas_disponiveis', idGrupo], queryFn: () => fetchInvestidasDisponiveis(idGrupo) })
  const { data: investidas = [] } = useQuery({ queryKey: ['nota_invest_investidas', idNota], queryFn: () => fetchInvestidas(idNota) })
  const { data: subnotas = [] } = useQuery({ queryKey: ['nota_invest_subnotas', idNota], queryFn: () => fetchSubnotas(idNota) })

  const { data: dados } = useQuery({
    queryKey: ['nota_invest_dados', idNota],
    queryFn: () => computeDadosNotaInvest(
      idNota,
      { ano: params.periodo1!.ano, mes: params.periodo1!.mes },
      { ano: params.periodo2.ano, mes: params.periodo2.mes },
      bItemsInicial ?? [],
      bItemsFinal,
    ),
    enabled: !!params.periodo1,
  })

  const refreshDados = () => qc.invalidateQueries({ queryKey: ['nota_invest_dados', idNota] })
  const refreshSubnotas = () => qc.invalidateQueries({ queryKey: ['nota_invest_subnotas', idNota] })

  // garante as 2 sub-notas calculadas — uma única vez por nota (evita corrida do StrictMode)
  const ensuredFor = useRef<number | null>(null)
  useEffect(() => {
    if (ensuredFor.current === idNota) return
    ensuredFor.current = idNota
    ensureSubnotasCalculadas(idNota).then(refreshSubnotas)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idNota])

  const jaAdicionadas = new Set(investidas.map(i => i.id_empresa_investida))
  const opcoesAdd = disponiveis.filter(d => !jaAdicionadas.has(d.id))
  const [addId, setAddId] = useState<number | ''>('')

  async function handleAdd() {
    if (addId === '') return
    await addInvestida(idNota, Number(addId), investidas.length + 1)
    setAddId('')
    qc.invalidateQueries({ queryKey: ['nota_invest_investidas', idNota] })
    refreshDados()
  }

  async function handleRemoveInvestida(id: number) {
    await removeInvestida(id)
    qc.invalidateQueries({ queryKey: ['nota_invest_investidas', idNota] })
    refreshDados()
  }

  const meses = params.periodo1 ? mesesIntervalo(params.periodo1, params.periodo2) : []
  // dedup defensivo: 1 bloco por tipo calculado (na ordem Informação → Movimentação)
  const subInfo = subnotas.find(s => s.tipo === 'informacao_investidas')
  const subMov = subnotas.find(s => s.tipo === 'movimentacao')
  const calcSubnotas = [subInfo, subMov].filter((s): s is NotaInvestSubnota => !!s)
  const textoSubnotas = subnotas.filter(s => s.tipo === 'texto')

  return (
    <div className="space-y-6">
      {/* Investidas */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-gray-700 flex-1">Investidas</p>
          <select
            value={addId}
            onChange={e => setAddId(e.target.value === '' ? '' : Number(e.target.value))}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Adicionar investida…</option>
            {opcoesAdd.map(o => <option key={o.id} value={o.id}>{o.abreviacao} — {o.razao_social}</option>)}
          </select>
          <button onClick={handleAdd} disabled={addId === ''} className="flex items-center gap-1 bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            <Plus size={15} /> Adicionar
          </button>
        </div>

        {investidas.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-4 border border-dashed border-gray-200 rounded-lg">
            Nenhuma investida adicionada. Selecione acima as empresas controladas que compõem esta nota.
          </p>
        )}

        {investidas.map(inv => (
          <InvestidaBlock
            key={inv.id}
            idInvestida={inv.id}
            nome={inv.empresa?.abreviacao || inv.empresa?.razao_social || `Empresa ${inv.id_empresa_investida}`}
            razao={inv.empresa?.razao_social}
            planoItens={planoItensFinal}
            bItemsFinal={bItemsFinal}
            bItemsInicial={bItemsInicial}
            meses={meses}
            onRemove={() => handleRemoveInvestida(inv.id)}
            onChanged={refreshDados}
          />
        ))}
      </div>

      {/* Sub-notas calculadas: texto antes → quadro (com wrapper) → texto depois */}
      {calcSubnotas.map(sn => (
        <SubnotaCalcBlock
          key={sn.id}
          subnota={sn}
          idNota={idNota}
          dados={dados}
          investidas={investidas}
          onChanged={() => { refreshDados(); refreshSubnotas() }}
        />
      ))}

      {/* Outras sub-notas de texto */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-gray-700 flex-1">Outras sub-notas (texto)</p>
          <button
            onClick={async () => { await addSubnotaTexto(idNota, 'Nova sub-nota', subnotas.length + 1); refreshSubnotas() }}
            className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium"
          >
            <Plus size={15} /> Sub-nota de texto
          </button>
        </div>
        {textoSubnotas.map(sn => (
          <SubnotaTextoEditor
            key={sn.id}
            subnota={sn}
            onSaved={refreshSubnotas}
            onRemove={async () => { await removeSubnota(sn.id); refreshSubnotas() }}
          />
        ))}
      </div>

      {/* Prévia */}
      <div className="rounded-lg border border-gray-200 p-4">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Prévia (como sairá no relatório)</p>
        <NotaInvestView idNota={idNota} params={params} bItemsInicial={bItemsInicial ?? []} bItemsFinal={bItemsFinal} />
      </div>
    </div>
  )
}

// ── Bloco de uma investida (contas + variáveis) ───────────────────────────────

interface InvestidaBlockProps {
  idInvestida: number
  nome: string
  razao?: string
  planoItens: PlanoItem[]
  bItemsFinal: BalanceteItem[]
  bItemsInicial?: BalanceteItem[]
  meses: { ano: number; mes: number }[]
  onRemove: () => void
  onChanged: () => void
}

function InvestidaBlock({ idInvestida, nome, razao, planoItens, bItemsFinal, bItemsInicial, meses, onRemove, onChanged }: InvestidaBlockProps) {
  const qc = useQueryClient()
  const [aberto, setAberto] = useState(false)

  const { data: contas = [] } = useQuery({ queryKey: ['nota_invest_contas', idInvestida], queryFn: () => fetchContas(idInvestida) })

  const saldoFinal = calcSaldoInvestimento(contas, bItemsFinal)
  const saldoInicial = calcSaldoInvestimento(contas, bItemsInicial ?? [])

  async function salvarContas(novas: { conta: string; lado: LadoInvest }[]) {
    await setContas(idInvestida, novas)
    qc.invalidateQueries({ queryKey: ['nota_invest_contas', idInvestida] })
    onChanged()
  }

  return (
    <div className="rounded-lg border border-gray-200">
      <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setAberto(a => !a)}>
        <div className="flex-1">
          <p className="text-sm font-semibold text-gray-800">{nome}</p>
          {razao && razao !== nome && <p className="text-xs text-gray-400">{razao}</p>}
        </div>
        <div className="text-right text-xs text-gray-500">
          <span>Saldo inicial: <span className="font-mono text-gray-700">{fmtMoeda(saldoInicial)}</span></span>
          <span className="mx-2">·</span>
          <span>Saldo final: <span className="font-mono text-gray-700">{fmtMoeda(saldoFinal)}</span></span>
        </div>
        <button onClick={e => { e.stopPropagation(); onRemove() }} className="text-gray-300 hover:text-red-500 p-1" title="Remover investida">
          <Trash2 size={16} />
        </button>
      </div>

      {aberto && (
        <div className="border-t border-gray-100 p-4 space-y-5">
          <ContasPicker contas={contas} planoItens={planoItens} bItemsFinal={bItemsFinal} onChange={salvarContas} />
          {meses.length > 0 && <VariaveisGrid idInvestida={idInvestida} meses={meses} onChanged={onChanged} />}
        </div>
      )}
    </div>
  )
}

// ── Picker de contas (quadro de link) ─────────────────────────────────────────

interface ContasPickerProps {
  contas: { conta: string; lado: LadoInvest }[]
  planoItens: PlanoItem[]
  bItemsFinal: BalanceteItem[]
  onChange: (novas: { conta: string; lado: LadoInvest }[]) => void
}

function ContasPicker({ contas, planoItens, bItemsFinal, onChange }: ContasPickerProps) {
  const [busca, setBusca] = useState('')
  const bMap = useMemo(() => new Map(bItemsFinal.map(b => [b.conta, b.saldo_atual])), [bItemsFinal])
  const selecionadas = new Set(contas.map(c => c.conta))

  const resultados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (q === '') return []
    return planoItens
      .filter(pi => !selecionadas.has(pi.conta))
      .filter(pi => pi.conta.toLowerCase().includes(q) || (pi.class_bp_dre?.desc_bp_dre ?? '').toLowerCase().includes(q))
      .slice(0, 20)
  }, [busca, planoItens, selecionadas])

  function add(conta: string, lado: LadoInvest) { onChange([...contas, { conta, lado }]); setBusca('') }
  function toggleLado(conta: string) { onChange(contas.map(c => c.conta === conta ? { ...c, lado: c.lado === 'ATIVO' ? 'PASSIVO' : 'ATIVO' } : c)) }
  function remove(conta: string) { onChange(contas.filter(c => c.conta !== conta)) }

  const descConta = (conta: string) => planoItens.find(p => p.conta === conta)?.class_bp_dre?.desc_bp_dre ?? ''

  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Contas que compõem o investimento (investidora)</p>
      <div className="space-y-1 mb-3">
        {contas.length === 0 && <p className="text-xs text-gray-400">Nenhuma conta vinculada.</p>}
        {contas.map(c => (
          <div key={c.conta} className="flex items-center gap-2 text-sm">
            <button onClick={() => toggleLado(c.conta)} className={`px-2 py-0.5 rounded text-xs font-semibold w-20 ${c.lado === 'ATIVO' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`} title="Alternar ATIVO / PASSIVO">
              {c.lado === 'ATIVO' ? '+ ATIVO' : '− PASSIVO'}
            </button>
            <span className="font-mono text-gray-700">{c.conta}</span>
            <span className="text-gray-400 text-xs flex-1 truncate">{descConta(c.conta)}</span>
            <span className="font-mono text-xs text-gray-500">{fmtMoeda(bMap.get(c.conta) ?? 0)}</span>
            <button onClick={() => remove(c.conta)} className="text-gray-300 hover:text-red-500 p-0.5"><X size={14} /></button>
          </div>
        ))}
      </div>
      <input type="text" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar conta por código ou descrição…" className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
      {resultados.length > 0 && (
        <div className="mt-1 border border-gray-100 rounded-lg divide-y divide-gray-50 max-h-52 overflow-y-auto">
          {resultados.map(pi => (
            <div key={pi.conta} className="flex items-center gap-2 px-3 py-1.5 text-sm">
              <span className="font-mono text-gray-700">{pi.conta}</span>
              <span className="text-gray-400 text-xs flex-1 truncate">{pi.class_bp_dre?.desc_bp_dre}</span>
              <span className="font-mono text-xs text-gray-400">{fmtMoeda(bMap.get(pi.conta) ?? 0)}</span>
              <button onClick={() => add(pi.conta, 'ATIVO')} className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100">+ Ativo</button>
              <button onClick={() => add(pi.conta, 'PASSIVO')} className="px-2 py-0.5 rounded text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100">− Passivo</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Grade de variáveis mensais ────────────────────────────────────────────────

function VariaveisGrid({ idInvestida, meses, onChanged }: { idInvestida: number; meses: { ano: number; mes: number }[]; onChanged: () => void }) {
  const qc = useQueryClient()
  const { data: valores = [] } = useQuery({ queryKey: ['nota_invest_valores', idInvestida], queryFn: () => fetchValoresMensais(idInvestida) })

  const [edits, setEdits] = useState<Record<string, string>>({})
  const key = (t: TipoValorMensal, ano: number, mes: number) => `${t}|${ano}|${mes}`

  const valorMap = useMemo(() => {
    const m = new Map<string, number>()
    for (const v of valores) m.set(key(v.tipo, v.ano, v.mes), Number(v.valor))
    return m
  }, [valores])

  async function salvar(t: TipoValorMensal, ano: number, mes: number, raw: string) {
    await upsertValorMensal(idInvestida, t, ano, mes, parseNum(raw))
    setEdits(prev => { const n = { ...prev }; delete n[key(t, ano, mes)]; return n })
    qc.invalidateQueries({ queryKey: ['nota_invest_valores', idInvestida] })
    onChanged()
  }

  const total = (t: TipoValorMensal) => meses.reduce((acc, mm) => acc + (valorMap.get(key(t, mm.ano, mm.mes)) ?? 0), 0)

  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Variáveis mensais</p>
      <div className="overflow-x-auto">
        <table className="text-sm border-collapse">
          <thead>
            <tr className="text-gray-500">
              <th className="text-left font-medium px-2 py-1">Mês</th>
              {TIPOS_VAR.map(t => <th key={t} className="text-right font-medium px-2 py-1 min-w-[140px]">{ROTULO_VALOR_MENSAL[t]}</th>)}
            </tr>
          </thead>
          <tbody>
            {meses.map(mm => (
              <tr key={`${mm.ano}-${mm.mes}`} className="border-t border-gray-50">
                <td className="px-2 py-1 text-gray-600 whitespace-nowrap">{MESES_LBL[mm.mes - 1]}/{mm.ano}</td>
                {TIPOS_VAR.map(t => {
                  const k = key(t, mm.ano, mm.mes)
                  const display = edits[k] ?? (valorMap.has(k) ? fmtMoeda(valorMap.get(k)!) : '')
                  return (
                    <td key={t} className="px-1 py-0.5">
                      <input
                        type="text"
                        value={display}
                        onChange={e => setEdits(prev => ({ ...prev, [k]: e.target.value }))}
                        onBlur={e => salvar(t, mm.ano, mm.mes, e.target.value)}
                        className="w-full text-right font-mono border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="0,00"
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
            <tr className="border-t border-gray-200 font-semibold text-gray-700">
              <td className="px-2 py-1">Total</td>
              {TIPOS_VAR.map(t => <td key={t} className="px-2 py-1 text-right font-mono">{fmtMoeda(total(t))}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Sub-nota calculada (antes → quadro com wrapper → depois) ───────────────────

interface SubnotaCalcBlockProps {
  subnota: NotaInvestSubnota
  idNota: number
  dados: DadosNotaInvest | undefined
  investidas: NotaInvestInvestida[]
  onChanged: () => void
}

function SubnotaCalcBlock({ subnota, dados, investidas, onChanged }: SubnotaCalcBlockProps) {
  const qc = useQueryClient()
  const [antes, setAntes] = useState(subnota.texto_antes ?? '')
  const [depois, setDepois] = useState(subnota.texto_depois ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function agendarSave(campos: { texto_antes?: string; texto_depois?: string }) {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { saveSubnotaCampos(subnota.id, campos).then(onChanged) }, 900)
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const { data: wrappers = [] } = useQuery({ queryKey: ['nota_invest_wrappers', subnota.id], queryFn: () => fetchWrappers(subnota.id) })
  const refreshWrappers = () => { qc.invalidateQueries({ queryKey: ['nota_invest_wrappers', subnota.id] }); onChanged() }

  const isInfo = subnota.tipo === 'informacao_investidas'
  const titulo = isInfo ? 'Informação das investidas' : 'Movimentação dos investimentos'

  return (
    <div className="rounded-lg border border-gray-200 p-4 space-y-3">
      <h4 className="text-sm font-semibold text-gray-800">{titulo}</h4>

      <div>
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Texto antes do quadro</p>
        <RichTextEditor value={antes} onChange={v => { setAntes(v); agendarSave({ texto_antes: v, texto_depois: depois }) }} placeholder="Digite o texto…" />
      </div>

      {/* Quadro */}
      <div>
        {!dados ? (
          <p className="text-xs text-gray-400">Calculando quadro…</p>
        ) : isInfo ? (
          <TabelaInfo rows={aplicarWrappersInfo(dados.infoRows, wrappers)} />
        ) : (
          <TabelaMov rows={aplicarWrappersMov(dados.movRows, wrappers)} conferencia />
        )}
      </div>

      {/* Wrappers */}
      <WrapperManager idSubnota={subnota.id} wrappers={wrappers} investidas={investidas} onChanged={refreshWrappers} />

      <div>
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Texto depois do quadro</p>
        <RichTextEditor value={depois} onChange={v => { setDepois(v); agendarSave({ texto_antes: antes, texto_depois: v }) }} placeholder="Digite o texto…" />
      </div>
    </div>
  )
}

// ── Gerenciador de wrappers de um quadro ──────────────────────────────────────

function WrapperManager({ idSubnota, wrappers, investidas, onChanged }: { idSubnota: number; wrappers: NotaInvestWrapper[]; investidas: NotaInvestInvestida[]; onChanged: () => void }) {
  // investidaId → wrapperId que já a contém (para impedir conflito)
  const donoDe = new Map<number, number>()
  for (const w of wrappers) for (const id of w.investidaIds) if (!donoDe.has(id)) donoDe.set(id, w.id)

  async function handleAdd() {
    await addWrapper(idSubnota, 'Novo grupo', wrappers.length + 1)
    onChanged()
  }

  return (
    <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 space-y-3">
      <div className="flex items-center gap-2">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex-1">Wrappers (agrupam investidas em uma linha)</p>
        <button onClick={handleAdd} className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium">
          <Plus size={14} /> Wrapper
        </button>
      </div>
      {wrappers.length === 0 && <p className="text-xs text-gray-400">Nenhum wrapper. As investidas aparecem individualmente.</p>}
      {wrappers.map(w => (
        <WrapperRow key={w.id} wrapper={w} investidas={investidas} donoDe={donoDe} onChanged={onChanged} />
      ))}
    </div>
  )
}

function WrapperRow({ wrapper, investidas, donoDe, onChanged }: { wrapper: NotaInvestWrapper; investidas: NotaInvestInvestida[]; donoDe: Map<number, number>; onChanged: () => void }) {
  const [desc, setDesc] = useState(wrapper.descricao)
  const selecionadas = new Set(wrapper.investidaIds)

  async function salvarDesc() {
    if (desc.trim() !== wrapper.descricao) { await updateWrapperDescricao(wrapper.id, desc.trim() || 'Grupo'); onChanged() }
  }
  async function toggleInvestida(idInv: number) {
    const next = new Set(selecionadas)
    if (next.has(idInv)) next.delete(idInv)
    else next.add(idInv)
    await setWrapperInvestidas(wrapper.id, Array.from(next))
    onChanged()
  }
  async function handleRemove() { await removeWrapper(wrapper.id); onChanged() }

  return (
    <div className="rounded border border-gray-200 bg-white p-2 space-y-2">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={desc}
          onChange={e => setDesc(e.target.value)}
          onBlur={salvarDesc}
          className="flex-1 text-sm font-medium border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Descrição do grupo"
        />
        <button onClick={handleRemove} className="text-gray-300 hover:text-red-500 p-1" title="Remover wrapper"><Trash2 size={15} /></button>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {investidas.map(inv => {
          const dono = donoDe.get(inv.id)
          const naMinha = selecionadas.has(inv.id)
          const bloqueada = dono != null && dono !== wrapper.id
          const nome = inv.empresa?.abreviacao || inv.empresa?.razao_social || `Empresa ${inv.id_empresa_investida}`
          return (
            <label key={inv.id} className={`flex items-center gap-1.5 text-xs ${bloqueada ? 'text-gray-300 cursor-not-allowed' : 'text-gray-700 cursor-pointer'}`}>
              <input type="checkbox" checked={naMinha} disabled={bloqueada} onChange={() => toggleInvestida(inv.id)} className="w-3.5 h-3.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
              {nome}{bloqueada && ' (em outro)'}
            </label>
          )
        })}
        {investidas.length === 0 && <span className="text-xs text-gray-400">Adicione investidas para agrupar.</span>}
      </div>
    </div>
  )
}

// ── Sub-nota de texto livre ───────────────────────────────────────────────────

function SubnotaTextoEditor({ subnota, onSaved, onRemove }: { subnota: NotaInvestSubnota; onSaved: () => void; onRemove: () => void }) {
  const [titulo, setTitulo] = useState(subnota.titulo ?? '')
  const [texto, setTexto] = useState(subnota.texto_antes ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function agendarSave(campos: { titulo?: string; texto_antes?: string }) {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { saveSubnotaCampos(subnota.id, campos).then(onSaved) }, 900)
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  return (
    <div className="rounded-lg border border-gray-200 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={titulo}
          onChange={e => { setTitulo(e.target.value); agendarSave({ titulo: e.target.value, texto_antes: texto }) }}
          placeholder="Título da sub-nota"
          className="flex-1 text-sm font-semibold text-gray-800 border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button onClick={onRemove} className="text-gray-300 hover:text-red-500 p-1" title="Remover sub-nota"><Trash2 size={16} /></button>
      </div>
      <RichTextEditor value={texto} onChange={v => { setTexto(v); agendarSave({ titulo, texto_antes: v }) }} placeholder="Digite o texto…" />
    </div>
  )
}
