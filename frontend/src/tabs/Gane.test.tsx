import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Sorteo } from '../api/types'
import { StoreProvider } from '../store/StoreProvider'
import { crearStoreFalso } from '../store/storeFalso'
import { Componente, nombre } from './Gane'

const sorteo = (id: string, fecha: string, primero: string, cat: Sorteo['cat'] = 'dominical'): Sorteo => ({ id, fecha, cat, primero, segundo: '5678', tercero: '9012', letra: '', serie: '', folio: '' })
const SORTEOS = [sorteo('2', '2026-12-27', '1234'), sorteo('1', '2026-12-18', '7777', 'gordito')]

function montar(estado: { sorteos?: Sorteo[]; errorSorteos?: boolean } = {}) {
  const store = crearStoreFalso({ activeTab: 'gane', sorteos: SORTEOS, ready: true, ...estado })
  render(
    <StoreProvider store={store}>
      <Componente />
    </StoreProvider>,
  )
}
const escribir = (etiqueta: string, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })
const resultado = () => screen.getByRole('status')

describe('¿Gané?', () => {
  it('se llama «gane»', () => expect(nombre).toBe('gane'))

  it('empieza en el último sorteo, con sus premios, y pide un número', () => {
    montar()
    expect(screen.getByLabelText('Sorteo')).toHaveValue('2')
    expect(screen.getByText('1er 1234 · 2do 5678 · 3er 9012')).toBeInTheDocument()
    expect(resultado()).toHaveTextContent('Escribe 2 cifras (chance) o 4 (billete).')
  })

  it('con 4 cifras consulta un billete por fracciones y avisa de los premios extra', () => {
    montar()
    escribir('Número', '1234')
    escribir('Fracciones', '2')
    expect(resultado()).toHaveTextContent('Ganaste B/.4,000.00')
    expect(resultado()).toHaveTextContent('1er premio · Las 4 cifras: B/.4,000.00')
    expect(resultado()).toHaveTextContent('serie, folio y letras')
    expect(localStorage.length).toBe(0)
  })

  it('con 2 cifras consulta un chance', () => {
    montar()
    escribir('Número', '34')
    escribir('Chances', '1')
    expect(resultado()).toHaveTextContent('Ganaste B/.14.00')
  })

  it('dice cuando no salió', () => {
    montar()
    escribir('Número', '99')
    expect(resultado()).toHaveTextContent('✘ No ganaste en este sorteo.')
  })

  it('un billete de gordito no se calcula', () => {
    montar()
    escribir('Sorteo', '1')
    escribir('Número', '7777')
    expect(resultado()).toHaveTextContent('Los billetes de gordito y extraordinario todavía no se calculan')
  })

  it('sin sorteos lo dice', () => {
    montar({ sorteos: [] })
    expect(screen.getByRole('status')).toHaveTextContent('Cargando los sorteos')
  })
})
