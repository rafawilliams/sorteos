import { readFileSync } from 'node:fs'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Stats } from '../api/types'
import { StoreProvider } from '../store/StoreProvider'
import { crearStoreFalso } from '../store/storeFalso'
import type { Snapshot } from '../store/tipos'
import { Componente, nombre } from './Estadisticas'

const STATS: Stats = JSON.parse(readFileSync('fixtures/stats.json', 'utf-8'))
const STATS_FORMATOS: Stats = JSON.parse(readFileSync('fixtures/stats_formatos_reales.json', 'utf-8'))

function montar(estado: Partial<Snapshot> = {}) {
  const store = crearStoreFalso({ activeTab: 'estadisticas' as never, stats: STATS, ready: true, ...estado })
  const vista = render(
    <StoreProvider store={store}>
      <Componente />
    </StoreProvider>,
  )
  return { store, ...vista }
}
const texto = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
const tarjetaDe = (titulo: string) => screen.getByRole('heading', { name: titulo }).closest('.card') as HTMLElement
const filas = (el: Element) =>
  Array.from(el.querySelectorAll('.bar-row')).map((r) => ({
    etiqueta: texto(r.querySelector('.bar-label')),
    conteo: texto(r.querySelector('.bar-fill')),
    ancho: (r.querySelector('.bar-fill') as HTMLElement).style.width,
    clase: r.querySelector('.bar-fill')!.className,
  }))

/** Lo que enseñan las filas de dígitos: «3 9.9 %». */
const digitos = () => within(tarjetaDe('Reparto de dígitos')).getAllByRole('listitem').map((li) => `${li.querySelector('.tend-digito')!.textContent!.replace('Dígito ', '')} ${texto(li.querySelector('.tend-pct'))}`)
const esperados = (f: Record<string, number>) => {
  const total = Object.values(f).reduce((a, b) => a + b, 0)
  return Array.from({ length: 10 }, (_, d) => `${d} ${((f[String(d)]! / total) * 100).toFixed(1)} %`)
}

describe('isla Estadísticas: estados', () => {
  it('se llama «estadisticas», como el data-tab de su pestaña', () => {
    expect(nombre).toBe('estadisticas')
  })

  it('sin estadísticas enseña el selector de premio y el esqueleto, sin tarjetas', () => {
    montar({ stats: null })
    expect(screen.getByRole('status', { name: 'Cargando estadísticas' })).toBeTruthy()
    expect(screen.getByRole('tablist', { name: 'Seleccionar premio para estadísticas' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Reparto de dígitos' })).toBeNull()
  })

  it('con la carga de estadísticas fallida dice que no se pudo y ofrece reintentar, sin esqueleto', () => {
    montar({ stats: null, errorStats: true })
    expect(screen.getByRole('alert').textContent).toContain('No se pudieron cargar las estadísticas.')
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('tablist', { name: 'Seleccionar premio para estadísticas' })).toBeTruthy()
  })

  it('pinta las tres tarjetas principales y deja el resto plegado en «Más datos»', () => {
    montar()
    const titulos = Array.from(document.querySelectorAll('.card-title')).map((t) => texto(t))
    expect(titulos.slice(0, 5)).toEqual(['Reparto de dígitos', 'Terminaciones que más han salido', 'Números que más se han repetido', 'Series Más Frecuentes', 'Letras Más Frecuentes'])
    const mas = document.querySelector('details.mas-datos') as HTMLDetailsElement
    expect(mas.open).toBe(false)
    expect(texto(mas.querySelector('summary'))).toBe('Más datos: series, letras y premios de 2 y 5 cifras')
    expect(within(mas).getAllByRole('heading').map(texto)).toContain('Premios de Otros Formatos')
  })

  it('ya no enseña el radar, la nube de puntos ni los números fríos', () => {
    montar()
    for (const titulo of ['Comparación por Categoría', 'Correlación 1er vs 2do Premio', 'Números Fríos']) {
      expect(screen.queryByText(titulo)).toBeNull()
    }
    expect(document.querySelector('canvas')).toBeNull()
  })

  it('las estadísticas vacías no fallan y lo dicen', () => {
    montar({ stats: { ...STATS, prizes: undefined as never, digit_frequency: undefined as never, last_digit_pairs: undefined as never, hot_cold: undefined as never, series_folio: undefined as never, letras: undefined as never, formatos: undefined as never } })
    expect(texto(tarjetaDe('Reparto de dígitos'))).toContain('Aún no hay datos suficientes.')
    expect(filas(tarjetaDe('Terminaciones que más han salido'))).toEqual([])
  })
})

describe('isla Estadísticas: selector de premio', () => {
  it('muestra los tres premios con el elegido seleccionado y aria-controls hacia la región', () => {
    montar()
    const pestañas = within(screen.getByRole('tablist', { name: 'Seleccionar premio para estadísticas' })).getAllByRole('tab')
    expect(pestañas.map((p) => texto(p))).toEqual(['1er Premio', '2do Premio', '3er Premio'])
    expect(pestañas.map((p) => p.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    const region = screen.getByRole('region', { name: 'Estadísticas del premio elegido' })
    expect(pestañas.every((p) => p.getAttribute('aria-controls') === region.id)).toBe(true)
  })

  it('elegir un premio lo guarda en el store y repinta con las cifras de ese premio', async () => {
    const { store } = montar()
    const antes = digitos()
    await userEvent.click(screen.getByRole('tab', { name: '2do Premio' }))
    expect(store.llamadas).toContainEqual({ accion: 'setStatsPrize', args: ['segundo'] })
    expect(digitos()).toEqual(esperados(STATS.prizes.segundo.digit_frequency!))
    expect(digitos()).not.toEqual(antes)
  })

  it('las flechas, Inicio y Fin recorren los premios', async () => {
    const { store } = montar()
    screen.getByRole('tab', { name: '1er Premio' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    await userEvent.keyboard('{End}')
    await userEvent.keyboard('{Home}')
    expect(store.llamadas.filter((l) => l.accion === 'setStatsPrize').map((l) => l.args[0])).toEqual(['segundo', 'tercero', 'primero'])
  })

  it('un premio sin estadísticas propias cae a las generales, como el código antiguo', () => {
    montar({ statsPrize: 'tercero', stats: { ...STATS, prizes: { ...STATS.prizes, tercero: {} as never } } })
    expect(digitos()).toEqual(esperados(STATS.digit_frequency))
  })
})

const DIEZ = Object.fromEntries(Array.from({ length: 10 }, (_, d) => [String(d), 100]))
const conPremio = (otros: Record<string, unknown>) => montar({ stats: { ...STATS, prizes: { ...STATS.prizes, primero: { ...STATS.prizes.primero, ...otros } as never } } })

describe('isla Estadísticas: dígitos frente al azar', () => {
  it('con todo parejo dice que ningún dígito se sale', () => {
    conPremio({ digit_frequency: DIEZ })
    const tarjeta = tarjetaDe('Reparto de dígitos')
    expect(texto(tarjeta.querySelector('.tend-veredicto'))).toBe('✔ Ningún dígito se sale de lo normal en todo el historial.')
    expect(within(tarjeta).getAllByRole('listitem')).toHaveLength(10)
  })

  it('nombra el dígito que se sale', () => {
    conPremio({ digit_frequency: { ...DIEZ, '3': 200, '7': 0 } })
    expect(texto(tarjetaDe('Reparto de dígitos').querySelector('.tend-veredicto'))).toBe('⚠ En todo el historial se salen de lo normal: el 3 sale más (20.0 %) y el 7 sale menos (0.0 %).')
  })
})

describe('isla Estadísticas: barras', () => {
  it('las terminaciones son las 10 que más han salido, ordenadas por veces aunque el objeto llegue en otro orden', () => {
    // El navegador pone delante las claves «10», «12»…: sin ordenar por veces, «55» y «01» desaparecían.
    const last_digit_pairs = { '01': 90, '10': 10, '11': 11, '12': 12, '13': 13, '14': 14, '15': 15, '16': 16, '17': 17, '18': 18, '19': 19, '55': 99 }
    conPremio({ last_digit_pairs })
    const f = filas(tarjetaDe('Terminaciones que más han salido'))
    expect(f.map((x) => x.etiqueta)).toEqual(['55', '01', '19', '18', '17', '16', '15', '14', '13', '12'])
    expect(f.every((x) => x.clase === 'bar-fill green')).toBe(true)
  })

  it('dice cuántas veces cabría esperar cada terminación', () => {
    conPremio({ digit_frequency: DIEZ }) // 1000 dígitos = 250 números; 250 / 100 terminaciones
    expect(texto(tarjetaDe('Terminaciones que más han salido'))).toContain('Lo normal sería que cada terminación hubiera salido unas 3 veces.')
  })

  it('los números repetidos usan el número como etiqueta y avisan de que no predicen nada', () => {
    montar()
    const hot = STATS.prizes.primero.hot_cold!.hot
    const tarjeta = tarjetaDe('Números que más se han repetido')
    expect(filas(tarjeta).map((x) => [x.etiqueta, x.conteo, x.clase])).toEqual(hot.map((h) => [h.number, String(h.count), 'bar-fill hot']))
    expect(texto(tarjeta)).toContain('Haber salido antes no los hace más probables.')
  })

  it('series (doradas) y letras (verdes) salen de series_folio y letras', () => {
    montar()
    expect(filas(tarjetaDe('Series Más Frecuentes')).map((x) => [x.etiqueta, x.conteo, x.clase])).toEqual(STATS.series_folio.series.map((s) => [s.value, String(s.count), 'bar-fill gold']))
    expect(filas(tarjetaDe('Letras Más Frecuentes')).map((x) => [x.etiqueta, x.conteo, x.clase])).toEqual(STATS.letras.map((l) => [l.letra, String(l.count), 'bar-fill green']))
  })

  it('una lista vacía no deja barras ni falla', () => {
    montar({ stats: { ...STATS, letras: [], series_folio: { series: [], folios: [] } } })
    expect(filas(tarjetaDe('Letras Más Frecuentes'))).toEqual([])
    expect(filas(tarjetaDe('Series Más Frecuentes'))).toEqual([])
  })

  it('el texto de una serie con caracteres especiales se escapa y no se interpreta como HTML', () => {
    montar({ stats: { ...STATS, series_folio: { folios: [], series: [{ value: '<b>x</b>', count: 3 }] } } })
    const tarjeta = tarjetaDe('Series Más Frecuentes')
    expect(texto(tarjeta.querySelector('.bar-label'))).toBe('<b>x</b>')
    expect(tarjeta.querySelector('b')).toBeNull()
  })
})

describe('isla Estadísticas: premios de otros formatos', () => {
  const formatos = () => screen.getByRole('heading', { name: 'Premios de Otros Formatos' }).closest('.card') as HTMLElement

  it('sin premios de ese formato lo dice', () => {
    montar()
    expect(texto(formatos())).toContain('2 cifrasSin premios de este formato.5 cifrasSin premios de este formato.')
  })

  it('con premios enseña total, categorías, premios, rango, cuadrículas por posición y los más frecuentes', () => {
    montar({ stats: STATS_FORMATOS })
    const dos = within(formatos()).getByLabelText('Estadísticas de premios de 2 cifras')
    expect(texto(dos.querySelector('h4'))).toBe('2 cifras — 300 premios')
    const resumen = dos.querySelector('p')!
    expect(resumen.querySelectorAll('br')).toHaveLength(2)
    expect(resumen.innerHTML).toBe('gordito (300)<br>2do: 150 · 3ro: 150<br>2014-01-12 → 2019-09-29')
    expect(Array.from(dos.querySelectorAll('small.section-subtitle')).map((s) => texto(s))).toEqual(['Decenas', 'Unidades'])
    expect(dos.querySelectorAll('.pos-grid')).toHaveLength(2)
    const cinco = within(formatos()).getByLabelText('Estadísticas de premios de 5 cifras')
    expect(texto(cinco.querySelector('h4'))).toBe('5 cifras — 450 premios')
    expect(Array.from(cinco.querySelectorAll('small.section-subtitle')).map((s) => texto(s))).toEqual(['Dec. millar', 'Millares', 'Centenas', 'Decenas', 'Unidades'])
    const calientes = within(cinco).getByRole('img', { name: 'Números de 5 cifras más frecuentes' })
    expect(filas(calientes)[0]).toMatchObject({ etiqueta: STATS_FORMATOS.formatos['5']!.hot_cold.hot[0]!.number, clase: 'bar-fill hot' })
  })

  it('las celdas de posición llevan su title con la posición, el dígito y las veces', () => {
    montar({ stats: STATS_FORMATOS })
    const dos = within(formatos()).getByLabelText('Estadísticas de premios de 2 cifras')
    const celda = dos.querySelector('.pos-cell') as HTMLElement
    const [digito, veces] = Object.entries(STATS_FORMATOS.formatos['2']!.position_frequency[0]!)[0]!
    expect(celda.title).toBe(`Decenas: dígito ${digito} — ${veces} veces`)
    expect(texto(celda)).toBe(`${digito}${veces}`)
  })

  it('el color de las celdas crece con la frecuencia y el texto cambia en el tema claro', () => {
    montar({ stats: STATS_FORMATOS, theme: 'light' })
    const dos = within(formatos()).getByLabelText('Estadísticas de premios de 2 cifras')
    const celdas = Array.from(dos.querySelector('.pos-grid')!.querySelectorAll('.pos-cell')) as HTMLElement[]
    const pos = Object.values(STATS_FORMATOS.formatos['2']!.position_frequency[0]!)
    const max = Math.max(...pos)
    const iMax = pos.indexOf(max)
    expect(celdas[iMax]!.style.background).toContain(`rgba(212, 175, 55, ${(0.65).toFixed(2).replace(/0$/, '')})`)
    expect(celdas[iMax]!.style.color).toBe('rgb(255, 255, 255)')
  })

  it('un formato con total pero sin rango de fechas ni cuadrículas no falla', () => {
    const base = STATS_FORMATOS.formatos['2']!
    montar({ stats: { ...STATS_FORMATOS, formatos: { '2': { ...base, date_range: null, position_frequency: undefined as never, hot_cold: undefined as never } } } })
    const dos = within(formatos()).getByLabelText('Estadísticas de premios de 2 cifras')
    expect(dos.querySelectorAll('.pos-grid')).toHaveLength(0)
    expect(filas(dos)).toEqual([])
  })
})
