// Razão do imobilizado (Fase 24, docs/DATABASE.md §1-O)
//
// Importa, por mês, os lançamentos das contas do imobilizado (razão Apollo, razão NBS ou ECD),
// classifica pelas regras de src/lib/imobRegras.ts e confere com o balancete do mês.
// Somente usuário interno (rota dentro de SomenteInterno; a RLS barra a gravação do cliente).
import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, BookText, CheckCircle2, Loader2, Trash2, Upload, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { useGrupoId } from '../../contexts/GrupoContext'
import { pickFileWithName } from '../../lib/fileUtils'
import { fmtMoeda } from '../../lib/dfUtils'
import { ROTULO_FONTE, type FonteRazao } from '../../lib/razaoParsers'
import { fetchImportacoesRazao, type ImportacaoRazao } from '../../lib/imobilizado'
import { prepararImportacao, gravarMes, type Preparacao } from './importar'
import LancamentosImobModal from './LancamentosImobModal'

interface Empresa { id: number; abreviacao: string; razao_social: string; cnpj: string | null }

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const rotMes = (ano: number, mes: number) => `${MESES[mes - 1]}/${ano}`
const MAX_BYTES = 150 * 1024 * 1024

export default function RazaoImobilizado(): JSX.Element {
  const idGrupo = useGrupoId()
  const { user } = useAuth()
  const qc = useQueryClient()
  const [empresaId, setEmpresaId] = useState<number | null>(null)
  const [preparando, setPreparando] = useState(false)
  const [prep, setPrep] = useState<Preparacao | null>(null)
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [gravando, setGravando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [verMes, setVerMes] = useState<{ ano: number; mes: number } | null>(null)
  const [excluir, setExcluir] = useState<ImportacaoRazao | null>(null)

  const { data: empresas = [], isLoading: loadingEmp } = useQuery({
    queryKey: ['razao_empresas', idGrupo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('empresa').select('id, abreviacao, razao_social, cnpj')
        .eq('id_grupo_empresarial', idGrupo).order('abreviacao')
      if (error) throw error
      return data as Empresa[]
    },
  })
  const empresa = empresas.find(e => e.id === empresaId) ?? empresas[0] ?? null

  const { data: importacoes = [], isLoading: loadingImp } = useQuery({
    queryKey: ['razao_importacoes', empresa?.id],
    enabled: empresa != null,
    queryFn: () => fetchImportacoesRazao(empresa!.id),
  })

  const chave = (ano: number, mes: number) => `${ano}-${mes}`

  async function escolherArquivo() {
    if (!empresa) return
    setErro(null); setAviso(null); setPrep(null)
    const f = await pickFileWithName('.csv,.txt,.xlsx,.xls')
    if (!f) return
    if (f.buf.byteLength > MAX_BYTES) { setErro('Arquivo maior que 150 MB.'); return }
    setPreparando(true)
    try {
      const p = await prepararImportacao(empresa.id, f.buf, f.name, empresa.cnpj)
      if (!p.meses.length) throw new Error('Nenhum lançamento das contas do imobilizado classificadas foi encontrado no arquivo.')
      setPrep(p)
      // padrão: meses com plano; não marca o que substituiria importação de outra fonte
      setMarcados(new Set(p.meses
        .filter(m => m.planoId != null && (!m.existente || m.existente.fonte === p.fonte))
        .map(m => chave(m.ano, m.mes))))
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao ler o arquivo.')
    } finally {
      setPreparando(false)
    }
  }

  async function importar() {
    if (!prep || !empresa) return
    const lista = prep.meses.filter(m => marcados.has(chave(m.ano, m.mes)))
    setErro(null); setAviso(null)
    let feitos = 0
    try {
      for (const m of lista) {
        setGravando(`${rotMes(m.ano, m.mes)} (${feitos + 1} de ${lista.length})`)
        await gravarMes(empresa.id, prep.fonte, prep.arquivo, user?.email ?? null, m)
        feitos++
      }
      setAviso(`${feitos} ${feitos === 1 ? 'mês importado' : 'meses importados'}.`)
      setPrep(null)
    } catch (e) {
      setErro(`${feitos} de ${lista.length} meses gravados. Erro em ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setGravando(null)
      qc.invalidateQueries({ queryKey: ['razao_importacoes'] })
      qc.invalidateQueries({ queryKey: ['imob_lancamentos'] })
    }
  }

  async function confirmarExclusao() {
    if (!excluir) return
    setErro(null); setAviso(null)
    const { data, error } = await supabase.from('razao_importacao').delete().eq('id', excluir.id).select('id')
    if (error) setErro(error.message)
    else if (!data?.length) setErro('Sem permissão para excluir.')
    else setAviso(`${rotMes(excluir.ano, excluir.mes)} excluído.`)
    setExcluir(null)
    qc.invalidateQueries({ queryKey: ['razao_importacoes'] })
    qc.invalidateQueries({ queryKey: ['imob_lancamentos'] })
  }

  const totaisPrep = useMemo(() => {
    if (!prep) return null
    const sel = prep.meses.filter(m => marcados.has(chave(m.ano, m.mes)))
    return { meses: sel.length, lanc: sel.reduce((s, m) => s + m.lancamentos.length, 0), revisar: sel.reduce((s, m) => s + m.aRevisar, 0) }
  }, [prep, marcados])

  const anos = useMemo(() => [...new Set(importacoes.map(i => i.ano))].sort((a, b) => b - a), [importacoes])

  if (loadingEmp) {
    return <div className="flex items-center justify-center h-full text-gray-500"><Loader2 className="animate-spin mr-2" size={20} /> Carregando...</div>
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-shrink-0 border-b border-gray-200 bg-white px-8 pt-5 pb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BookText size={22} className="text-blue-600" />
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Razão do imobilizado</h1>
              <p className="text-sm text-gray-500 mt-0.5">
                Lançamentos das contas do imobilizado, por mês: razão Apollo (CSV), razão NBS (XLSX) ou ECD. Reimportar um mês substitui o anterior.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={empresa?.id ?? ''}
              onChange={e => { setEmpresaId(Number(e.target.value)); setPrep(null); setErro(null); setAviso(null) }}
              className="text-sm border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {empresas.map(e => <option key={e.id} value={e.id}>{e.abreviacao} — {e.razao_social}</option>)}
            </select>
            <button
              onClick={escolherArquivo}
              disabled={!empresa || preparando || gravando != null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {preparando ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              {preparando ? 'Lendo arquivo...' : 'Importar arquivo'}
            </button>
          </div>
        </div>
        {erro && <p className="text-sm text-red-700">{erro}</p>}
        {aviso && <p className="text-sm text-emerald-700">{aviso}</p>}
      </div>

      <div className="flex-1 overflow-auto bg-gray-50 px-8 py-4 space-y-6">
        {prep && (
          <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Prévia — {prep.arquivo}</h2>
                <p className="text-xs text-gray-500">
                  {ROTULO_FONTE[prep.fonte]} · {prep.contasNoArquivo} contas no arquivo
                  {prep.linhasInvalidas > 0 && <> · <span className="text-amber-700">{prep.linhasInvalidas} linhas ilegíveis ignoradas</span></>}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setPrep(null)} disabled={gravando != null} className="px-3 py-1.5 rounded-lg text-sm text-gray-600 hover:bg-gray-100">Cancelar</button>
                <button
                  onClick={importar}
                  disabled={!totaisPrep?.meses || gravando != null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  {gravando ? <><Loader2 size={14} className="animate-spin" /> Gravando {gravando}</> : `Importar ${totaisPrep?.meses ?? 0} ${totaisPrep?.meses === 1 ? 'mês' : 'meses'} (${totaisPrep?.lanc ?? 0} lançamentos)`}
                </button>
              </div>
            </div>
            {prep.contasSemClasse.length > 0 && (
              <p className="text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2">
                <AlertTriangle size={13} className="inline mr-1" />
                {prep.contasSemClasse.length} {prep.contasSemClasse.length === 1 ? 'conta parece' : 'contas parecem'} do imobilizado mas não {prep.contasSemClasse.length === 1 ? 'tem' : 'têm'} classe e {prep.contasSemClasse.length === 1 ? 'ficou' : 'ficaram'} de fora:{' '}
                {prep.contasSemClasse.slice(0, 6).map(c => `${c.conta} ${c.desc}`).join('; ')}{prep.contasSemClasse.length > 6 ? '…' : ''}
              </p>
            )}
            <table className="w-full text-sm">
              <thead className="text-xs text-gray-500 text-left border-b border-gray-200">
                <tr>
                  <th className="py-1.5 w-8">
                    <input
                      type="checkbox"
                      checked={prep.meses.filter(m => m.planoId != null).every(m => marcados.has(chave(m.ano, m.mes)))}
                      onChange={e => setMarcados(new Set(e.target.checked ? prep.meses.filter(m => m.planoId != null).map(m => chave(m.ano, m.mes)) : []))}
                    />
                  </th>
                  <th className="py-1.5 font-medium">Mês</th>
                  <th className="py-1.5 font-medium text-right">Lançamentos</th>
                  <th className="py-1.5 font-medium text-right">Débitos</th>
                  <th className="py-1.5 font-medium text-right">Créditos</th>
                  <th className="py-1.5 font-medium text-right">A revisar</th>
                  <th className="py-1.5 font-medium pl-4">Conferência com o balancete</th>
                  <th className="py-1.5 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody>
                {prep.meses.map(m => {
                  const k = chave(m.ano, m.mes)
                  const semPlano = m.planoId == null
                  return (
                    <tr key={k} className={`border-b border-gray-50 ${semPlano ? 'text-gray-400' : ''}`}>
                      <td className="py-1">
                        <input
                          type="checkbox" disabled={semPlano} checked={marcados.has(k)}
                          onChange={e => {
                            const s = new Set(marcados)
                            if (e.target.checked) s.add(k); else s.delete(k)
                            setMarcados(s)
                          }}
                        />
                      </td>
                      <td className="py-1 font-medium">{rotMes(m.ano, m.mes)}</td>
                      <td className="py-1 text-right tabular-nums">{m.lancamentos.length}</td>
                      <td className="py-1 text-right tabular-nums">{fmtMoeda(m.debito)}</td>
                      <td className="py-1 text-right tabular-nums">{fmtMoeda(m.credito)}</td>
                      <td className={`py-1 text-right tabular-nums ${m.aRevisar ? 'text-amber-700 font-medium' : 'text-gray-400'}`}>{m.aRevisar || '—'}</td>
                      <td className="py-1 pl-4 text-xs">
                        {semPlano ? 'sem vigência de plano neste ano'
                          : m.conferencia === 'ok' ? <span className="text-emerald-700 inline-flex items-center gap-1"><CheckCircle2 size={13} /> bate</span>
                          : m.conferencia === 'sem_balancete' ? <span className="text-gray-500">sem balancete do mês</span>
                          : (
                            <span className="text-red-700" title={m.divergencias.map(d => `${d.conta} ${d.desc}: razão D ${fmtMoeda(d.razaoD)} C ${fmtMoeda(d.razaoC)} × balancete D ${fmtMoeda(d.balD)} C ${fmtMoeda(d.balC)}`).join('\n')}>
                              <AlertTriangle size={13} className="inline mr-1" />
                              {m.divergencias.length} {m.divergencias.length === 1 ? 'conta diverge' : 'contas divergem'}: {m.divergencias.slice(0, 2).map(d => d.conta).join(', ')}{m.divergencias.length > 2 ? '…' : ''}
                            </span>
                          )}
                        {m.divergeEcd && <span className="block text-red-700">lançamentos ≠ saldos mensais (I155) da própria ECD</span>}
                      </td>
                      <td className="py-1 text-xs text-gray-500">
                        {m.existente
                          ? <span className={m.existente.fonte !== prep.fonte ? 'text-amber-700' : ''}>substitui {m.existente.fonte} de {new Date(m.existente.data).toLocaleDateString('pt-BR')}{m.manuaisPreservados ? ` · ${m.manuaisPreservados} classificações manuais mantidas` : ''}</span>
                          : 'novo'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-gray-700">Meses importados {empresa ? `— ${empresa.abreviacao}` : ''}</h2>
          {loadingImp ? (
            <div className="flex items-center text-gray-500 text-sm"><Loader2 className="animate-spin mr-2" size={16} /> Carregando...</div>
          ) : importacoes.length === 0 ? (
            <p className="text-sm text-gray-500">Nenhum mês importado para esta empresa.</p>
          ) : anos.map(ano => (
            <div key={ano} className="bg-white rounded-xl shadow-sm overflow-hidden">
              <div className="px-4 py-2 bg-gray-100 text-xs font-semibold text-gray-600">{ano}</div>
              <table className="w-full text-sm">
                <tbody>
                  {importacoes.filter(i => i.ano === ano).map(i => (
                    <tr key={i.id} className="border-t border-gray-100 hover:bg-gray-50">
                      <td className="px-4 py-1.5 font-medium w-24">
                        <button onClick={() => setVerMes({ ano: i.ano, mes: i.mes })} className="text-blue-700 hover:underline">{rotMes(i.ano, i.mes)}</button>
                      </td>
                      <td className="px-2 py-1.5 text-xs text-gray-500 w-20">{i.fonte as FonteRazao}</td>
                      <td className="px-2 py-1.5 text-xs text-gray-500 truncate max-w-xs" title={i.arquivo}>{i.arquivo}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-xs">{i.qtd} lanç.</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-xs">D {fmtMoeda(i.debito)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-xs">C {fmtMoeda(i.credito)}</td>
                      <td className="px-2 py-1.5 text-xs text-gray-400">{new Date(i.data).toLocaleDateString('pt-BR')} {i.usuario ?? ''}</td>
                      <td className="px-2 py-1.5 w-8">
                        <button onClick={() => setExcluir(i)} title="Excluir o mês" className="text-gray-300 hover:text-red-600"><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      </div>

      {excluir && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl p-5 w-96 space-y-4">
            <div className="flex items-start justify-between">
              <h3 className="text-sm font-semibold text-gray-900">Excluir {rotMes(excluir.ano, excluir.mes)}?</h3>
              <button onClick={() => setExcluir(null)} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
            </div>
            <p className="text-sm text-gray-600">Os {excluir.qtd} lançamentos do mês, inclusive as classificações manuais, serão apagados.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setExcluir(null)} className="px-3 py-1.5 rounded-lg text-sm text-gray-600 hover:bg-gray-100">Cancelar</button>
              <button onClick={confirmarExclusao} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700">Excluir</button>
            </div>
          </div>
        </div>
      )}

      {verMes && empresa && (
        <LancamentosImobModal
          empresaId={empresa.id}
          titulo={`${empresa.abreviacao} — ${rotMes(verMes.ano, verMes.mes)}`}
          de={verMes}
          ate={verMes}
          onClose={() => setVerMes(null)}
        />
      )}
    </div>
  )
}
