# Mis Jugadas — plan

**Spec:** `02-DOCS/wiki/sdd/specs/mis-jugadas.md`. Solo frontend. TDD. Commits cuando el dueño lo pida.

## Restricciones
Chance `00`–`99`; B/.0.25 cada uno; paga 14 / 3 / 2 por chance (1.º/2.º/3.º), se suman. Dinero en centavos (enteros).
`localStorage['lp_jugadas']`. ARIA, teclado, temas claro/oscuro.

## Riesgos a cubrir con pruebas
1. Sorteos aún sin cargar: no decir «no salió» ni «sin sorteo».
2. Fecha mal puesta (pasada y sin sorteo): se avisa, no queda pendiente para siempre ni entra en totales.
3. «Próximo sorteo» con hora local de Panamá, no UTC.
4. Guardado ilegible: se copia a `lp_jugadas_respaldo` antes de sobrescribir.
5. Premio vacío o de 4/5 cifras: se comparan las 2 últimas; vacío nunca acierta.

## Tareas
1. `lib/jugadas.ts` + test: `evaluar(jugada, sorteos)` → `pendiente | sin-sorteo | resuelta {premios, cobrado, corregido}`;
   `totales`, `proximoSorteo(hoy)`, `crearJugada`, `leer/guardarJugadas`, `aJSON`, `importar`.
2. `tabs/Jugadas.tsx` + test; pestaña `jugadas` tras `favoritos` (`store/tipos.ts`, `shell/Tabs.tsx`, `shell/Secciones.tsx`), estilos `.jug-*`.
3. Exportar/importar en la pestaña; `CLAUDE.md`; verificación (typecheck, Vitest, build, navegador).
