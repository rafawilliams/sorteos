# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Lotería de Panamá — a full-stack web app for analyzing and predicting Panama lottery results. Flask REST API backend with MariaDB, scikit-learn ML models, and a React + TypeScript frontend (Vite, Vitest) with Chart.js visualizations.

## Development Commands

```bash
# Setup
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements-dev.txt   # app deps + pytest + pip-audit

# Tests / security audit
pytest
pip-audit -r requirements.txt

# Run dev server (port 5000)
python app.py

# Fixed server (waitress, 127.0.0.1 only, no debugger; LOTERIA_PUERTO overrides the port) and keep-alive on Windows
python servir.py
powershell -ExecutionPolicy Bypass -File scripts\tarea_servidor.ps1          # scheduled task "Loteria-Servidor" (add -Quitar to remove)

# Frontend dev server with hot reload (http://localhost:5173), proxies /api and /static to Flask
# (FLASK_URL overrides http://127.0.0.1:5000; the build for Flask is `npm --prefix frontend run build`)
npm --prefix frontend run dev

# Sync new lottery draws from external API
python actualizar_db.py
```

**Preview server** is configured in `.claude/launch.json` — use preview_start with name `sorteos`.

**Environment**: Copy `.env.example` to `.env` and set `DATABASE_URL`, `LOTERIA_API_USER`, `LOTERIA_API_PASSWORD`. All are required (no hardcoded defaults); `base.require_env()` raises a clear error if one is missing. Optional `FLASK_DEBUG=1` enables Flask debug mode for local dev (off by default; parsed by `base.env_flag()`).

## Architecture

### Data Flow

```
External API (loteriapanama.net) → actualizar_db.py → MariaDB
                                                         ↓
                  Frontend (React, frontend/src) ← JSON ← Flask API (app.py)
                                                         ↑
                                              ml_model.py (predictions)
```

### Backend (app.py ~440 lines + estadisticas.py ~930 lines)

`app.py` holds Flask routes, rate-limiting, caching and DB access; `estadisticas.py` holds all pure statistical calculations (4-digit frequencies, exact-probability recommendations, decenas, endings, 2/5-digit formats, monthly profiles, trends, gaps, comparador, simulador, and statistical backtest) with no Flask or SQLAlchemy dependencies (`app.py` re-exports them for compatibility):
- **`GET /api/sorteos`** — Paginated draw results with filters (category, search, date range)
- **`GET /api/stats`** — Comprehensive statistics: digit frequencies, hot/cold numbers, ML predictions, endings analysis (general, plus per category in `endings_by_category` with a walk-forward `backtest`), decena recommendations (with `backtest`; both backtests are `None` with fewer than 230 draws since 2000), trends. Expensive (~seconds), cached 5 minutes.
- **`GET /api/backtesting?last_n=500`** — ML vs Statistical accuracy comparison over historical draws
- **`GET /api/seguimiento`** — Frozen recommendations vs real results (see *Seguimiento* below); 500 with a generic message on error
- **`POST /api/actualizar`** — Syncs new draws, clears cache, retrains ML model. Requires header `X-Update-Token` = `ACTUALIZAR_TOKEN` (.env); 401 on mismatch, 503 if unset; 502 if the sync script fails, 500 on unexpected errors (details only in the server log, never in the response). Response includes `ml_retrained` and `seguimiento_registrado` (categories frozen right after the sync; skipped if the model is untrained). Frontend prompts for the token and keeps it in `sessionStorage`.

Key patterns:
- **Cache layer**: `_cache_get`/`_cache_set` with 5-minute TTL on `sorteos`, `stats`, `backtesting_{n}` keys
- **`_filter_recent()`**: Filters data from `RECO_DATE_FROM = "2000-01-01"` onwards for recommendations (not all 9000+ draws back to 1919)
- **`_json_safe()`**: Recursively converts numpy types for JSON serialization

### Seguimiento (seguimiento.py)

Spec: `02-DOCS/wiki/sdd/specs/seguimiento-recomendaciones.md`. Table `predicciones` (created on first use, `checkfirst`). On every `/api/stats` cache miss (`_calcular_stats`), after `POST /api/actualizar`, and after `python actualizar_db.py` inserts draws (unless `--sin-seguimiento`), `_registrar_seguro` freezes, per category with a draw in the last 365 days and **no pending record**, the top-5 numbers and 10 endings of `ml`, `estadistico` and `combinada` for that category's next draw (never raises; errors only logged). A record's target draw is the first of its category with `id > ultimo_id` and `fecha >= ultima_fecha`; if that draw has the same date as `ultima_fecha` the record already knew the result (the row came back with a new id) and is ignored: neither compared nor pending, nothing is deleted. `combinada` = rank-weighted merge with `peso_ml` proportional to each method's mean digits-in-position over the last 20 compared draws (50/50 below 10; 0 without ML). Numbers are compared with prizes of their own length (`seguimiento.cifras_categoria`: 4 digits; 5 for extraordinario, i.e. a category with no 4-digit prizes in its last 10 draws but 5-digit ones — its top-5 is **statistical only**, `estadisticas.recomendar_cinco_cifras`, no ML, `combinada` = `estadistico`; chance = 0.1 digits per position). No prize of that length → number metrics `None`, out of the scoreboard; a category with neither freezes endings only; endings use every format. A pending record frozen with numbers of the wrong length (old 4-digit ones for extraordinario) is replaced once by `registrar` (`_reemplazar_obsoleto`) and its stale numbers are not shown meanwhile. Unique index `(categoria, ultimo_id, metodo)`: a concurrent second registration is dropped. Pure functions + session-injected `registrar`/`resumen` → tests use in-memory SQLite (`tests/test_seguimiento*.py`); `app.SeguimientoSession` is the session factory to monkeypatch. Expect it to perform like chance — it is a scoreboard, not a way to win.

### ML Model (ml_model.py)

Ensemble of **4 HistGradientBoostingClassifier** models, one per digit position (0-3) of the 4-digit lottery number.

- **Features** (~200+): rolling digit frequencies (windows 10/25/50), gap analysis, lag features, temporal features, ending frequencies, category encoding
- **Training**: `predictor.train(sorteos)` — fits all 4 classifiers, saves to `models/predictor.joblib`
- **Prediction**: Averages probabilities over last 20 draws, applies temperature smoothing (1.5), then Monte Carlo samples 50K numbers. Confidence capped at 15%.
- **Backtesting**: `predictor.backtest(sorteos, last_n)` — batch `predict_proba` evaluation with per-position Top-1/Top-3 accuracy metrics
- Singleton instance `predictor` is loaded at import time from joblib cache
- A running server reloads it when another process (`actualizar_db.py`) saves a new one: `_cache_get` calls `predictor.reload_if_changed()` and clears the cache; `_save` writes aside and renames, and a file that fails to load leaves the model in memory

⚠️ First `/api/stats` call triggers ML training if model not cached (~50-100s). Subsequent calls use cached model (<1s).

### Database (base.py + loteria.py)

SQLAlchemy ORM on MariaDB. Single table `sorteos` with columns: `id`, `tipo` (category), `fecha` (date), `primero`/`segundo`/`tercero` (prize strings), `letras`, `serie`, `folio`.

The DB keeps prizes **as published by the source — do not pad them in the DB**. Formats vary: gordito since 1996 has 2-digit `segundo`/`tercero`; miercolito 1962–1966 has 2-digit prizes; extraordinario has 5-digit prizes; 57 gordito 1991–1995 and 2 extraordinario 1940 have empty `segundo`/`tercero`. `get_sorteos()` (via `_row_to_dict` → `loteria.premio_en_formato`) returns each prize padded to its **real format** (`"98"`, `"0074"`, `"05309"`; empty stays `""`), so `len(premio)` tells the format. The rule lives in `loteria.formato_premio`; short values outside the known 2-digit formats are 4-digit numbers that lost their zeros. Two draws can share fecha+categoría (1973-02-07 miercolito, 2002-12-29 dominical are both real per the API).

### Frontend (frontend/src + static/style.css + templates/index.html)

React 19 + TypeScript SPA built with Vite into `static/dist/app.js` (gitignored: run `npm --prefix frontend ci && npm --prefix frontend run build`; without it the page shows how to build it). `templates/index.html` only serves `<div id="root">`, the toast element and the build script; everything else is React (`frontend/src/main.tsx` → `shell/Armazon.tsx`). Spec: `02-DOCS/wiki/sdd/specs/frontend-react.md`.
- `store/reactStore.ts` — the `Store` (contract in `store/tipos.ts`): `sorteos`, `stats` (`null` until `/api/stats` arrives; a body without numeric `total_sorteos` never replaces it), `useML`, `prize`, `statsPrize`, `theme`, `activeTab`, `ready`, `errorSorteos`, `simulacion`. Two-phase load (draws, then stats with a 180 000 ms limit and 3 retries), one load at a time. Components read it with the hooks in `store/hooks.ts`.
- `shell/` — `Armazon` (layout), `Tabs` (16-tab vertical bar + side menu with focus/Escape/inert handling), `Cabecera`/`Marco` (skip link, theme button, header, footer), `Actualizar` (update button: token in `sessionStorage`, errors always the server's public text or a generic one), `Secciones` (one `<section>` per tab: title + `tabs/<Tab>.tsx`).
- `tabs/` — one component per section; `components/` — `Tablist`, `Chart` (Chart.js bundled, destroyed/recreated on theme change), `Balls`, `Barras`, etc.; `lib/` — pure helpers; `api/` — typed client (opaque error messages).
- Tests: `npm --prefix frontend test -- --run` (Vitest + Testing Library), `npm --prefix frontend run typecheck`.

**Mis Jugadas** (spec `02-DOCS/wiki/sdd/specs/mis-jugadas.md`): chances only, frontend only (`lib/jugadas.ts`, `tabs/Jugadas.tsx`), kept in `localStorage['lp_jugadas']` (money in cents). A chance costs B/.0.25 and pays 14 / 3 / 2 when the number matches the last 2 digits of the 1st/2nd/3rd prize of the draw on that date (confirmed by the owner; do not change from web sources).

**¿Gané?** (spec `02-DOCS/wiki/sdd/specs/gane.md`): `lib/gane.ts` + `tabs/Gane.tsx`, stores nothing. Billete payouts per fraction only for dominical/miercolito (confirmed by the owner); gordito/extraordinario billetes are not calculated, serie/folio/letras extras neither.

**Theming**: CSS variables with `[data-theme="light"]` overrides; the Store sets `data-theme` on `<html>` and persists it in localStorage. Charts take their colors from `lib/chartOptions.ts` (`chartOptions(tema)`), keyed by the theme.

**Accessibility**: ARIA roles on all interactive elements, keyboard navigation (Arrow keys, Home, End in every `Tablist`), skip-link, `focus-visible` styles, the rest of the page is `inert` while the side menu is open.

**Sections** are tab-navigated: Predicciones, Decenas, Terminaciones, Resultados, Estadísticas, Tendencias, Análisis, Comparador, Gaps, Simulador, Mis Números, Mis Jugadas, ¿Gané?, Mensual, Precisión, Seguimiento.

## Key Conventions

- **Categories**: `dominical`, `miercolito`, `gordito`, `extraordinario`. The API has used other spellings for the same draw — `extraordinaria` and `extraordonario` are `extraordinario`, `zodiaco` is `gordito` (Gordito del Zodíaco; the 2 Dec-2023 draws are stored as `zodiaco`). `loteria.categoria_canonica` folds them (lowercase, trimmed) when reading (`_row_to_dict`) and when storing/comparing in `actualizar_db.py`; never compare raw `tipo` values.
- **Date format**: ISO 8601 (`YYYY-MM-DD`) throughout
- **Prize numbers**: never `.zfill(4)` a prize from `get_sorteos()` — it is already in its real format. 4-digit stats (positions, hot/cold, recommendations, trends, gaps, ML training) use only `len == 4` prizes (`_es_4_cifras`); endings (`p[-2:]`) and decenas (`p[-2]`) use every format. Non-4-digit prizes get their own stats in `/api/stats` → `formatos` ("Premios de Otros Formatos" panel in Estadísticas). The frontend shows prizes as received (no `padStart`).
- Each draw produces up to 3 rows in ML training data (one per 4-digit prize)
- Per-category recommendations (statistical `by_category[cat].recommendations` and ML `cat_reco`) use the 1st, 2nd and 3rd 4-digit prizes (`_extract_numbers(..., prize=None)`, `predict_from_probs(..., prize=None)`), matching how Seguimiento scores them; general recommendations stay per prize. Exception: a 5-digit category (`seguimiento.categorias_de_cinco`, i.e. extraordinario) gets 5-digit statistical numbers in `by_category` and no ML. Other per-category stats (frequency, hot/cold) still use the 1st prize.
- Statistical recommendations (`number_recommendation`) rank all 10,000 numbers by the exact product of recency-weighted digit frequencies per position — deterministic, no sampling; ties by times already drawn. Number `confidence` (statistical and ML) = times more likely than chance (1.0 = chance, cap 15); the frontend shows it as "×N azar" (`fmtLift`).
- Endings `confidence` uses the same scale: share of the recency weight × 100 (statistical) or `prob × 100` (ML), cap 15. `/api/stats` → `endings_by_category[cat]` holds the per-category endings (the ones Seguimiento freezes) and `backtest` = `endings_backtest()` walk-forward over the last 200 draws (None with < 230); the Terminaciones tab shows them with a category selector.
- `decena_recommendation()` (draws since 2000): pattern = 1st-prize tens digit of the last 3 draws; followers = tens digits of the 3 prizes of the next draw (any format). Below 20 matching draws it drops to the last 2 draws, then to overall frequency (`method`: triple/pair/frecuencia; ties → smallest digit). `confidence` = lift vs chance (share ÷ 10 %, so at most ×10). `decena_backtest()` = 200-draw walk-forward check; hit = decena in any prize of the draw, chance = distinct decenas ÷ 10.


## Knowledge map

| Read first | Path |
| --- | --- |
| User profile | `02-DOCS/wiki/harness/user-profile.md` |
| Project constitution (SDD non-negotiables) | `02-DOCS/wiki/sdd/constitution.md` |

Full index → `02-DOCS/wiki/index.md`
