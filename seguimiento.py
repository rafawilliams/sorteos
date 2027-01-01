"""
Seguimiento de recomendaciones (spec: 02-DOCS/wiki/sdd/specs/seguimiento-recomendaciones.md).

Before each draw of a category, the first computed recommendations (top-5 numbers and 10 endings
per method) are frozen in the `predicciones` table. When the draw arrives they are compared with
the real result. A "combinada" method mixes ML and statistical, weighted by their recent mean of
digits matched in position.

Draws are the dicts returned by app.get_sorteos(): {"id": "12", "fecha": "YYYY-MM-DD", "cat": ...,
"primero"/"segundo"/"tercero": prize in its real format}.
"""

import json
import logging
from collections import defaultdict
from datetime import date, datetime, timedelta
from math import comb

from sqlalchemy import Column, Date, DateTime, Float, Index, Integer, String, Text
from sqlalchemy.exc import DBAPIError, IntegrityError

from base import Base

log = logging.getLogger("sorteos")

PREMIOS = ("primero", "segundo", "tercero")
METODOS = ("ml", "estadistico", "combinada")
N_NUMEROS = 5
N_TERMINACIONES = 10
VENTANA_PESO = 20          # recent compared draws used for the weight
MINIMO_PESO = 10           # below this, 50/50
DIAS_CATEGORIA_ACTIVA = 365
SORTEOS_FORMATO = 10       # recent draws of a category that decide the digits of its numbers (4 or 5)


class Prediccion(Base):
    __tablename__ = "predicciones"
    id = Column(Integer, primary_key=True)
    categoria = Column(String(100), nullable=False, index=True)
    ultima_fecha = Column(Date, nullable=False)      # last draw of the category when recorded
    ultimo_id = Column(Integer, nullable=False)      # max sorteos.id when recorded
    metodo = Column(String(20), nullable=False)
    numeros = Column(Text, nullable=False)           # JSON list (top-5)
    terminaciones = Column(Text, nullable=False)     # JSON list (10)
    peso_ml = Column(Float)                          # weight used for "combinada"
    creado_en = Column(DateTime, nullable=False)

    def lista_numeros(self):
        return json.loads(self.numeros)

    def lista_terminaciones(self):
        return json.loads(self.terminaciones)


# One frozen record per (category, draw, method): a concurrent second registration is rejected.
INDICE_UNICO = Index("uq_predicciones_registro", Prediccion.categoria, Prediccion.ultimo_id,
                     Prediccion.metodo, unique=True)


# ---------------------------------------------------------------------------
# Pure functions
# ---------------------------------------------------------------------------

def _premios_de(sorteo, cifras):
    """Prizes of the draw with exactly `cifras` digits (4 for the usual draws, 5 for extraordinario)."""
    return [sorteo[p] for p in PREMIOS if len(sorteo.get(p) or "") == cifras]


def _premios_4(sorteo):
    return _premios_de(sorteo, 4)


def _terminaciones_premios(sorteo):
    return {sorteo[p][-2:] for p in PREMIOS if len(sorteo.get(p) or "") >= 2}


def digitos_en_posicion(numero, premio):
    """Digits of `numero` equal to `premio` in the same position (same length only, else 0)."""
    if len(numero) != len(premio):
        return 0
    return sum(a == b for a, b in zip(numero, premio))


def comparar(numeros, terminaciones, sorteo):
    """Metrics of one method's frozen recommendation against a real draw.

    The numbers are compared with the prizes of their own length (4 digits; 5 for extraordinario). With
    no prize of that length (e.g. old 4-digit numbers against an extraordinario draw) the number
    metrics do not apply: None."""
    cifras = len(numeros[0]) if numeros else 4
    pn = _premios_de(sorteo, cifras)
    ends = _terminaciones_premios(sorteo)
    digitos = [digitos_en_posicion(n, p) for n in numeros for p in pn]
    acertadas = [t for t in terminaciones if t in ends]
    return {
        "exactos": sum(n in pn for n in numeros) if pn else None,
        "numeros_acertados": [n for n in numeros if n in pn],
        "terminacion_numeros": sum(n[-2:] in ends for n in numeros) if pn else None,
        "digitos_media": sum(digitos) / len(digitos) if digitos else None,
        "terminaciones_aciertos": len(acertadas),
        "terminaciones_acertadas": acertadas,
        "alguna_terminacion": bool(acertadas),
    }


def azar(sorteo, n_numeros=N_NUMEROS, n_terminaciones=N_TERMINACIONES, cifras=4):
    """Expected value of each metric for uniformly random picks of `cifras` digits against this draw."""
    k = len(_premios_de(sorteo, cifras))
    d = len(_terminaciones_premios(sorteo))
    return {
        "exactos": n_numeros * k / 10 ** cifras,
        "terminacion_numeros": n_numeros * d / 100,
        "digitos_media": cifras / 10 if k else None,
        "terminaciones_aciertos": n_terminaciones * d / 100,
        "alguna_terminacion": 1 - comb(100 - d, n_terminaciones) / comb(100, n_terminaciones),
    }


def peso_ml(historial):
    """ML weight for "combinada": proportional to the mean digits-in-position of each method over the
    last VENTANA_PESO compared draws (`historial` most recent first). 0.5 with fewer than MINIMO_PESO."""
    validos = [h for h in historial if h.get("ml") is not None and h.get("estadistico") is not None]
    validos = validos[:VENTANA_PESO]
    if len(validos) < MINIMO_PESO:
        return 0.5
    m_ml = sum(h["ml"] for h in validos) / len(validos)
    m_est = sum(h["estadistico"] for h in validos) / len(validos)
    return m_ml / (m_ml + m_est) if (m_ml + m_est) > 0 else 0.5


def combinar(lista_ml, lista_est, peso, n):
    """Merge two ranked lists: score = peso·rank_ml + (1−peso)·rank_est, rank = (len−i)/len."""
    puntos = defaultdict(float)
    orden = []
    for lista, w in ((lista_ml, peso), (lista_est, 1 - peso)):
        for i, x in enumerate(lista):
            puntos[x] += w * (len(lista) - i) / len(lista)
            if x not in orden:
                orden.append(x)
    return sorted(orden, key=lambda x: (-puntos[x], orden.index(x)))[:n]


# ---------------------------------------------------------------------------
# Persistence
# ---------------------------------------------------------------------------

def _ensure_table(session):
    bind = session.get_bind()
    Prediccion.__table__.create(bind, checkfirst=True)
    try:
        INDICE_UNICO.create(bind, checkfirst=True)  # tables created before the index existed
    except DBAPIError:
        # Duplicate rows left by the old registration race (or a concurrent creation): the tab
        # must keep working; the index is retried on the next call.
        log.warning("Seguimiento: no se pudo crear el índice único de predicciones "
                    "(¿filas duplicadas?)", exc_info=True)


def cifras_categoria(cat_sorteos):
    """Digits of the numbers worth recommending for a category: 4 if its recent draws have any 4-digit
    prize, else 5 if they have 5-digit prizes (extraordinario), else None (nothing to recommend)."""
    recientes = sorted(cat_sorteos, key=lambda s: (s["fecha"], int(s["id"])))[-SORTEOS_FORMATO:]
    for cifras in (4, 5):
        if any(_premios_de(s, cifras) for s in recientes):
            return cifras
    return None


def categorias_de_cinco(sorteos):
    """Categories whose numbers have 5 digits (see `cifras_categoria`)."""
    return {c for c in {s.get("cat") for s in sorteos}
            if cifras_categoria([s for s in sorteos if s.get("cat") == c]) == 5}


def _cifras_registro(metodos):
    """Digits of the numbers a record froze (4 if it froze none: the old default)."""
    return next((len(n) for r in metodos.values() for n in r.lista_numeros()), 4)


def objetivo(registro, sorteos_cat):
    """The draw a record was made for: first draw of its category (by fecha, id) added after it."""
    limite = registro.ultima_fecha.isoformat()
    candidatos = [s for s in sorteos_cat
                  if int(s["id"]) > registro.ultimo_id and s.get("fecha", "") >= limite]
    return min(candidatos, key=lambda s: (s["fecha"], int(s["id"]))) if candidatos else None


def _grupos(session):
    """Records grouped per (categoria, ultima_fecha, ultimo_id) → {metodo: Prediccion}."""
    grupos = defaultdict(dict)
    for r in session.query(Prediccion).order_by(Prediccion.id).all():
        grupos[(r.categoria, r.ultima_fecha, r.ultimo_id)][r.metodo] = r
    return grupos


def _por_categoria(sorteos):
    cats = defaultdict(list)
    for s in sorteos:
        cats[s.get("cat", "")].append(s)
    return cats


def _evaluar(grupos, sorteos):
    """Split record groups into compared (with metrics) and pending; most recent compared first."""
    cats = _por_categoria(sorteos)
    comparados, pendientes = [], []
    for (cat, ultima_fecha, _), metodos in grupos.items():
        uno = next(iter(metodos.values()))
        obj = objetivo(uno, cats.get(cat, []))
        if obj is not None and obj["fecha"] == ultima_fecha.isoformat():
            continue    # frozen with that day's draw already stored (it came back with a new id)
        base = {
            "categoria": cat,
            "registrado_en": uno.creado_en.isoformat(timespec="minutes"),
            "peso_ml": metodos["combinada"].peso_ml if "combinada" in metodos else None,
        }
        if obj is None:
            base["metodos"] = {m: {"numeros": r.lista_numeros(), "terminaciones": r.lista_terminaciones()}
                               for m, r in metodos.items()}
            # Which draw it waits for (the first after this one) and whether its numbers can ever
            # hit (decided by the category). Numbers of another length than the category's prizes
            # (old 4-digit ones frozen for extraordinario) can't hit: they are not shown.
            cifras = cifras_categoria(cats.get(cat, []))
            base["ultima_fecha"] = ultima_fecha.isoformat()
            base["numeros_aplican"] = cifras is not None
            if cifras is not None:
                for datos in base["metodos"].values():
                    datos["numeros"] = [n for n in datos["numeros"] if len(n) == cifras]
            pendientes.append(base)
            continue
        base["sorteo"] = obj
        base["azar"] = azar(obj, cifras=_cifras_registro(metodos))
        base["metodos"] = {}
        for m, r in metodos.items():
            nums, ends = r.lista_numeros(), r.lista_terminaciones()
            base["metodos"][m] = {"numeros": nums, "terminaciones": ends, **comparar(nums, ends, obj)}
        comparados.append(base)
    comparados.sort(key=lambda c: (c["sorteo"]["fecha"], int(c["sorteo"]["id"])), reverse=True)
    return comparados, pendientes


def _historial(comparados):
    return [{m: c["metodos"].get(m, {}).get("digitos_media") for m in ("ml", "estadistico")}
            for c in comparados]


def _reemplazar_obsoleto(session, grupos, cats, cat, cifras, numeros_nuevos):
    """Delete the pending record(s) of `cat` frozen with numbers of the wrong length.

    Only for 5-digit categories, only when `numeros_nuevos` has numbers that can hit, and only
    when the pending record has none of the right length: so it happens once and never churns.
    Returns True if something was deleted (the caller then freezes the new record)."""
    if cifras != 5 or not numeros_nuevos:
        return False
    borrado = False
    for (c, _, _), metodos in grupos.items():
        if c != cat or objetivo(next(iter(metodos.values())), cats.get(cat, [])) is not None:
            continue                                          # another category, or already compared
        if any(len(n) == cifras for r in metodos.values() for n in r.lista_numeros()):
            continue
        for r in metodos.values():
            session.delete(r)
        borrado = True
    if borrado:
        session.flush()        # the deletes must reach the DB before the inserts: unique index
    return borrado


def registrar(session, sorteos, recos, hoy=None, ahora=None):
    """Freeze recommendations for the next draw of each category that has none pending.

    recos: {cat: {"ml": {"numeros": [...], "terminaciones": [...]} | None, "estadistico": {...}}}.
    Returns the categories recorded now.
    """
    hoy = hoy or date.today()
    ahora = ahora or datetime.now()
    _ensure_table(session)
    if not sorteos:
        return []
    max_id = max(int(s["id"]) for s in sorteos)
    cats = _por_categoria(sorteos)
    grupos = _grupos(session)
    comparados, pendientes = _evaluar(grupos, sorteos)
    pendientes_cat = {p["categoria"] for p in pendientes}
    peso = peso_ml(_historial(comparados))

    hechos = []
    for cat, r in recos.items():
        cat_sorteos = cats.get(cat, [])
        if not cat_sorteos or not r or not r.get("estadistico"):
            continue
        ultima = max(s["fecha"] for s in cat_sorteos)
        if date.fromisoformat(ultima) < hoy - timedelta(days=DIAS_CATEGORIA_ACTIVA):
            continue
        cifras = cifras_categoria(cat_sorteos)
        est, ml = r["estadistico"], r.get("ml")
        if cifras is None:                            # nothing to hit: only endings are frozen
            est = {**est, "numeros": []}
            ml = {**ml, "numeros": []} if ml else None
        else:
            # Only numbers as long as the category's prizes can hit. There is no ML for 5 digits.
            est = {**est, "numeros": [n for n in est["numeros"] if len(n) == cifras]}
            ml = {**ml, "numeros": [n for n in ml["numeros"] if len(n) == cifras]} if ml and cifras == 4 else None
        if cat in pendientes_cat:
            # A pending record frozen with numbers that can't hit (4 digits for extraordinario) is
            # replaced once, as soon as there are numbers that can. Never touches 4-digit records.
            if not _reemplazar_obsoleto(session, grupos, cats, cat, cifras, est["numeros"]):
                continue
        p = peso if ml else 0.0
        filas = {"estadistico": est}
        if ml:
            filas["ml"] = ml
        filas["combinada"] = {
            "numeros": combinar(ml["numeros"] if ml else [], est["numeros"], p, N_NUMEROS),
            "terminaciones": combinar(ml["terminaciones"] if ml else [], est["terminaciones"], p,
                                      N_TERMINACIONES),
        }
        for metodo, datos in filas.items():
            session.add(Prediccion(
                categoria=cat, ultima_fecha=date.fromisoformat(ultima), ultimo_id=max_id,
                metodo=metodo,
                numeros=json.dumps(list(datos["numeros"])[:N_NUMEROS]),
                terminaciones=json.dumps(list(datos["terminaciones"])[:N_TERMINACIONES]),
                peso_ml=p if metodo == "combinada" else None,
                creado_en=ahora,
            ))
        hechos.append(cat)
    try:
        session.commit()
    except IntegrityError:
        # Another request froze these draws first; theirs stays, this one is dropped.
        session.rollback()
        return []
    return hechos


def resumen(session, sorteos):
    """Everything the "Seguimiento" tab shows."""
    _ensure_table(session)
    grupos = _grupos(session)
    comparados, pendientes = _evaluar(grupos, sorteos)

    # Draws inside the tracking period of a category that no record targeted.
    objetivos = {c["sorteo"]["id"] for c in comparados}
    inicio = {}
    for (cat, ultima_fecha, ultimo_id) in grupos:
        if cat not in inicio or ultimo_id < inicio[cat][1]:
            inicio[cat] = (ultima_fecha.isoformat(), ultimo_id)
    sin_registro = sorted(
        (s for s in sorteos
         if s.get("cat") in inicio and s["id"] not in objetivos
         and int(s["id"]) > inicio[s["cat"]][1] and s.get("fecha", "") >= inicio[s["cat"]][0]),
        key=lambda s: (s["fecha"], int(s["id"])), reverse=True)

    marcador = {}
    for m in METODOS:
        filas = [(c["metodos"][m], c["azar"]) for c in comparados if m in c["metodos"]]
        dig = [(f["digitos_media"], a["digitos_media"]) for f, a in filas if f["digitos_media"] is not None]
        # Number metrics only where they apply: frozen numbers and a 4-digit prize to compare with.
        con_numeros = [(f, a) for f, a in filas if f["exactos"] is not None and f["numeros"]]
        n = len(filas)
        marcador[m] = {
            "sorteos": n,
            "sorteos_numeros": len(con_numeros),
            "exactos": sum(f["exactos"] for f, _ in con_numeros),
            "exactos_azar": sum(a["exactos"] for _, a in con_numeros),
            "terminacion_numeros": sum(f["terminacion_numeros"] for f, _ in con_numeros),
            "terminacion_numeros_azar": sum(a["terminacion_numeros"] for _, a in con_numeros),
            "digitos_media": sum(d for d, _ in dig) / len(dig) if dig else None,
            # chance level: 0.1 per digit, so 0.4 for 4-digit numbers and 0.5 for 5-digit ones
            "digitos_media_azar": round(sum(a for _, a in dig) / len(dig), 10) if dig else 0.4,
            "terminaciones_media": sum(f["terminaciones_aciertos"] for f, _ in filas) / n if n else None,
            "terminaciones_media_azar": sum(a["terminaciones_aciertos"] for _, a in filas) / n if n else None,
            "alguna_terminacion_pct": 100 * sum(f["alguna_terminacion"] for f, _ in filas) / n if n else None,
            "alguna_terminacion_pct_azar": 100 * sum(a["alguna_terminacion"] for _, a in filas) / n if n else None,
        }

    historial = _historial(comparados)
    return {
        "peso_ml": peso_ml(historial),
        "comparados_para_peso": min(len([h for h in historial if None not in h.values()]), VENTANA_PESO),
        "minimo_peso": MINIMO_PESO,
        "ventana_peso": VENTANA_PESO,
        "pendientes": sorted(pendientes, key=lambda p: p["categoria"]),
        "comparados": comparados,
        "sin_registro": sin_registro,
        "marcador": marcador,
    }
