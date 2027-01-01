import { readFileSync } from 'node:fs'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PerfilMensual, Stats } from '../api/types'
import { StoreProvider } from '../store/StoreProvider'
import { crearStoreFalso } from '../store/storeFalso'
import type { Snapshot } from '../store/tipos'
import { Componente, nombre } from './Mensual'

const STATS: Stats = JSON.parse(readFileSync('fixtures/stats.json', 'utf-8'))
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const parejo = () => Object.fromEntries(Array.from({ length: 10 }, (_, d) => [String(d), 10]))
const perfil = (month: number, extra: Partial<PerfilMensual> = {}): PerfilMensual => ({
  month, name: MESES[month - 1]!, draws: 300, numbers: 800, hot: [],
  position_freq: [parejo(), parejo(), parejo(), parejo()],
  top_endings: [{ ending: '01', count: 18 }, { ending: '45', count: 17 }],
  ...extra,
})
// Febrero: el 7 sale en 2 de cada 10 en las cuatro posiciones.
const cargado = () => ({ ...parejo(), '7': 20, '3': 0 })
const PERFILES = MESES.map((_, i) => perfil(i + 1, i === 1 ? { position_freq: [cargado(), cargado(), cargado(), cargado()] } : i === 2 ? { draws: 0, numbers: 0, position_freq: [], top_endings: [] } : {}))
const DATOS: Stats = { ...STATS, monthly_reco: { ...STATS.monthly_reco, target_month: 1, monthly_profiles: PERFILES } }

function montar(stats: Stats | null = DATOS, extra: Partial<Snapshot> = {}) {
  const store = crearStoreFalso({ activeTab: 'mensual', stats, ...extra })
  render(
    <StoreProvider store={store}>
      <Componente />
    </StoreProvider>,
  )
}
const elegir = (mes: number) => fireEvent.change(screen.getByLabelText('Mes'), { target: { value: String(mes) } })

describe('Mensual', () => {
  it('se llama «mensual»', () => expect(nombre).toBe('mensual'))

  it('empieza en el mes objetivo y dice que no tiene nada fuera de lo normal', () => {
    montar()
    expect(screen.getByLabelText('Mes')).toHaveValue('1')
    expect(screen.getByRole('heading', { name: '¿Enero tiene algo especial?' })).toBeInTheDocument()
    expect(screen.getByText('✔ Ningún dígito se sale de lo normal en enero.')).toBeInTheDocument()
    expect(screen.getByText('300 sorteos desde 2000')).toBeInTheDocument()
  })

  it('al cambiar de mes dice qué dígitos se salen', () => {
    montar()
    elegir(2)
    expect(screen.getByText('⚠ En febrero se salen de lo normal: el 3 sale menos (0.0 %) y el 7 sale más (20.0 %).')).toBeInTheDocument()
  })

  it('muestra las terminaciones del mes con lo esperado, sin recomendar números', () => {
    montar()
    const lista = screen.getByRole('img', { name: 'Terminaciones que más han salido en enero' })
    expect(within(lista).getByText('01')).toBeInTheDocument()
    expect(screen.getByText(/unas 8 veces/)).toBeInTheDocument()
    expect(screen.queryByText(/RECOMENDADO/i)).toBeNull()
  })

  it('un mes sin datos lo dice', () => {
    montar()
    elegir(3)
    expect(screen.getByText('Aún no hay datos de marzo.')).toBeInTheDocument()
  })

  it('sin datos mensuales, cargando y con la carga fallida', () => {
    montar({ ...DATOS, monthly_reco: undefined as never })
    expect(screen.getByText('Aún no hay datos mensuales.')).toBeInTheDocument()
  })

  it('con `stats` nulo muestra su esqueleto', () => {
    montar(null)
    expect(screen.getByRole('status', { name: 'Cargando datos del mes' })).toBeInTheDocument()
  })

  it('con la carga fallida ofrece reintentar', () => {
    montar(null, { errorStats: true })
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeInTheDocument()
  })
})
