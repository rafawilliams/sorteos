"""The running server picks up a model retrained by another process (actualizar_db.py)."""
import os
import sys

import joblib
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import app as app_module
import ml_model
from ml_model import LotteryPredictor


@pytest.fixture
def model_path(tmp_path, monkeypatch):
    path = tmp_path / "predictor.joblib"
    monkeypatch.setattr(ml_model, "MODEL_DIR", tmp_path)
    monkeypatch.setattr(ml_model, "MODEL_PATH", path)
    return path


def _escribir(path, fecha, marca):
    """What another process leaves on disk; `marca` sets a distinct modification time."""
    joblib.dump({"models": ["m"] * 4, "trained": True, "train_date": fecha,
                 "train_samples": 1, "feature_names": []}, path)
    os.utime(path, ns=(marca * 10**9, marca * 10**9))


def test_reloads_a_model_saved_by_another_process(model_path):
    _escribir(model_path, "viejo", 1)
    pred = LotteryPredictor()
    _escribir(model_path, "nuevo", 2)
    assert pred.reload_if_changed() is True
    assert pred.train_date == "nuevo"
    assert pred.reload_if_changed() is False           # once per change


def test_loads_the_first_model_when_there_was_none(model_path):
    pred = LotteryPredictor()
    _escribir(model_path, "nuevo", 1)
    assert pred.reload_if_changed() is True
    assert pred.trained is True


def test_unchanged_or_missing_file_is_not_reloaded(model_path):
    pred = LotteryPredictor()
    assert pred.reload_if_changed() is False
    _escribir(model_path, "viejo", 1)
    pred = LotteryPredictor()
    assert pred.reload_if_changed() is False
    model_path.unlink()
    assert pred.reload_if_changed() is False
    assert pred.trained is True


def test_own_save_is_not_reloaded(model_path):
    pred = LotteryPredictor()
    pred._save()
    assert pred.reload_if_changed() is False


def test_unreadable_file_keeps_the_model_in_memory(model_path):
    _escribir(model_path, "viejo", 1)
    pred = LotteryPredictor()
    model_path.write_bytes(b"not a model")
    assert pred.reload_if_changed() is False
    assert pred.trained is True
    assert pred.train_date == "viejo"


def test_interrupted_save_leaves_the_previous_file_whole(model_path, monkeypatch):
    _escribir(model_path, "viejo", 1)
    pred = LotteryPredictor()

    def cortado(data, path):
        with open(path, "wb") as f:
            f.write(b"half")
        raise OSError("disk full")

    monkeypatch.setattr(ml_model.joblib, "dump", cortado)
    with pytest.raises(OSError):
        pred._save()
    monkeypatch.undo()
    assert joblib.load(model_path)["train_date"] == "viejo"


def test_server_drops_its_cache_when_the_model_changes(model_path, monkeypatch):
    pred = LotteryPredictor()
    monkeypatch.setattr(app_module, "predictor", pred)
    app_module._cache_set("stats", {"model": "old"})
    assert app_module._cache_get("stats") is not None
    _escribir(model_path, "nuevo", 1)
    assert app_module._cache_get("stats") is None
    assert pred.train_date == "nuevo"
