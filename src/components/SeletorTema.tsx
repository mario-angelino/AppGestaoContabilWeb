import { Moon, Sun } from 'lucide-react'
import { useTema } from '../lib/tema'

/** Chave claro/escuro, no formato das referências (trilho com botão redondo). */
export default function SeletorTema({ compacto = false }: { compacto?: boolean }): JSX.Element {
  const [tema, definir] = useTema()
  const escuro = tema === 'escuro'
  const rotulo = escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={escuro}
      aria-label={rotulo}
      title={rotulo}
      onClick={() => definir(escuro ? 'claro' : 'escuro')}
      className={`relative shrink-0 rounded-full bg-gray-100 border border-gray-200 shadow-[inset_0_1px_3px_rgb(0_0_0/0.12)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 ${
        compacto ? 'h-[52px] w-7' : 'h-7 w-[52px]'
      }`}
    >
      <span
        className={`absolute top-[3px] left-[3px] h-5 w-5 grid place-items-center rounded-full bg-white text-orange-500 shadow-[0_1px_4px_rgb(0_0_0/0.25)] transition-transform duration-200 motion-reduce:transition-none ${
          escuro ? (compacto ? 'translate-y-6' : 'translate-x-6') : ''
        }`}
      >
        {escuro ? <Moon size={12} strokeWidth={2.5} /> : <Sun size={12} strokeWidth={2.5} />}
      </span>
    </button>
  )
}
