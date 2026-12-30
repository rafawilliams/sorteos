import { describe, expect, it } from 'vitest'
import type { Sorteo } from '../api/types'
import { aJSON, CLAVE_JUGADAS, CLAVE_RESPALDO, crearJugada, evaluar, guardarJugadas, importar, leerJugadas, proximoSorteo, totales, type Jugada } from './jugadas'

const sorteo = (fecha: string, primero: string, segundo = '', tercero = ''): Sorteo => ({ id: fecha, fecha, cat: 'dominical', primero, segundo, tercero, letra: '', serie: '', folio: '' })
const jugada = (o: Partial<Jugada> = {}): Jugada => ({ id: 'a', numero: '12', fecha: '2026-12-27', chances: 4, ...o })
const almacen = (inicial: Record<string, string> = {}) => {
  const datos = new Map(Object.entries(inicial))
  return { datos, getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v) }
}

describe('evaluar', () => {
  it('paga 14, 3 y 2 por chance y suma los premios que coinciden', () => {
    expect(evaluar(jugada(), [sorteo('2026-12-27', '4712', '0012', '9912')])).toEqual({ estado: 'resuelta', premios: [1, 2, 3], cobrado: 4 * 1900, corregido: false })
    expect(evaluar(jugada(), [sorteo('2026-12-27', '4700', '12', '9999')])).toMatchObject({ premios: [2], cobrado: 1200 })
  })
  it('compara las 2 últimas cifras también con premios de 5; uno vacío nunca acierta', () => {
    expect(evaluar(jugada(), [sorteo('2026-12-27', '05312')])).toMatchObject({ premios: [1], cobrado: 5600 })
    expect(evaluar(jugada({ numero: '00' }), [sorteo('2026-12-27', '4712', '', '')])).toMatchObject({ premios: [], cobrado: 0 })
  })
  it('pendiente mientras no haya sorteos de esa fecha o posteriores', () => {
    expect(evaluar(jugada({ fecha: '2027-01-03' }), [sorteo('2026-12-27', '4712')])).toEqual({ estado: 'pendiente' })
    expect(evaluar(jugada(), [])).toEqual({ estado: 'pendiente' })
  })
  it('una fecha pasada sin sorteo se marca aparte', () => {
    expect(evaluar(jugada({ fecha: '2026-12-26' }), [sorteo('2026-12-27', '4712')])).toEqual({ estado: 'sin-sorteo' })
  })
  it('el monto corregido a mano manda', () => {
    expect(evaluar(jugada({ cobradoManual: 500 }), [sorteo('2026-12-27', '4712')])).toMatchObject({ cobrado: 500, corregido: true })
  })
})

describe('totales', () => {
  it('cuenta lo sorteado; lo pendiente va aparte y lo de fecha sin sorteo no cuenta', () => {
    const lista = [jugada(), jugada({ id: 'b', fecha: '2027-01-03', chances: 2 }), jugada({ id: 'c', fecha: '2026-12-26' })]
    expect(totales(lista, [sorteo('2026-12-27', '4712')])).toEqual({ gastado: 100, cobrado: 5600, balance: 5500, pendiente: 50 })
  })
})

describe('proximoSorteo', () => {
  it('es el miércoles o domingo más cercano, hoy incluido, con la fecha local', () => {
    expect(proximoSorteo(new Date(2026, 11, 29, 23, 30))).toBe('2026-12-30') // martes de noche
    expect(proximoSorteo(new Date(2026, 11, 30, 23, 30))).toBe('2026-12-30') // miércoles
    expect(proximoSorteo(new Date(2026, 11, 31))).toBe('2027-01-03') // jueves
  })
})

describe('crearJugada', () => {
  it('exige número de 2 cifras, fecha y chances enteros de 1 en adelante', () => {
    expect(crearJugada('07', '2026-12-30', '3')).toMatchObject({ numero: '07', fecha: '2026-12-30', chances: 3 })
    for (const [n, f, c] of [['7', '2026-12-30', '1'], ['123', '2026-12-30', '1'], ['12', '', '1'], ['12', '2026-12-30', '0'], ['12', '2026-12-30', '1.5']] as [string, string, string][]) expect(crearJugada(n, f, c)).toBeNull()
  })
})

describe('guardado', () => {
  it('lee solo entradas válidas y no rompe con basura', () => {
    expect(leerJugadas(almacen({ [CLAVE_JUGADAS]: JSON.stringify([jugada(), { id: 'x' }, 3]) }))).toEqual([jugada()])
    expect(leerJugadas(almacen({ [CLAVE_JUGADAS]: '{roto' }))).toEqual([])
  })
  it('respalda un guardado ilegible antes de sobrescribirlo', () => {
    const a = almacen({ [CLAVE_JUGADAS]: '{roto' })
    expect(guardarJugadas([jugada()], a)).toBe(true)
    expect(a.datos.get(CLAVE_RESPALDO)).toBe('{roto')
  })
  it('importar une sin duplicar y rechaza un archivo inválido entero', () => {
    const b = jugada({ id: 'b' })
    expect(importar([jugada()], aJSON([jugada(), b]))).toEqual({ lista: [jugada(), b], nuevas: 1 })
    expect(importar([], 'no es json')).toBeNull()
    expect(importar([], JSON.stringify([jugada(), { id: 'x' }]))).toBeNull()
  })
})
