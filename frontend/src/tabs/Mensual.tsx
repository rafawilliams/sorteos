// Sección «Mensual»: para el mes elegido, si algún dígito se sale de lo que da el azar y qué terminaciones han salido
// más. No recomienda números: con los datos de un solo mes, cualquier ventaja es ruido. Lee `stats.monthly_reco`.
import { useId, useState } from 'react'
import type { PerfilMensual } from '../api/types'
import { Barras } from '../components/Barras'
import { EsperaStats } from '../components/EsperaStats'
import { RepartoDigitos } from '../components/RepartoDigitos'
import { useReveal } from '../components/useReveal'
import { repartoDe } from '../lib/tendencias'
import { useStats } from '../store/hooks'

export const nombre = 'mensual'

// El servidor da porcentajes con un decimal por posición; con menos de 1000 números por mes el redondeo recupera el
// conteo exacto.
function conteos(p: PerfilMensual): Record<string, number> {
  return Object.fromEntries(
    Array.from({ length: 10 }, (_, d) => [String(d), p.position_freq.reduce((n, pos) => n + Math.round(((pos[String(d)] || 0) / 100) * p.numbers), 0)]),
  )
}

function Mes({ perfil }: { perfil: PerfilMensual }) {
  const revelarReparto = useReveal()
  const revelarTerminaciones = useReveal()
  const mes = perfil.name.toLowerCase()
  const reparto = repartoDe(conteos(perfil))
  if (!reparto) return <p className="tend-nota">{`Aún no hay datos de ${mes}.`}</p>
  return (
    <>
      <div className="card reveal" ref={revelarReparto}>
        <div className="card-header">
          <h3 className="card-title">{`¿${perfil.name} tiene algo especial?`}</h3>
          <span className="card-badge badge-gold">{`${perfil.draws} sorteos desde 1995`}</span>
        </div>
        <RepartoDigitos r={reparto} periodo={mes} />
      </div>
      <div className="card reveal" style={{ marginTop: 24 }} ref={revelarTerminaciones}>
        <div className="card-header">
          <h3 className="card-title">{`Terminaciones que más han salido en ${mes}`}</h3>
          <span className="card-badge badge-green">Últimos 2 dígitos</span>
        </div>
        <p className="tend-nota">{`Lo normal sería que cada terminación hubiera salido unas ${Math.round(perfil.numbers / 100)} veces. Con 100 terminaciones, alguna siempre va por delante.`}</p>
        <div className="bar-chart" role="img" aria-label={`Terminaciones que más han salido en ${mes}`}>
          <Barras datos={perfil.top_endings.map((e) => ({ etiqueta: e.ending, conteo: e.count }))} clase="green" />
        </div>
      </div>
    </>
  )
}

export function Componente() {
  const stats = useStats()
  const [elegido, setElegido] = useState<number | null>(null)
  const idMes = useId()
  if (!stats) return <EsperaStats etiqueta="Cargando datos del mes" />
  const mr = stats.monthly_reco
  if (!mr?.monthly_profiles?.length) return <p className="tend-nota">Aún no hay datos mensuales.</p>

  const numeroMes = elegido ?? mr.target_month
  const perfil = mr.monthly_profiles.find((p) => p.month === numeroMes)

  return (
    <>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16 }}>
        <label htmlFor={idMes}>Mes</label>
        <select id={idMes} className="filter-select" value={numeroMes} onChange={(e) => setElegido(Number(e.target.value))}>
          {mr.monthly_profiles.map((p) => (
            <option key={p.month} value={p.month}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      {perfil && <Mes key={perfil.month} perfil={perfil} />}
    </>
  )
}
