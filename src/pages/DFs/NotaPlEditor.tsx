import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, X } from 'lucide-react'
import { fmtMoeda } from '../../lib/dfUtils'
import type { DFParams, BalanceteItem } from '../../lib/dfData'
import type { NotaExplicativaBpDre } from '../../lib/notasExplicativasData'
import {
  fetchContasPL, fetchLinhasPl, addLinhaPl, removeLinhaPl, saveLinhaPl,
  fetchConfigPl, saveConfigPl,
  fetchSubnotasPl, ensureSubnotaCapitalSocial, addSubnotaTextoPl, saveSubnotaCamposPl, removeSubnotaPl,
  linhasRefPl, resolverRefCapital,
  type ContaPlOpt, type NotaPlLinha, type NotaPlSubnota,
} from '../../lib/notasPlData'
import RichTextEditor from '../../components/RichTextEditor'
import NotaPlView, { fmtQuotas, fmtPercent } from './NotaPlView'

function parseNum(s: string): number {
  const cleaned = s.replace(/\s/g, '').replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '')
  const n = parseFloat(cleaned)
  return isNaN(n) ? 0 : n
}

const difCls = (v: number) => (Math.abs(v) > 0.005 ? 'text-red-600' : 'text-gray-400')

interface Props {
  nota: NotaExplicativaBpDre
  params: DFParams
  bItemsFinal: BalanceteItem[]
}

export default function NotaPlEditor({ nota, params, bItemsFinal }: Props) {
  const qc = useQueryClient()
  const idNota = nota.id
  const planoContasId = params.periodo2.planoContasId

  const { data: contasPL = [] } = useQuery({ queryKey: ['nota_pl_contas', planoContasId], queryFn: () => fetchContasPL(planoContasId) })
  const { data: linhas = [] } = useQuery({ queryKey: ['nota_pl_linhas', idNota], queryFn: () => fetchLinhasPl(idNota) })
  const { data: config } = useQuery({ queryKey: ['nota_pl_config', idNota], queryFn: () => fetchConfigPl(idNota) })
  const { data: subnotas = [] } = useQuery({ queryKey: ['nota_pl_subnotas', idNota], queryFn: () => fetchSubnotasPl(idNota) })

  const refreshLinhas = () => qc.invalidateQueries({ queryKey: ['nota_pl_linhas', idNota] })
  const refreshSubnotas = () => qc.invalidateQueries({ queryKey: ['nota_pl_subnotas', idNota] })
  const refreshDados = () => qc.invalidateQueries({ queryKey: ['nota_pl_dados', idNota] })

  // garante a sub-nota Capital Social — uma única vez por nota (evita corrida do StrictMode)
  const ensuredFor = useRef<number | null>(null)
  useEffect(() => {
    if (ensuredFor.current === idNota) return
    ensuredFor.current = idNota
    ensureSubnotaCapitalSocial(idNota).then(refreshSubnotas)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idNota])

  const subCap = subnotas.find(s => s.tipo === 'capital_social')
  const textoSubnotas = subnotas.filter(s => s.tipo === 'texto')

  return (
    <div className="space-y-6">
      {subCap && (
        <CapitalSocialBlock
          subnota={subCap}
          idNota={idNota}
          contasPL={contasPL}
          linhas={linhas}
          bItemsFinal={bItemsFinal}
          refConfigId={config?.id_class_ref_capital ?? null}
          onLinhasChanged={() => { refreshLinhas(); refreshDados() }}
          onConfigChanged={() => { qc.invalidateQueries({ queryKey: ['nota_pl_config', idNota] }); refreshDados() }}
          onTextoSaved={() => { refreshSubnotas(); refreshDados() }}
        />
      )}

      {/* Outras sub-notas de texto */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-gray-700 flex-1">Outras sub-notas (texto)</p>
          <button
            onClick={async () => { await addSubnotaTextoPl(idNota, 'Nova sub-nota', subnotas.length + 1); refreshSubnotas() }}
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
            onRemove={async () => { await removeSubnotaPl(sn.id); refreshSubnotas() }}
          />
        ))}
      </div>

      {/* Prévia */}
      <div className="rounded-lg border border-gray-200 p-4">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Prévia (como sairá no relatório)</p>
        <NotaPlView idNota={idNota} params={params} bItemsFinal={bItemsFinal} />
      </div>
    </div>
  )
}

// ── Sub-nota Capital Social (antes → picker/tabela + conferência → depois) ─────

interface CapitalSocialBlockProps {
  subnota: NotaPlSubnota
  idNota: number
  contasPL: ContaPlOpt[]
  linhas: NotaPlLinha[]
  bItemsFinal: BalanceteItem[]
  refConfigId: number | null
  onLinhasChanged: () => void
  onConfigChanged: () => void
  onTextoSaved: () => void
}

function CapitalSocialBlock({
  subnota, idNota, contasPL, linhas, bItemsFinal, refConfigId,
  onLinhasChanged, onConfigChanged, onTextoSaved,
}: CapitalSocialBlockProps) {
  const [antes, setAntes] = useState(subnota.texto_antes ?? '')
  const [depois, setDepois] = useState(subnota.texto_depois ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function agendarSave(campos: { texto_antes?: string; texto_depois?: string }) {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { saveSubnotaCamposPl(subnota.id, campos).then(onTextoSaved) }, 900)
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const bMap = useMemo(() => new Map(bItemsFinal.map(b => [b.conta, b.saldo_atual])), [bItemsFinal])
  const descMap = useMemo(() => new Map(contasPL.map(c => [c.conta, c.desc_conta])), [contasPL])

  const valorDe = (conta: string) => bMap.get(conta) ?? 0
  const totalQuotas = linhas.reduce((a, l) => a + l.quotas, 0)
  const totalPercentual = linhas.reduce((a, l) => a + l.percentual, 0)
  const totalValor = linhas.reduce((a, l) => a + valorDe(l.conta), 0)

  // conferência instantânea (soma das contas selecionadas vs. referência de Capital Social)
  const refs = useMemo(() => linhasRefPl(contasPL, bItemsFinal), [contasPL, bItemsFinal])
  const ref = resolverRefCapital(refs, refConfigId)
  const referencia = ref?.total ?? 0
  const diff = totalValor - referencia

  const refIdEfetivo = ref?.idClassBpDre ?? ''
  async function handleRefChange(v: string) {
    await saveConfigPl(idNota, v === '' ? null : Number(v))
    onConfigChanged()
  }

  return (
    <div className="rounded-lg border border-gray-200 p-4 space-y-3">
      <h4 className="text-sm font-semibold text-gray-800">Capital social</h4>

      <div>
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Texto antes do quadro</p>
        <RichTextEditor value={antes} onChange={v => { setAntes(v); agendarSave({ texto_antes: v, texto_depois: depois }) }} placeholder="Digite o texto…" />
      </div>

      {/* Tabela editável de sócios (contas PL) */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-gray-500 border-b border-gray-200">
              <th className="text-left font-medium px-2 py-1.5">Sócio</th>
              <th className="text-right font-medium px-2 py-1.5 w-40">Quotas</th>
              <th className="text-right font-medium px-2 py-1.5 w-28">%</th>
              <th className="text-right font-medium px-2 py-1.5 w-40">Valor (R$)</th>
              <th className="w-8"></th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(l => (
              <LinhaRow
                key={l.id}
                linha={l}
                desc={descMap.get(l.conta) ?? l.conta}
                valor={valorDe(l.conta)}
                onChanged={onLinhasChanged}
              />
            ))}
            {linhas.length > 0 && (
              <tr className="border-t border-gray-200 font-semibold text-gray-800">
                <td className="px-2 py-1.5">Total</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtQuotas(totalQuotas)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtPercent(totalPercentual)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{fmtMoeda(totalValor)}</td>
                <td></td>
              </tr>
            )}
          </tbody>
        </table>
        {linhas.length === 0 && <p className="text-xs text-gray-400 py-2">Nenhuma conta do PL selecionada. Busque abaixo.</p>}
      </div>

      <ContasPlPicker
        contasPL={contasPL}
        selecionadas={new Set(linhas.map(l => l.conta))}
        bMap={bMap}
        onAdd={async conta => { await addLinhaPl(idNota, conta, linhas.length + 1); onLinhasChanged() }}
      />

      {/* Conferência */}
      <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 space-y-2">
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex-1">Conferência</p>
          <label className="text-xs text-gray-500">Referência:</label>
          <select
            value={refIdEfetivo}
            onChange={e => handleRefChange(e.target.value)}
            className="border border-gray-300 rounded-lg px-2 py-1 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 max-w-[240px]"
          >
            <option value="">— automática (por nome) —</option>
            {refs.map(r => <option key={r.idClassBpDre} value={r.idClassBpDre}>{r.descBpDre}</option>)}
          </select>
        </div>
        <div className="flex justify-between text-xs text-gray-600">
          <span>Soma das contas selecionadas</span>
          <span className="font-mono">{fmtMoeda(totalValor)}</span>
        </div>
        <div className="flex justify-between text-xs text-gray-600">
          <span>Referência{ref?.descBpDre ? ` (${ref.descBpDre})` : ''}</span>
          <span className="font-mono">{fmtMoeda(referencia)}</span>
        </div>
        <div className="flex justify-between text-xs font-semibold">
          <span className="text-gray-700">Diferença</span>
          <span className={`font-mono ${difCls(diff)}`}>{fmtMoeda(diff)}</span>
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Texto depois do quadro</p>
        <RichTextEditor value={depois} onChange={v => { setDepois(v); agendarSave({ texto_antes: antes, texto_depois: v }) }} placeholder="Digite o texto…" />
      </div>
    </div>
  )
}

// ── Linha editável (quotas / % / valor) ───────────────────────────────────────

function LinhaRow({ linha, desc, valor, onChanged }: { linha: NotaPlLinha; desc: string; valor: number; onChanged: () => void }) {
  const [quotas, setQuotas] = useState<string | null>(null)
  const [perc, setPerc] = useState<string | null>(null)

  async function salvarQuotas(raw: string) {
    setQuotas(null)
    const v = parseNum(raw)
    if (v !== linha.quotas) { await saveLinhaPl(linha.id, { quotas: v }); onChanged() }
  }
  async function salvarPerc(raw: string) {
    setPerc(null)
    const v = parseNum(raw)
    if (v !== linha.percentual) { await saveLinhaPl(linha.id, { percentual: v }); onChanged() }
  }
  async function handleRemove() { await removeLinhaPl(linha.id); onChanged() }

  return (
    <tr className="border-b border-gray-50 text-gray-800">
      <td className="px-2 py-1">{desc}</td>
      <td className="px-1 py-0.5">
        <input
          type="text"
          value={quotas ?? fmtQuotas(linha.quotas)}
          onChange={e => setQuotas(e.target.value)}
          onBlur={e => salvarQuotas(e.target.value)}
          className="w-full text-right font-mono border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="0"
        />
      </td>
      <td className="px-1 py-0.5">
        <input
          type="text"
          value={perc ?? fmtPercent(linha.percentual)}
          onChange={e => setPerc(e.target.value)}
          onBlur={e => salvarPerc(e.target.value)}
          className="w-full text-right font-mono border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="0,00"
        />
      </td>
      <td className="px-2 py-1 text-right font-mono text-gray-600">{fmtMoeda(valor)}</td>
      <td className="px-1 py-1 text-right">
        <button onClick={handleRemove} className="text-gray-300 hover:text-red-500 p-0.5" title="Remover conta"><X size={14} /></button>
      </td>
    </tr>
  )
}

// ── Picker de contas do subgrupo PL ───────────────────────────────────────────

function ContasPlPicker({ contasPL, selecionadas, bMap, onAdd }: {
  contasPL: ContaPlOpt[]
  selecionadas: Set<string>
  bMap: Map<string, number>
  onAdd: (conta: string) => void
}) {
  const [busca, setBusca] = useState('')

  const resultados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (q === '') return []
    return contasPL
      .filter(c => !selecionadas.has(c.conta))
      .filter(c => c.conta.toLowerCase().includes(q) || c.desc_conta.toLowerCase().includes(q) || c.descBpDre.toLowerCase().includes(q))
      .slice(0, 20)
  }, [busca, contasPL, selecionadas])

  return (
    <div>
      <input
        type="text"
        value={busca}
        onChange={e => setBusca(e.target.value)}
        placeholder="Buscar conta do PL por código ou descrição…"
        className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {resultados.length > 0 && (
        <div className="mt-1 border border-gray-100 rounded-lg divide-y divide-gray-50 max-h-52 overflow-y-auto">
          {resultados.map(c => (
            <div key={c.conta} className="flex items-center gap-2 px-3 py-1.5 text-sm">
              <span className="font-mono text-gray-700">{c.conta}</span>
              <span className="text-gray-600 text-xs flex-1 truncate">{c.desc_conta}</span>
              <span className="font-mono text-xs text-gray-400">{fmtMoeda(bMap.get(c.conta) ?? 0)}</span>
              <button onClick={() => { onAdd(c.conta); setBusca('') }} className="flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100">
                <Plus size={12} /> Adicionar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Sub-nota de texto livre ───────────────────────────────────────────────────

function SubnotaTextoEditor({ subnota, onSaved, onRemove }: { subnota: NotaPlSubnota; onSaved: () => void; onRemove: () => void }) {
  const [titulo, setTitulo] = useState(subnota.titulo ?? '')
  const [texto, setTexto] = useState(subnota.texto_antes ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function agendarSave(campos: { titulo?: string; texto_antes?: string }) {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { saveSubnotaCamposPl(subnota.id, campos).then(onSaved) }, 900)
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
