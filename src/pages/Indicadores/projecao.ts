// Projeção de um indicador pela tendência histórica: suavização exponencial de Holt com tendência
// amortecida (Gardner e McKenzie, 1985). Os parâmetros são escolhidos pelo menor erro das previsões
// de um passo à frente sobre todo o histórico disponível (não só os últimos 12 meses).
//
// É uma extrapolação estatística da tendência passada: não considera sazonalidade, eventos futuros
// nem decisões da empresa. A faixa é aproximada (~95%), pelo desvio dos erros de um passo.

export const MIN_PONTOS_PROJECAO = 6

export interface Projecao {
  previsto: number[]
  minimo: number[]
  maximo: number[]
  alpha: number
  beta: number
  phi: number
  pontos: number
}

const ALPHAS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
const BETAS = [0.05, 0.1, 0.2, 0.3]
const PHIS = [0.8, 0.9, 0.95, 0.98]

function ajustar(y: number[], alpha: number, beta: number, phi: number) {
  let nivel = y[0]
  let tend = y[1] - y[0]
  let sse = 0
  for (let t = 1; t < y.length; t++) {
    const prev = nivel + phi * tend
    const erro = y[t] - prev
    sse += erro * erro
    const novoNivel = alpha * y[t] + (1 - alpha) * (nivel + phi * tend)
    tend = beta * (novoNivel - nivel) + (1 - beta) * phi * tend
    nivel = novoNivel
  }
  return { nivel, tend, sse }
}

/** Projeta `h` períodos à frente. `null` se houver menos de MIN_PONTOS_PROJECAO pontos. */
export function projetar(y: number[], h: number): Projecao | null {
  if (y.length < MIN_PONTOS_PROJECAO || y.some(v => !Number.isFinite(v))) return null

  let melhor: { alpha: number; beta: number; phi: number; nivel: number; tend: number; sse: number } | null = null
  for (const alpha of ALPHAS) for (const beta of BETAS) for (const phi of PHIS) {
    const r = ajustar(y, alpha, beta, phi)
    if (!melhor || r.sse < melhor.sse) melhor = { alpha, beta, phi, ...r }
  }
  if (!melhor) return null

  const sigma = Math.sqrt(melhor.sse / (y.length - 1))
  const previsto: number[] = [], minimo: number[] = [], maximo: number[] = []
  let somaPhi = 0
  for (let k = 1; k <= h; k++) {
    somaPhi += melhor.phi ** k
    const v = melhor.nivel + somaPhi * melhor.tend
    const margem = 1.96 * sigma * Math.sqrt(k)
    previsto.push(v)
    minimo.push(v - margem)
    maximo.push(v + margem)
  }
  return { previsto, minimo, maximo, alpha: melhor.alpha, beta: melhor.beta, phi: melhor.phi, pontos: y.length }
}
