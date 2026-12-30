import { describe, expect, it } from 'vitest'
import type { Sorteo } from '../api/types'
import { consultar } from './gane'

const sorteo = (primero: string, segundo = '', tercero = '', cat: Sorteo['cat'] = 'dominical'): Sorteo => ({ id: '1', fecha: '2026-12-27', cat, primero, segundo, tercero, letra: '', serie: '', folio: '' })
const S = sorteo('1234', '5678', '9012')
const cobro = (numero: string, s = S, cantidad = 1) => {
  const r = consultar(numero, s, cantidad)
  return r?.estado === 'calculado' ? [r.total / 100, r.aciertos.map((a) => `${a.puesto} ${a.como}`)] : r?.estado
}

describe('billete', () => {
  it.each([
    ['1234', 2000, ['1 Las 4 cifras']],
    ['5678', 600, ['2 Las 4 cifras']],
    ['9012', 300, ['3 Las 4 cifras']],
    ['1239', 50, ['1 Las 3 primeras']],
    ['9234', 50, ['1 Las 3 últimas']],
    ['1299', 3, ['1 Las 2 primeras']],
    ['9934', 3, ['1 Las 2 últimas']],
    ['9994', 1, ['1 La última cifra']],
    ['5699', 0, []],
  ])('%s cobra B/.%i por fracción', (numero, total, aciertos) => {
    expect(cobro(numero)).toEqual([total, aciertos])
  })

  it('cuenta la mejor coincidencia de cada premio, suma premios distintos y multiplica por fracciones', () => {
    expect(cobro('1234', sorteo('1234', '9934', '1299'), 2)).toEqual([2 * (2000 + 2), ['1 Las 4 cifras', '2 Las 2 últimas']])
  })

  it('gordito y extraordinario no tienen tabla de billete', () => {
    for (const cat of ['gordito', 'extraordinario'] as const) expect(cobro('1234', sorteo('1234', '', '', cat))).toBe('sin-tabla')
  })
})

describe('chance', () => {
  it('paga 14, 3 y 2 por las 2 últimas, en cualquier categoría', () => {
    expect(cobro('12', sorteo('05312', '12', '', 'extraordinario'), 3)).toEqual([3 * 17, ['1 Las 2 últimas', '2 Las 2 últimas']])
    expect(cobro('00', sorteo('1234'))).toEqual([0, []])
  })
})

it('sin número de 2 o 4 cifras, o sin cantidad entera, no hay consulta', () => {
  for (const n of ['', '1', '123', '12345', 'ab']) expect(consultar(n, S, 1)).toBeNull()
  for (const c of [0, 1.5, Number.NaN]) expect(consultar('12', S, c)).toBeNull()
})
