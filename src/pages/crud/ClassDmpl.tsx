import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import CrudTable, { type ColDef, type FieldDef } from '../../components/CrudTable'

/** Colunas da DMPL (class_dmpl, global — DATABASE.md §1-M). */
interface ColunaDmpl {
  id: number
  desc_dmpl: string
  indice: number
  fl_resultado: boolean
}

const columns: ColDef<ColunaDmpl>[] = [
  { header: 'Ordem', render: (r) => <span className="text-gray-500">{r.indice}</span> },
  { header: 'Coluna', render: (r) => <span className="font-medium">{r.desc_dmpl}</span> },
  {
    header: 'Recebe o resultado',
    render: (r) => r.fl_resultado
      ? <span className="inline-flex px-2 py-0.5 rounded text-xs font-medium bg-violet-50 text-violet-700">Sim</span>
      : <span className="text-gray-300 text-xs">—</span>,
  },
]

const fields: FieldDef[] = [
  { name: 'desc_dmpl', label: 'Nome da coluna', type: 'text', required: true, placeholder: 'ex: Reserva de Lucros' },
  { name: 'indice', label: 'Ordem (da esquerda para a direita)', type: 'number', placeholder: 'ex: 30' },
  { name: 'fl_resultado', label: 'Recebe o resultado do exercício (só uma coluna)', type: 'checkbox' },
]

type Valores = Record<string, string | number | boolean | null>

function limpar(v: Valores) {
  const desc = String(v.desc_dmpl ?? '').trim()
  if (!desc) throw new Error('Informe o nome da coluna.')
  if (desc.length > 80) throw new Error('Nome com mais de 80 caracteres.')
  const indice = typeof v.indice === 'number' && Number.isFinite(v.indice) ? Math.trunc(v.indice) : 0
  return { desc_dmpl: desc, indice, fl_resultado: v.fl_resultado === true }
}

function traduzirErro(e: { code?: string; message: string }): Error {
  if (e.code === '23505') return new Error('Só uma coluna pode receber o resultado do exercício.')
  if (e.code === '23503') return new Error('A coluna está ligada a itens de BP/DRE ou a movimentações e não pode ser excluída.')
  return new Error(e.message)
}

export default function ClassDmpl(): JSX.Element {
  const qc = useQueryClient()
  const invalidar = () => qc.invalidateQueries({ queryKey: ['class_dmpl'] })

  const { data = [], isLoading } = useQuery({
    queryKey: ['class_dmpl'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('class_dmpl')
        .select('id, desc_dmpl, indice, fl_resultado')
        .order('indice')
      if (error) throw error
      return data as ColunaDmpl[]
    },
  })

  const add = useMutation({
    mutationFn: async (values: Valores) => {
      const { error } = await supabase.from('class_dmpl').insert(limpar(values))
      if (error) throw traduzirErro(error)
    },
    onSuccess: invalidar,
  })

  const edit = useMutation({
    mutationFn: async ({ id, values }: { id: number; values: Valores }) => {
      const { data: upd, error } = await supabase.from('class_dmpl').update(limpar(values)).eq('id', id).select('id')
      if (error) throw traduzirErro(error)
      if (!upd || upd.length === 0) throw new Error('Sem permissão para alterar esta coluna.')
    },
    onSuccess: invalidar,
  })

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { data: del, error } = await supabase.from('class_dmpl').delete().eq('id', id).select('id')
      if (error) throw traduzirErro(error)
      if (!del || del.length === 0) throw new Error('Sem permissão para excluir esta coluna.')
    },
    onSuccess: invalidar,
  })

  return (
    <CrudTable
      title="Colunas da DMPL"
      columns={columns}
      data={data}
      loading={isLoading}
      fields={fields}
      onAdd={(v) => add.mutateAsync(v)}
      onEdit={(id, v) => edit.mutateAsync({ id: id as number, values: v })}
      onDelete={(id) => remove.mutateAsync(id as number)}
    />
  )
}
