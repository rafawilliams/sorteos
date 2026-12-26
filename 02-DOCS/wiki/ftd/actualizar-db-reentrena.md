---
author: rafawilliams
branch: feat/actualizar-db-reentrena
status: done
merged: 2026-12-06
pr: #69
---
# `actualizar_db.py` reentrena el modelo ML

## Intent
El modelo (`models/predictor.joblib`) solo se reentrenaba con el botón Actualizar (`POST /api/actualizar`). Si los sorteos entraban por `python actualizar_db.py`, la base quedaba al día pero el modelo no: el 2026-12-05 el modelo era del 1-dic y no conocía los sorteos del 2 y 4-dic. Ahora el script reentrena tras insertar sorteos nuevos.

## Scope
- In: `reentrenar_modelo()` y flag `--sin-reentrenar` en `actualizar_db.py`; el reentrenamiento va antes de congelar Seguimiento (para que use el modelo nuevo); un fallo al reentrenar solo se imprime, la sincronización no falla; el endpoint pasa `--sin-reentrenar` porque ya reentrena él (evita entrenar dos veces).
- Out: el servidor ya en marcha mantiene el modelo viejo en memoria hasta reiniciarse (el script es otro proceso); no se toca el cálculo del modelo.

## Checklist
- [x] Con sorteos nuevos, reentrena y después congela Seguimiento — prueba: `TestMainReentrena::test_retrains_then_freezes`.
- [x] Sin sorteos nuevos no reentrena — `test_skips_without_new_draws`.
- [x] `--sin-reentrenar` omite solo el reentrenamiento — `test_flag_skips_retrain_only`.
- [x] Un fallo del reentrenamiento no rompe la sincronización ni el Seguimiento — `test_retrain_failure_does_not_fail_the_sync`.
- [x] El endpoint llama al script con `--sin-reentrenar` — `test_actualizar.py::test_registers_after_sync`.
- [ ] Ejecución real contra la base y la API — **no ejecutada** (tarda ~1 min y escribe `models/predictor.joblib`).

## Evidence
- `pytest` completo: 584 passed, 11 skipped.

## Next
Resuelto el 2026-12-26: el servidor recarga el modelo sin reiniciarse ([recargar-modelo](recargar-modelo.md)). Sigue sin comprobarse la ejecución real de `actualizar_db.py` contra la base y la API.
