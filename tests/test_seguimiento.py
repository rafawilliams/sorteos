"""Seguimiento: frozen recommendations compared with real draws (spec seguimiento-recomendaciones)."""
import os
import sys
from datetime import date, datetime

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import seguimiento as sg
from seguimiento import Prediccion


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

def S(id_, fecha, cat, p1, p2="", p3=""):
    return {"id": str(id_), "fecha": fecha, "cat": cat, "primero": p1, "segundo": p2, "tercero": p3}


def reco(ml_nums=None, est_nums=None, ml_ends=None, est_ends=None):
    est = {"numeros": est_nums or ["1111", "2222", "3333", "4444", "5555"],
           "terminaciones": est_ends or [f"{i:02d}" for i in range(10)]}
    ml = None if ml_nums is False else {
        "numeros": ml_nums or ["6666", "7777", "8888", "9999", "0000"],
        "terminaciones": ml_ends or [f"{i:02d}" for i in range(10, 20)]}
    return {"ml": ml, "estadistico": est}


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    Prediccion.__table__.create(engine)
    s = sessionmaker(bind=engine)()
    yield s
    s.close()
    engine.dispose()


HOY = date(2026, 10, 31)
AHORA = datetime(2026, 10, 31, 12, 0)
BASE = [S(10, "2026-10-25", "dominical", "4491", "3810", "6580"),
        S(11, "2026-10-28", "miercolito", "7533", "2673", "2458"),
        S(12, "2026-10-30", "gordito", "5312", "62", "88")]


# ---------------------------------------------------------------------------
# T1 — pure functions
# ---------------------------------------------------------------------------

class TestMetricas:
    def test_digitos_en_posicion(self):
        assert sg.digitos_en_posicion("1234", "1294") == 3
        assert sg.digitos_en_posicion("1234", "62") == 0

    def test_comparar_third_prize_is_exact_hit(self):
        c = sg.comparar(["1111", "2458", "3333", "4444", "5555"], ["58", "99"],
                        S(1, "2026-10-28", "miercolito", "7533", "2673", "2458"))
        assert c["exactos"] == 1 and c["numeros_acertados"] == ["2458"]
        assert c["terminaciones_aciertos"] == 1 and c["alguna_terminacion"] is True

    def test_gordito_two_digit_prizes_only_count_for_endings(self):
        g = S(1, "2026-10-30", "gordito", "5312", "62", "88")
        c = sg.comparar(["0062", "5312", "1188", "4444", "5555"], ["62", "88", "12", "00"], g)
        assert c["exactos"] == 1                      # only 5312 (1st prize); 0062 ≠ "62"
        assert c["terminacion_numeros"] == 3          # 0062, 5312, 1188
        assert c["terminaciones_aciertos"] == 3       # 62, 88, 12
        # digits only against the 4-digit 1st prize: 5 numbers × 1 prize
        assert c["digitos_media"] == pytest.approx((1 + 4 + 0 + 0 + 1) / 5)

    def test_azar(self):
        a = sg.azar(S(1, "x", "miercolito", "7533", "2673", "2458"))
        assert a["exactos"] == pytest.approx(5 * 3 / 10000)
        assert a["digitos_media"] == 0.4
        assert a["terminaciones_aciertos"] == pytest.approx(10 * 3 / 100)
        assert a["alguna_terminacion"] == pytest.approx(1 - 0.9 ** 3, abs=0.01)

    def test_azar_without_four_digit_prizes(self):
        a = sg.azar(S(1, "x", "extraordinario", "05309", "98327", "61748"))
        assert a["exactos"] == 0 and a["digitos_media"] is None


class TestPesoMl:
    def test_fewer_than_10_is_half(self):
        assert sg.peso_ml([{"ml": 0.9, "estadistico": 0.1}] * 9) == 0.5

    def test_proportional(self):
        assert sg.peso_ml([{"ml": 0.45, "estadistico": 0.40}] * 20) == pytest.approx(0.45 / 0.85)

    def test_only_last_20_count(self):
        hist = [{"ml": 0.45, "estadistico": 0.40}] * 20 + [{"ml": 0.0, "estadistico": 1.0}] * 30
        assert sg.peso_ml(hist) == pytest.approx(0.45 / 0.85)

    def test_rows_without_digits_are_skipped(self):
        hist = [{"ml": None, "estadistico": None}] * 5 + [{"ml": 0.5, "estadistico": 0.5}] * 10
        assert sg.peso_ml(hist) == 0.5


class TestCombinar:
    def test_weight_zero_is_statistical(self):
        assert sg.combinar(["a", "b"], ["c", "d"], 0.0, 2) == ["c", "d"]

    def test_weighted_rank_merge(self):
        # ml 0.7: a=0.7*1, c=0.3*1, b=0.7*0.5, d=0.3*0.5
        assert sg.combinar(["a", "b"], ["c", "d"], 0.7, 4) == ["a", "b", "c", "d"]

    def test_shared_candidate_rises(self):
        assert sg.combinar(["a", "x"], ["x", "b"], 0.5, 1) == ["x"]


# ---------------------------------------------------------------------------
# T2 — register / freeze
# ---------------------------------------------------------------------------

class TestRegistrar:
    def test_registers_three_methods_per_category(self, session):
        hechos = sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        assert hechos == ["dominical"]
        rows = session.query(Prediccion).all()
        assert sorted(r.metodo for r in rows) == ["combinada", "estadistico", "ml"]
        r = rows[0]
        assert r.ultima_fecha == date(2026, 10, 25) and r.ultimo_id == 12
        assert len(r.lista_numeros()) == 5 and len(r.lista_terminaciones()) == 10

    def test_frozen_until_target_draw_arrives(self, session):
        sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        again = sg.registrar(session, BASE, {"dominical": reco(est_nums=["9" * 4] * 5)}, hoy=HOY, ahora=AHORA)
        assert again == []
        est = session.query(Prediccion).filter_by(metodo="estadistico").one()
        assert est.lista_numeros()[0] == "1111"

    def test_new_record_after_target_arrives(self, session):
        sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        nuevos = BASE + [S(13, "2026-11-01", "dominical", "1111", "2222", "3333")]
        assert sg.registrar(session, nuevos, {"dominical": reco()}, hoy=date(2026, 11, 2), ahora=AHORA) == ["dominical"]
        assert session.query(Prediccion).filter_by(metodo="ml").count() == 2

    def test_without_ml_combined_equals_statistical(self, session):
        sg.registrar(session, BASE, {"dominical": reco(ml_nums=False)}, hoy=HOY, ahora=AHORA)
        rows = {r.metodo: r for r in session.query(Prediccion).all()}
        assert set(rows) == {"estadistico", "combinada"}
        assert rows["combinada"].lista_numeros() == rows["estadistico"].lista_numeros()
        assert rows["combinada"].peso_ml == 0.0

    def test_skips_categories_without_recent_draws(self, session):
        old = BASE + [S(5, "2020-01-01", "extraordinaria", "1234")]
        assert sg.registrar(session, old, {"extraordinaria": reco()}, hoy=HOY, ahora=AHORA) == []


class TestObjetivo:
    def test_objetivo_takes_a_same_day_draw_with_a_newer_id(self, session):
        sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        r = session.query(Prediccion).filter_by(metodo="ml").one()
        cat = [s for s in BASE if s["cat"] == "dominical"] + [S(14, "2026-10-25", "dominical", "9999")]
        assert sg.objetivo(r, cat)["id"] == "14"

    def test_old_ids_are_never_targets(self, session):
        sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        r = session.query(Prediccion).filter_by(metodo="ml").one()
        assert sg.objetivo(r, [s for s in BASE if s["cat"] == "dominical"]) is None


# ---------------------------------------------------------------------------
# T3 — summary
# ---------------------------------------------------------------------------

class TestResumen:
    def test_pending_then_compared(self, session):
        sg.registrar(session, BASE, {"dominical": reco(), "gordito": reco()}, hoy=HOY, ahora=AHORA)
        r = sg.resumen(session, BASE)
        assert {p["categoria"] for p in r["pendientes"]} == {"dominical", "gordito"}
        assert r["comparados"] == [] and r["peso_ml"] == 0.5

        nuevos = BASE + [S(13, "2026-11-01", "dominical", "1111", "8888", "4502")]
        r = sg.resumen(session, nuevos)
        assert [p["categoria"] for p in r["pendientes"]] == ["gordito"]
        c = r["comparados"][0]
        assert c["sorteo"]["fecha"] == "2026-11-01"
        assert c["metodos"]["estadistico"]["exactos"] == 1      # 1111
        assert c["metodos"]["ml"]["exactos"] == 1               # 8888
        assert c["azar"]["exactos"] == pytest.approx(15 / 10000)
        m = r["marcador"]["estadistico"]
        assert m["sorteos"] == 1 and m["exactos"] == 1
        assert m["exactos_azar"] == pytest.approx(15 / 10000)
        assert m["digitos_media_azar"] == 0.4

    def test_pending_says_which_draw_and_if_numbers_apply(self, session):
        sg.registrar(session, BASE + EXTRA, {"gordito": reco(), "extraordinario": reco(ml_nums=False)},
                     hoy=HOY, ahora=AHORA)
        # An old extraordinario record with 4-digit numbers (frozen before fix/seguimiento-registro).
        viejo = session.query(Prediccion).filter_by(categoria="extraordinario", metodo="estadistico").one()
        viejo.numeros = '["2276", "2256"]'
        session.commit()
        p = {x["categoria"]: x for x in sg.resumen(session, BASE + EXTRA)["pendientes"]}
        assert p["gordito"]["ultima_fecha"] == "2026-10-30" and p["gordito"]["numeros_aplican"] is True
        assert p["extraordinario"]["ultima_fecha"] == "2026-08-16"
        assert p["extraordinario"]["numeros_aplican"] is True      # 5-digit numbers can hit
        assert p["extraordinario"]["metodos"]["estadistico"]["numeros"] == []   # the old 4-digit ones can't

    def test_draw_without_record(self, session):
        sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        nuevos = BASE + [S(13, "2026-11-01", "dominical", "1111"), S(14, "2026-11-08", "dominical", "2222")]
        r = sg.resumen(session, nuevos)
        assert [c["sorteo"]["id"] for c in r["comparados"]] == ["13"]
        assert [s["id"] for s in r["sin_registro"]] == ["14"]
        assert r["marcador"]["ml"]["sorteos"] == 1

    def test_record_that_already_knew_its_draw_is_not_compared(self, session):
        # The 11-01 draw was stored (id 13) when the record was frozen; it later came back with a
        # new id, which made it look like the record's "next" draw.
        conocido = BASE + [S(13, "2026-11-01", "dominical", "1111")]
        sg.registrar(session, conocido, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        renumerado = BASE + [S(14, "2026-11-01", "dominical", "1111")]
        r = sg.resumen(session, renumerado)
        assert r["comparados"] == [] and r["pendientes"] == []
        assert r["marcador"]["estadistico"]["sorteos"] == 0 and r["marcador"]["estadistico"]["exactos"] == 0

    def test_draw_counted_once_when_a_late_record_also_points_at_it(self, session):
        sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        conocido = BASE + [S(13, "2026-11-01", "dominical", "1111")]
        sg.registrar(session, conocido, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        r = sg.resumen(session, BASE + [S(14, "2026-11-01", "dominical", "1111")])
        assert [c["sorteo"]["id"] for c in r["comparados"]] == ["14"]
        assert r["marcador"]["estadistico"]["sorteos"] == 1

    def test_a_discarded_record_does_not_block_the_next_one(self, session):
        conocido = BASE + [S(13, "2026-11-01", "dominical", "1111")]
        sg.registrar(session, conocido, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        renumerado = BASE + [S(14, "2026-11-01", "dominical", "1111")]
        assert sg.registrar(session, renumerado, {"dominical": reco()}, hoy=HOY, ahora=AHORA) == ["dominical"]
        assert [p["categoria"] for p in sg.resumen(session, renumerado)["pendientes"]] == ["dominical"]

    def test_empty(self, session):
        r = sg.resumen(session, BASE)
        assert r["comparados"] == [] and r["pendientes"] == [] and r["sin_registro"] == []
        assert r["peso_ml"] == 0.5


# ---------------------------------------------------------------------------
# fix/seguimiento-registro
# ---------------------------------------------------------------------------

EXTRA = [S(7, "2026-04-19", "extraordinario", "75212", "47253", "85747"),
         S(8, "2026-08-16", "extraordinario", "03997", "14353", "87686")]


class TestSinCuatroCifras:
    """Extraordinario has no 4-digit prizes: 4-digit numbers are dropped, only endings are frozen from them."""

    def test_registrar_freezes_endings_only(self, session):
        hechos = sg.registrar(session, BASE + EXTRA, {"extraordinario": reco(ml_nums=False)},
                              hoy=HOY, ahora=AHORA)
        assert hechos == ["extraordinario"]
        rows = session.query(Prediccion).filter_by(categoria="extraordinario").all()
        assert {r.metodo for r in rows} == {"estadistico", "combinada"}
        for r in rows:
            assert r.lista_numeros() == []
            assert len(r.lista_terminaciones()) == 10

    def test_four_digit_categories_keep_numbers(self, session):
        sg.registrar(session, BASE + EXTRA, {"gordito": reco()}, hoy=HOY, ahora=AHORA)
        est = session.query(Prediccion).filter_by(categoria="gordito", metodo="estadistico").one()
        assert len(est.lista_numeros()) == 5

    def test_comparar_numbers_not_applicable(self):
        c = sg.comparar(["7686", "1111"], ["86", "53", "00"], EXTRA[1])
        assert c["exactos"] is None and c["terminacion_numeros"] is None
        assert c["digitos_media"] is None and c["numeros_acertados"] == []
        assert c["terminaciones_aciertos"] == 2          # 86, 53

    def test_old_record_with_numbers_does_not_count_in_scoreboard(self, session):
        # Record frozen before the fix: 4-digit numbers for extraordinario.
        sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        for r in session.query(Prediccion).all():
            r.categoria = "extraordinario"
        session.commit()
        llegados = BASE + [S(13, "2026-11-01", "dominical", "1111", "2222", "3333"),
                           S(14, "2026-12-13", "extraordinario", "11111", "22219", "33300")]
        r = sg.resumen(session, llegados)
        m = r["marcador"]["estadistico"]
        assert m["sorteos"] == 1 and m["sorteos_numeros"] == 0
        assert m["exactos"] == 0 and m["exactos_azar"] == 0
        assert m["terminacion_numeros"] == 0 and m["terminacion_numeros_azar"] == 0
        assert m["terminaciones_media"] == 1              # endings 00..09 vs 11, 19, 00 → only 00


class TestRegistroDuplicado:
    """Two concurrent registrations for the same draw: the first stays frozen, the second is dropped."""

    def test_second_concurrent_insert_is_rejected_quietly(self, session, monkeypatch):
        assert sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA) == ["dominical"]
        # The second caller read the table before the first one committed: it sees no pending record.
        monkeypatch.setattr(sg, "_grupos", lambda s: {})
        otra = reco(est_nums=["9999"] * 5)
        assert sg.registrar(session, BASE, {"dominical": otra}, hoy=HOY, ahora=AHORA) == []
        est = session.query(Prediccion).filter_by(metodo="estadistico").all()
        assert len(est) == 1 and est[0].lista_numeros()[0] == "1111"

    def test_unique_index_is_added_to_an_existing_table(self):
        from sqlalchemy import create_engine, inspect
        engine = create_engine("sqlite://")
        # Table as created before the fix: same columns, no unique index.
        from sqlalchemy import Column, MetaData, Table
        viejo = Table("predicciones", MetaData(), *(Column(c.name, c.type, primary_key=c.primary_key)
                                                    for c in Prediccion.__table__.columns))
        viejo.create(engine)
        from sqlalchemy.orm import sessionmaker
        s = sessionmaker(bind=engine)()
        sg.resumen(s, BASE)
        nombres = {i["name"] for i in inspect(engine).get_indexes("predicciones") if i["unique"]}
        assert sg.INDICE_UNICO.name in nombres
        s.close()
        engine.dispose()

    def test_existing_duplicates_do_not_break_the_tab(self, caplog):
        from sqlalchemy import Column, MetaData, Table, create_engine
        from sqlalchemy.orm import sessionmaker
        engine = create_engine("sqlite://")
        viejo = Table("predicciones", MetaData(), *(Column(c.name, c.type, primary_key=c.primary_key)
                                                    for c in Prediccion.__table__.columns))
        viejo.create(engine)
        fila = dict(categoria="dominical", ultima_fecha=date(2026, 10, 25), ultimo_id=12, metodo="ml",
                    numeros="[]", terminaciones="[]", creado_en=AHORA)
        with engine.begin() as con:
            con.execute(viejo.insert(), [fila, fila])          # left by the old race
        s = sessionmaker(bind=engine)()
        with caplog.at_level("WARNING"):
            r = sg.resumen(s, BASE)                            # no exception
        assert [p["categoria"] for p in r["pendientes"]] == ["dominical"]
        assert "duplicad" in caplog.text.lower() or "índice" in caplog.text.lower()
        s.close()
        engine.dispose()


# ---------------------------------------------------------------------------
# feat/seguimiento-extraordinario-numeros: 5-digit numbers for extraordinario
# ---------------------------------------------------------------------------

NUMS5 = ["12345", "12399", "98765", "12340", "55555"]


def reco5(**kw):
    r = reco(ml_nums=False, est_nums=NUMS5, **kw)
    return r


class TestCincoCifras:
    def test_cifras_categoria(self):
        assert sg.cifras_categoria(EXTRA) == 5
        assert sg.cifras_categoria(BASE) == 4
        assert sg.cifras_categoria([S(1, "2026-01-01", "x", "12", "34", "")]) is None
        assert sg.cifras_categoria([]) is None

    def test_comparar_five_digit_numbers_against_five_digit_prizes(self):
        c = sg.comparar(["03997", "14350", "11111", "87686", "55555"], ["86", "53", "00"], EXTRA[1])
        assert c["exactos"] == 2 and c["numeros_acertados"] == ["03997", "87686"]
        assert c["terminacion_numeros"] == 2                   # 03997 (97) and 87686 (86) end like a prize
        # digits in position, 5 numbers × 3 prizes
        assert c["digitos_media"] is not None and 0 < c["digitos_media"] < 5
        assert c["terminaciones_aciertos"] == 2

    def test_comparar_five_digit_numbers_without_five_digit_prizes(self):
        c = sg.comparar(["12345"], ["45"], S(1, "2026-10-28", "miercolito", "7533", "2673", "2458"))
        assert c["exactos"] is None and c["digitos_media"] is None

    def test_digitos_en_posicion_five(self):
        assert sg.digitos_en_posicion("12345", "12399") == 3
        assert sg.digitos_en_posicion("12345", "1234") == 0       # different formats never match

    def test_azar_five_digit(self):
        a = sg.azar(EXTRA[1], cifras=5)
        assert a["exactos"] == pytest.approx(5 * 3 / 100000)
        assert a["digitos_media"] == pytest.approx(0.5)
        assert a["terminacion_numeros"] == pytest.approx(5 * 3 / 100)

    def test_registrar_freezes_five_digit_numbers_for_extraordinario(self, session):
        hechos = sg.registrar(session, BASE + EXTRA, {"extraordinario": reco5()}, hoy=HOY, ahora=AHORA)
        assert hechos == ["extraordinario"]
        rows = {r.metodo: r for r in session.query(Prediccion).filter_by(categoria="extraordinario").all()}
        assert set(rows) == {"estadistico", "combinada"}          # no ML for 5 digits
        assert rows["estadistico"].lista_numeros() == NUMS5
        assert rows["combinada"].lista_numeros() == NUMS5
        assert rows["combinada"].peso_ml == 0.0

    def test_registrar_drops_numbers_of_the_wrong_width(self, session):
        mezcla = reco(ml_nums=False, est_nums=["12345", "1111", "99999"])
        sg.registrar(session, BASE + EXTRA, {"extraordinario": mezcla}, hoy=HOY, ahora=AHORA)
        est = session.query(Prediccion).filter_by(categoria="extraordinario", metodo="estadistico").one()
        assert est.lista_numeros() == ["12345", "99999"]

    def test_registrar_never_gives_ml_numbers_to_a_five_digit_category(self, session):
        sg.registrar(session, BASE + EXTRA, {"extraordinario": reco(est_nums=NUMS5)}, hoy=HOY, ahora=AHORA)
        metodos = {r.metodo for r in session.query(Prediccion).filter_by(categoria="extraordinario")}
        assert "ml" not in metodos                                # its 4-digit numbers can't apply

    def _congelar_viejo(self, session):
        """The record frozen 2026-10-31: 4-digit numbers for extraordinario."""
        sg.registrar(session, BASE + EXTRA, {"extraordinario": reco(ml_nums=False)}, hoy=HOY, ahora=AHORA)
        for r in session.query(Prediccion).filter_by(categoria="extraordinario"):
            r.numeros = '["2276", "2256", "2076", "2876", "2206"]'
        session.commit()

    def test_pending_record_with_four_digit_numbers_is_replaced(self, session):
        self._congelar_viejo(session)
        ahora = datetime(2026, 12, 5, 12, 0)
        hechos = sg.registrar(session, BASE + EXTRA, {"extraordinario": reco5()}, hoy=HOY, ahora=ahora)
        assert hechos == ["extraordinario"]
        rows = session.query(Prediccion).filter_by(categoria="extraordinario").all()
        assert len(rows) == 2 and all(r.lista_numeros() == NUMS5 for r in rows)
        assert all(r.creado_en == ahora for r in rows)

    def test_replacing_is_not_repeated(self, session):
        self._congelar_viejo(session)
        sg.registrar(session, BASE + EXTRA, {"extraordinario": reco5()}, hoy=HOY, ahora=AHORA)
        assert sg.registrar(session, BASE + EXTRA, {"extraordinario": reco5()}, hoy=HOY, ahora=AHORA) == []

    def test_old_record_stays_if_there_is_nothing_better(self, session):
        self._congelar_viejo(session)
        # same endings-only reco as before: nothing valid to replace it with
        assert sg.registrar(session, BASE + EXTRA, {"extraordinario": reco(ml_nums=False)},
                            hoy=HOY, ahora=AHORA) == []
        assert session.query(Prediccion).filter_by(categoria="extraordinario").count() == 2

    def test_four_digit_pending_records_are_never_replaced(self, session):
        sg.registrar(session, BASE, {"dominical": reco()}, hoy=HOY, ahora=AHORA)
        assert sg.registrar(session, BASE, {"dominical": reco(est_nums=["9999"] * 5)},
                            hoy=HOY, ahora=AHORA) == []
        est = session.query(Prediccion).filter_by(metodo="estadistico").one()
        assert est.lista_numeros()[0] == "1111"

    def test_pending_shows_five_digit_numbers(self, session):
        sg.registrar(session, BASE + EXTRA, {"extraordinario": reco5()}, hoy=HOY, ahora=AHORA)
        p = sg.resumen(session, BASE + EXTRA)["pendientes"][0]
        assert p["numeros_aplican"] is True
        assert p["metodos"]["estadistico"]["numeros"] == NUMS5

    def test_compared_after_the_draw_counts_in_the_scoreboard(self, session):
        sg.registrar(session, BASE + EXTRA, {"extraordinario": reco5()}, hoy=HOY, ahora=AHORA)
        llegado = BASE + EXTRA + [S(20, "2026-12-13", "extraordinario", "12345", "00000", "55555")]
        r = sg.resumen(session, llegado)
        c = r["comparados"][0]
        assert c["metodos"]["estadistico"]["exactos"] == 2
        assert c["metodos"]["estadistico"]["numeros_acertados"] == ["12345", "55555"]
        assert c["azar"]["exactos"] == pytest.approx(5 * 3 / 100000)
        m = r["marcador"]["estadistico"]
        assert m["sorteos_numeros"] == 1 and m["exactos"] == 2
        assert m["exactos_azar"] == pytest.approx(5 * 3 / 100000)
        assert m["digitos_media_azar"] == pytest.approx(0.5)      # 5 digits: 0.5, not 0.4
