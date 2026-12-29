---
author: rafawilliams
branch: fix/seguimiento-comparaciones
status: in-progress
---
# Seguimiento no compara contra sorteos ya conocidos

## Intent
El dueño pidió revisar la sección. El 2026-12-28 había 3 de 22 comparaciones contra un sorteo que ya estaba guardado al congelar la recomendación (dominical 1 y 8 nov, miercolito 11 nov), así que esos sorteos contaban dos veces. La fila del sorteo había vuelto con un id nuevo; la causa del cambio de id no se conoce (la sincronización solo inserta).

## Scope
- In: `seguimiento._evaluar` ignora el registro cuyo sorteo objetivo tiene la fecha de `ultima_fecha`; la referencia de azar de «dígitos en posición» sale del dato y no está fija en 0.400. No se borra nada de la base.
- Coste aceptado por el dueño: dos sorteos reales de la misma categoría y fecha (1973, 2002) no se podrían comparar entre sí.
- Out: rehacer la presentación de la sección.

## Checklist
- [x] Pruebas en `tests/test_seguimiento.py` y `tabs/Seguimiento.test.tsx`.
- [x] Datos reales: 19 comparados, sin sorteos repetidos.

## Evidence
- pytest 626 pasan, 1 omitida; Vitest 1229; `typecheck` y `build` correctos.
- Base real: 19 comparados; dígitos en posición ML 0.437, estadístico 0.361, combinada 0.414.

## Next
Commit y PR; reiniciar el servidor para que cargue `seguimiento.py`.
