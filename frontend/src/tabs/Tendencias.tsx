// Isla «Tendencias»: ¿algún dígito sale más o menos de lo normal? Reparto de los dígitos de los premios de 4 cifras de
// los últimos 3, 12 o 24 meses (`stats.trends`) frente a la franja que cabe esperar del azar (`lib/tendencias.ts`).
// El título y el subtítulo de la sección siguen en la plantilla.
import { useState } from 'react'
import { EsperaStats } from '../components/EsperaStats'
import { Tablist } from '../components/Tablist'
import { useReveal } from '../components/useReveal'
import { RepartoDigitos } from '../components/RepartoDigitos'
import { reparto } from '../lib/tendencias'
import { useStats } from '../store/hooks'

export const nombre = 'tendencias'

const PERIODOS = [
  { id: '3', texto: '3 meses' },
  { id: '12', texto: '12 meses' },
  { id: '24', texto: '24 meses' },
]
const ID_PANEL = 'tendencias-panel'
export function Componente() {
  const stats = useStats()
  const revelar = useReveal()
  const [periodo, setPeriodo] = useState('12')

  if (!stats) {
    return <EsperaStats etiqueta="Cargando tendencias" />
  }
  const r = reparto(stats.trends, Number(periodo))

  return (
    <>
      <Tablist etiqueta="Periodo de las tendencias" pestañas={PERIODOS} valor={periodo} onCambio={setPeriodo} idPrefijo="tend" clase="prize-tabs" claseTab="prize-tab" controla={() => ID_PANEL} />
      <div id={ID_PANEL} role="tabpanel" aria-labelledby={`tend-tab-${periodo}`} className="card reveal" ref={revelar}>
        <div className="card-header">
          <h3 className="card-title">Reparto de dígitos</h3>
          <span className="card-badge badge-green">1er, 2do y 3er premio</span>
        </div>
        {!r ? (
          <p style={{ color: 'var(--text-muted)' }}>Aún no hay datos suficientes.</p>
        ) : (
          <RepartoDigitos r={r} periodo={r.meses === 1 ? 'el último mes' : `los últimos ${r.meses} meses`} />
        )}
      </div>
    </>
  )
}
