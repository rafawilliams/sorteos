import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sorteo } from '../api/types'
import { StoreProvider } from '../store/StoreProvider'
import { crearStoreFalso } from '../store/storeFalso'
import { Componente, nombre } from './Jugadas'

const SORTEOS: Sorteo[] = [{ id: '1', fecha: '2026-12-27', cat: 'dominical', primero: '4712', segundo: '0033', tercero: '0044', letra: '', serie: '', folio: '' }]
const guardado = () => JSON.parse(localStorage.getItem('lp_jugadas') ?? '[]')
const anotadas = (...lista: object[]) => localStorage.setItem('lp_jugadas', JSON.stringify(lista))
const JUGADA = { id: 'a', numero: '12', fecha: '2026-12-27', chances: 4 }

function montar(estado: { sorteos?: Sorteo[]; errorSorteos?: boolean } = {}) {
  const store = crearStoreFalso({ activeTab: 'jugadas', sorteos: SORTEOS, ready: true, ...estado })
  render(
    <StoreProvider store={store}>
      <Componente />
    </StoreProvider>,
  )
  return store
}
const escribir = (etiqueta: string, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })
const anotar = () => fireEvent.click(screen.getByRole('button', { name: 'Anotar' }))
const total = (rotulo: string) => screen.getByText(rotulo).previousElementSibling?.textContent

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 29, 12))
})
afterEach(() => vi.useRealTimers())

describe('Mis Jugadas', () => {
  it('se llama «jugadas»', () => expect(nombre).toBe('jugadas'))

  it('propone la fecha del próximo sorteo y anota la jugada como pendiente', () => {
    montar()
    expect(screen.getByLabelText('Fecha del sorteo')).toHaveValue('2026-12-30')
    escribir('Número (2 cifras)', '07')
    escribir('Chances', '3')
    anotar()
    expect(guardado()).toMatchObject([{ numero: '07', fecha: '2026-12-30', chances: 3 }])
    expect(screen.getByText(/Pendiente/)).toBeInTheDocument()
    expect(total('Por sortear')).toBe('B/.0.75')
  })

  it('rechaza un número mal escrito sin guardar nada', () => {
    const store = montar()
    escribir('Número (2 cifras)', '7')
    anotar()
    expect(guardado()).toEqual([])
    expect(store.llamadas.some((l) => l.accion === 'toast')).toBe(true)
  })

  it('muestra el premio ganado y los totales', () => {
    anotadas(JUGADA)
    montar()
    expect(screen.getByText(/Ganó con el 1er premio/)).toHaveTextContent('B/.56.00')
    expect(total('Gastado')).toBe('B/.1.00')
    expect(total('Cobrado')).toBe('B/.56.00')
    expect(total('Balance')).toBe('+B/.55.00')
  })

  it('dice cuando no salió y cuando esa fecha no tuvo sorteo', () => {
    anotadas({ ...JUGADA, numero: '99' }, { ...JUGADA, id: 'b', fecha: '2026-12-26' })
    montar()
    expect(screen.getByText('✘ No salió')).toBeInTheDocument()
    expect(screen.getByText(/No hubo sorteo ese día/)).toBeInTheDocument()
  })

  it('sin sorteos cargados no afirma ningún resultado ni total', () => {
    anotadas(JUGADA)
    montar({ sorteos: [] })
    expect(screen.queryByText(/No salió|No hubo sorteo|Pendiente/)).toBeNull()
    expect(screen.queryByText('Balance')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Cargando los sorteos')
  })

  it('permite corregir lo cobrado', () => {
    anotadas(JUGADA)
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Corregir lo cobrado del 12 del 2026-12-27' }))
    escribir('Cobrado (B/.)', '50.50')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar monto' }))
    expect(guardado()[0].cobradoManual).toBe(5050)
    expect(screen.getByText(/corregido a mano/)).toBeInTheDocument()
  })

  it('borra una jugada', () => {
    anotadas(JUGADA)
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar la jugada del 12 del 2026-12-27' }))
    expect(guardado()).toEqual([])
    expect(screen.getByText(/Aún no has anotado jugadas/)).toBeInTheDocument()
  })

  it('importa una copia y avisa si el archivo no sirve', async () => {
    const store = montar()
    const campo = screen.getByLabelText('Importar una copia')
    fireEvent.change(campo, { target: { files: [new File([JSON.stringify([JUGADA])], 'copia.json')] } })
    await vi.waitFor(() => expect(guardado()).toEqual([JUGADA]))
    fireEvent.change(campo, { target: { files: [new File(['nada'], 'mala.json')] } })
    await vi.waitFor(() => expect(store.llamadas.map((l) => l.args[0])).toContain('Ese archivo no es una copia de tus jugadas'))
    expect(guardado()).toEqual([JUGADA])
  })
})
