import { Mark } from '@tiptap/react'

/** Cores permitidas no texto das notas (ex.: vermelho = trecho a revisar). Fora desta lista, a cor é ignorada. */
export const CORES_TEXTO = [
  { hex: '#DC2626', nome: 'Vermelho' },
  { hex: '#EA580C', nome: 'Laranja' },
  { hex: '#2563EB', nome: 'Azul' },
  { hex: '#16A34A', nome: 'Verde' },
] as const

const PERMITIDAS = new Set<string>(CORES_TEXTO.map(c => c.hex))

/** Cor do elemento (`style="color: ..."`, em hex ou rgb) se for uma das permitidas; senão undefined. */
export function corDoElemento(el: Element): string | undefined {
  const bruto = (el as HTMLElement).style?.color?.trim()
  if (!bruto) return undefined
  let hex = bruto.toUpperCase()
  const rgb = bruto.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i)
  if (rgb) hex = '#' + rgb.slice(1, 4).map(n => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase()
  return PERMITIDAS.has(hex) ? hex : undefined
}

declare module '@tiptap/react' {
  interface Commands<ReturnType> {
    corTexto: {
      setCorTexto: (cor: string) => ReturnType
      unsetCorTexto: () => ReturnType
    }
  }
}

/** Marca de cor do texto: grava `<span style="color: #RRGGBB">`, só com as cores de CORES_TEXTO. */
export const CorTexto = Mark.create({
  name: 'corTexto',

  addAttributes() {
    return {
      cor: {
        default: null,
        parseHTML: el => corDoElemento(el) ?? null,
        renderHTML: attrs => (attrs.cor ? { style: `color: ${attrs.cor}` } : {}),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span', getAttrs: el => (corDoElemento(el as Element) ? null : false) }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0]
  },

  addCommands() {
    return {
      setCorTexto: cor => ({ commands }) => (PERMITIDAS.has(cor) ? commands.setMark(this.name, { cor }) : false),
      unsetCorTexto: () => ({ commands }) => commands.unsetMark(this.name),
    }
  },
})
