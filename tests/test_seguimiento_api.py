"""Seguimiento wired into the app: stats registration (fail-safe) and GET /api/seguimiento."""
import logging
import os
import sys

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import app as app_module
import seguimiento as sg
from seguimiento import Prediccion

SORTEOS = [
    {"id": "12", "fecha": "2026-10-30", "cat": "gordito", "primero": "5312", "segundo": "62", "tercero": "88"},
    {"id": "11", "fecha": "2026-10-28", "cat": "miercolito", "primero": "7533", "segundo": "2673", "tercero": "2458"},
]


@pytest.fixture
def fake_db(monkeypatch):
    engine = create_engine("sqlite://")
    Prediccion.__table__.create(engine)
    factory = sessionmaker(bind=engine)
    monkeypatch.setattr(app_module, "SeguimientoSession", factory)
    monkeypatch.setattr(app_module, "get_sorteos", lambda: SORTEOS)
    yield factory
    engine.dispose()


@pytest.fixture
def client():
    app_module.app.config["TESTING"] = True
    with app_module.app.test_client() as c:
        yield c


def test_recos_por_categoria_shape():
    stats_by_cat = {"gordito": {"recommendations": [{"number": f"{i}{i}{i}{i}"} for i in range(5)]}}
    ml_cat = {"gordito": [{"number": "9999"}] * 5}
    ml_end = {"gordito": [{"ending": f"{i:02d}"} for i in range(10)]}
    recos = app_module._recos_por_categoria(SORTEOS, stats_by_cat, ml_cat, ml_end)
    g = recos["gordito"]
    assert g["estadistico"]["numeros"] == ["0000", "1111", "2222", "3333", "4444"]
    assert set(g["estadistico"]["terminaciones"]) == {"12", "62", "88"}   # only endings seen in the data
    assert g["ml"]["numeros"] == ["9999"] * 5
    assert g["ml"]["terminaciones"][0] == "00"
    assert "miercolito" not in recos          # no statistical recommendations for it


def test_recos_without_ml():
    stats_by_cat = {"gordito": {"recommendations": [{"number": "1234"}]}}
    recos = app_module._recos_por_categoria(SORTEOS, stats_by_cat, {}, {})
    assert recos["gordito"]["ml"] is None


def test_registrar_seguro_records(fake_db):
    recos = {"gordito": {"ml": None, "estadistico": {"numeros": ["1234"] * 5, "terminaciones": ["12"] * 10}}}
    assert app_module._registrar_seguro(SORTEOS, recos) == ["gordito"]
    with fake_db() as s:
        assert s.query(Prediccion).count() == 2


def test_registrar_seguro_never_raises(fake_db, monkeypatch, caplog):
    def boom(*a, **k):
        raise RuntimeError("db exploded at C:\\secret")
    monkeypatch.setattr(sg, "registrar", boom)
    with caplog.at_level(logging.ERROR):
        assert app_module._registrar_seguro(SORTEOS, {}) == []
    assert "seguimiento" in caplog.text.lower()


def test_api_seguimiento(fake_db, client):
    s = fake_db()
    sg.registrar(s, SORTEOS, {"gordito": {"ml": None, "estadistico": {"numeros": ["5312"] * 5,
                                                                       "terminaciones": ["62"] * 10}}})
    s.close()
    r = client.get("/api/seguimiento")
    assert r.status_code == 200
    data = r.get_json()
    assert set(data) >= {"peso_ml", "pendientes", "comparados", "sin_registro", "marcador"}
    assert data["pendientes"][0]["categoria"] == "gordito"


def test_api_seguimiento_error_is_generic(fake_db, client, monkeypatch):
    monkeypatch.setattr(sg, "resumen", lambda *a: (_ for _ in ()).throw(RuntimeError("C:\\secret path")))
    r = client.get("/api/seguimiento")
    assert r.status_code == 500
    assert "secret" not in r.get_data(as_text=True)


def test_calcular_stats_registers_and_caches(fake_db, monkeypatch):
    monkeypatch.setattr(app_module, "_cache_set", lambda k, v: calls.append(k))
    calls = []
    monkeypatch.setattr(app_module.predictor, "trained", True)
    monkeypatch.setattr(app_module.predictor, "batch_predict", lambda *a, **k: {})
    monkeypatch.setattr(app_module.predictor, "get_info", lambda: {})
    monkeypatch.setattr(app_module, "get_last_update", lambda: "2026-10-30")
    monkeypatch.setattr(app_module, "construir_stats", lambda *a: {"by_category": {}})
    monkeypatch.setattr(app_module, "_recos_por_categoria", lambda *a: {"gordito": {
        "ml": None, "estadistico": {"numeros": ["1234"] * 5, "terminaciones": ["12"] * 10}}})
    result, hechos = app_module._calcular_stats()
    assert result == {"by_category": {}}
    assert hechos == ["gordito"]
    assert calls == ["stats"]


EXTRA = [
    {"id": "20", "fecha": "2026-04-19", "cat": "extraordinario", "primero": "75212", "segundo": "47253", "tercero": "85747"},
    {"id": "21", "fecha": "2026-08-16", "cat": "extraordinario", "primero": "03997", "segundo": "14353", "tercero": "87686"},
]


def test_recos_extraordinario_five_digit_numbers_without_ml():
    """Extraordinario has no 4-digit prizes: it gets 5-digit statistical numbers and no ML."""
    # Not in by_category (no 4-digit stats), or there with stale 4-digit numbers from old draws.
    for stats_by_cat in ({}, {"extraordinario": {"recommendations": [{"number": "2276"}]}}):
        recos = app_module._recos_por_categoria(SORTEOS + EXTRA, stats_by_cat, {}, {})
        e = recos["extraordinario"]
        assert len(e["estadistico"]["numeros"]) == 5
        assert all(len(n) == 5 and n.isdigit() for n in e["estadistico"]["numeros"])
        assert e["ml"] is None
        assert len(e["estadistico"]["terminaciones"]) > 0


def test_recos_extraordinario_uses_its_own_five_digit_prizes():
    recos = app_module._recos_por_categoria(SORTEOS + EXTRA, {}, {}, {})
    # first digit of the most likely number comes from the 6 five-digit prizes of the sample
    assert recos["extraordinario"]["estadistico"]["numeros"][0][0] in {"7", "4", "8", "0", "1"}


def test_recos_four_digit_categories_unchanged_by_extraordinario():
    stats_by_cat = {"gordito": {"recommendations": [{"number": "1234"}]}}
    solo = app_module._recos_por_categoria(SORTEOS, stats_by_cat, {}, {})
    con = app_module._recos_por_categoria(SORTEOS + EXTRA, stats_by_cat, {}, {})
    assert solo["gordito"] == con["gordito"]

def test_categorias_de_cinco_cifras():
    assert sg.categorias_de_cinco(SORTEOS + EXTRA) == {"extraordinario"}
    assert sg.categorias_de_cinco(SORTEOS) == set()
