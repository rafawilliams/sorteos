// Sección «¿Gané?» (spec gane): un número, un sorteo reciente y cuánto cobra. No guarda nada.
import { useId, useState } from 'react'
import { consultar } from '../lib/gane'
import { catLabel, formatDate } from '../lib/formato'
import { dinero, type Puesto } from '../lib/jugadas'
import { useErrorSorteos, useSorteos } from '../store/hooks'

export const nombre = 'gane'

const RECIENTES = 30
const ORDINAL: Record<Puesto, string> = { 1: '1er', 2: '2do', 3: '3er' }

export function Componente() {
  const sorteos = useSorteos()
  const errorSorteos = useErrorSorteos()
  const [numero, setNumero] = useState('')
  const [elegido, setElegido] = useState('')
  const [cantidad, setCantidad] = useState('1')
  const ids = { numero: useId(), sorteo: useId(), cantidad: useId() }

  const sorteo = sorteos.find((s) => s.id === elegido) ?? sorteos[0]
  if (!sorteo) return <p role="status">{errorSorteos ? 'No se pudieron cargar los sorteos.' : 'Cargando los sorteos…'}</p>

  const limpio = numero.trim()
  const r = consultar(limpio, sorteo, Number(cantidad))
  const premios = [sorteo.primero, sorteo.segundo, sorteo.tercero].flatMap((p, i) => (p ? [`${ORDINAL[(i + 1) as Puesto]} ${p}`] : []))

  return (
    <>
      <div className="card jug-form">
        <div className="jug-campo">
          <label htmlFor={ids.numero}>Número</label>
          <input id={ids.numero} className="filter-input" inputMode="numeric" maxLength={4} placeholder="12 o 1234" value={numero} onChange={(e) => setNumero(e.target.value)} />
        </div>
        <div className="jug-campo gane-sorteo">
          <label htmlFor={ids.sorteo}>Sorteo</label>
          <select id={ids.sorteo} className="filter-select" value={sorteo.id} onChange={(e) => setElegido(e.target.value)}>
            {sorteos.slice(0, RECIENTES).map((s) => (
              <option key={s.id} value={s.id}>{`${formatDate(s.fecha)} · ${catLabel(s.cat)}`}</option>
            ))}
          </select>
        </div>
        <div className="jug-campo">
          <label htmlFor={ids.cantidad}>{limpio.length > 2 ? 'Fracciones' : 'Chances'}</label>
          <input id={ids.cantidad} className="filter-input" type="number" min={1} step={1} value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
        </div>
      </div>

      <p className="jug-nota">{premios.join(' · ')}</p>

      <div className={`card${r?.estado === 'calculado' && r.total > 0 ? ' jug-gano' : ''}`} role="status">
        {!r && <p>Escribe 2 cifras (chance) o 4 (billete).</p>}
        {r?.estado === 'sin-tabla' && <p>Los billetes de gordito y extraordinario todavía no se calculan: pagan con otra tabla. Los chances sí.</p>}
        {r?.estado === 'calculado' && r.total === 0 && <p className="gane-total">✘ No ganaste en este sorteo.</p>}
        {r?.estado === 'calculado' && r.total > 0 && (
          <>
            <p className="gane-total">{`✔ Ganaste ${dinero(r.total)}`}</p>
            <ul className="gane-aciertos">
              {r.aciertos.map((a) => (
                <li key={a.puesto}>{`${ORDINAL[a.puesto]} premio · ${a.como}: ${dinero(a.total)}`}</li>
              ))}
            </ul>
            {r.tipo === 'billete' && r.aciertos.some((a) => a.como === 'Las 4 cifras') && (
              <p className="jug-nota">Revisa serie, folio y letras: puede haber un premio adicional que no se calcula aquí.</p>
            )}
          </>
        )}
      </div>
    </>
  )
}
