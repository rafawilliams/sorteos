// Lógica pura de «Mis Jugadas» (spec mis-jugadas): premio de un chance, totales, fecha del próximo sorteo y guardado.
// El dinero va siempre en centavos.
import type { Sorteo } from '../api/types'

export const CLAVE_JUGADAS = 'lp_jugadas'
export const CLAVE_RESPALDO = 'lp_jugadas_respaldo'
export const PRECIO_CHANCE = 25
/** Lo que paga cada chance según el premio cuyas 2 últimas cifras coinciden (confirmado por el dueño, 2026-12-29). */
export const PAGOS = { 1: 1400, 2: 300, 3: 200 } as const

export type Puesto = keyof typeof PAGOS

export interface Jugada {
  id: string
  numero: string
  fecha: string
  chances: number
  cobradoManual?: number
}

export type Resultado =
  | { estado: 'pendiente' }
  | { estado: 'sin-sorteo' }
  | { estado: 'resuelta'; premios: Puesto[]; cobrado: number; corregido: boolean }

export const dinero = (centavos: number) => `B/.${(centavos / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const costo = (j: Jugada) => j.chances * PRECIO_CHANCE

export function evaluar(j: Jugada, sorteos: Sorteo[]): Resultado {
  const s = sorteos.find((x) => x.fecha === j.fecha)
  if (!s) return { estado: sorteos.some((x) => x.fecha > j.fecha) ? 'sin-sorteo' : 'pendiente' }
  // Un premio vacío no coincide: su `slice` es '' y el número tiene 2 cifras.
  const premios = ([s.primero, s.segundo, s.tercero] as const).flatMap((p, i) => (p.slice(-2) === j.numero ? [(i + 1) as Puesto] : []))
  const calculado = j.chances * premios.reduce((suma, p) => suma + PAGOS[p], 0)
  return { estado: 'resuelta', premios, cobrado: j.cobradoManual ?? calculado, corregido: j.cobradoManual !== undefined }
}

export function totales(jugadas: Jugada[], sorteos: Sorteo[]) {
  let gastado = 0
  let cobrado = 0
  let pendiente = 0
  for (const j of jugadas) {
    const r = evaluar(j, sorteos)
    if (r.estado === 'pendiente') pendiente += costo(j)
    if (r.estado === 'resuelta') {
      gastado += costo(j)
      cobrado += r.cobrado
    }
  }
  return { gastado, cobrado, balance: cobrado - gastado, pendiente }
}

/** El miércoles o domingo más cercano (hoy incluido). Toma la fecha local y cuenta en UTC: de noche, `toISOString` de la hora local la adelantaría. */
export function proximoSorteo(hoy: Date): string {
  const d = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()))
  while (d.getUTCDay() !== 0 && d.getUTCDay() !== 3) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

const esEntero = (v: unknown, minimo: number): v is number => Number.isInteger(v) && (v as number) >= minimo

function esJugada(v: unknown): v is Jugada {
  const j = v as Partial<Jugada> | null
  return (
    typeof j === 'object' && j !== null && typeof j.id === 'string' && typeof j.numero === 'string' && /^[0-9]{2}$/.test(j.numero) &&
    typeof j.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(j.fecha) && esEntero(j.chances, 1) &&
    (j.cobradoManual === undefined || esEntero(j.cobradoManual, 0))
  )
}

export function crearJugada(numero: string, fecha: string, chances: string): Jugada | null {
  const j = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, numero: numero.trim(), fecha, chances: Number(chances) }
  return esJugada(j) ? j : null
}

export function leerJugadas(almacen?: Pick<Storage, 'getItem'>): Jugada[] {
  try {
    const valor: unknown = JSON.parse((almacen ?? localStorage).getItem(CLAVE_JUGADAS) || '[]')
    return Array.isArray(valor) ? valor.filter(esJugada) : []
  } catch {
    return []
  }
}

function legible(texto: string): boolean {
  try {
    const valor: unknown = JSON.parse(texto)
    return Array.isArray(valor) && valor.every(esJugada)
  } catch {
    return false
  }
}

/** `false` si no se pudo guardar. Lo que hubiera y no se entienda entero se copia antes: es dinero apuntado. */
export function guardarJugadas(jugadas: Jugada[], almacen?: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  try {
    const a = almacen ?? localStorage
    const anterior = a.getItem(CLAVE_JUGADAS)
    if (anterior && !legible(anterior)) a.setItem(CLAVE_RESPALDO, anterior)
    a.setItem(CLAVE_JUGADAS, JSON.stringify(jugadas))
    return true
  } catch {
    return false
  }
}

export const aJSON = (jugadas: Jugada[]) => JSON.stringify(jugadas, null, 2)

/** Une las jugadas de una copia con las actuales, sin repetir `id`. `null` si el archivo no es una copia válida. */
export function importar(actuales: Jugada[], texto: string): { lista: Jugada[]; nuevas: number } | null {
  if (!legible(texto)) return null
  const ids = new Set(actuales.map((j) => j.id))
  const nuevas = (JSON.parse(texto) as Jugada[]).filter((j) => !ids.has(j.id) && ids.add(j.id))
  return { lista: [...actuales, ...nuevas], nuevas: nuevas.length }
}
