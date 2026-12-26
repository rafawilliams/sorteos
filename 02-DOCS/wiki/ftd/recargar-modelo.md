---
author: rafawilliams
branch: feat/recargar-modelo
status: done
merged: 2026-12-26
pr: #72
---
# El servidor recarga el modelo cuando otro proceso lo reentrena

## Intent
`actualizar_db.py` reentrena y guarda `models/predictor.joblib`, pero el servidor en marcha seguía con el modelo viejo en memoria hasta reiniciarse. El dueño quiere que lo recargue solo (2026-12-26).

## Scope
- In: `LotteryPredictor.reload_if_changed()` (compara fecha de modificación y tamaño del archivo); se llama al leer la caché, que se vacía si hubo recarga; guardado atómico (archivo temporal y `os.replace`); si el archivo no se puede leer, se conserva el modelo en memoria y se anota en el log.
- Out: vigilar el archivo en segundo plano (la recarga ocurre en la siguiente petición); avisar a las pestañas abiertas del navegador.

## Checklist
- [x] Recarga un modelo guardado por otro proceso, una vez por cambio, y también el primero — `tests/test_recarga_modelo.py`.
- [x] Sin cambios, sin archivo o tras guardar uno mismo no recarga — ídem.
- [x] Un archivo ilegible o un guardado interrumpido no dejan al servidor sin modelo — ídem.
- [x] La caché del servidor se vacía al cambiar el modelo — ídem.
- [x] Servidor real en el puerto 5001 con la base sembrada: otro proceso reentrena y `/api/stats` pasa de 1750 a 1150 muestras sin reiniciar.
- [x] En el servidor real del puerto 5000 (2026-12-26): otro proceso reentrena con `actualizar_db.reentrenar_modelo()` y, sin reiniciar (mismo PID), `/api/stats` pasa del modelo de las 05:17 al de las 12:40.

## Evidence
- `pytest -q -W error::SyntaxWarning` (SQLite sembrada; CI usa MariaDB) → 623 passed, 1 skipped.

## Next
Nada pendiente.
