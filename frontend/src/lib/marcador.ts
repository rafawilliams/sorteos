// Lectura llana del marcador de Seguimiento: totales frente a lo que daría el azar, la conclusión y los aciertos de cada
// sorteo.
import type { Marcador, Metodo, RegistroComparado } from '../api/types'

export const ETIQUETAS: ReadonlyArray<readonly [Metodo, string]> = [
  ['ml', 'ML'],
  ['estadistico', 'Estadístico'],
  ['combinada', 'Combinada'],
]

export interface Total {
  van: number
  azar: number
  destaca: boolean
}

/** Aproximación de Poisson: 2.5 desviaciones por encima y al menos 2 aciertos, para no celebrar uno suelto. */
const total = (van: number, azar: number): Total => ({ van, azar, destaca: van > azar + 2.5 * Math.sqrt(azar) && van >= 2 })

export interface ResumenMetodo {
  sorteos: number
  terminaciones: Total
  ultimas: Total | null
  exactos: Total | null
}

export function resumenDe(m: Marcador | undefined): ResumenMetodo | null {
  if (!m?.sorteos) return null
  const conNumeros = m.sorteos_numeros !== 0
  return {
    sorteos: m.sorteos,
    terminaciones: total(Math.round((m.terminaciones_media ?? 0) * m.sorteos), (m.terminaciones_media_azar ?? 0) * m.sorteos),
    ultimas: conNumeros ? total(m.terminacion_numeros, m.terminacion_numeros_azar) : null,
    exactos: conNumeros ? total(m.exactos, m.exactos_azar) : null,
  }
}

const COLUMNAS = [
  ['terminaciones', 'terminaciones'],
  ['ultimas', '«2 últimas»'],
  ['exactos', 'número exacto'],
] as const

export function veredicto(marcador: Partial<Record<Metodo, Marcador>>): string {
  const resumenes = ETIQUETAS.flatMap(([m, etiqueta]) => {
    const r = resumenDe(marcador[m])
    return r ? [{ etiqueta, r }] : []
  })
  if (resumenes.length === 0) return 'Aún no hay sorteos para comparar.'
  const destacan = resumenes.flatMap(({ etiqueta, r }) => COLUMNAS.filter(([c]) => r[c]?.destaca).map(([, texto]) => `${etiqueta} en ${texto}`))
  if (destacan.length) return `⚠ Acierta más de lo normal: ${destacan.join('; ')}. Con pocos sorteos puede ser suerte.`
  const n = Math.max(...resumenes.map(({ r }) => r.sorteos))
  return `Tras ${n} ${n === 1 ? 'sorteo' : 'sorteos'}, ningún método le gana al azar.`
}

export function aciertosDe(c: RegistroComparado): string[] {
  const grupos = new Map<string, string[]>()
  const anotar = (clave: string, etiqueta: string) => grupos.set(clave, [...(grupos.get(clave) ?? []), etiqueta])
  const presentes = ETIQUETAS.flatMap(([m, etiqueta]) => (c.metodos[m] ? [{ etiqueta, r: c.metodos[m]! }] : []))
  for (const { etiqueta, r } of presentes) for (const n of r.numeros_acertados) anotar(`Número exacto ${n}`, etiqueta)
  for (const { etiqueta, r } of presentes) for (const t of r.terminaciones_acertadas) anotar(`Terminación ${t}`, etiqueta)
  for (const { etiqueta, r } of presentes) if (r.terminacion_numeros) anotar('2 últimas de un número', etiqueta)
  return [...grupos].map(([que, quienes]) => `${que} (${quienes.join(', ')})`)
}
