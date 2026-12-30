import { describe, expect, it } from 'vitest'
import type { Marcador, MetodoComparado, RegistroComparado } from '../api/types'
import { aciertosDe, resumenDe, veredicto } from './marcador'

const marcador = (m: Partial<Marcador> = {}): Marcador => ({
  alguna_terminacion_pct: 30, alguna_terminacion_pct_azar: 27, digitos_media: 0.4, digitos_media_azar: 0.4,
  exactos: 0, exactos_azar: 0.025, sorteos: 20, sorteos_numeros: 20, terminacion_numeros: 3, terminacion_numeros_azar: 3,
  terminaciones_media: 0.3, terminaciones_media_azar: 0.3, ...m,
})
const metodo = (m: Partial<MetodoComparado> = {}): MetodoComparado => ({
  numeros: [], terminaciones: [], exactos: 0, numeros_acertados: [], terminacion_numeros: 0, digitos_media: 0,
  terminaciones_aciertos: 0, terminaciones_acertadas: [], alguna_terminacion: false, ...m,
})

describe('resumenDe', () => {
  it('convierte las medias en totales y compara con lo esperado por azar', () => {
    expect(resumenDe(marcador({ terminaciones_media: 7 / 20, terminaciones_media_azar: 0.28 }))).toEqual({
      sorteos: 20,
      terminaciones: { van: 7, azar: 0.28 * 20, destaca: false },
      ultimas: { van: 3, azar: 3, destaca: false },
      exactos: { van: 0, azar: 0.025, destaca: false },
    })
  })
  it('destaca solo lo que pasa claramente del azar', () => {
    expect(resumenDe(marcador({ terminacion_numeros: 9 }))?.ultimas?.destaca).toBe(true) // 9 > 3 + 2.5·√3
    expect(resumenDe(marcador({ terminacion_numeros: 7 }))?.ultimas?.destaca).toBe(false)
    expect(resumenDe(marcador({ exactos: 1 }))?.exactos?.destaca).toBe(false) // uno solo puede ser suerte
    expect(resumenDe(marcador({ exactos: 2 }))?.exactos?.destaca).toBe(true)
  })
  it('sin sorteos no hay resumen; sin números, esas columnas quedan vacías', () => {
    expect(resumenDe(marcador({ sorteos: 0 }))).toBeNull()
    expect(resumenDe(undefined)).toBeNull()
    expect(resumenDe(marcador({ sorteos_numeros: 0 }))).toMatchObject({ ultimas: null, exactos: null })
  })
})

describe('veredicto', () => {
  it('dice que nadie le gana al azar, o quién y en qué', () => {
    expect(veredicto({ combinada: marcador(), ml: marcador({ sorteos: 18 }) })).toBe('Tras 20 sorteos, ningún método le gana al azar.')
    expect(veredicto({ estadistico: marcador({ terminacion_numeros: 9 }) })).toBe('⚠ Acierta más de lo normal: Estadístico en «2 últimas». Con pocos sorteos puede ser suerte.')
    expect(veredicto({})).toBe('Aún no hay sorteos para comparar.')
    expect(veredicto({ ml: marcador({ sorteos: 1 }) })).toBe('Tras 1 sorteo, ningún método le gana al azar.')
  })
})

describe('aciertosDe', () => {
  const registro = (metodos: RegistroComparado['metodos']) => ({ metodos }) as RegistroComparado
  it('junta por acierto los métodos que lo lograron', () => {
    const c = registro({
      estadistico: metodo({ terminaciones_acertadas: ['30'], terminacion_numeros: 1 }),
      combinada: metodo({ terminaciones_acertadas: ['30'] }),
      ml: metodo({ numeros_acertados: ['1234'] }),
    })
    expect(aciertosDe(c)).toEqual(['Número exacto 1234 (ML)', 'Terminación 30 (Estadístico, Combinada)', '2 últimas de un número (Estadístico)'])
  })
  it('sin aciertos, lista vacía', () => expect(aciertosDe(registro({ ml: metodo() }))).toEqual([]))
})
