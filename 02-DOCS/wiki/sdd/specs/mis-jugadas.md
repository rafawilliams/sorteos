---
type: spec
title: Mis Jugadas — registro de chances jugados y lo ganado
description: Sección nueva donde se anotan los chances y la web calcula el premio al entrar el sorteo.
tags: [sdd, spec, frontend]
timestamp: 2026-12-29T12:00:00Z
topic: sdd
status: implementada
---

# Mis Jugadas

## Para qué
El dueño juega sobre todo chances. Quiere anotarlos y ver, sin hacer cuentas, si ganó y cómo va entre lo gastado y lo cobrado.

## Alternativas
- **A. La web calcula el premio** (elegida): solo se anota la jugada. Depende de que la tabla de pagos sea correcta.
- **B. La web marca el acierto y el monto se escribe a mano:** no depende de tabla; un paso más al ganar.
- **C. Todo a mano:** lo más simple, no aprovecha los sorteos.

## Qué hace
- Sección «Mis Jugadas», junto a «Mis Números». Solo chances (número de 2 cifras, `00`–`99`).
- Anotar: número, fecha del sorteo y cantidad de chances. La fecha viene puesta en el próximo miércoles o domingo y se puede cambiar. No se pide categoría: sale del sorteo de esa fecha.
- Cada chance cuesta B/.0.25. Acierta si coincide con las 2 últimas cifras de un premio: 1.º paga B/.14, 2.º B/.3, 3.º B/.2, por cada chance. Si coincide con varios premios, se suman.
- Estado: «pendiente» mientras no haya sorteo con esa fecha; después «ganó» (qué premio y cuánto) o «no salió».
- El monto cobrado se puede corregir a mano; queda marcado como corregido.
- Totales: gastado, cobrado y balance de las jugadas ya sorteadas; lo pendiente aparte.
- Borrar una jugada.
- Se guardan en el navegador (`localStorage`), con exportar e importar como copia de seguridad. Importar no duplica las que ya están y rechaza un archivo inválido sin tocar lo guardado.

## Qué no hace
Billetes (segunda entrega), letras/serie/folio, recomendar qué jugar, avisos, sincronizar entre dispositivos.

## Construcción
Solo frontend: lógica pura en `frontend/src/lib/jugadas.ts`, sección en `frontend/src/tabs/Jugadas.tsx`, con los sorteos que la página ya carga. Sin cambios en el servidor ni en la base de datos. ARIA, teclado y temas claro/oscuro como el resto.

## Confirmado por el dueño (2026-12-29)
Diseño y tabla 14 / 3 / 2 por chance de B/.0.25. Se asume igual en gordito y extraordinario.
