// Isla «Tendencias»: ¿algún dígito sale más o menos de lo normal? Reparto de los dígitos de los premios de 4 cifras de
// los últimos 3, 12 o 24 meses (`stats.trends`) frente a la franja que cabe esperar del azar (`lib/tendencias.ts`).
// El título y el subtítulo de la sección siguen en la plantilla.
import { useState } from 'react'
import { EsperaStats } from '../components/EsperaStats'
import { Tablist } from '../components/Tablist'
import { useReveal } from '../components/useReveal'
import { reparto, type EstadoDigito, type Reparto } from '../lib/tendencias'
import { useStats } from '../store/hooks'

export const nombre = 'tendencias'

const PERIODOS = [
  { id: '3', texto: '3 meses' },
  { id: '12', texto: '12 meses' },
  { id: '24', texto: '24 meses' },
]
const ID_PANEL = 'tendencias-panel'
const ESTADOS: Record<EstadoDigito, string> = { normal: 'normal', alto: 'más de lo normal', bajo: 'menos de lo normal' }

const pct = (n: number) => `${n.toFixed(1)} %`

function veredicto(r: Reparto): string {
  const periodo = r.meses === 1 ? 'el último mes' : `los últimos ${r.meses} meses`
  const fuera = r.digitos.filter((d) => d.estado !== 'normal')
  if (fuera.length === 0) return `✔ Ningún dígito se sale de lo normal en ${periodo}.`
  const frases = fuera.map((d) => `el ${d.digito} sale ${d.estado === 'alto' ? 'más' : 'menos'} (${pct(d.pct)})`)
  const lista = frases.length === 1 ? frases[0] : `${frases.slice(0, -1).join(', ')} y ${frases.at(-1)}`
  return `⚠ En ${periodo} se salen de lo normal: ${lista}.`
}

function Filas({ r }: { r: Reparto }) {
  // Escala centrada en el 10 %: la franja ocupa la mitad central y ningún punto se sale.
  const medio = Math.max(2 * (r.superior - 10), ...r.digitos.map((d) => Math.abs(d.pct - 10) * 1.1))
  const posicion = (valor: number) => `${Math.min(Math.max(50 + ((valor - 10) / medio) * 50, 0), 100).toFixed(1)}%`
  const franja = { left: posicion(r.inferior), right: `calc(100% - ${posicion(r.superior)})` }
  return (
    <ul className="tend-filas">
      {r.digitos.map((d) => (
        <li key={d.digito} className={`tend-fila tend-${d.estado}`}>
          <span className="tend-digito">
            <span className="sr-only">Dígito </span>
            {d.digito}
          </span>
          <span className="tend-pct">{pct(d.pct)}</span>
          <span className="tend-pista" aria-hidden="true">
            <span className="tend-franja" style={franja} />
            <span className="tend-centro" />
            <span className="tend-punto" style={{ left: posicion(d.pct) }} />
          </span>
          <span className="tend-estado">{ESTADOS[d.estado]}</span>
        </li>
      ))}
    </ul>
  )
}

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
          <>
            <p className="tend-veredicto" aria-live="polite">
              {veredicto(r)}
            </p>
            <p className="tend-nota">{`Cada dígito debería salir cerca del 10 %. Entre ${pct(r.inferior)} y ${pct(r.superior)} es azar.`}</p>
            <Filas r={r} />
            {r.digitos.some((d) => d.estado !== 'normal') && <p className="tend-nota">Que un dígito se salga no anticipa el próximo sorteo: cada sorteo es independiente.</p>}
          </>
        )}
      </div>
    </>
  )
}
