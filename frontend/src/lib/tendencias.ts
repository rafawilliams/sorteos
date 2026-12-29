// Reparto de dígitos frente al azar para las secciones Tendencias y Estadísticas.
import type { Stats } from '../api/types'

export type EstadoDigito = 'normal' | 'alto' | 'bajo'

export interface Reparto {
  /** Meses usados de verdad (pueden ser menos de los pedidos). */
  meses: number
  total: number
  /** Franja de azar, en porcentaje. */
  inferior: number
  superior: number
  digitos: Array<{ digito: string; pct: number; estado: EstadoDigito }>
}

// Se miran 10 dígitos a la vez: con 2.81 desviaciones (0.5 % por dígito) la falsa alarma en el conjunto ronda el 5 %.
const Z = 2.81

/** Reparto de un conteo de dígitos («0»–«9»); `null` si está vacío. */
export function repartoDe(frecuencia: Record<string, number>): Omit<Reparto, 'meses'> | null {
  const conteos = Array.from({ length: 10 }, (_, d) => frecuencia[String(d)] || 0)
  const total = conteos.reduce((a, b) => a + b, 0)
  if (total === 0) return null
  const margen = Z * Math.sqrt((0.1 * 0.9) / total) * 100
  const inferior = Math.max(10 - margen, 0)
  const superior = 10 + margen
  return {
    total,
    inferior,
    superior,
    digitos: conteos.map((n, d) => {
      const pct = (n / total) * 100
      return { digito: String(d), pct, estado: pct > superior ? 'alto' : pct < inferior ? 'bajo' : 'normal' }
    }),
  }
}

export function reparto(tendencia: Stats['trends'] | undefined, meses: number): Reparto | null {
  const usados = (tendencia ?? []).slice(-meses)
  const suma = Object.fromEntries(Array.from({ length: 10 }, (_, d) => [String(d), usados.reduce((n, t) => n + (t.digits[String(d)] || 0), 0)]))
  const r = repartoDe(suma)
  return r && { meses: usados.length, ...r }
}
