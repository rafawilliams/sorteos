---
author: rafawilliams
branch: fix/detalles-frontend
status: done
merged: 2026-12-26
pr: #77
---
# Tres detalles de accesibilidad y pruebas del frontend

## Intent
Cerrar Q4, Q14 y Q15 de la cola de la migración a React ([progreso](../sdd/progress/frontend-react.md)). El dueño pidió corregirlos el 2026-12-26.

## Scope
- In: `role="img"` en las esferas; el panel de las pestañas de categoría de Terminaciones y Predicciones pasa a `role="tabpanel"` etiquetado por la pestaña elegida; una prueba de que el gráfico de Terminaciones no se recrea.
- Out: las demás regiones de la interfaz y el resto de la cola.

## Checklist
- [x] Las esferas se anuncian como imagen con el premio completo — `Balls.test.tsx`.
- [x] El panel es un `tabpanel` con el nombre de la categoría elegida — `Terminaciones.test.tsx`, `Predicciones.test.tsx`.
- [x] `datos` y `opciones` del gráfico se conservan entre renders — `Terminaciones.test.tsx` (falla si se quita la memorización).
- [ ] Comprobación con un lector de pantalla — **no ejecutada**.

## Evidence
- `npm run typecheck` limpio; Vitest 46 archivos, 1228 pruebas; `npm run build` correcto.

## Next
Fusionado con el PR #77. La comprobación con lector de pantalla queda a criterio del dueño.
