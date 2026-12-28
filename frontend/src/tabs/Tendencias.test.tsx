import { readFileSync } from 'node:fs'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Stats } from '../api/types'
import { StoreProvider } from '../store/StoreProvider'
import { crearStoreFalso } from '../store/storeFalso'
import type { Snapshot } from '../store/tipos'
import { Componente, nombre } from './Tendencias'

const STATS: Stats = JSON.parse(readFileSync('fixtures/stats.json', 'utf-8'))

const mes = (month: string, otros: Record<string, number> = {}) => ({
  month,
  sorteos: 10,
  digits: { ...Object.fromEntries(Array.from({ length: 10 }, (_, d) => [String(d), 10])), ...otros },
})
/** 24 meses parejos, salvo que en los 3 últimos el 3 sale mucho y el 7 poco. */
const MESES = Array.from({ length: 24 }, (_, i) => mes(`m${i}`, i >= 21 ? { '3': 20, '7': 0 } : {}))
const PAREJOS = Array.from({ length: 24 }, (_, i) => mes(`m${i}`))

function montar(estado: Partial<Snapshot> = {}) {
  const store = crearStoreFalso({ activeTab: 'tendencias' as never, stats: STATS, ready: true, ...estado })
  return render(
    <StoreProvider store={store}>
      <Componente />
    </StoreProvider>,
  )
}
const con = (trends: unknown) => montar({ stats: { ...STATS, trends: trends as Stats['trends'] } })
const texto = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()
const panel = () => screen.getByRole('tabpanel')
const veredicto = () => texto(panel().querySelector('.tend-veredicto')!)
const filas = () => within(panel()).getAllByRole('listitem')

describe('isla Tendencias: estados', () => {
  it('se llama «tendencias», como el data-tab de su pestaña', () => {
    expect(nombre).toBe('tendencias')
  })

  it('sin estadísticas enseña el esqueleto de carga', () => {
    montar({ stats: null })
    expect(screen.getByRole('status', { name: 'Cargando tendencias' })).toBeTruthy()
  })

  it('con la carga fallida ofrece reintentar', () => {
    montar({ stats: null, errorStats: true })
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it.each([[[]], [undefined]])('sin datos (%j) lo dice y no falla', (trends) => {
    con(trends)
    expect(texto(panel())).toContain('Aún no hay datos suficientes')
    expect(screen.queryByRole('listitem')).toBeNull()
  })
})

describe('isla Tendencias: conclusión y filas', () => {
  it('empieza en 12 meses y, si nada se sale, lo dice', () => {
    con(PAREJOS)
    expect(screen.getByRole('tab', { name: '12 meses' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel', { name: '12 meses' })).toBeTruthy()
    expect(veredicto()).toBe('✔ Ningún dígito se sale de lo normal en los últimos 12 meses.')
    expect(texto(panel())).toContain('Cada dígito debería salir cerca del 10 %. Entre 7.6 % y 12.4 % es azar.')
  })

  it('hay una fila por dígito con su porcentaje y su estado escritos', () => {
    con(PAREJOS)
    expect(filas().map(texto)).toEqual(Array.from({ length: 10 }, (_, d) => `Dígito ${d}10.0 %normal`))
  })

  it('nombra los dígitos que se salen y avisa de que eso no predice nada', async () => {
    con(MESES)
    await userEvent.click(screen.getByRole('tab', { name: '3 meses' }))
    expect(veredicto()).toBe('⚠ En los últimos 3 meses se salen de lo normal: el 3 sale más (20.0 %) y el 7 sale menos (0.0 %).')
    expect(texto(filas()[3]!)).toBe('Dígito 320.0 %más de lo normal')
    expect(texto(filas()[7]!)).toBe('Dígito 70.0 %menos de lo normal')
    expect(filas()[3]!.className).toContain('tend-alto')
    expect(texto(panel())).toContain('no anticipa el próximo sorteo')
  })

  it('con menos meses de los pedidos dice los que hay', async () => {
    con(PAREJOS.slice(0, 2))
    await userEvent.click(screen.getByRole('tab', { name: '24 meses' }))
    expect(veredicto()).toContain('en los últimos 2 meses')
  })

  it('las barras son decorativas: el dato está en el texto', () => {
    con(PAREJOS)
    expect(filas()[0]!.querySelector('.tend-pista')!.getAttribute('aria-hidden')).toBe('true')
  })
})
