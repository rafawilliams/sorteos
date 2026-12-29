// Isla «Estadísticas»: selector de premio; si algún dígito se sale de lo que da el azar en todo el historial, las
// terminaciones y los números que más han salido y, plegado en «Más datos», series, letras y premios de 2 y 5 cifras.
// El título y el subtítulo de la sección siguen en la plantilla.
import type { ReactNode } from 'react'
import type { EstadisticasPremio, FormatoPremio, Premio } from '../api/types'
import { Barras } from '../components/Barras'
import { CeldasPosicion } from '../components/CeldasPosicion'
import { EsperaStats } from '../components/EsperaStats'
import { RepartoDigitos } from '../components/RepartoDigitos'
import { Tablist } from '../components/Tablist'
import { useReveal } from '../components/useReveal'
import { repartoDe } from '../lib/tendencias'
import { useStats, useStatsPrize } from '../store/hooks'

export const nombre = 'estadisticas'

const ID_REGION = 'estadisticas-panel'
const PREMIOS: Array<{ id: Premio; texto: string }> = [
  { id: 'primero', texto: '1er Premio' },
  { id: 'segundo', texto: '2do Premio' },
  { id: 'tercero', texto: '3er Premio' },
]
const esPremio = (id: string): id is Premio => PREMIOS.some((p) => p.id === id)
const controlaRegion = () => ID_REGION

const NOMBRES_FORMATO = { '2': '2 cifras', '5': '5 cifras' } as const
const POSICIONES_FORMATO = { '2': ['Decenas', 'Unidades'], '5': ['Dec. millar', 'Millares', 'Centenas', 'Decenas', 'Unidades'] } as const
const NOMBRES_PREMIO: Record<string, string> = { primero: '1ro', segundo: '2do', tercero: '3ro' }
const entradas = (f: Record<string, number> | undefined) => Object.entries(f ?? {}).map(([etiqueta, conteo]) => ({ etiqueta, conteo }))
// El orden de las claves del objeto no sirve: el navegador pone delante «10», «11»… y detrás «01».
const masSalidas = (f: Record<string, number> | undefined) => entradas(f).sort((a, b) => b.conteo - a.conteo || a.etiqueta.localeCompare(b.etiqueta)).slice(0, 10)

/** Una `.card.reveal` con título e insignia opcional, como las repite la plantilla antigua. */
function Tarjeta({ titulo, insignia, clase, children }: { titulo: string; insignia?: string; clase?: string; children: ReactNode }) {
  const revelar = useReveal()
  return (
    <div className="card reveal" ref={revelar}>
      <div className="card-header">
        <h3 className="card-title">{titulo}</h3>
        {insignia && <span className={`card-badge ${clase}`}>{insignia}</span>}
      </div>
      {children}
    </div>
  )
}

function FormatoUno({ ancho, d }: { ancho: '2' | '5'; d: FormatoPremio | undefined }) {
  const nombreFormato = NOMBRES_FORMATO[ancho]
  if (!d || !d.total) {
    return (
      <div>
        <h4 className="card-title">{nombreFormato}</h4>
        <p className="section-subtitle">Sin premios de este formato.</p>
      </div>
    )
  }
  const categorias = Object.entries(d.by_category ?? {}).map(([c, n]) => `${c} (${n})`).join(', ')
  const premios = Object.entries(d.by_prize ?? {}).map(([p, n]) => `${NOMBRES_PREMIO[p] || p}: ${n}`).join(' · ')
  const rango = d.date_range ? `${d.date_range.from} → ${d.date_range.to}` : ''
  const calientes = d.hot_cold?.hot ?? []
  return (
    <div aria-label={`Estadísticas de premios de ${nombreFormato}`}>
      <h4 className="card-title">{`${nombreFormato} — ${d.total} premios`}</h4>
      <p className="section-subtitle">
        {categorias}
        <br />
        {premios}
        <br />
        {rango}
      </p>
      {(d.position_frequency ?? []).map((pos, i) => (
        <div style={{ marginTop: '0.75rem' }} key={i}>
          <small className="section-subtitle">{POSICIONES_FORMATO[ancho][i]}</small>
          <CeldasPosicion frecuencia={pos} posicion={POSICIONES_FORMATO[ancho][i] ?? ''} />
        </div>
      ))}
      <h4 className="card-title" style={{ marginTop: '1rem' }}>Más frecuentes</h4>
      <div className="bar-chart" role="img" aria-label={`Números de ${nombreFormato} más frecuentes`}>
        <Barras datos={calientes.map((h) => ({ etiqueta: h.number, conteo: h.count }))} clase="hot" />
      </div>
    </div>
  )
}

export function Componente() {
  const stats = useStats()
  const [premio, elegirPremio] = useStatsPrize()
  const revelar = useReveal()

  const pestañas = (
    <Tablist etiqueta="Seleccionar premio para estadísticas" pestañas={PREMIOS} valor={premio} onCambio={(id) => esPremio(id) && elegirPremio(id)} idPrefijo="statsPrize" clase="prize-tabs" claseTab="prize-tab" controla={controlaRegion} />
  )

  if (!stats) {
    return (
      <>
        {pestañas}
        <EsperaStats id={ID_REGION} etiqueta="Cargando estadísticas" />
      </>
    )
  }

  const pd = (stats.prizes?.[premio] ?? {}) as Partial<EstadisticasPremio>
  const reparto = repartoDe(pd.digit_frequency || stats.digit_frequency || {})
  const terminaciones = masSalidas(pd.last_digit_pairs || stats.last_digit_pairs)
  const repetidos = (pd.hot_cold || stats.hot_cold)?.hot ?? []
  const series = stats.series_folio?.series ?? []
  const letras = stats.letras ?? []
  const formatos = stats.formatos ?? {}
  // Cada número de 4 cifras aporta 4 dígitos y una de las 100 terminaciones.
  const esperadas = reparto ? Math.round(reparto.total / 4 / 100) : 0

  return (
    <>
      {pestañas}
      <div id={ID_REGION} role="region" aria-label="Estadísticas del premio elegido">
        <Tarjeta titulo="Reparto de dígitos" insignia="Todo el historial" clase="badge-gold">
          {reparto ? <RepartoDigitos r={reparto} periodo="todo el historial" /> : <p className="tend-nota">Aún no hay datos suficientes.</p>}
        </Tarjeta>
        <div className="grid-2 stats-listas">
          <Tarjeta titulo="Terminaciones que más han salido" insignia="Últimos 2 dígitos" clase="badge-green">
            {reparto && <p className="tend-nota">{`Lo normal sería que cada terminación hubiera salido unas ${esperadas} veces. Es esperable que algunas salgan algo más.`}</p>}
            <div className="bar-chart" role="img" aria-label="Terminaciones que más han salido">
              <Barras datos={terminaciones} clase="green" />
            </div>
          </Tarjeta>
          <Tarjeta titulo="Números que más se han repetido" insignia="4 cifras" clase="badge-hot">
            <p className="tend-nota">Con 10.000 números posibles, algunos se repiten por azar. Haber salido antes no los hace más probables.</p>
            <div className="bar-chart" role="img" aria-label="Números que más se han repetido">
              <Barras datos={repetidos.map((h) => ({ etiqueta: h.number, conteo: h.count }))} clase="hot" />
            </div>
          </Tarjeta>
        </div>
      </div>
      <details className="mas-datos">
        <summary>Más datos: series, letras y premios de 2 y 5 cifras</summary>
        <div className="grid-2">
          <Tarjeta titulo="Series Más Frecuentes">
            <div className="bar-chart" role="img" aria-label="Series más frecuentes">
              <Barras datos={series.map((s) => ({ etiqueta: s.value, conteo: s.count }))} clase="gold" />
            </div>
          </Tarjeta>
          <Tarjeta titulo="Letras Más Frecuentes">
            <div className="bar-chart" role="img" aria-label="Letras más frecuentes">
              <Barras datos={letras.map((l) => ({ etiqueta: l.letra, conteo: l.count }))} clase="green" />
            </div>
          </Tarjeta>
        </div>
        <div className="card reveal" ref={revelar}>
          <div className="card-header">
            <h3 className="card-title">Premios de Otros Formatos</h3>
            <span className="card-badge badge-purple">2 y 5 cifras</span>
          </div>
          <p className="section-subtitle">El 2º y 3º del Gordito (y el Miercolito de 1962–1966) son de 2 cifras; el Extraordinario es de 5. Se analizan aparte para no distorsionar las estadísticas de 4 cifras.</p>
          <div className="grid-2">
            <FormatoUno ancho="2" d={formatos['2']} />
            <FormatoUno ancho="5" d={formatos['5']} />
          </div>
        </div>
      </details>
    </>
  )
}
