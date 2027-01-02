// Arredondamento único da impressão das DFs e NEs (R$ mil, sem centavos ou com centavos).
//
// 1. Tabela única: cada saldo impresso tem uma chave (o que é + período). Quem imprime lê o
//    valor daqui; o mesmo saldo sai igual em qualquer lugar porque é o mesmo número.
// 2. De cima para baixo: o total sai arredondado pelo valor real e as parcelas são
//    distribuídas pelo maior resto (cada uma muda no máximo 1 unidade), para somarem
//    exatamente o total. A DRE usa o arredondamento acumulado (cada subtotal em sequência
//    sai exato).
// 3. Verificação: depois de resolver, confere todas as somas e igualdades declaradas e
//    os saldos que deveriam ser iguais na origem. Qualquer divergência bloqueia a impressão.
//
// Tudo em inteiros: o valor real vira centavos e depois unidades da escala.

export type Escala = 'mil' | 'reais' | 'centavos'

/** centavos por unidade impressa */
const CENT: Record<Escala, number> = { mil: 100_000, reais: 100, centavos: 1 }

const TOL = 0.005 // meio centavo: abaixo disso, dois valores reais são o mesmo

/** arredonda metade para longe do zero (simétrico para negativos) */
const arred = (x: number) => (x < 0 ? -Math.round(-x) : Math.round(x))

/** valor em R$ → unidades inteiras da escala (passando por centavos) */
export function emUnidades(reais: number, escala: Escala): number {
  return arred(arred(reais * 100) / CENT[escala])
}

/** unidades da escala → R$ (o valor "ajustado" que os layouts recebem) */
export function deUnidades(u: number, escala: Escala): number {
  return escala === 'centavos' ? u / 100 : escala === 'reais' ? u : u * 1000
}

/** número impresso, sem sinal: 1.234 ou 1.234,56 */
export function fmtAbsEscala(reais: number, escala: Escala): string {
  const u = Math.abs(emUnidades(reais, escala))
  return escala === 'centavos'
    ? (u / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : u.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}

/** "(valores expressos em milhares de reais)" / "(valores expressos em reais)" */
export function textoEscala(escala: Escala): string {
  return escala === 'mil' ? '(valores expressos em milhares de reais)' : '(valores expressos em reais)'
}

export interface Divergencia {
  tipo: 'soma' | 'origem' | 'igualdade'
  onde: string
  detalhe: string
}

interface Parcela { chave: string; sinal: 1 | -1 }

interface Relacao {
  tipo: 'soma' | 'acumulada' | 'derivada'
  total: string
  parcelas: Parcela[]
  onde: string
  fase: number
}

export class Arredondador {
  readonly escala: Escala
  /** fase das relações declaradas a seguir: uma fase nunca muda o que a anterior fixou */
  fase = 1
  private bruto = new Map<string, number>()   // R$
  private local = new Map<string, string>()   // onde o valor aparece (para o relatório)
  private fixo = new Map<string, number>()    // unidades
  private relacoes: Relacao[] = []
  private iguais: { a: string; b: string; onde: string }[] = []
  private raizes: { chave: string; fase: number }[] = []
  private divs: Divergencia[] = []
  private resolvido = false

  constructor(escala: Escala) {
    this.escala = escala
  }

  private u(chave: string): number {
    return arred((this.bruto.get(chave) ?? 0) * 100) / CENT[this.escala]
  }

  private fmt(reais: number): string {
    const s = fmtAbsEscala(reais, this.escala)
    return reais < 0 ? `(${s})` : s
  }

  private fmtU(u: number): string {
    return this.fmt(deUnidades(u, this.escala))
  }

  /** Registra um valor com chave própria. Chave repetida com outro valor é divergência. */
  valor(chave: string, reais: number, onde: string): string {
    const ant = this.bruto.get(chave)
    if (ant == null) {
      this.bruto.set(chave, reais)
      this.local.set(chave, onde)
    } else if (Math.abs(ant - reais) >= TOL) {
      this.divs.push({
        tipo: 'origem', onde,
        detalhe: `o mesmo saldo aparece com valores diferentes: ${this.fmtReal(ant)} em ${this.local.get(chave)} e ${this.fmtReal(reais)} aqui`,
      })
    }
    return chave
  }

  /**
   * Usa a chave de um saldo que já existe (ex.: a linha do BP no total da nota). Se o valor
   * real não bate, fica com a chave local; `exigir` registra isso como divergência.
   */
  compartilhar(chave: string, reais: number, onde: string, chaveLocal: string, exigir: boolean): string {
    const ant = this.bruto.get(chave)
    if (ant != null && Math.abs(ant - reais) < TOL) return chave
    if (ant != null && exigir) {
      this.divs.push({
        tipo: 'origem', onde,
        detalhe: `${this.fmtReal(reais)} aqui, mas ${this.fmtReal(ant)} em ${this.local.get(chave)} (diferença de ${this.fmtReal(reais - ant)})`,
      })
    }
    return this.valor(chaveLocal, reais, onde)
  }

  private fmtReal(reais: number): string {
    const s = Math.abs(reais).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return `R$ ${reais < 0 ? '-' : ''}${s}`
  }

  tem(chave: string): boolean {
    return this.bruto.has(chave)
  }

  /**
   * total = Σ sinal·parcela. `seFechar`: só declara se os valores reais já fecham (relações
   * que dependem de dados de fora, como a movimentação das investidas).
   */
  soma(total: string, parcelas: (string | Parcela)[], onde: string, opts: { seFechar?: boolean } = {}): void {
    const ps = parcelas.map(p => (typeof p === 'string' ? { chave: p, sinal: 1 as const } : p))
    if (opts.seFechar) {
      const dif = (this.bruto.get(total) ?? 0) - ps.reduce((s, p) => s + p.sinal * (this.bruto.get(p.chave) ?? 0), 0)
      if (Math.abs(dif) >= 0.01) return
    }
    this.relacoes.push({ tipo: 'soma', total, parcelas: ps, onde, fase: this.fase })
  }

  /** DRE: parcelas na ordem de impressão; cada soma acumulada sai com o seu próprio arredondamento. */
  acumulada(total: string, parcelas: string[], onde: string): void {
    this.relacoes.push({ tipo: 'acumulada', total, parcelas: parcelas.map(chave => ({ chave, sinal: 1 })), onde, fase: this.fase })
  }

  /** total = Σ sinal·parcela depois de as parcelas estarem fixadas (ex.: variação do caixa = fim − início). */
  derivada(total: string, parcelas: (string | Parcela)[], onde: string): void {
    const ps = parcelas.map(p => (typeof p === 'string' ? { chave: p, sinal: 1 as const } : p))
    this.relacoes.push({ tipo: 'derivada', total, parcelas: ps, onde, fase: this.fase })
  }

  /** O valor sai pelo seu próprio arredondamento, antes de qualquer distribuição da fase (ex.: resultado do exercício). */
  raiz(chave: string): void {
    this.raizes.push({ chave, fase: this.fase })
  }

  igual(a: string, b: string, onde: string): void {
    this.iguais.push({ a, b, onde })
  }

  // ── Resolução ────────────────────────────────────────────────────────────

  private fixar(chave: string): number {
    let v = this.fixo.get(chave)
    if (v == null) {
      v = arred(this.u(chave))
      this.fixo.set(chave, v)
    }
    return v
  }

  private distribuir(r: Relacao): void {
    const alvo = this.fixar(r.total)
    let resta = alvo
    const livres: { p: Parcela; base: number; frac: number; c: number }[] = []
    const vistos = new Set<string>()
    for (const p of r.parcelas) {
      if (vistos.has(p.chave)) continue
      vistos.add(p.chave)
      const f = this.fixo.get(p.chave)
      if (f != null) { resta -= p.sinal * f; continue }
      const c = p.sinal * this.u(p.chave)          // contribuição em unidades (pode ter fração)
      const base = Math.floor(c + 1e-9)
      livres.push({ p, base, frac: Math.max(0, c - base), c })
    }
    let extra = resta - livres.reduce((s, l) => s + l.base, 0)
    if (!livres.length) return
    let todos = 0
    if (extra < 0 || extra > livres.length) {
      // os valores reais não fecham com o total: não distorce as parcelas, só arredonda
      const real = (this.bruto.get(r.total) ?? 0) - r.parcelas.reduce((s, p) => s + p.sinal * (this.bruto.get(p.chave) ?? 0), 0)
      if (Math.abs(real) >= 0.01) {
        for (const l of livres) this.fixo.set(l.p.chave, l.p.sinal * arred(l.c))
        return
      }
      // fecham, mas o total e parcelas já fixados (de cima) pedem mais de 1 unidade: reparte o mínimo entre as livres
      todos = Math.floor(extra / livres.length)
      extra -= todos * livres.length
    }
    // o +1 vai para quem estava mais perto de arredondar para cima; linha zerada por último
    const ordem = livres.map((l, i) => ({ l, i })).sort((a, b) =>
      (b.l.frac - a.l.frac) || ((b.l.c !== 0 ? 1 : 0) - (a.l.c !== 0 ? 1 : 0)) || (Math.abs(b.l.c) - Math.abs(a.l.c)) || (a.i - b.i))
    const mais = new Set<number>()
    for (const { i } of ordem) { if (extra <= 0) break; mais.add(i); extra-- }
    livres.forEach((l, i) => this.fixo.set(l.p.chave, l.p.sinal * (l.base + todos + (mais.has(i) ? 1 : 0))))
  }

  private acumular(r: Relacao): void {
    if (r.parcelas.some(p => this.fixo.has(p.chave))) { this.distribuir(r); return }
    const alvo = this.fixar(r.total)
    let soma = 0
    let ant = 0
    r.parcelas.forEach((p, i) => {
      soma += this.u(p.chave)
      const atual = i === r.parcelas.length - 1 ? alvo : arred(soma)
      this.fixo.set(p.chave, atual - ant)
      ant = atual
    })
  }

  private derivar(r: Relacao): void {
    const v = r.parcelas.reduce((s, p) => s + p.sinal * this.fixar(p.chave), 0)
    if (!this.fixo.has(r.total)) this.fixo.set(r.total, v)
    // se já estava fixado, a verificação aponta a diferença
  }

  resolver(): Divergencia[] {
    const fases = [...new Set([...this.relacoes.map(r => r.fase), ...this.raizes.map(r => r.fase)])].sort((a, b) => a - b)
    for (const fase of fases) {
      for (const r of this.raizes) if (r.fase === fase) this.fixar(r.chave)
      const pend = this.relacoes.filter(r => r.fase === fase)
      const tira = (r: Relacao) => pend.splice(pend.indexOf(r), 1)
      const processa = (r: Relacao) => {
        tira(r)
        if (r.tipo === 'derivada') this.derivar(r)
        else if (r.tipo === 'acumulada') this.acumular(r)
        else this.distribuir(r)
      }
      while (pend.length) {
        // totais que ainda vão ser fixados por outra relação pendente
        const aFixar = new Set<string>()
        for (const r of pend) if (!this.fixo.has(r.total)) aFixar.add(r.total)
        // 1. total já fixado e parcelas livres que nenhuma outra relação vai fixar (de cima para baixo)
        const a = pend.find(r => r.tipo !== 'derivada' && this.fixo.has(r.total)
          && r.parcelas.every(p => this.fixo.has(p.chave) || !aFixar.has(p.chave)))
          ?? pend.find(r => r.tipo !== 'derivada' && this.fixo.has(r.total) && !pend.some(o => o !== r && aFixar.has(o.total) && r.parcelas.some(p => p.chave === o.total)))
        if (a) { processa(a); continue }
        // 2. derivada com todas as parcelas prontas
        const b = pend.find(r => r.tipo === 'derivada' && r.parcelas.every(p => this.fixo.has(p.chave)))
        if (b) { processa(b); continue }
        // 3. raiz: o total não é parcela nem resultado de outra relação pendente
        const usados = new Set<string>()
        for (const r of pend) {
          for (const p of r.parcelas) usados.add(p.chave)
          if (r.tipo === 'derivada') usados.add(r.total)
        }
        const c = pend.find(r => r.tipo !== 'derivada' && !usados.has(r.total))
        if (c) { processa(c); continue }
        // 4. derivada cujas parcelas não dependem de outra relação pendente
        const totais = new Set(pend.filter(r => r.tipo !== 'derivada').map(r => r.total))
        const d = pend.find(r => r.tipo === 'derivada' && r.parcelas.every(p => this.fixo.has(p.chave) || !totais.has(p.chave)))
        if (d) { processa(d); continue }
        processa(pend[0])
      }
    }
    for (const k of this.bruto.keys()) this.fixar(k)
    this.resolvido = true
    return this.verificar()
  }

  private verificar(): Divergencia[] {
    const out = [...this.divs]
    for (const r of this.relacoes) {
      const total = this.fixo.get(r.total) ?? 0
      const soma = r.parcelas.reduce((s, p) => s + p.sinal * (this.fixo.get(p.chave) ?? 0), 0)
      if (total !== soma) {
        const realT = this.bruto.get(r.total) ?? 0
        const realS = r.parcelas.reduce((s, p) => s + p.sinal * (this.bruto.get(p.chave) ?? 0), 0)
        const naOrigem = Math.abs(realT - realS) >= 0.01
        out.push({
          tipo: 'soma', onde: r.onde,
          detalhe: naOrigem
            ? `o total não fecha nem antes do arredondamento: total ${this.fmtReal(realT)}, soma das linhas ${this.fmtReal(realS)}`
            : `total impresso ${this.fmtU(total)}, soma das linhas impressas ${this.fmtU(soma)}`,
        })
      }
    }
    for (const q of this.iguais) {
      const a = this.fixo.get(q.a) ?? 0
      const b = this.fixo.get(q.b) ?? 0
      if (a !== b) {
        out.push({ tipo: 'igualdade', onde: q.onde, detalhe: `${this.fmtU(a)} de um lado e ${this.fmtU(b)} do outro` })
      }
    }
    return out
  }

  /** valor ajustado em R$ (múltiplo exato da unidade impressa) */
  reais(chave: string): number {
    if (!this.resolvido) throw new Error('Arredondador: resolver() antes de ler os valores')
    return deUnidades(this.fixo.get(chave) ?? 0, this.escala)
  }
}
