// Sección «Mis Jugadas» (spec mis-jugadas): los chances anotados, lo que ganó cada uno y el balance. Todo se guarda en el
// navegador; el premio se calcula con los sorteos que la página ya tiene cargados.
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { catLabel, formatDate } from '../lib/formato'
import { aJSON, CLAVE_JUGADAS, costo, crearJugada, evaluar, guardarJugadas, importar, leerJugadas, proximoSorteo, totales, type Jugada, type Puesto } from '../lib/jugadas'
import { useErrorSorteos, useSorteos, useToast } from '../store/hooks'
import type { Sorteo } from '../api/types'

export const nombre = 'jugadas'

const ORDINAL: Record<Puesto, string> = { 1: '1er', 2: '2do', 3: '3er' }
const dinero = (centavos: number) => `B/.${(centavos / 100).toFixed(2)}`
const conSigno = (centavos: number) => `${centavos > 0 ? '+' : centavos < 0 ? '−' : ''}${dinero(Math.abs(centavos))}`

function Fila({ j, sorteos, onCorregir, onBorrar }: { j: Jugada; sorteos: Sorteo[]; onCorregir: (centavos: number) => void; onBorrar: () => void }) {
  const [editando, setEditando] = useState(false)
  const [monto, setMonto] = useState('')
  const idMonto = useId()
  const cargados = sorteos.length > 0
  const r = evaluar(j, sorteos)
  const categoria = sorteos.find((s) => s.fecha === j.fecha)?.cat
  const nombreFila = `del ${j.numero} del ${j.fecha}`
  const gano = r.estado === 'resuelta' && (r.premios.length > 0 || r.cobrado > 0)

  const guardarMonto = (e: FormEvent) => {
    e.preventDefault()
    const centavos = Math.round(Number(monto.replace(',', '.')) * 100)
    if (monto.trim() === '' || !Number.isFinite(centavos) || centavos < 0) return
    onCorregir(centavos)
    setEditando(false)
  }

  let estado = ''
  if (cargados) {
    if (r.estado === 'pendiente') estado = '⏳ Pendiente'
    else if (r.estado === 'sin-sorteo') estado = '⚠ No hubo sorteo ese día: revisa la fecha'
    else if (!gano) estado = '✘ No salió'
    else estado = `✔ Ganó con el ${r.premios.map((p) => ORDINAL[p]).join(' y el ')} premio: ${dinero(r.cobrado)}`
  }

  return (
    <li className={`card jug-fila${cargados && gano ? ' jug-gano' : ''}`}>
      <div className="jug-datos">
        <span className="jug-numero">{j.numero}</span>
        <span>
          {formatDate(j.fecha)}
          {categoria && ` · ${catLabel(categoria)}`} · {j.chances} {j.chances === 1 ? 'chance' : 'chances'} · {dinero(costo(j))}
        </span>
      </div>
      <div className="jug-estado">
        {estado}
        {r.estado === 'resuelta' && r.corregido && <span className="jug-nota"> (corregido a mano)</span>}
      </div>
      <div className="jug-acciones">
        {r.estado === 'resuelta' && !editando && (
          <button type="button" className="btn" aria-label={`Corregir lo cobrado ${nombreFila}`} onClick={() => { setMonto((r.cobrado / 100).toFixed(2)); setEditando(true) }}>
            Corregir
          </button>
        )}
        <button type="button" className="btn" aria-label={`Borrar la jugada ${nombreFila}`} onClick={onBorrar}>
          ✕
        </button>
      </div>
      {editando && (
        <form className="jug-corregir" onSubmit={guardarMonto}>
          <label htmlFor={idMonto}>Cobrado (B/.)</label>
          <input id={idMonto} className="filter-input" inputMode="decimal" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} />
          <button type="submit" className="btn btn-gold">Guardar monto</button>
          <button type="button" className="btn" onClick={() => setEditando(false)}>Cancelar</button>
        </form>
      )}
    </li>
  )
}

export function Componente() {
  const sorteos = useSorteos()
  const errorSorteos = useErrorSorteos()
  const toast = useToast()
  const [lista, setLista] = useState<Jugada[]>(() => leerJugadas())
  const [numero, setNumero] = useState('')
  const [fecha, setFecha] = useState(() => proximoSorteo(new Date()))
  const [chances, setChances] = useState('1')
  const listaRef = useRef<HTMLDivElement>(null)
  const ids = { numero: useId(), fecha: useId(), chances: useId(), importar: useId() }

  // Otra pestaña del navegador cambió las jugadas: se releen, para no sobrescribirlas con una lista vieja.
  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key === CLAVE_JUGADAS || e.key === null) setLista(leerJugadas())
    }
    window.addEventListener('storage', alCambiar)
    return () => window.removeEventListener('storage', alCambiar)
  }, [])

  const guardar = (nueva: Jugada[]): boolean => {
    setLista(nueva)
    const ok = guardarJugadas(nueva)
    if (!ok) toast('No se pudieron guardar las jugadas en este navegador', 3000)
    return ok
  }

  const anotar = (e: FormEvent) => {
    e.preventDefault()
    const j = crearJugada(numero, fecha, chances)
    if (!j) {
      toast('Revisa: número de 2 cifras, fecha y al menos 1 chance', 3000)
      return
    }
    setNumero('')
    if (guardar([...lista, j])) toast(`${j.numero} anotado`, 2000)
  }

  const exportar = () => {
    const url = URL.createObjectURL(new Blob([aJSON(lista)], { type: 'application/json' }))
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `mis-jugadas-${fecha}.json`
    enlace.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const alImportar = async (e: ChangeEvent<HTMLInputElement>) => {
    const campo = e.target
    const archivo = campo.files?.[0]
    if (!archivo) return
    const texto = await archivo.text().catch(() => '')
    campo.value = '' // permite volver a elegir el mismo archivo
    const r = importar(leerJugadas(), texto)
    if (!r) toast('Ese archivo no es una copia de tus jugadas', 3000)
    else if (guardar(r.lista)) toast(`Jugadas nuevas: ${r.nuevas}`, 3000)
  }

  const t = totales(lista, sorteos)
  const ordenadas = [...lista].sort((a, b) => b.fecha.localeCompare(a.fecha))

  return (
    <>
      <form className="card jug-form" onSubmit={anotar}>
        <div className="jug-campo">
          <label htmlFor={ids.numero}>Número (2 cifras)</label>
          <input id={ids.numero} className="filter-input" inputMode="numeric" maxLength={2} placeholder="07" value={numero} onChange={(e) => setNumero(e.target.value)} />
        </div>
        <div className="jug-campo">
          <label htmlFor={ids.fecha}>Fecha del sorteo</label>
          <input id={ids.fecha} className="filter-date" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        <div className="jug-campo">
          <label htmlFor={ids.chances}>Chances</label>
          <input id={ids.chances} className="filter-input" type="number" min={1} step={1} value={chances} onChange={(e) => setChances(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-gold">Anotar</button>
      </form>

      {sorteos.length === 0 ? (
        <p role="status">{errorSorteos ? 'No se pudieron cargar los sorteos: por ahora no se sabe qué salió.' : 'Cargando los sorteos…'}</p>
      ) : (
        <div className="stat-cards" role="region" aria-label="Totales">
          {([['Gastado', dinero(t.gastado)], ['Cobrado', dinero(t.cobrado)], ['Balance', conSigno(t.balance)], ['Por sortear', dinero(t.pendiente)]] as const).map(([rotulo, valor]) => (
            <div className="stat-card" key={rotulo}>
              <div className="stat-value">{valor}</div>
              <div className="stat-label">{rotulo}</div>
            </div>
          ))}
        </div>
      )}

      <div ref={listaRef} tabIndex={-1} style={{ outline: 'none' }}>
        {ordenadas.length === 0 ? (
          <p className="jug-nota">Aún no has anotado jugadas.</p>
        ) : (
          <ul className="jug-lista">
            {ordenadas.map((j) => (
              <Fila
                key={j.id}
                j={j}
                sorteos={sorteos}
                onCorregir={(centavos) => guardar(lista.map((x) => (x.id === j.id ? { ...x, cobradoManual: centavos } : x)))}
                onBorrar={() => {
                  guardar(lista.filter((x) => x.id !== j.id))
                  listaRef.current?.focus() // la fila desaparece: el foco no debe caer a <body>
                }}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="card jug-copia">
        <p className="jug-nota">Las jugadas se guardan solo en este navegador. Guarda una copia de vez en cuando.</p>
        <button type="button" className="btn" disabled={lista.length === 0} onClick={exportar}>⬇ Exportar copia</button>
        <label htmlFor={ids.importar}>Importar una copia</label>
        <input id={ids.importar} type="file" accept=".json,application/json" onChange={(e) => void alImportar(e)} />
      </div>
    </>
  )
}
