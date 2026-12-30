import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import CrudTable, { type ColDef, type FieldDef } from '../../components/CrudTable'
import { fetchClassesImob, type ClasseImob } from '../../lib/imobilizado'

/** Classes do imobilizado (class_imobilizado, global — DATABASE.md §1-O): linhas do mapa e da nota. */

const columns: ColDef<ClasseImob>[] = [
  { header: 'Ordem', render: (r) => <span className="text-gray-500">{r.indice}</span> },
  { header: 'Classe', render: (r) => <span className="font-medium">{r.desc}</span> },
  {
    header: 'Taxa de depreciação a.a.',
    render: (r) => r.taxa == null
      ? <span className="text-gray-300 text-xs">—</span>
      : <span>{r.taxa.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</span>,
  },
]

const fields: FieldDef[] = [
  { name: 'desc_imobilizado', label: 'Classe', type: 'text', required: true, placeholder: 'ex: Máquinas e equipamentos' },
  { name: 'indice', label: 'Ordem (de cima para baixo)', type: 'number', placeholder: 'ex: 40' },
  { name: 'taxa_depreciacao', label: 'Taxa de depreciação a.a. em % (vazio = não deprecia)', type: 'number', placeholder: 'ex: 10' },
]

type Valores = Record<string, string | number | boolean | null>

function limpar(v: Valores) {
  const desc = String(v.desc_imobilizado ?? '').trim()
  if (!desc) throw new Error('Informe a classe.')
  if (desc.length > 80) throw new Error('Classe com mais de 80 caracteres.')
  const indice = typeof v.indice === 'number' && Number.isFinite(v.indice) ? Math.trunc(v.indice) : 0
  let taxa: number | null = null
  if (typeof v.taxa_depreciacao === 'number' && Number.isFinite(v.taxa_depreciacao)) {
    if (v.taxa_depreciacao < 0 || v.taxa_depreciacao > 100) throw new Error('A taxa deve estar entre 0% e 100%.')
    taxa = Math.round(v.taxa_depreciacao * 100) / 100
  }
  return { desc_imobilizado: desc, indice, taxa_depreciacao: taxa }
}

function traduzirErro(e: { code?: string; message: string }): Error {
  if (e.code === '23503') return new Error('A classe está ligada a contas do plano e não pode ser excluída.')
  return new Error(e.message)
}

interface Linha extends ClasseImob {
  desc_imobilizado: string
  taxa_depreciacao: number | null
}

export default function ClassImobilizado(): JSX.Element {
  const qc = useQueryClient()
  const invalidar = () => qc.invalidateQueries({ queryKey: ['class_imobilizado'] })

  const { data = [], isLoading } = useQuery({
    queryKey: ['class_imobilizado'],
    queryFn: fetchClassesImob,
  })
  // o formulário do CrudTable lê os campos pelo nome da coluna do banco
  const linhas: Linha[] = data.map(c => ({ ...c, desc_imobilizado: c.desc, taxa_depreciacao: c.taxa }))

  const add = useMutation({
    mutationFn: async (values: Valores) => {
      const { error } = await supabase.from('class_imobilizado').insert(limpar(values))
      if (error) throw traduzirErro(error)
    },
    onSuccess: invalidar,
  })

  const edit = useMutation({
    mutationFn: async ({ id, values }: { id: number; values: Valores }) => {
      const { data: upd, error } = await supabase.from('class_imobilizado').update(limpar(values)).eq('id', id).select('id')
      if (error) throw traduzirErro(error)
      if (!upd || upd.length === 0) throw new Error('Sem permissão para alterar esta classe.')
    },
    onSuccess: invalidar,
  })

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { data: del, error } = await supabase.from('class_imobilizado').delete().eq('id', id).select('id')
      if (error) throw traduzirErro(error)
      if (!del || del.length === 0) throw new Error('Sem permissão para excluir esta classe.')
    },
    onSuccess: invalidar,
  })

  return (
    <CrudTable
      title="Classes do imobilizado"
      columns={columns}
      data={linhas}
      loading={isLoading}
      fields={fields}
      onAdd={(v) => add.mutateAsync(v)}
      onEdit={(id, v) => edit.mutateAsync({ id: id as number, values: v })}
      onDelete={(id) => remove.mutateAsync(id as number)}
    />
  )
}
