import { useState } from 'react'
import { X, Printer } from 'lucide-react'
import { type CalcDFResult } from '../../lib/dfUtils'
import { type DFParams, type TipoDF } from '../../lib/dfData'
import { gerarDFsPdf } from '../../lib/gerarDFpdf'
import { gerarDFsDocx } from '../../lib/gerarDFdocx'
import type { DMPLResult } from '../../lib/dmpl'
import type { DFCResult } from '../../lib/dfc'
import type { Divergencia, Escala } from '../../lib/arredondamento'
import { prepararDFs } from '../../lib/integridadeImpressao'
import { OpcoesEscala, RelatorioDivergencias } from './IntegridadeImpressao'

interface ImprimirModalProps {
  params: DFParams
  dfFinal: CalcDFResult
  dfInicial?: CalcDFResult
  tipoAtual: TipoDF
  /** DMPL já montada na tela (com o período de partida escolhido) */
  dmpl: DMPLResult | null
  dmplCarregando: boolean
  /** DFC já montada na tela (mesmos trechos da DMPL) */
  dfc: DFCResult | null
  dfcCarregando: boolean
  onClose: () => void
}

// na ordem do índice do modelo
const TIPOS_DISPONIVEIS: { value: TipoDF; label: string; disabled?: boolean }[] = [
  { value: 'BP', label: 'Balanço Patrimonial' },
  { value: 'DRE', label: 'DRE — Demonstração do Resultado do Exercício' },
  { value: 'DRA', label: 'DRA — Demonstração do Resultado Abrangente' },
  { value: 'DMPL', label: 'DMPL — Demonstração da Mutação do Patrimônio Líquido' },
  { value: 'DFC', label: 'DFC — Demonstração do Fluxo de Caixa' },
]

export default function ImprimirModal({ params, dfFinal, dfInicial, tipoAtual, dmpl, dmplCarregando, dfc, dfcCarregando, onClose }: ImprimirModalProps) {
  const [selecionados, setSelecionados] = useState<Set<TipoDF>>(
    new Set([tipoAtual])
  )
  const esperandoDmpl = selecionados.has('DMPL') && !dmpl
  const esperandoDfc = selecionados.has('DFC') && !dfc
  const [formato, setFormato] = useState<'pdf' | 'docx'>('pdf')
  const [escala, setEscala] = useState<Escala>('mil')  // o modelo usa milhares de reais
  const [divergencias, setDivergencias] = useState<Divergencia[]>([])
  const [gerando, setGerando] = useState(false)

  function toggle(tipo: TipoDF) {
    setDivergencias([])
    setSelecionados(prev => {
      const next = new Set(prev)
      if (next.has(tipo)) next.delete(tipo)
      else next.add(tipo)
      return next
    })
  }

  async function handleImprimir() {
    setGerando(true)
    setDivergencias([])
    try {
      // colunas: período mais antigo primeiro
      const comInicial = !!(params.periodo1 && dfInicial)
      const dfs = comInicial ? [dfInicial!, dfFinal] : [dfFinal]
      const pers = comInicial ? [params.periodo1!, params.periodo2] : [params.periodo2]
      // arredondamento único + conferência de todas as DFs (impressas ou não); divergência bloqueia
      const { divergencias: divs, ajustadas } = prepararDFs(escala, dfs, pers, dmpl, dfc)
      if (!ajustadas) { setDivergencias(divs); return }
      // mais de uma DF: um arquivo só, com capa e índice
      const extras = { dmpl: ajustadas.dmpl, dfc: ajustadas.dfc }
      if (formato === 'pdf') await gerarDFsPdf(params, ajustadas.dfs, selecionados, escala, extras)
      else await gerarDFsDocx(params, ajustadas.dfs, selecionados, escala, extras)
      onClose()
    } finally {
      setGerando(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg mx-4">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-800">Imprimir demonstrações</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-4 space-y-5">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Demonstrações</p>
            <div className="space-y-2">
              {TIPOS_DISPONIVEIS.map(t => (
                <label key={t.value} className={`flex items-center gap-2.5 text-sm ${t.disabled ? 'text-gray-400' : 'text-gray-700 cursor-pointer'}`}>
                  <input
                    type="checkbox"
                    checked={selecionados.has(t.value)}
                    disabled={t.disabled}
                    onChange={() => toggle(t.value)}
                    className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:opacity-50"
                  />
                  {t.label}
                </label>
              ))}
            </div>
            {selecionados.size > 1 && (
              <p className="text-xs text-gray-500 mt-2">Sai um arquivo só, com capa e índice.</p>
            )}
            {esperandoDmpl && (
              <p className="text-xs text-amber-700 mt-2">
                {dmplCarregando ? 'Montando a DMPL…' : 'A DMPL não pôde ser montada: abra-a na tela para ver o motivo.'}
              </p>
            )}
            {esperandoDfc && (
              <p className="text-xs text-amber-700 mt-2">
                {dfcCarregando ? 'Montando a DFC…' : 'A DFC não pôde ser montada: abra-a na tela para ver o motivo.'}
              </p>
            )}
            {selecionados.has('DFC') && dfc && dfc.diferenca.some(v => Math.abs(v) >= 0.005) && (
              <p className="text-xs text-amber-700 mt-2">A DFC não fecha com a variação do caixa em algum trecho: confira na tela antes de imprimir.</p>
            )}
            {selecionados.has('DMPL') && dmpl && dmpl.trechos.some(t => t.temOutras) && (
              <p className="text-xs text-amber-700 mt-2">A DMPL tem variação não explicada: sai como "Outras movimentações".</p>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Formato</p>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input type="radio" name="formato" checked={formato === 'pdf'} onChange={() => setFormato('pdf')} className="w-4 h-4 text-blue-600 focus:ring-blue-500" />
                PDF
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input type="radio" name="formato" checked={formato === 'docx'} onChange={() => setFormato('docx')} className="w-4 h-4 text-blue-600 focus:ring-blue-500" />
                Word (.docx)
              </label>
              <OpcoesEscala escala={escala} onChange={e => { setEscala(e); setDivergencias([]) }} />
            </div>
          </div>

          <RelatorioDivergencias divergencias={divergencias} />
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3">
          <button onClick={onClose} className="border border-gray-300 text-gray-700 rounded-lg px-4 py-2 text-sm hover:bg-gray-50 transition-colors">
            Cancelar
          </button>
          <button
            onClick={handleImprimir}
            disabled={selecionados.size === 0 || gerando || esperandoDmpl || esperandoDfc}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {gerando ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Gerando…
              </>
            ) : (
              <>
                <Printer size={16} />
                Imprimir
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
