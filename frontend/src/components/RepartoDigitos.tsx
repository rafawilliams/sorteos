// Conclusión y una fila por dígito sobre la franja de azar. La usan Tendencias y Estadísticas.
import type { EstadoDigito, Reparto } from '../lib/tendencias'

const ESTADOS: Record<EstadoDigito, string> = { normal: 'normal', alto: 'más de lo normal', bajo: 'menos de lo normal' }

const pct = (n: number) => `${n.toFixed(1)} %`

function Filas({ r }: { r: Omit<Reparto, 'meses'> }) {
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

type Datos = Omit<Reparto, 'meses'>

function veredicto(r: Datos, periodo: string): string {
  const fuera = r.digitos.filter((d) => d.estado !== 'normal')
  if (fuera.length === 0) return `✔ Ningún dígito se sale de lo normal en ${periodo}.`
  const frases = fuera.map((d) => `el ${d.digito} sale ${d.estado === 'alto' ? 'más' : 'menos'} (${pct(d.pct)})`)
  const lista = frases.length === 1 ? frases[0] : `${frases.slice(0, -1).join(', ')} y ${frases.at(-1)}`
  return `⚠ En ${periodo} se salen de lo normal: ${lista}.`
}

/** `periodo` completa la frase «en …»: «los últimos 12 meses», «todo el historial». */
export function RepartoDigitos({ r, periodo }: { r: Datos; periodo: string }) {
  return (
    <>
      <p className="tend-veredicto" aria-live="polite">
        {veredicto(r, periodo)}
      </p>
      <p className="tend-nota">{`Cada dígito debería salir cerca del 10 %. Entre ${pct(r.inferior)} y ${pct(r.superior)} es azar.`}</p>
      <Filas r={r} />
      {r.digitos.some((d) => d.estado !== 'normal') && <p className="tend-nota">Que un dígito se salga no anticipa el próximo sorteo: cada sorteo es independiente.</p>}
    </>
  )
}
