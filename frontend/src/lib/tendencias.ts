// Reparto de dígitos frente al azar para la sección Tendencias.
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

export function reparto(tendencia: Stats['trends'] | undefined, meses: number): Reparto | null {
  const usados = (tendencia ?? []).slice(-meses)
  const conteos = Array.from({ length: 10 }, (_, d) => usados.reduce((suma, t) => suma + (t.digits[String(d)] || 0), 0))
  const total = conteos.reduce((a, b) => a + b, 0)
  if (total === 0) return null
  const margen = Z * Math.sqrt((0.1 * 0.9) / total) * 100
  const inferior = Math.max(10 - margen, 0)
  const superior = 10 + margen
  return {
    meses: usados.length,
    total,
    inferior,
    superior,
    digitos: conteos.map((n, d) => {
      const pct = (n / total) * 100
      return { digito: String(d), pct, estado: pct > superior ? 'alto' : pct < inferior ? 'bajo' : 'normal' }
    }),
  }
}
