import { describe, expect, it } from 'vitest'
import { reparto } from './tendencias'

/** Un mes con `n` apariciones de cada dígito, salvo los que se indiquen. */
const mes = (month: string, n: number, otros: Record<string, number> = {}) => ({
  month,
  sorteos: 10,
  digits: { ...Object.fromEntries(Array.from({ length: 10 }, (_, d) => [String(d), n])), ...otros },
})

describe('reparto de dígitos', () => {
  it('con todos los dígitos parejos cada uno está en el 10 % y es normal', () => {
    const r = reparto([mes('2026-01', 100)], 12)!
    expect(r.total).toBe(1000)
    expect(r.digitos.map((d) => [d.digito, d.pct, d.estado])).toEqual(Array.from({ length: 10 }, (_, d) => [String(d), 10, 'normal']))
  })

  it('el margen es 10 % ± 2.81 desviaciones del total', () => {
    const r = reparto([mes('2026-01', 100)], 12)!
    expect(r.inferior).toBeCloseTo(7.33, 2)
    expect(r.superior).toBeCloseTo(12.67, 2)
  })

  it('con menos datos el margen se ensancha y no baja de 0', () => {
    expect(reparto([mes('2026-01', 10)], 12)!.superior).toBeGreaterThan(reparto([mes('2026-01', 100)], 12)!.superior)
    expect(reparto([mes('2026-01', 1)], 12)!.inferior).toBeGreaterThanOrEqual(0)
  })

  it('marca el dígito que sale más y el que sale menos de lo normal', () => {
    const r = reparto([mes('2026-01', 100, { '3': 160, '7': 40 })], 12)!
    expect(r.digitos[3]!.estado).toBe('alto')
    expect(r.digitos[7]!.estado).toBe('bajo')
    expect(r.digitos.filter((d) => d.estado === 'normal')).toHaveLength(8)
  })

  it('usa solo los últimos meses pedidos y dice cuántos ha usado', () => {
    const tendencia = [mes('2026-01', 100, { '3': 400 }), mes('2026-02', 100), mes('2026-03', 100)]
    const r = reparto(tendencia, 2)!
    expect([r.meses, r.total, r.digitos[3]!.pct]).toEqual([2, 2000, 10])
    expect(reparto(tendencia, 24)!.meses).toBe(3)
  })

  it('un dígito ausente cuenta 0', () => {
    const r = reparto([{ month: '2026-01', sorteos: 1, digits: { '3': 4 } }], 12)!
    expect([r.digitos[0]!.pct, r.digitos[3]!.pct]).toEqual([0, 100])
  })

  it('sin meses o sin dígitos no hay reparto', () => {
    expect(reparto([], 12)).toBeNull()
    expect(reparto(undefined, 12)).toBeNull()
    expect(reparto([{ month: '2026-01', sorteos: 0, digits: {} }], 12)).toBeNull()
  })
})
