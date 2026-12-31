import { useSyncExternalStore } from 'react'

/**
 * Tema claro/escuro. A escolha fica no navegador (localStorage "tema"); sem escolha, segue o
 * sistema. O index.html aplica a classe "dark" no <html> antes de o app carregar, para a tela
 * não piscar clara; aqui só se troca e se avisa quem desenha o seletor.
 */
export type Tema = 'claro' | 'escuro'

const CHAVE = 'tema'
const ouvintes = new Set<() => void>()

function temaAtual(): Tema {
  return document.documentElement.classList.contains('dark') ? 'escuro' : 'claro'
}

export function definirTema(tema: Tema): void {
  const html = document.documentElement
  // transição suave só durante a troca (não em toda mudança de tela)
  html.classList.add('trocando-tema')
  html.classList.toggle('dark', tema === 'escuro')
  try {
    localStorage.setItem(CHAVE, tema)
  } catch {
    /* navegador sem localStorage: vale só nesta aba */
  }
  window.setTimeout(() => html.classList.remove('trocando-tema'), 250)
  ouvintes.forEach((f) => f())
}

export function useTema(): [Tema, (t: Tema) => void] {
  const tema = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    temaAtual,
  )
  return [tema, definirTema]
}
