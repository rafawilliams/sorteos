// Lógica pura de «¿Gané?» (spec gane): qué cobra un chance o un billete en un sorteo. El dinero va en centavos.
import type { Sorteo } from '../api/types'
import { PAGOS, type Puesto } from './jugadas'

interface Forma {
  como: string
  coincide: (numero: string, premio: string) => boolean
  /** Por fracción, para el 1er, 2do y 3er premio. */
  paga: readonly [number, number, number]
}

// De la mejor a la peor: en cada premio cuenta solo la primera que coincide y paga.
const BILLETE: Forma[] = [
  { como: 'Las 4 cifras', coincide: (n, p) => n === p, paga: [200000, 60000, 30000] },
  { como: 'Las 3 primeras', coincide: (n, p) => n.slice(0, 3) === p.slice(0, 3), paga: [5000, 2000, 1000] },
  { como: 'Las 3 últimas', coincide: (n, p) => n.slice(1) === p.slice(1), paga: [5000, 2000, 1000] },
  { como: 'Las 2 primeras', coincide: (n, p) => n.slice(0, 2) === p.slice(0, 2), paga: [300, 0, 0] },
  { como: 'Las 2 últimas', coincide: (n, p) => n.slice(2) === p.slice(2), paga: [300, 200, 100] },
  { como: 'La última cifra', coincide: (n, p) => n.slice(3) === p.slice(3), paga: [100, 0, 0] },
]
/** Gordito y extraordinario pagan los billetes con otra tabla. */
const CON_TABLA_DE_BILLETE: ReadonlyArray<Sorteo['cat']> = ['dominical', 'miercolito']

export interface Acierto {
  puesto: Puesto
  como: string
  total: number
}

export type Consulta = { estado: 'sin-tabla' } | { estado: 'calculado'; tipo: 'chance' | 'billete'; aciertos: Acierto[]; total: number }

export function consultar(numero: string, sorteo: Sorteo, cantidad: number): Consulta | null {
  if (!/^([0-9]{2}|[0-9]{4})$/.test(numero) || !Number.isInteger(cantidad) || cantidad < 1) return null
  const tipo = numero.length === 2 ? 'chance' : 'billete'
  if (tipo === 'billete' && !CON_TABLA_DE_BILLETE.includes(sorteo.cat)) return { estado: 'sin-tabla' }
  const aciertos = [sorteo.primero, sorteo.segundo, sorteo.tercero].flatMap((premio, i): Acierto[] => {
    const puesto = (i + 1) as Puesto
    if (tipo === 'chance') return premio.slice(-2) === numero ? [{ puesto, como: 'Las 2 últimas', total: PAGOS[puesto] * cantidad }] : []
    const forma = premio.length === 4 ? BILLETE.find((f) => f.paga[i]! > 0 && f.coincide(numero, premio)) : undefined
    return forma ? [{ puesto, como: forma.como, total: forma.paga[i]! * cantidad }] : []
  })
  return { estado: 'calculado', tipo, aciertos, total: aciertos.reduce((n, a) => n + a.total, 0) }
}
