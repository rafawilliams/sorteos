---
author: rafawilliams
branch: feat/seguimiento-extraordinario-numeros
status: done
merged: 2026-12-06
pr: #70
---
# Seguimiento recomienda números de 5 cifras para el extraordinario

## Intent
El extraordinario (premios de 5 cifras) solo congelaba terminaciones en Seguimiento; la tarjeta decía «sin números». Ya estamos en diciembre y el sorteo se acerca: el dueño quiere ver y puntuar números. Además el registro pendiente congelado el 2026-10-31 tenía números de **4 cifras** (de una versión anterior), que nunca podrían acertar un premio de 5.

## Scope
- In: top-5 de números de 5 cifras para categorías sin premios de 4 cifras, **solo estadístico** (producto exacto de frecuencias por posición con 5 posiciones; sin ML, que solo conoce 4 cifras; `combinada` = `estadistico`). Se comparan con los premios de 5 cifras; el azar de los dígitos es 0,5 (no 0,4). Reemplazo único del registro pendiente con números de longitud equivocada. Frontend muestra los números. Enmienda a la spec y a `CLAUDE.md`.
- Out: ML de 5 cifras; recomendaciones de premios de 2 cifras; tocar los fixtures con el generador (solo se editó a mano el bloque del extraordinario).

## Checklist
- [x] `number_recommendation(..., width=5)` y `_extract_numbers(..., width=5)`; con 4 cifras el resultado es idéntico al de `main` — prueba: `tests/test_stats.py::TestCincoCifras` + comparación con la versión de `main` sobre los datos reales (16 combinaciones idénticas).
- [x] `cifras_categoria`, `comparar`, `azar`, `digitos_media_azar` del marcador con 5 cifras — `tests/test_seguimiento.py::TestCincoCifras`.
- [x] `registrar` congela 5 cifras sin ML, descarta números de otra longitud y reemplaza una sola vez el registro viejo — `test_pending_record_with_four_digit_numbers_is_replaced`, `test_replacing_is_not_repeated`, `test_four_digit_pending_records_are_never_replaced`.
- [x] `_recos_por_categoria` genera los números de 5 cifras aunque la categoría no esté en `by_category` — `tests/test_seguimiento_api.py`.
- [x] La pestaña muestra los números del extraordinario — `Seguimiento.test.tsx` («muestra sus números de 5 cifras»).
- [x] Con datos reales (solo lectura): 93 sorteos, 5 cifras, `04348 04748 54348 44348 04349`, terminaciones iguales a las congeladas.
- [x] Contra el servidor en marcha (2026-12-26, `GET /api/seguimiento`): el registro viejo se reemplazó el 2026-12-06 por los números de 5 cifras y el sorteo del 2026-12-20 (`53560 88915 97209`) aparece comparado, sin aciertos (0,13 dígitos en posición de media; azar 0,5).
- [x] Revisión visual en el navegador (2026-12-26): la tarjeta muestra cinco números de 5 cifras, sus terminaciones y el aviso de que no hay ML.

## Evidence
- `pytest` completo: ver Verification en el PR. `npm run typecheck` limpio; Vitest 46 archivos, 1225 pruebas.
- `app.py` se queda en 448 líneas (límite < 450): el cálculo vive en `estadisticas.recomendar_cinco_cifras`.

## Next
Nada pendiente.
