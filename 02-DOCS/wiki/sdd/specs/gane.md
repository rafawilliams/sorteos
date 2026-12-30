---
type: spec
title: ¿Gané? — consulta de chances y billetes
description: Se escribe un número y un sorteo y la web dice si ganó y cuánto, sin guardar nada.
tags: [sdd, spec, frontend]
timestamp: 2026-12-30T12:00:00Z
topic: sdd
status: implementada
---

# ¿Gané?

## Para qué
Revisar un chance o un billete contra un sorteo, sin anotarlo ni sumarlo a lo gastado.

## Alternativas
- **Sección nueva «¿Gané?»** (pedida): consulta rápida de chances y billetes.
- **Billetes dentro de Mis Jugadas:** obliga a anotar para saber si ganó.

## Qué hace
- Número de 2 cifras (chance) o de 4 (billete), sorteo (los recientes, el último por defecto) y cantidad de chances o fracciones.
- Muestra cada acierto y el total. No guarda nada.
- Chance, por chance: 2 últimas cifras, 14 / 3 / 2 (confirmado por el dueño).
- Billete, por fracción, dominical y miercolito (1er / 2do / 3er premio): 4 cifras 2000/600/300; 3 primeras 50/20/10; 3 últimas 50/20/10; 2 primeras 3/—/—; 2 últimas 3/2/1; última 1/—/—.
- Por cada premio cuenta solo la mejor coincidencia; las de premios distintos se suman.
- Billetes de gordito y extraordinario: dice que aún no los calcula (su tabla es otra).

## Qué no hace
Premios adicionales por serie, folio o letras (se avisa en pantalla cuando el número acierta las 4 cifras), aproximaciones, guardar la consulta.

## Construcción
Solo frontend: lógica en `lib/gane.ts` (reutiliza el pago de chances de `lib/jugadas.ts`), sección `tabs/Gane.tsx`. ARIA, teclado y temas como el resto.

## Confirmado por el dueño (2026-12-30)
La tabla de billetes. Fuentes no oficiales (quejugo.app, lnbpma.com, Telemetro) que coinciden.
