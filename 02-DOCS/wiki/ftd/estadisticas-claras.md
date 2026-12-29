---
author: rafawilliams
branch: feat/estadisticas-claras
status: in-progress
---
# Estadísticas que se entienden

## Intent
El dueño: «la sección de estadística no se entiende». Diseño aprobado por el dueño el 2026-12-28, incluida la eliminación del radar, la nube de puntos y los números fríos.

## Approaches
- **Elegido:** el estilo de Tendencias: conclusión sobre los dígitos con su franja de azar, las 10 terminaciones y números que más han salido con su referencia, y lo demás plegado en «Más datos».
- Hallazgo: «Terminaciones Populares» no enseñaba las más populares. El navegador ordena las claves «10», «11»… antes que «01», y se cortaban las 12 primeras sin ordenar por veces.

## Scope
- In: `tabs/Estadisticas.tsx`; fila de dígitos compartida en `components/RepartoDigitos.tsx`; `repartoDe` en `lib/tendencias.ts`.
- Out: backend y API.

## Checklist
- [x] Terminaciones ordenadas por veces — `tabs/Estadisticas.test.tsx`.
- [x] Reparto de dígitos, números repetidos, «Más datos» y retirada de gráficas — `tabs/Estadisticas.test.tsx`.
- [x] Vista en el navegador con datos reales: escritorio y 390 px, sin desbordamiento ni errores de consola.

## Evidence
- `npm run typecheck` limpio; Vitest 47 archivos, 1229 pruebas; `npm run build` correcto.

## Next
Commit y PR cuando el dueño lo pida.
