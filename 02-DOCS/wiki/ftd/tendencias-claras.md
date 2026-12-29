---
author: rafawilliams
branch: feat/tendencias-claras
status: done
---
# Tendencias que se entienden

## Intent
El dueño: «la sección de tendencias no se entiende». La sección responde ahora una pregunta: ¿algún dígito está saliendo más o menos de lo normal? Diseño aprobado por el dueño el 2026-12-28.

## Approaches
- **Elegido:** una fila por dígito con su porcentaje sobre la franja de azar, selector de 3, 12 o 24 meses y una frase con la conclusión.
- Mapa de color dígito × mes: conserva la historia, pero pinta como señal el ruido de cada mes.
- Líneas de un dígito a la vez: se lee mejor, pero no dice si la subida significa algo.

## Scope
- In: reemplaza las dos gráficas (incluida «Sorteos por mes») en `tabs/Tendencias.tsx`; cálculo en `lib/tendencias.ts` con los datos de `stats.trends`; subtítulo de la sección.
- Margen: 10 % ± 2.81 desviaciones, que tiene en cuenta que se miran 10 dígitos a la vez (5 % de falsa alarma en total).
- Out: backend y API; otras secciones.

## Checklist
- [x] Cálculo del reparto y del margen — `lib/tendencias.test.ts`.
- [x] Frase, filas y selector de periodo — `tabs/Tendencias.test.tsx`.
- [x] Vista en el navegador con datos reales: tema oscuro, claro y móvil (390 px), sin desbordamiento. El caso de un dígito fuera de la franja solo está probado en las pruebas: hoy no hay ninguno.

## Evidence
- `npm run typecheck` limpio; Vitest 47 archivos, 1235 pruebas; `npm run build` correcto.

## Next
Nada: fusionado en el PR #79.
