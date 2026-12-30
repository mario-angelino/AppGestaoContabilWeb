import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Printer, ClipboardCheck } from 'lucide-react'
import { MESES } from '../../lib/dfUtils'
import { type TipoDF, balanceteParaPeriodo, fetchBalancetesEmpresa } from '../../lib/dfData'
import { usePerfil } from '../../lib/usePerfil'
import { fetchNotasExplicativasBpDre } from '../../lib/notasExplicativasData'
import { useDFsContext } from './DFsContext'
import DemonstracaoView from './DemonstracaoView'
import DMPLView from './DMPLView'
import DFCView from './DFCView'
import { useDMPL } from './useDMPL'
import { useDFC } from './useDFC'
import ImprimirModal from './ImprimirModal'
import CheckSaldosNEsModal from './CheckSaldosNEsModal'

const TIPOS: { value: TipoDF; label: string; disabled?: boolean }[] = [
  { value: 'DRE', label: 'DRE' },
  { value: 'BP', label: 'Balanço Patrimonial' },
  { value: 'DRA', label: 'DRA' },
  { value: 'DMPL', label: 'DMPL' },
  { value: 'DFC', label: 'DFC' },
]

export default function Demonstracoes() {
  const { params, resultado } = useDFsContext()
  const [tipo, setTipo] = useState<TipoDF>('DRE')
  const [showImprimir, setShowImprimir] = useState(false)
  const [showCheck, setShowCheck] = useState(false)
  const { isInterno } = usePerfil()

  // ── período de partida (só DMPL/DFC): opcional, anterior ao período inicial ──
  const base = resultado?.params ?? null
  const empresaId = base?.empresa.id ?? null
  const { data: balancetes = [] } = useQuery({
    queryKey: ['df_balancetes', empresaId],
    enabled: empresaId != null,
    queryFn: () => fetchBalancetesEmpresa(empresaId!),
  })
  const p1 = base?.periodo1 ?? null
  const opcoesPartida = p1 ? balancetes.filter(b => b.ano * 100 + b.mes < p1.ano * 100 + p1.mes) : []
  // sugestão: dezembro do ano anterior ao período inicial, se houver balancete
  const sugestao = p1 ? opcoesPartida.find(b => b.mes === 12 && b.ano === p1.ano - 1)?.id ?? null : null
  const chaveBusca = base ? `${base.empresa.id}|${p1?.balanceteId}|${base.periodo2.balanceteId}` : ''
  const [escolhaPartida, setEscolhaPartida] = useState<{ chave: string; id: number | null } | null>(null)
  const partidaId = escolhaPartida?.chave === chaveBusca ? escolhaPartida.id : sugestao
  const balPartida = opcoesPartida.find(b => b.id === partidaId)
  const partida = useMemo(() => (balPartida ? balanceteParaPeriodo(balPartida) : null), [balPartida])
  const usaPartida = tipo === 'DMPL' || tipo === 'DFC'

  // a DFC usa a DMPL (resultado e movimentações do PL de cada trecho)
  const dmplHook = useDMPL(base, resultado, partida, usaPartida || showImprimir)
  const dfcHook = useDFC(dmplHook.periodos, dmplHook.trechos, dmplHook.dmpl, tipo === 'DFC' || showImprimir)

  // DFC: avisa se a nota "Imobilizado" (que monta o mapa) não existe no período final
  const qNotas = useQuery({
    queryKey: ['notas_explicativas', empresaId, base?.periodo2.ano, base?.periodo2.mes],
    enabled: tipo === 'DFC' && !!base,
    queryFn: () => fetchNotasExplicativasBpDre(base!.empresa.id, base!.periodo2.ano, base!.periodo2.mes),
  })
  const semNotaImob = tipo === 'DFC' && !!qNotas.data && !qNotas.data.some(n => n.tipo === 'imobilizado')

  const paramsComTipo = useMemo(
    () => (params ? { ...params, tipo } : null),
    [params, tipo],
  )

  if (!paramsComTipo || !resultado) {
    return (
      <p className="text-sm text-gray-400 text-center py-20">
        Selecione os filtros e clique em "Buscar" para visualizar a demonstração.
      </p>
    )
  }

  const { dfFinal, dfInicial } = resultado

  return (
    <div>
      {/* Seletor de tipo + botões */}
      <div className="flex items-center gap-3 mb-6">
        <select
          value={tipo}
          onChange={e => setTipo(e.target.value as TipoDF)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          {TIPOS.map(t => (
            <option key={t.value} value={t.value} disabled={t.disabled}>{t.label}</option>
          ))}
        </select>

        {usaPartida && (
          <label className="flex items-center gap-2 text-sm text-gray-600">
            Período de partida
            <select
              value={partidaId ?? ''}
              onChange={e => setEscolhaPartida({ chave: chaveBusca, id: e.target.value === '' ? null : Number(e.target.value) })}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              title="Opcional: abre a DMPL e a DFC com mais um período antes do inicial"
            >
              <option value="">Nenhum</option>
              {opcoesPartida.map(b => (
                <option key={b.id} value={b.id}>{MESES[b.mes - 1]}/{b.ano}</option>
              ))}
            </select>
          </label>
        )}

        <button
          onClick={() => setShowImprimir(true)}
          className="flex items-center gap-2 border border-gray-300 text-gray-700 px-5 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
        >
          <Printer size={16} />
          Imprimir
        </button>

        <button
          onClick={() => setShowCheck(true)}
          disabled={tipo !== 'DRE' && tipo !== 'BP'}
          className="flex items-center gap-2 border border-gray-300 text-gray-700 px-5 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <ClipboardCheck size={16} />
          Check saldos NEs
        </button>

        {semNotaImob && (
          <span className="text-sm font-medium text-red-600">Mapa do imobilizado não montado ainda para o período selecionado</span>
        )}
      </div>

      {tipo === 'DMPL' ? (
        <DMPLView
          dmpl={dmplHook.dmpl}
          trechos={dmplHook.trechos}
          carregando={dmplHook.carregando}
          erro={dmplHook.erro}
          podeEditar={isInterno}
        />
      ) : tipo === 'DFC' ? (
        <DFCView
          dfc={dfcHook.dfc}
          trechos={dmplHook.trechos}
          ajustes={dfcHook.ajustes}
          carregando={dmplHook.carregando || dfcHook.carregando}
          erro={dmplHook.erro ?? dfcHook.erro}
          podeEditar={isInterno}
        />
      ) : (
        <DemonstracaoView
          tipo={tipo}
          params={paramsComTipo}
          dfFinal={dfFinal}
          dfInicial={dfInicial}
        />
      )}

      {showImprimir && (
        <ImprimirModal
          params={paramsComTipo}
          dfFinal={dfFinal}
          dfInicial={dfInicial}
          tipoAtual={tipo}
          dmpl={dmplHook.dmpl}
          dmplCarregando={dmplHook.carregando}
          dfc={dfcHook.dfc}
          dfcCarregando={dmplHook.carregando || dfcHook.carregando}
          onClose={() => setShowImprimir(false)}
        />
      )}

      {showCheck && (tipo === 'DRE' || tipo === 'BP') && (
        <CheckSaldosNEsModal
          params={paramsComTipo}
          dfFinal={dfFinal}
          dfInicial={dfInicial}
          tipoAtual={tipo}
          onClose={() => setShowCheck(false)}
        />
      )}
    </div>
  )
}
