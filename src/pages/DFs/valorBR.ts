// Campos de valor em reais das telas de lançamento (movimentações da DMPL, ajustes da DFC).
import { ehZero } from '../../lib/dmpl'

/** Número no formato do campo: "1.234,56"; zero = vazio. */
export const fmtInput = (v: number) => (ehZero(v) ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

/** "1.234,56", "-1234,5" ou "(1.234,56)" → número; vazio = 0; inválido = NaN. */
export function parseValor(s: string): number {
  let t = s.trim()
  if (!t) return 0
  let neg = false
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1).trim() }
  if (t.startsWith('-')) { neg = !neg; t = t.slice(1).trim() }
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(t)) return NaN
  const n = Number(t.replace(/\./g, '').replace(',', '.'))
  return neg ? -n : n
}
