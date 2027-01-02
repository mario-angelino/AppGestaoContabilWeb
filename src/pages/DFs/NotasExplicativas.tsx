import { useState, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Save, Plus, Pencil, X, Copy, Building2, Trash2, Printer, AlertTriangle, ChevronUp, ChevronDown } from 'lucide-react'
import { chaveOrdemLinha, computeNotaQuadros, computeQuadroLivre, calcularDF, podeAgruparCNC, podeAgruparAP, montarQuadroAgrupado, MESES, type PlanoItem, type BpDreSubgrupoLink, type NotaWrapper, type NotaCampo, type NotaCampoOperando, type LinhaLivre, type ModoAgrupamento } from '../../lib/dfUtils'
import { fetchLinks, type DFParams, type BalanceteItem } from '../../lib/dfData'
import {
  fetchNotasExplicativasBpDre, fetchNotaItens, fetchClassNotasExplicativas, fetchClassBpDres,
  saveNotaCampos, saveModoAgrupamento, saveMostrarSinais, upsertNotaExplicativaBpDre, criarNotaTexto, criarNotaEspecial,
  fetchPeriodosDisponiveis, clonarNotaParaPeriodo, fetchEmpresasAtivas, excluirNotaExplicativaBpDre, criarNotaQuadroLivre,
  fetchNotaWrappers, fetchWrappersSelecionados, fetchWrappersSelecionadosBatch, setLinhasQuadro, mapaOrdemQuadro,
  fetchNotaCampos, fetchNotaCamposByNotas, addNotaCampo, updateNotaCampo, removeNotaCampo, setNotaCampoOperandos,
  fetchNotaBpDreItens,
  fetchLinhasQuadroLivre, fetchLinhasQuadroLivreByNotas, setLinhasQuadroLivre,
  TIPOS_ESPECIAIS,
  type TipoNotaEspecial,
  type NotaExplicativaBpDre, type NotaExplicativaBpDreItem, type LinhaOrdemQuadro, type ClassNotaExplicativaOpt, type ClassBpDreOpt,
} from '../../lib/notasExplicativasData'
import { type NotaParaImpressao } from '../../lib/gerarNotasExport'
import NotaQuadroView, { ResumoAtivoPassivo } from './NotaQuadroView'
import MapaImobView from './MapaImobView'
import NotaDetalheModal from './NotaDetalheModal'
import { blocoComoQuadro, fetchDetalhesNotas, linhaDetalhavel, montarDetalhes, type BlocoDetalhe, type CtxDetalhe, type DetalheGravado, type LinhaDetalhavel } from '../../lib/notaDetalhe'
import type { NotaQuadro, NotaQuadroLinha } from '../../lib/dfUtils'
import { useMapaImob } from './useMapaImob'
import NotaQuadroAgrupadoView from './NotaQuadroAgrupadoView'
import ImprimirNotasModal from './ImprimirNotasModal'
import RichTextEditor from '../../components/RichTextEditor'
import NotaInvestEditor from './NotaInvestEditor'
import NotaPlEditor from './NotaPlEditor'
import { useDFsContext } from './DFsContext'
import { useGrupoId } from '../../contexts/GrupoContext'
import { CARTAO, BOTAO_SECUNDARIO, SELECT_FILTRO } from '../../components/pagina'
import { usePerfil } from '../../lib/usePerfil'

interface Resultado {
  params: DFParams
  planoItensFinal: PlanoItem[]
  bItemsFinal: BalanceteItem[]
  planoItensInicial?: PlanoItem[]
  bItemsInicial?: BalanceteItem[]
}

export default function NotasExplicativas() {
  const { params, resultado: ctx } = useDFsContext()

  if (!params || !ctx) {
    return (
      <p className="text-sm text-gray-400 text-center py-20">
        Selecione os filtros e clique em "Buscar" para visualizar as notas explicativas.
      </p>
    )
  }

  const resultado: Resultado = {
    params,
    bItemsFinal: ctx.bItemsFinal,
    planoItensFinal: ctx.planoItensFinal,
    bItemsInicial: ctx.bItemsInicial,
    planoItensInicial: ctx.planoItensInicial,
  }

  return <NotasContent resultado={resultado} />
}

function NotasContent({ resultado }: { resultado: Resultado }) {
  const { params, planoItensFinal, bItemsFinal, planoItensInicial, bItemsInicial } = resultado
  const idEmpresa = params.empresa.id
  const ano = params.periodo2.ano
  const mes = params.periodo2.mes
  const queryClient = useQueryClient()
  const idGrupo = useGrupoId()
  // cliente só consulta e imprime: sem editar, copiar, excluir nem criar notas
  const { isInterno } = usePerfil()

  const { data: notas = [], isLoading: loadingNotas } = useQuery({
    queryKey: ['notas_explicativas', idEmpresa, ano, mes],
    queryFn: () => fetchNotasExplicativasBpDre(idEmpresa, ano, mes),
  })

  const idsNota = notas.map(n => n.id)
  const { data: itens = [] } = useQuery({
    queryKey: ['notas_explicativas_itens', idsNota],
    queryFn: () => fetchNotaItens(idsNota),
    enabled: idsNota.length > 0,
  })

  const { data: classNotas = [] } = useQuery({
    queryKey: ['class_notas_explicativas', idGrupo],
    queryFn: () => fetchClassNotasExplicativas(idGrupo),
  })

  const { data: classBpDres = [] } = useQuery({
    queryKey: ['class_bp_dres'],
    queryFn: fetchClassBpDres,
  })

  const { data: links = [] } = useQuery({
    queryKey: ['class_bp_dre_subgrupo_links'],
    queryFn: fetchLinks,
  })

  const { data: wrappers = [] } = useQuery({
    queryKey: ['nota_wrapper', idGrupo],
    queryFn: () => fetchNotaWrappers(idGrupo),
  })

  const { data: wrapperSelBatch = [] } = useQuery({
    queryKey: ['nota_wrappers_selecionados_batch', idsNota],
    queryFn: () => fetchWrappersSelecionadosBatch(idsNota),
    enabled: idsNota.length > 0,
  })

  // notaId → Set<wrapperId>
  const wrapperSelPorNota = new Map<number, Set<number>>()
  for (const row of wrapperSelBatch) {
    if (!wrapperSelPorNota.has(row.id_nota_explicativa_bp_dre))
      wrapperSelPorNota.set(row.id_nota_explicativa_bp_dre, new Set())
    wrapperSelPorNota.get(row.id_nota_explicativa_bp_dre)!.add(row.id_nota_wrapper)
  }

  const { data: camposPorNota = new Map<number, NotaCampo[]>() } = useQuery({
    queryKey: ['nota_campos_batch', idsNota],
    queryFn: () => fetchNotaCamposByNotas(idsNota),
    enabled: idsNota.length > 0,
  })

  const { data: linhasLivrePorNota = new Map<number, LinhaLivre[]>() } = useQuery({
    queryKey: ['nota_linhas_livre_batch', idsNota],
    queryFn: () => fetchLinhasQuadroLivreByNotas(idsNota),
    enabled: idsNota.length > 0,
  })

  const { data: detalhesTodos = [] } = useQuery({
    queryKey: ['nota_detalhe', idsNota],
    queryFn: () => fetchDetalhesNotas(idsNota),
    enabled: idsNota.length > 0,
  })

  const [novaCapaId, setNovaCapaId] = useState<number | ''>('')
  const [criando, setCriando] = useState(false)
  const [mostrarCriarQuadro, setMostrarCriarQuadro] = useState(false)

  const [tituloTexto, setTituloTexto] = useState('')
  const [criandoTexto, setCriandoTexto] = useState(false)
  const [mostrarCriarTexto, setMostrarCriarTexto] = useState(false)

  const [tituloQuadroLivre, setTituloQuadroLivre] = useState('')
  const [criandoQuadroLivre, setCriandoQuadroLivre] = useState(false)
  const [mostrarCriarQuadroLivre, setMostrarCriarQuadroLivre] = useState(false)

  const [mostrarCriarEspecial, setMostrarCriarEspecial] = useState(false)
  const [tipoEspecial, setTipoEspecial] = useState<TipoNotaEspecial | ''>('')
  const [criandoEspecial, setCriandoEspecial] = useState(false)

  const [editandoId, setEditandoId] = useState<number | null>(null)
  const [imprimindo, setImprimindo] = useState(false)

  const bpDresDisponiveis = classBpDres.filter(c => !notas.some(n => n.id_class_bp_dre === c.id))
  const tiposEspeciaisDisponiveis = (Object.entries(TIPOS_ESPECIAIS) as [TipoNotaEspecial, string][])
    .filter(([tipo]) => !notas.some(n => n.tipo === tipo))

  // ordem escolhida das linhas do quadro comum (class_ne + wrappers), por nota
  const ordemPorNota = new Map<number, Map<string, number>>()
  for (const id of idsNota) {
    const m = mapaOrdemQuadro(
      itens.filter(i => i.id_nota_explicativa_bp_dre === id),
      wrapperSelBatch.filter(w => w.id_nota_explicativa_bp_dre === id),
    )
    if (m.size > 0) ordemPorNota.set(id, m)
  }

  const itensPorNota = new Map<number, number[]>()
  for (const item of itens) {
    if (!itensPorNota.has(item.id_nota_explicativa_bp_dre)) itensPorNota.set(item.id_nota_explicativa_bp_dre, [])
    itensPorNota.get(item.id_nota_explicativa_bp_dre)!.push(item.id_class_nota_explicativa)
  }

  const resultadoDreFinal = useMemo(
    () => calcularDF(bItemsFinal, planoItensFinal, links).totalResultado,
    [bItemsFinal, planoItensFinal, links],
  )
  const resultadoDreInicial = useMemo(
    () => (planoItensInicial && bItemsInicial ? calcularDF(bItemsInicial, planoItensInicial, links).totalResultado : 0),
    [bItemsInicial, planoItensInicial, links],
  )
  const nomesNe = useMemo(() => new Map(classNotas.map(c => [c.id, c.desc_ne])), [classNotas])
  const nomesBp = useMemo(() => new Map(classBpDres.map(c => [c.id, c.desc_bp_dre])), [classBpDres])

  const notasParaImpressao: NotaParaImpressao[] = notas.map(nota => {
    const quadroLivre = nota.tipo === 'quadro' && nota.id_class_bp_dre == null
    const allowedSubgrupoIds = quadroLivre ? undefined : new Set(
      links.filter(l => l.id_class_bp_dre === nota.id_class_bp_dre).map(l => l.id_class_subgrupo)
    )
    const wrapperIdsSelecionados = wrapperSelPorNota.get(nota.id) ?? new Set<number>()
    const wrappersDaNota = wrappers.filter(v => wrapperIdsSelecionados.has(v.id))
    const quadros = quadroLivre
      ? computeQuadroLivre(
          linhasLivrePorNota.get(nota.id) ?? [],
          planoItensFinal, bItemsFinal,
          planoItensInicial, bItemsInicial,
          camposPorNota.get(nota.id) ?? [],
          nota.fl_mostrar_sinais,
          resultadoDreFinal,
          resultadoDreInicial,
          nomesNe,
          nomesBp,
        )
      : nota.tipo === 'quadro'
      ? computeNotaQuadros(
          itensPorNota.get(nota.id) ?? [],
          planoItensFinal, bItemsFinal,
          planoItensInicial, bItemsInicial,
          allowedSubgrupoIds,
          wrappersDaNota,
          nota.id_class_bp_dre ?? undefined,
          camposPorNota.get(nota.id) ?? [],
          nota.fl_mostrar_sinais,
          resultadoDreFinal,
          resultadoDreInicial,
          ordemPorNota.get(nota.id),
        )
      : []
    const modoNota: ModoAgrupamento = nota.fl_agrupar ? 'cnc' : nota.fl_agrupar_ap ? 'ap' : 'nenhum'
    const agrupado = (modoNota === 'cnc' && podeAgruparCNC(quadros)) || (modoNota === 'ap' && podeAgruparAP(quadros))
    const det = montarDetalhes(quadros, detalhesTodos.filter(d => d.idNota === nota.id), {
      planoItensFinal, bItemsFinal, planoItensInicial, bItemsInicial,
      wrappers: wrappersDaNota, allowedBpDreId: nota.id_class_bp_dre ?? undefined,
    }, agrupado)
    return {
      id: nota.id,
      numeroNota: nota.numero_nota,
      detalhes: det.blocos,
      titulo: nota.tipo === 'quadro' ? (nota.class_bp_dre?.desc_bp_dre ?? nota.titulo ?? `Nota #${nota.id}`) : (nota.titulo ?? `Nota #${nota.id}`),
      tipo: nota.tipo,
      textoAntes: nota.texto_antes ?? '',
      textoDepois: nota.texto_depois ?? '',
      quadros: det.quadros,
      modoAgrupamento: modoNota,
      idClassBpDre: nota.id_class_bp_dre,
      campos: camposPorNota.get(nota.id) ?? [],
      mostrarSinais: nota.fl_mostrar_sinais,
    }
  })

  async function handleCriarCapa() {
    if (!novaCapaId) return
    setCriando(true)
    try {
      const nova = await upsertNotaExplicativaBpDre(Number(novaCapaId), idEmpresa, ano, mes)
      setNovaCapaId('')
      setMostrarCriarQuadro(false)
      await queryClient.invalidateQueries({ queryKey: ['notas_explicativas', idEmpresa, ano, mes] })
      setEditandoId(nova.id)
    } finally {
      setCriando(false)
    }
  }

  async function handleCriarQuadroLivre() {
    if (!tituloQuadroLivre.trim()) return
    setCriandoQuadroLivre(true)
    try {
      const nova = await criarNotaQuadroLivre(idEmpresa, ano, mes, tituloQuadroLivre.trim())
      setTituloQuadroLivre('')
      setMostrarCriarQuadroLivre(false)
      await queryClient.invalidateQueries({ queryKey: ['notas_explicativas', idEmpresa, ano, mes] })
      setEditandoId(nova.id)
    } finally {
      setCriandoQuadroLivre(false)
    }
  }

  async function handleCriarTexto() {
    if (!tituloTexto.trim()) return
    setCriandoTexto(true)
    try {
      const nova = await criarNotaTexto(idEmpresa, ano, mes, tituloTexto.trim())
      setTituloTexto('')
      setMostrarCriarTexto(false)
      await queryClient.invalidateQueries({ queryKey: ['notas_explicativas', idEmpresa, ano, mes] })
      setEditandoId(nova.id)
    } finally {
      setCriandoTexto(false)
    }
  }

  async function handleCriarEspecial() {
    if (!tipoEspecial) return
    setCriandoEspecial(true)
    try {
      const nova = await criarNotaEspecial(tipoEspecial, idEmpresa, ano, mes)
      setTipoEspecial('')
      setMostrarCriarEspecial(false)
      await queryClient.invalidateQueries({ queryKey: ['notas_explicativas', idEmpresa, ano, mes] })
      setEditandoId(nova.id)
    } finally {
      setCriandoEspecial(false)
    }
  }

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['notas_explicativas'] })
    queryClient.invalidateQueries({ queryKey: ['notas_explicativas_itens'] })
    queryClient.invalidateQueries({ queryKey: ['nota_detalhe'] })
    queryClient.invalidateQueries({ queryKey: ['nota_wrappers_selecionados_batch'] })
    queryClient.invalidateQueries({ queryKey: ['nota_wrappers_selecionados'] })
    // batches usados na montagem da impressão (quadro livre + campos calculados)
    queryClient.invalidateQueries({ queryKey: ['nota_linhas_livre_batch'] })
    queryClient.invalidateQueries({ queryKey: ['nota_linhas_livre'] })
    queryClient.invalidateQueries({ queryKey: ['nota_campos_batch'] })
    queryClient.invalidateQueries({ queryKey: ['nota_bpdre_itens'] })
  }

  if (loadingNotas) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    )
  }

  const notaEditando = notas.find(n => n.id === editandoId)

  return (
    <div className="space-y-6">
      {/* Ações */}
      {notas.length > 0 && (
        <div className="flex flex-wrap items-start justify-end gap-2">
          {isInterno && (
            <>
              <CopiarLoteButton notas={notas} idEmpresaAtual={idEmpresa} onDone={invalidate} />
              <CopiarLoteButton notas={notas} idEmpresaAtual={idEmpresa} outraEmpresa onDone={invalidate} />
            </>
          )}
          <button
            onClick={() => setImprimindo(true)}
            className={BOTAO_SECUNDARIO}
          >
            <Printer size={16} />
            Imprimir
          </button>
        </div>
      )}

      {/* Listagem das notas existentes */}
      {/* cada nota num cartão (mesmo cartão do filtro do topo), pouco espaço entre eles */}
      <div className="space-y-1.5">
        {notas.map(nota => (
          <div
            key={nota.id}
            className={`${CARTAO} flex flex-wrap items-center gap-3 px-4 py-2.5 transition-shadow hover:shadow-md`}
          >
            <span className="shrink-0 min-w-[3rem] text-center text-xs font-semibold tabular-nums text-blue-700 bg-blue-50 rounded-md px-2 py-1">
              {nota.numero_nota != null ? `Nº ${nota.numero_nota}` : '—'}
            </span>
            <span className="flex-1 min-w-0 text-sm font-medium text-gray-800">
              {nota.tipo === 'quadro' ? (nota.class_bp_dre?.desc_bp_dre ?? nota.titulo ?? `Nota #${nota.id}`) : (nota.titulo ?? `Nota #${nota.id}`)}
            </span>
            {isInterno && (
              <>
                <button
                  onClick={() => setEditandoId(nota.id)}
                  className="flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800 font-medium px-2 py-1 rounded-lg hover:bg-blue-50 transition-colors"
                >
                  <Pencil size={14} />
                  Editar
                </button>
                <CopiarNotaButton nota={nota} idEmpresa={idEmpresa} onDone={invalidate} />
                <CopiarParaEmpresaButton nota={nota} idEmpresaAtual={idEmpresa} onDone={invalidate} />
                <ExcluirNotaButton
                  nota={nota}
                  onDone={() => {
                    if (editandoId === nota.id) setEditandoId(null)
                    invalidate()
                  }}
                />
              </>
            )}
          </div>
        ))}

        {notas.length === 0 && (
          <p className={`${CARTAO} text-sm text-gray-400 text-center py-8`}>
            Nenhuma nota explicativa cadastrada para {params.empresa.abreviacao} em {MESES[mes - 1]}/{ano}.
          </p>
        )}
      </div>

      {/* Adicionar nova capa */}
      {isInterno && (
      <div className="flex flex-wrap gap-3">
        {bpDresDisponiveis.length > 0 && (
          mostrarCriarQuadro ? (
            <div className="border border-dashed border-gray-300 bg-white/60 rounded-xl p-4 flex items-center gap-3 flex-1 min-w-[280px]">
              <select
                value={novaCapaId}
                onChange={e => setNovaCapaId(e.target.value === '' ? '' : Number(e.target.value))}
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Selecione um item de BP/DRE para criar nota…</option>
                {bpDresDisponiveis.map(c => (
                  <option key={c.id} value={c.id}>{c.desc_bp_dre}</option>
                ))}
              </select>
              <button
                onClick={handleCriarCapa}
                disabled={!novaCapaId || criando}
                className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Plus size={16} />
                Adicionar
              </button>
              <button
                onClick={() => { setMostrarCriarQuadro(false); setNovaCapaId('') }}
                className="text-sm text-gray-500 hover:text-gray-700 px-2 py-2"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              onClick={() => setMostrarCriarQuadro(true)}
              className="flex items-center gap-2 border border-dashed border-gray-300 bg-white/60 text-gray-600 px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-white hover:border-gray-400 transition-colors"
            >
              <Plus size={16} />
              Nota com quadro
            </button>
          )
        )}

        {mostrarCriarTexto ? (
          <div className="border border-dashed border-gray-300 bg-white/60 rounded-xl p-4 flex items-center gap-3 flex-1 min-w-[280px]">
            <input
              type="text"
              value={tituloTexto}
              onChange={e => setTituloTexto(e.target.value)}
              placeholder="Título da nota…"
              className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={handleCriarTexto}
              disabled={!tituloTexto.trim() || criandoTexto}
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Plus size={16} />
              Adicionar
            </button>
            <button
              onClick={() => { setMostrarCriarTexto(false); setTituloTexto('') }}
              className="text-sm text-gray-500 hover:text-gray-700 px-2 py-2"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <button
            onClick={() => setMostrarCriarTexto(true)}
            className="flex items-center gap-2 border border-dashed border-gray-300 bg-white/60 text-gray-600 px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-white hover:border-gray-400 transition-colors"
          >
            <Plus size={16} />
            Nota de texto
          </button>
        )}

        {mostrarCriarQuadroLivre ? (
          <div className="border border-dashed border-gray-300 bg-white/60 rounded-xl p-4 flex items-center gap-3 flex-1 min-w-[280px]">
            <input
              type="text"
              value={tituloQuadroLivre}
              onChange={e => setTituloQuadroLivre(e.target.value)}
              placeholder="Título do quadro livre (ex.: EBITDA)…"
              className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={handleCriarQuadroLivre}
              disabled={!tituloQuadroLivre.trim() || criandoQuadroLivre}
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Plus size={16} />
              Adicionar
            </button>
            <button
              onClick={() => { setMostrarCriarQuadroLivre(false); setTituloQuadroLivre('') }}
              className="text-sm text-gray-500 hover:text-gray-700 px-2 py-2"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <button
            onClick={() => setMostrarCriarQuadroLivre(true)}
            className="flex items-center gap-2 border border-dashed border-gray-300 bg-white/60 text-gray-600 px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-white hover:border-gray-400 transition-colors"
          >
            <Plus size={16} />
            Nota com quadro livre
          </button>
        )}

        {tiposEspeciaisDisponiveis.length > 0 && (
          mostrarCriarEspecial ? (
            <div className="border border-dashed border-gray-300 bg-white/60 rounded-xl p-4 flex items-center gap-3 flex-1 min-w-[280px]">
              <select
                value={tipoEspecial}
                onChange={e => setTipoEspecial(e.target.value as TipoNotaEspecial | '')}
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Selecione o tipo de nota…</option>
                {tiposEspeciaisDisponiveis.map(([tipo, label]) => (
                  <option key={tipo} value={tipo}>{label}</option>
                ))}
              </select>
              <button
                onClick={handleCriarEspecial}
                disabled={!tipoEspecial || criandoEspecial}
                className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Plus size={16} />
                Adicionar
              </button>
              <button
                onClick={() => { setMostrarCriarEspecial(false); setTipoEspecial('') }}
                className="text-sm text-gray-500 hover:text-gray-700 px-2 py-2"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              onClick={() => setMostrarCriarEspecial(true)}
              className="flex items-center gap-2 border border-dashed border-gray-300 bg-white/60 text-gray-600 px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-white hover:border-gray-400 transition-colors"
            >
              <Plus size={16} />
              Nota especial
            </button>
          )
        )}
      </div>
      )}

      {/* Edição da nota selecionada */}
      {isInterno && notaEditando && (
        <NotaCard
          key={notaEditando.id}
          nota={notaEditando}
          itensVinculados={itens.filter(i => i.id_nota_explicativa_bp_dre === notaEditando.id)}
          classNotas={classNotas}
          classBpDres={classBpDres}
          wrappers={wrappers}
          links={links}
          planoItensFinal={planoItensFinal}
          bItemsFinal={bItemsFinal}
          planoItensInicial={planoItensInicial}
          bItemsInicial={bItemsInicial}
          params={params}
          detalhes={detalhesTodos.filter(d => d.idNota === notaEditando.id)}
          onSaved={invalidate}
          onClose={() => setEditandoId(null)}
        />
      )}

      {imprimindo && (
        <ImprimirNotasModal
          params={params}
          notas={notasParaImpressao}
          bItemsInicial={bItemsInicial ?? []}
          bItemsFinal={bItemsFinal}
          onClose={() => setImprimindo(false)}
        />
      )}
    </div>
  )
}

/**
 * Cópia em lote: copia TODAS as notas da página para outro período (da mesma empresa) ou,
 * com `outraEmpresa`, para um período de outra empresa. Nota por nota, com o mesmo
 * clonarNotaParaPeriodo dos botões de cada cartão; as que já existem no destino são puladas.
 */
function CopiarLoteButton({ notas, idEmpresaAtual, outraEmpresa = false, onDone }: {
  notas: NotaExplicativaBpDre[]
  idEmpresaAtual: number
  outraEmpresa?: boolean
  onDone: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const [empresaSel, setEmpresaSel] = useState<number | ''>('')
  const [periodoSel, setPeriodoSel] = useState('')
  const [copiando, setCopiando] = useState<{ feitas: number; total: number } | null>(null)
  const [resultado, setResultado] = useState<{ copiadas: number; puladas: string[]; falhas: string[] } | null>(null)
  const idGrupo = useGrupoId()

  const idEmpresaDestino = outraEmpresa ? empresaSel : idEmpresaAtual

  const { data: empresas = [] } = useQuery({
    queryKey: ['empresas_ativas', idGrupo],
    queryFn: () => fetchEmpresasAtivas(idGrupo),
    enabled: aberto && outraEmpresa,
  })
  const { data: periodos = [] } = useQuery({
    queryKey: ['periodos_disponiveis', idEmpresaDestino],
    queryFn: () => fetchPeriodosDisponiveis(Number(idEmpresaDestino)),
    enabled: aberto && idEmpresaDestino !== '',
  })

  const nomeNota = (n: NotaExplicativaBpDre) =>
    `${n.numero_nota != null ? `Nº ${n.numero_nota} ` : ''}${n.tipo === 'quadro' ? (n.class_bp_dre?.desc_bp_dre ?? n.titulo ?? `Nota #${n.id}`) : (n.titulo ?? `Nota #${n.id}`)}`

  function fechar() {
    setAberto(false)
    setEmpresaSel('')
    setPeriodoSel('')
  }

  async function handleCopiar() {
    if (!periodoSel || idEmpresaDestino === '') return
    const [anoStr, mesStr] = periodoSel.split('-')
    const destAno = Number(anoStr)
    const destMes = Number(mesStr)
    const puladas: string[] = []
    const falhas: string[] = []
    let copiadas = 0
    setResultado(null)
    setCopiando({ feitas: 0, total: notas.length })
    try {
      for (const [i, nota] of notas.entries()) {
        try {
          const res = await clonarNotaParaPeriodo(nota.id, destAno, destMes, outraEmpresa ? Number(idEmpresaDestino) : undefined)
          if (res.ok) copiadas++
          else puladas.push(nomeNota(nota))
        } catch {
          falhas.push(nomeNota(nota))
        }
        setCopiando({ feitas: i + 1, total: notas.length })
      }
    } finally {
      setCopiando(null)
      setResultado({ copiadas, puladas, falhas })
      fechar()
      onDone()
    }
  }

  const rotulo = outraEmpresa ? 'Copiar todas para empresa' : 'Copiar todas'
  const Icone = outraEmpresa ? Building2 : Copy

  return (
    <div className="flex flex-col items-end gap-1.5 max-w-full">
      {!aberto ? (
        <button onClick={() => { setAberto(true); setResultado(null) }} className={BOTAO_SECUNDARIO}>
          <Icone size={16} />
          {rotulo}
        </button>
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-lg bg-white border border-gray-200 shadow-sm px-2.5 py-1.5">
          <span className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
            <Icone size={15} />
            {rotulo} ({notas.length})
          </span>
          {outraEmpresa && (
            <select
              value={empresaSel}
              onChange={e => { setEmpresaSel(e.target.value === '' ? '' : Number(e.target.value)); setPeriodoSel('') }}
              disabled={!!copiando}
              className={SELECT_FILTRO}
            >
              <option value="">Empresa destino…</option>
              {empresas.filter(e => e.id !== idEmpresaAtual).map(e => (
                <option key={e.id} value={e.id}>{e.abreviacao} — {e.razao_social}</option>
              ))}
            </select>
          )}
          <select
            value={periodoSel}
            onChange={e => setPeriodoSel(e.target.value)}
            disabled={idEmpresaDestino === '' || !!copiando}
            className={SELECT_FILTRO}
          >
            <option value="">Período destino…</option>
            {periodos.map(p => (
              <option key={`${p.ano}-${p.mes}`} value={`${p.ano}-${p.mes}`}>{MESES[p.mes - 1]}/{p.ano}</option>
            ))}
          </select>
          <button
            onClick={handleCopiar}
            disabled={!periodoSel || idEmpresaDestino === '' || !!copiando}
            className="text-sm text-blue-600 hover:text-blue-800 font-medium px-2 py-1 rounded-lg hover:bg-blue-50 disabled:opacity-50 transition-colors"
          >
            {copiando ? `Copiando ${copiando.feitas}/${copiando.total}…` : 'OK'}
          </button>
          {!copiando && (
            <button onClick={fechar} className="text-sm text-gray-500 hover:text-gray-700 px-2 py-1">
              Cancelar
            </button>
          )}
        </div>
      )}
      {resultado && (
        <div className="flex items-start gap-2 rounded-lg bg-white border border-gray-200 shadow-sm px-3 py-2 text-xs text-gray-600 max-w-md">
          <div className="space-y-0.5">
            <p className="font-medium text-gray-800">
              {resultado.copiadas} nota(s) copiada(s)
              {resultado.puladas.length > 0 && `, ${resultado.puladas.length} já existia(m) no destino`}
              {resultado.falhas.length > 0 && `, ${resultado.falhas.length} com erro`}
            </p>
            {resultado.puladas.length > 0 && <p>Puladas: {resultado.puladas.join('; ')}</p>}
            {resultado.falhas.length > 0 && <p className="text-red-600">Com erro: {resultado.falhas.join('; ')}</p>}
          </div>
          <button onClick={() => setResultado(null)} className="text-gray-400 hover:text-gray-600" aria-label="Fechar aviso">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

function CopiarNotaButton({ nota, idEmpresa, onDone }: {
  nota: NotaExplicativaBpDre
  idEmpresa: number
  onDone: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const [periodoSel, setPeriodoSel] = useState('')
  const [copiando, setCopiando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const { data: periodos = [] } = useQuery({
    queryKey: ['periodos_disponiveis', idEmpresa],
    queryFn: () => fetchPeriodosDisponiveis(idEmpresa),
    enabled: aberto,
  })

  async function handleCopiar() {
    if (!periodoSel) return
    const [anoStr, mesStr] = periodoSel.split('-')
    const destAno = Number(anoStr)
    const destMes = Number(mesStr)
    setCopiando(true)
    setErro(null)
    try {
      const res = await clonarNotaParaPeriodo(nota.id, destAno, destMes)
      if (!res.ok) {
        setErro('Esta nota já existe no período selecionado.')
        return
      }
      setAberto(false)
      setPeriodoSel('')
      onDone()
    } finally {
      setCopiando(false)
    }
  }

  if (!aberto) {
    return (
      <button
        onClick={() => setAberto(true)}
        className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 font-medium px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors"
      >
        <Copy size={14} />
        Copiar
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <select
        value={periodoSel}
        onChange={e => { setPeriodoSel(e.target.value); setErro(null) }}
        className="border border-gray-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
      >
        <option value="">Período destino…</option>
        {periodos.map(p => (
          <option key={`${p.ano}-${p.mes}`} value={`${p.ano}-${p.mes}`}>{MESES[p.mes - 1]}/{p.ano}</option>
        ))}
      </select>
      <button
        onClick={handleCopiar}
        disabled={!periodoSel || copiando}
        className="text-sm text-blue-600 hover:text-blue-800 font-medium px-2 py-1 rounded-lg hover:bg-blue-50 disabled:opacity-50 transition-colors"
      >
        OK
      </button>
      <button
        onClick={() => { setAberto(false); setErro(null); setPeriodoSel('') }}
        className="text-sm text-gray-500 hover:text-gray-700 px-2 py-1"
      >
        Cancelar
      </button>
      {erro && <span className="text-xs text-red-600 w-full">{erro}</span>}
    </div>
  )
}

function CopiarParaEmpresaButton({ nota, idEmpresaAtual, onDone }: {
  nota: NotaExplicativaBpDre
  idEmpresaAtual: number
  onDone: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const [empresaSel, setEmpresaSel] = useState<number | ''>('')
  const [periodoSel, setPeriodoSel] = useState('')
  const [copiando, setCopiando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const idGrupo = useGrupoId()

  const { data: empresas = [] } = useQuery({
    queryKey: ['empresas_ativas', idGrupo],
    queryFn: () => fetchEmpresasAtivas(idGrupo),
    enabled: aberto,
  })

  const { data: periodos = [] } = useQuery({
    queryKey: ['periodos_disponiveis', empresaSel],
    queryFn: () => fetchPeriodosDisponiveis(Number(empresaSel)),
    enabled: aberto && empresaSel !== '',
  })

  const empresasDisponiveis = empresas.filter(e => e.id !== idEmpresaAtual)

  async function handleCopiar() {
    if (!empresaSel || !periodoSel) return
    const [anoStr, mesStr] = periodoSel.split('-')
    const destAno = Number(anoStr)
    const destMes = Number(mesStr)
    const destEmpresa = Number(empresaSel)
    setCopiando(true)
    setErro(null)
    try {
      const res = await clonarNotaParaPeriodo(nota.id, destAno, destMes, destEmpresa)
      if (!res.ok) {
        setErro('Esta nota já existe no período/empresa selecionado.')
        return
      }
      setAberto(false)
      setEmpresaSel('')
      setPeriodoSel('')
      onDone()
    } finally {
      setCopiando(false)
    }
  }

  if (!aberto) {
    return (
      <button
        onClick={() => setAberto(true)}
        className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 font-medium px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors"
      >
        <Building2 size={14} />
        Copiar para empresa
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <select
        value={empresaSel}
        onChange={e => { setEmpresaSel(e.target.value === '' ? '' : Number(e.target.value)); setPeriodoSel(''); setErro(null) }}
        className="border border-gray-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
      >
        <option value="">Empresa destino…</option>
        {empresasDisponiveis.map(e => (
          <option key={e.id} value={e.id}>{e.abreviacao} — {e.razao_social}</option>
        ))}
      </select>
      <select
        value={periodoSel}
        onChange={e => { setPeriodoSel(e.target.value); setErro(null) }}
        disabled={empresaSel === ''}
        className="border border-gray-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-gray-100 disabled:text-gray-400"
      >
        <option value="">Período destino…</option>
        {periodos.map(p => (
          <option key={`${p.ano}-${p.mes}`} value={`${p.ano}-${p.mes}`}>{MESES[p.mes - 1]}/{p.ano}</option>
        ))}
      </select>
      <button
        onClick={handleCopiar}
        disabled={!empresaSel || !periodoSel || copiando}
        className="text-sm text-blue-600 hover:text-blue-800 font-medium px-2 py-1 rounded-lg hover:bg-blue-50 disabled:opacity-50 transition-colors"
      >
        OK
      </button>
      <button
        onClick={() => { setAberto(false); setErro(null); setEmpresaSel(''); setPeriodoSel('') }}
        className="text-sm text-gray-500 hover:text-gray-700 px-2 py-1"
      >
        Cancelar
      </button>
      {erro && <span className="text-xs text-red-600 w-full">{erro}</span>}
    </div>
  )
}

function ExcluirNotaButton({ nota, onDone }: { nota: NotaExplicativaBpDre; onDone: () => void }) {
  const [confirmando, setConfirmando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)

  async function handleExcluir() {
    setExcluindo(true)
    try {
      await excluirNotaExplicativaBpDre(nota.id)
      onDone()
    } finally {
      setExcluindo(false)
      setConfirmando(false)
    }
  }

  if (!confirmando) {
    return (
      <button
        onClick={() => setConfirmando(true)}
        className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-red-600 font-medium px-2 py-1 rounded-lg hover:bg-red-50 transition-colors"
      >
        <Trash2 size={14} />
        Excluir
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-gray-600">Excluir esta nota?</span>
      <button
        onClick={handleExcluir}
        disabled={excluindo}
        className="text-sm text-red-600 hover:text-red-800 font-medium px-2 py-1 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors"
      >
        Confirmar
      </button>
      <button
        onClick={() => setConfirmando(false)}
        className="text-sm text-gray-500 hover:text-gray-700 px-2 py-1"
      >
        Cancelar
      </button>
    </div>
  )
}

interface NotaCardProps {
  nota: NotaExplicativaBpDre
  itensVinculados: NotaExplicativaBpDreItem[]
  classNotas: ClassNotaExplicativaOpt[]
  classBpDres: ClassBpDreOpt[]
  wrappers: NotaWrapper[]
  links: BpDreSubgrupoLink[]
  planoItensFinal: PlanoItem[]
  bItemsFinal: BalanceteItem[]
  planoItensInicial?: PlanoItem[]
  bItemsInicial?: BalanceteItem[]
  params: DFParams
  detalhes: DetalheGravado[]
  onSaved: () => void
  onClose: () => void
}

function NotaCard({
  nota, itensVinculados, classNotas, classBpDres, wrappers, links, planoItensFinal, bItemsFinal, planoItensInicial, bItemsInicial, params, detalhes, onSaved, onClose,
}: NotaCardProps) {
  const [editDetalhe, setEditDetalhe] = useState<{ linha: LinhaDetalhavel; desc: string } | null>(null)
  const isTexto = nota.tipo === 'texto'
  const isQuadro = nota.tipo === 'quadro'
  const isEspecial = !isTexto && !isQuadro
  const isQuadroLivre = isQuadro && nota.id_class_bp_dre == null // quadro sem class_bp_dre (ex.: EBITDA)
  const [selecionados, setSelecionados] = useState<Set<number>>(
    () => new Set(itensVinculados.map(i => i.id_class_nota_explicativa))
  )
  const [numeroNota, setNumeroNota] = useState<string>(nota.numero_nota?.toString() ?? '')
  const [titulo, setTitulo] = useState(nota.titulo ?? '')
  const [textoAntes, setTextoAntes] = useState(nota.texto_antes ?? '')
  const [textoDepois, setTextoDepois] = useState(nota.texto_depois ?? '')
  const [modo, setModo] = useState<ModoAgrupamento>(nota.fl_agrupar ? 'cnc' : nota.fl_agrupar_ap ? 'ap' : 'nenhum')
  const [mostrarSinais, setMostrarSinais] = useState<boolean>(nota.fl_mostrar_sinais)
  const [salvando, setSalvando] = useState(false)
  const [dirty, setDirty] = useState(false)

  const qc = useQueryClient()
  const { data: wrappersSelecionadosInit = [] } = useQuery({
    queryKey: ['nota_wrappers_selecionados', nota.id],
    queryFn: () => fetchWrappersSelecionados(nota.id),
    enabled: isQuadro,
  })
  const { data: campos = [] } = useQuery({
    queryKey: ['nota_campos', nota.id],
    queryFn: () => fetchNotaCampos(nota.id),
    enabled: isQuadro,
  })
  const refreshCampos = () => {
    qc.invalidateQueries({ queryKey: ['nota_campos', nota.id] })
    qc.invalidateQueries({ queryKey: ['nota_campos_batch'] })
  }
  const { data: bpDreItensInit = [] } = useQuery({
    queryKey: ['nota_bpdre_itens', nota.id],
    queryFn: () => fetchNotaBpDreItens(nota.id),
    enabled: isQuadroLivre,
  })
  const [selecionadosBpDre, setSelecionadosBpDre] = useState<Set<number> | null>(null)
  const bpDreSelecionados: Set<number> = selecionadosBpDre ?? new Set(bpDreItensInit)
  function toggleBpDre(id: number) {
    setSelecionadosBpDre(prev => {
      const base = prev ?? new Set(bpDreItensInit)
      const next = new Set(base)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setDirty(true)
  }

  // Ordem unificada das linhas do quadro livre (class_bp_dre + class_ne intercaladas)
  const { data: linhasLivreInit = [] } = useQuery({
    queryKey: ['nota_linhas_livre', nota.id],
    queryFn: () => fetchLinhasQuadroLivre(nota.id),
    enabled: isQuadroLivre,
  })
  const [ordemLivre, setOrdemLivre] = useState<LinhaLivre[] | null>(null)
  const linhasLivre = useMemo<LinhaLivre[]>(() => {
    const seen = new Set<string>()
    const out: LinhaLivre[] = []
    const push = (l: LinhaLivre) => {
      const k = `${l.tipo}:${l.id}`
      if (seen.has(k)) return
      const selecionada = l.tipo === 'ne' ? selecionados.has(l.id) : bpDreSelecionados.has(l.id)
      if (!selecionada) return
      seen.add(k); out.push(l)
    }
    // primeiro na ordem salva/editada, depois as recém-selecionadas ainda sem posição
    for (const l of (ordemLivre ?? linhasLivreInit)) push(l)
    for (const id of bpDreSelecionados) push({ tipo: 'bpdre', id })
    for (const id of selecionados) push({ tipo: 'ne', id })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordemLivre, linhasLivreInit, selecionados, bpDreSelecionados])
  function moveLinha(index: number, dir: -1 | 1) {
    const arr = [...linhasLivre]
    const j = index + dir
    if (j < 0 || j >= arr.length) return
    const tmp = arr[index]; arr[index] = arr[j]; arr[j] = tmp
    setOrdemLivre(arr)
    setDirty(true)
  }

  const wrappersSelecionadosInitIds = useMemo(() => wrappersSelecionadosInit.map(w => w.id_nota_wrapper), [wrappersSelecionadosInit])
  const [selecionadosWrapper, setSelecionadosWrapper] = useState<Set<number> | null>(null)
  const wrappersSelecionados: Set<number> = selecionadosWrapper ?? new Set(wrappersSelecionadosInitIds)

  // Ordem das linhas do quadro comum (class_ne diretas + wrappers): a gravada, ou a editada aqui
  const ordemSalva = useMemo<LinhaOrdemQuadro[]>(() =>
    [...mapaOrdemQuadro(itensVinculados, wrappersSelecionadosInit).entries()]
      .sort((a, b) => a[1] - b[1])
      .map(([k]) => ({ tipo: k.startsWith('w:') ? 'w' as const : 'ne' as const, id: Number(k.slice(k.indexOf(':') + 1)) })),
    [itensVinculados, wrappersSelecionadosInit])
  const [ordemQuadro, setOrdemQuadro] = useState<LinhaOrdemQuadro[] | null>(null)

  function toggleItem(id: number) {
    setSelecionados(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setDirty(true)
  }

  function toggleWrapper(id: number) {
    setSelecionadosWrapper(prev => {
      const base = prev ?? new Set(wrappersSelecionadosInitIds)
      const next = new Set(base)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setDirty(true)
  }

  // Guardrail: class_ne individuais selecionadas que pertencem a algum wrapper selecionado
  const guardrailItems = isQuadro ? (() => {
    const result: { desc_ne: string; nomeVar: string }[] = []
    for (const v of wrappers) {
      if (!wrappersSelecionados.has(v.id)) continue
      for (const op of v.operandos) {
        if (selecionados.has(op.idClassNotaExplicativa)) {
          const desc = classNotas.find(c => c.id === op.idClassNotaExplicativa)?.desc_ne ?? String(op.idClassNotaExplicativa)
          result.push({ desc_ne: desc, nomeVar: v.descricao })
        }
      }
    }
    return result
  })() : []

  async function handleSalvar() {
    setSalvando(true)
    try {
      const numero = numeroNota.trim() === '' ? null : Number(numeroNota)
      const promises: Promise<unknown>[] = [
        saveNotaCampos(nota.id, numero, textoAntes, textoDepois, (isTexto || isQuadroLivre) ? titulo : undefined),
      ]
      if (!isTexto) {
        if (isQuadroLivre) {
          promises.push(setLinhasQuadroLivre(nota.id, linhasLivre))
        } else {
          promises.push(setLinhasQuadro(nota.id, linhasQuadro))
        }
      }
      await Promise.all(promises)

      setDirty(false)
      onSaved()
    } finally {
      setSalvando(false)
    }
  }

  // quadro livre não filtra por subgrupo/bp_dre (agrega qualquer class_ne selecionada)
  const allowedSubgrupoIds = isQuadroLivre ? undefined : new Set(
    links.filter(l => l.id_class_bp_dre === nota.id_class_bp_dre).map(l => l.id_class_subgrupo)
  )

  const resultadoDreFinal = useMemo(
    () => calcularDF(bItemsFinal, planoItensFinal, links).totalResultado,
    [bItemsFinal, planoItensFinal, links],
  )
  const resultadoDreInicial = useMemo(
    () => (planoItensInicial && bItemsInicial ? calcularDF(bItemsInicial, planoItensInicial, links).totalResultado : 0),
    [bItemsInicial, planoItensInicial, links],
  )

  const wrappersSelecionadosFiltrados = wrappers.filter(v => wrappersSelecionados.has(v.id))

  const nomesNe = useMemo(() => new Map(classNotas.map(c => [c.id, c.desc_ne])), [classNotas])
  const nomesBp = useMemo(() => new Map(classBpDres.map(c => [c.id, c.desc_bp_dre])), [classBpDres])

  // Lista de ordem: a gravada/editada; depois as linhas na ordem em que o quadro já sai; depois
  // as selecionadas ainda sem linha (sem saldo). Só o que está marcado entra.
  const linhasQuadro: LinhaOrdemQuadro[] = (() => {
    if (!isQuadro || isQuadroLivre) return []
    const vistos = new Set<string>()
    const out: LinhaOrdemQuadro[] = []
    const push = (l: LinhaOrdemQuadro) => {
      const k = `${l.tipo}:${l.id}`
      if (vistos.has(k)) return
      if (!(l.tipo === 'ne' ? selecionados.has(l.id) : wrappersSelecionados.has(l.id))) return
      vistos.add(k); out.push(l)
    }
    for (const l of (ordemQuadro ?? ordemSalva)) push(l)
    const padrao = computeNotaQuadros(
      Array.from(selecionados), planoItensFinal, bItemsFinal, planoItensInicial, bItemsInicial,
      allowedSubgrupoIds, wrappersSelecionadosFiltrados, nota.id_class_bp_dre ?? undefined,
    )
    for (const q of padrao) for (const ln of q.linhas) {
      const k = chaveOrdemLinha(ln)
      if (k) push({ tipo: k.startsWith('w:') ? 'w' : 'ne', id: Number(k.slice(k.indexOf(':') + 1)) })
    }
    for (const id of wrappersSelecionados) push({ tipo: 'w', id })
    for (const id of selecionados) push({ tipo: 'ne', id })
    return out
  })()
  // sem ordem gravada nem mexida, o quadro sai como sempre saiu
  const mapaOrdemEditor = ordemQuadro || ordemSalva.length > 0
    ? new Map(linhasQuadro.map((l, i) => [`${l.tipo}:${l.id}`, i + 1]))
    : undefined
  function moveLinhaQuadro(index: number, dir: -1 | 1) {
    const arr = [...linhasQuadro]
    const j = index + dir
    if (j < 0 || j >= arr.length) return
    const tmp = arr[index]; arr[index] = arr[j]; arr[j] = tmp
    setOrdemQuadro(arr)
    setDirty(true)
  }

  const quadrosBase = isQuadroLivre
    ? computeQuadroLivre(
        linhasLivre,
        planoItensFinal,
        bItemsFinal,
        planoItensInicial,
        bItemsInicial,
        campos,
        mostrarSinais,
        resultadoDreFinal,
        resultadoDreInicial,
        nomesNe,
        nomesBp,
      )
    : isQuadro ? computeNotaQuadros(
      Array.from(selecionados),
      planoItensFinal,
      bItemsFinal,
      planoItensInicial,
      bItemsInicial,
      allowedSubgrupoIds,
      wrappersSelecionadosFiltrados,
      nota.id_class_bp_dre ?? undefined,
      campos,
      mostrarSinais,
      resultadoDreFinal,
      resultadoDreInicial,
      mapaOrdemEditor,
    ) : []

  const podeCnc = isQuadro && podeAgruparCNC(quadrosBase)
  const podeAp = isQuadro && podeAgruparAP(quadrosBase)
  const modoEfetivo: ModoAgrupamento = modo === 'cnc' && podeCnc ? 'cnc' : modo === 'ap' && podeAp ? 'ap' : 'nenhum'
  // detalhamento das linhas (Fase 25): letras nas linhas detalhadas + blocos abaixo do quadro
  const ctxDetalhe: CtxDetalhe = {
    planoItensFinal, bItemsFinal, planoItensInicial, bItemsInicial,
    wrappers: wrappersSelecionadosFiltrados, allowedBpDreId: nota.id_class_bp_dre ?? undefined,
  }
  const { quadros, blocos } = montarDetalhes(quadrosBase, detalhes, ctxDetalhe, modoEfetivo !== 'nenhum')
  const abrirDetalhe = (q: NotaQuadro, l: NotaQuadroLinha) => {
    const ld = linhaDetalhavel(q, l)
    if (ld) setEditDetalhe({ linha: ld, desc: l.desc_ne.replace(/\s\([a-z]+\)$/, '') })
  }
  const agrupadoData = modoEfetivo !== 'nenhum' ? montarQuadroAgrupado(quadros, modoEfetivo) : null

  async function toggleModo(alvo: 'cnc' | 'ap', marcado: boolean) {
    const novo: ModoAgrupamento = marcado ? alvo : 'nenhum'
    setModo(novo)
    try { await saveModoAgrupamento(nota.id, novo); onSaved() } catch { /* mantém estado local */ }
  }

  return (
    <div className="border border-gray-200 rounded-2xl p-6 space-y-4">
      <div className="flex items-center gap-3">
        {isTexto || isQuadroLivre ? (
          <input
            type="text"
            value={titulo}
            onChange={e => { setTitulo(e.target.value); setDirty(true) }}
            placeholder={isQuadroLivre ? 'Título do quadro (ex.: EBITDA)' : 'Título da nota'}
            className="flex-1 text-base font-semibold text-gray-900 border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        ) : isEspecial ? (
          <h3 className="text-base font-semibold text-gray-900 flex-1">
            {TIPOS_ESPECIAIS[nota.tipo as TipoNotaEspecial]}
          </h3>
        ) : (
          <h3 className="text-base font-semibold text-gray-900 flex-1">
            {nota.class_bp_dre?.desc_bp_dre ?? `Nota #${nota.id}`}
          </h3>
        )}
        {podeCnc && (
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none" title="Agrupa listando as class_ne/wrappers com valor combinado e segrega ao final em circulante / não circulante">
            <input
              type="checkbox"
              checked={modo === 'cnc'}
              onChange={e => toggleModo('cnc', e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            Agrupar - C/NC
          </label>
        )}
        {podeAp && (
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none" title="Agrupa listando as class_ne/wrappers com valor combinado e segrega ao final em ativo / passivo / líquido">
            <input
              type="checkbox"
              checked={modo === 'ap'}
              onChange={e => toggleModo('ap', e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            Agrupar - A/P
          </label>
        )}
        <label className="flex items-center gap-2 text-sm text-gray-600">
          Nota nº
          <input
            type="number"
            value={numeroNota}
            onChange={e => { setNumeroNota(e.target.value); setDirty(true) }}
            placeholder="—"
            className="w-20 border border-gray-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </label>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors"
          title="Fechar"
        >
          <X size={18} />
        </button>
      </div>

      {isEspecial ? (
        nota.tipo === 'investimento' ? (
          <NotaInvestEditor
            nota={nota}
            params={params}
            planoItensFinal={planoItensFinal}
            bItemsFinal={bItemsFinal}
            bItemsInicial={bItemsInicial}
          />
        ) : nota.tipo === 'patrimonio_liquido' ? (
          <NotaPlEditor
            nota={nota}
            params={params}
            bItemsFinal={bItemsFinal}
          />
        ) : nota.tipo === 'imobilizado' ? (
          <>
            <RichTextField label="Texto antes do mapa" value={textoAntes} onChange={v => { setTextoAntes(v); setDirty(true) }} />
            <NotaImobMapa params={params} />
            <RichTextField label="Texto depois do mapa" value={textoDepois} onChange={v => { setTextoDepois(v); setDirty(true) }} />
          </>
        ) : (
          <>
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Layout específico deste tipo de nota ainda não implementado. Use os campos de texto abaixo para inserir o conteúdo temporariamente.
            </div>
            <RichTextField label="Texto da nota" value={textoAntes} onChange={v => { setTextoAntes(v); setDirty(true) }} />
            <RichTextField label="Texto complementar" value={textoDepois} onChange={v => { setTextoDepois(v); setDirty(true) }} />
          </>
        )
      ) : isTexto ? (
        <RichTextField label="Texto da nota" value={textoAntes} onChange={v => { setTextoAntes(v); setDirty(true) }} />
      ) : (
        <>
          {/* Checklist de itens vinculados + variáveis */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Itens vinculados</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-48 overflow-y-auto border border-gray-100 rounded-lg p-3">
              {wrappers.length > 0 && (
                <>
                  <p className="col-span-full text-xs font-semibold text-indigo-600 uppercase tracking-wider mt-0.5 mb-0.5">Wrappers</p>
                  {wrappers.map(v => (
                    <label key={`wrapper-${v.id}`} className="flex items-center gap-2 text-sm cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={wrappersSelecionados.has(v.id)}
                        onChange={() => toggleWrapper(v.id)}
                        className="w-4 h-4 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-indigo-700 font-medium">{v.descricao}</span>
                    </label>
                  ))}
                  <p className="col-span-full text-xs font-semibold text-gray-400 uppercase tracking-wider mt-1.5 mb-0.5">Individuais</p>
                </>
              )}
              {classNotas.map(c => (
                <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={selecionados.has(c.id)}
                    onChange={() => toggleItem(c.id)}
                    className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-gray-700">{c.desc_ne}</span>
                </label>
              ))}
              {classNotas.length === 0 && wrappers.length === 0 && (
                <p className="text-xs text-gray-400 col-span-full">Nenhum item de nota explicativa cadastrado.</p>
              )}
            </div>
          </div>

          {/* Ordem das linhas do quadro comum (class_ne diretas e wrappers) */}
          {!isQuadroLivre && linhasQuadro.length > 1 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Ordem das linhas</p>
              <div className="border border-gray-100 rounded-lg divide-y divide-gray-50 max-h-64 overflow-y-auto">
                {linhasQuadro.map((l, i) => {
                  const desc = l.tipo === 'w'
                    ? (wrappers.find(v => v.id === l.id)?.descricao ?? String(l.id))
                    : (classNotas.find(c => c.id === l.id)?.desc_ne ?? String(l.id))
                  return (
                    <div key={`${l.tipo}-${l.id}`} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                      <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${l.tipo === 'w' ? 'bg-indigo-50 text-indigo-600' : 'bg-gray-100 text-gray-500'}`}>{l.tipo === 'w' ? 'Wrapper' : 'NE'}</span>
                      <span className="flex-1 text-gray-700 truncate">{desc}</span>
                      <button onClick={() => moveLinhaQuadro(i, -1)} disabled={i === 0} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 p-0.5" title="Subir" aria-label={`Subir ${desc}`}><ChevronUp size={15} /></button>
                      <button onClick={() => moveLinhaQuadro(i, 1)} disabled={i === linhasQuadro.length - 1} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 p-0.5" title="Descer" aria-label={`Descer ${desc}`}><ChevronDown size={15} /></button>
                    </div>
                  )
                })}
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Vale para todos os quadros da nota (circulante e não circulante) e para o agrupado. Os campos calculados continuam logo após suas contas. Clique em Salvar para gravar.</p>
            </div>
          )}

          {/* Linhas de BP/DRE (só no quadro livre) */}
          {isQuadroLivre && (
            <BpDreChecklist options={classBpDres} selecionados={bpDreSelecionados} onToggle={toggleBpDre} />
          )}

          {/* Ordem das linhas (só no quadro livre) */}
          {isQuadroLivre && linhasLivre.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Ordem das linhas</p>
              <div className="border border-gray-100 rounded-lg divide-y divide-gray-50">
                {linhasLivre.map((l, i) => {
                  const desc = l.tipo === 'ne'
                    ? (classNotas.find(c => c.id === l.id)?.desc_ne ?? String(l.id))
                    : (classBpDres.find(c => c.id === l.id)?.desc_bp_dre ?? String(l.id))
                  return (
                    <div key={`${l.tipo}-${l.id}`} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                      <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${l.tipo === 'bpdre' ? 'bg-blue-50 text-blue-600' : 'bg-gray-100 text-gray-500'}`}>{l.tipo === 'bpdre' ? 'BP/DRE' : 'NE'}</span>
                      <span className="flex-1 text-gray-700 truncate">{desc}</span>
                      <button onClick={() => moveLinha(i, -1)} disabled={i === 0} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 p-0.5" title="Subir"><ChevronUp size={15} /></button>
                      <button onClick={() => moveLinha(i, 1)} disabled={i === linhasLivre.length - 1} className="text-gray-400 hover:text-gray-700 disabled:opacity-30 p-0.5" title="Descer"><ChevronDown size={15} /></button>
                    </div>
                  )
                })}
              </div>
              <p className="text-[11px] text-gray-400 mt-1">"Resultado do Exercício" e os campos calculados se posicionam automaticamente (topo / após suas contas).</p>
            </div>
          )}

          {/* Guardrail: itens individuais que já constam em variável selecionada */}
          {guardrailItems.length > 0 && (
            <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
              <AlertTriangle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-amber-800">
                <p className="font-semibold mb-1">Atenção: itens possivelmente duplicados</p>
                <ul className="list-disc list-inside space-y-0.5 text-xs">
                  {guardrailItems.map((g, i) => (
                    <li key={i}>
                      <span className="font-medium">{g.desc_ne}</span> pertence ao wrapper <span className="font-medium">{g.nomeVar}</span> — o valor pode aparecer duplicado no quadro.
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Campos calculados (linhas negrito) */}
          <CamposCalculadosEditor
            idNota={nota.id}
            campos={campos}
            classNeOperandos={Array.from(selecionados).map(id => ({ id, desc: classNotas.find(c => c.id === id)?.desc_ne ?? String(id) }))}
            bpDreOperandos={Array.from(bpDreSelecionados).map(id => ({ id, desc: classBpDres.find(c => c.id === id)?.desc_bp_dre ?? String(id) }))}
            onChanged={refreshCampos}
            mostrarSinais={mostrarSinais}
            onToggleSinais={async v => { setMostrarSinais(v); try { await saveMostrarSinais(nota.id, v); onSaved() } catch { /* mantém estado local */ } }}
          />

          {/* Texto antes */}
          <RichTextField label="Texto antes do quadro" value={textoAntes} onChange={v => { setTextoAntes(v); setDirty(true) }} />

          {/* Quadros */}
          {quadros.length > 0 ? (
            agrupadoData ? (
              <NotaQuadroAgrupadoView agrupado={agrupadoData} params={params} />
            ) : (
              <div className="space-y-4">
                {quadros.map(q => (
                  <NotaQuadroView
                    key={q.subgrupo.id} quadro={q} params={params} wrappers={wrappersSelecionadosFiltrados}
                    onDetalhar={l => abrirDetalhe(q, l)}
                    podeDetalhar={l => linhaDetalhavel(q, l) != null}
                  />
                ))}
                <ResumoAtivoPassivo quadros={quadros} params={params} />
              </div>
            )
          ) : null}
          {quadros.length > 0 && blocos.length > 0 && <BlocosDetalhe blocos={blocos} params={params} />}
          {quadros.length > 0 && modoEfetivo !== 'nenhum' && !isQuadroLivre && (
            <p className="text-xs text-gray-400">Para incluir ou editar detalhes de linha, desmarque o agrupamento (C/NC ou A/P): os detalhes são por subgrupo.</p>
          )}
          {quadros.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-4 border border-dashed border-gray-200 rounded-lg">
              Nenhum quadro com saldo para os itens vinculados no período selecionado.
            </p>
          )}
          {editDetalhe && (
            <NotaDetalheModal
              idNota={nota.id}
              linha={editDetalhe.linha}
              descLinha={editDetalhe.desc}
              ctx={ctxDetalhe}
              params={params}
              existente={detalhes.find(d => d.idSubgrupo === editDetalhe.linha.idSubgrupo
                && d.idClassNe === editDetalhe.linha.idClassNe && d.idWrapper === editDetalhe.linha.idWrapper)}
              onClose={() => setEditDetalhe(null)}
              onSaved={onSaved}
            />
          )}

          {/* Texto depois */}
          <RichTextField label="Texto depois do quadro" value={textoDepois} onChange={v => { setTextoDepois(v); setDirty(true) }} />
        </>
      )}

      <div className="flex justify-end">
        <button
          onClick={handleSalvar}
          disabled={!dirty || salvando}
          className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {salvando ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Save size={16} />
          )}
          Salvar
        </button>
      </div>
    </div>
  )
}

function RichTextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{label}</p>
      <RichTextEditor value={value} onChange={onChange} placeholder="Digite o texto…" />
    </div>
  )
}

// ── Checklist de linhas class_bp_dre (quadro livre) ──────────────────────────

function BpDreChecklist({ options, selecionados, onToggle }: {
  options: ClassBpDreOpt[]
  selecionados: Set<number>
  onToggle: (id: number) => void
}) {
  const [busca, setBusca] = useState('')
  const q = busca.trim().toLowerCase()
  // sempre mostra as selecionadas; filtra as demais pela busca
  const visiveis = options.filter(o => selecionados.has(o.id) || q === '' || o.desc_bp_dre.toLowerCase().includes(q))
  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Linhas de BP/DRE (quadro livre)</p>
      <input
        type="text"
        value={busca}
        onChange={e => setBusca(e.target.value)}
        placeholder="Buscar linha de BP/DRE…"
        className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-48 overflow-y-auto border border-gray-100 rounded-lg p-3">
        {visiveis.map(o => (
          <label key={o.id} className="flex items-center gap-2 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={selecionados.has(o.id)}
              onChange={() => onToggle(o.id)}
              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-gray-700">{o.desc_bp_dre}</span>
          </label>
        ))}
        {visiveis.length === 0 && <p className="text-xs text-gray-400 col-span-full">Nenhuma linha de BP/DRE encontrada.</p>}
      </div>
    </div>
  )
}

// ── Editor de campos calculados (linhas negrito da nota quadro) ───────────────

interface OperandoOpt { id: number; desc: string }

function CamposCalculadosEditor({ idNota, campos, classNeOperandos, bpDreOperandos, onChanged, mostrarSinais, onToggleSinais }: {
  idNota: number
  campos: NotaCampo[]
  classNeOperandos: OperandoOpt[]
  bpDreOperandos: OperandoOpt[]
  onChanged: () => void
  mostrarSinais: boolean
  onToggleSinais: (v: boolean) => void
}) {
  async function handleAdd() {
    await addNotaCampo(idNota, 'Novo campo', campos.length + 1)
    onChanged()
  }
  return (
    <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 space-y-3">
      <div className="flex items-center gap-2">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex-1">Campos calculados (linhas em negrito)</p>
        {campos.length > 0 && (
          <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none whitespace-nowrap" title="Mostra (+)/(−) na frente das contas conforme somam ou subtraem nos campos calculados">
            <input type="checkbox" checked={mostrarSinais} onChange={e => onToggleSinais(e.target.checked)} className="w-3.5 h-3.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
            Mostrar sinais (+/−)
          </label>
        )}
        <button onClick={handleAdd} className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium">
          <Plus size={14} /> Campo calculado
        </button>
      </div>
      {campos.length === 0 && <p className="text-xs text-gray-400">Nenhum campo calculado. Ex.: "Receita Bruta de Serviços" = soma das receitas.</p>}
      {campos.map(campo => (
        <CampoRow
          key={campo.id}
          campo={campo}
          classNeOperandos={classNeOperandos}
          bpDreOperandos={bpDreOperandos}
          outrosCampos={campos.filter(c => c.id !== campo.id).map(c => ({ id: c.id, desc: c.descricao }))}
          onChanged={onChanged}
        />
      ))}
    </div>
  )
}

function CampoRow({ campo, classNeOperandos, bpDreOperandos, outrosCampos, onChanged }: {
  campo: NotaCampo
  classNeOperandos: OperandoOpt[]
  bpDreOperandos: OperandoOpt[]
  outrosCampos: OperandoOpt[]
  onChanged: () => void
}) {
  const [desc, setDesc] = useState(campo.descricao)

  const signClassNe = (id: number) => campo.operandos.find(op => op.idClassNotaExplicativa === id)?.sinal ?? 0
  const signBpDre = (id: number) => campo.operandos.find(op => op.idClassBpDre === id)?.sinal ?? 0
  const signCampoRef = (id: number) => campo.operandos.find(op => op.idNotaCampoRef === id)?.sinal ?? 0
  const signResultado = campo.operandos.find(op => op.flResultadoExercicio)?.sinal ?? 0

  async function salvarDesc() {
    if (desc.trim() !== campo.descricao) { await updateNotaCampo(campo.id, { descricao: desc.trim() || 'Campo' }); onChanged() }
  }
  async function toggleBranco() {
    await updateNotaCampo(campo.id, { flLinhaBrancoDepois: !campo.flLinhaBrancoDepois }); onChanged()
  }
  async function handleRemove() { await removeNotaCampo(campo.id); onChanged() }

  function cycle(cur: 0 | 1 | -1): 0 | 1 | -1 { return cur === 0 ? 1 : cur === 1 ? -1 : 0 }

  async function setSign(kind: 'ne' | 'bpdre' | 'campo', id: number, novo: 0 | 1 | -1) {
    const restantes = campo.operandos.filter(op =>
      kind === 'ne' ? op.idClassNotaExplicativa !== id
        : kind === 'bpdre' ? op.idClassBpDre !== id
        : op.idNotaCampoRef !== id
    )
    const next: NotaCampoOperando[] = [...restantes]
    if (novo !== 0) {
      next.push(kind === 'ne' ? { idClassNotaExplicativa: id, sinal: novo }
        : kind === 'bpdre' ? { idClassBpDre: id, sinal: novo }
        : { idNotaCampoRef: id, sinal: novo })
    }
    await setNotaCampoOperandos(campo.id, next)
    onChanged()
  }

  async function setSignResultado(novo: 0 | 1 | -1) {
    const restantes = campo.operandos.filter(op => !op.flResultadoExercicio)
    const next: NotaCampoOperando[] = [...restantes]
    if (novo !== 0) next.push({ flResultadoExercicio: true, sinal: novo })
    await setNotaCampoOperandos(campo.id, next)
    onChanged()
  }

  const chip = (sinal: 0 | 1 | -1) =>
    sinal === 1 ? 'bg-emerald-100 text-emerald-700' : sinal === -1 ? 'bg-rose-100 text-rose-700' : 'bg-gray-100 text-gray-400'
  const chipTxt = (sinal: 0 | 1 | -1) => (sinal === 1 ? '+' : sinal === -1 ? '−' : '·')

  return (
    <div className="rounded border border-gray-200 bg-white p-2 space-y-2">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={desc}
          onChange={e => setDesc(e.target.value)}
          onBlur={salvarDesc}
          className="flex-1 text-sm font-semibold border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Descrição (ex.: Receita Bruta de Serviços)"
        />
        <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none whitespace-nowrap" title="Insere uma linha em branco após este campo">
          <input type="checkbox" checked={campo.flLinhaBrancoDepois} onChange={toggleBranco} className="w-3.5 h-3.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
          Linha em branco depois
        </label>
        <button onClick={handleRemove} className="text-gray-300 hover:text-red-500 p-1" title="Remover campo"><Trash2 size={15} /></button>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <button onClick={() => setSignResultado(cycle(signResultado as 0 | 1 | -1))} className="flex items-center gap-1 text-xs text-gray-800 font-medium" title="Resultado do exercício (total da DRE) como operando">
          <span className={`inline-flex items-center justify-center w-4 h-4 rounded font-bold ${chip(signResultado as 0 | 1 | -1)}`}>{chipTxt(signResultado as 0 | 1 | -1)}</span>
          Resultado do Exercício (DRE)
        </button>
        <span className="w-full text-[10px] font-semibold text-gray-400 uppercase tracking-wider mt-0.5">Linhas</span>
        {classNeOperandos.map(o => {
          const s = signClassNe(o.id) as 0 | 1 | -1
          return (
            <button key={`ne-${o.id}`} onClick={() => setSign('ne', o.id, cycle(s))} className="flex items-center gap-1 text-xs text-gray-700">
              <span className={`inline-flex items-center justify-center w-4 h-4 rounded font-bold ${chip(s)}`}>{chipTxt(s)}</span>
              {o.desc}
            </button>
          )
        })}
        {bpDreOperandos.length > 0 && <span className="w-full text-[10px] font-semibold text-gray-400 uppercase tracking-wider mt-0.5">Linhas de BP/DRE</span>}
        {bpDreOperandos.map(o => {
          const s = signBpDre(o.id) as 0 | 1 | -1
          return (
            <button key={`bp-${o.id}`} onClick={() => setSign('bpdre', o.id, cycle(s))} className="flex items-center gap-1 text-xs text-gray-700">
              <span className={`inline-flex items-center justify-center w-4 h-4 rounded font-bold ${chip(s)}`}>{chipTxt(s)}</span>
              {o.desc}
            </button>
          )
        })}
        {outrosCampos.length > 0 && <span className="w-full text-[10px] font-semibold text-indigo-400 uppercase tracking-wider mt-0.5">Outros campos calculados</span>}
        {outrosCampos.map(o => {
          const s = signCampoRef(o.id) as 0 | 1 | -1
          return (
            <button key={`campo-${o.id}`} onClick={() => setSign('campo', o.id, cycle(s))} className="flex items-center gap-1 text-xs text-indigo-700">
              <span className={`inline-flex items-center justify-center w-4 h-4 rounded font-bold ${chip(s)}`}>{chipTxt(s)}</span>
              {o.desc}
            </button>
          )
        })}
        {classNeOperandos.length === 0 && bpDreOperandos.length === 0 && <span className="text-xs text-gray-400">Selecione itens (class_ne ou BP/DRE) acima para usar como operandos.</span>}
      </div>
    </div>
  )
}

// ── Nota "Imobilizado": mapa de movimentação do período do filtro (Fase 24) ──
function NotaImobMapa({ params }: { params: DFParams }) {
  const m = useMapaImob(params, true)
  return (
    <div className="rounded-lg border border-gray-200 p-4">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Mapa de movimentação do imobilizado</p>
      <MapaImobView
        trecho={m.trecho}
        empresaId={params.empresa.id}
        descricoes={m.descricoes}
        carregando={m.carregando}
        erro={m.erro}
        semContas={m.semContas}
        semInicio={m.semInicio}
      />
    </div>
  )
}

// ── Blocos de detalhe abaixo do quadro: "(a) Título", sub-linhas e "Total de …" (Fase 25) ──
function BlocosDetalhe({ blocos, params }: { blocos: BlocoDetalhe[]; params: DFParams }) {
  return (
    <div className="space-y-4">
      {blocos.map(b => (
        <div key={b.letra}>
          <p className="text-sm font-semibold text-gray-800 mb-1">({b.letra}) {b.titulo}</p>
          {b.naoFecha && (
            <p className="text-xs text-red-600 mb-1">Este detalhe não fecha mais com a linha do quadro (conta nova com saldo ou conta que saiu da linha). Abra o detalhe da linha e redistribua.</p>
          )}
          <NotaQuadroView quadro={blocoComoQuadro(b, !!params.periodo1)} params={params} />
        </div>
      ))}
    </div>
  )
}
