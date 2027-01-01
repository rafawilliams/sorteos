"""Tests for UI assets: 3D lotto balls (renderBalls), Dashboard summary, heatmaps and theme styles."""
import os
import re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


def _read(rel_path: str) -> str:
    with open(os.path.join(ROOT, rel_path), encoding="utf-8") as f:
        return f.read()


# Las comprobaciones sobre el JavaScript antiguo (`app.js` de `static/`, esferas, resumen, mapas de calor) se fueron con cada pestaña que
# pasó a React; las cubren las pruebas de sus islas, y aquí solo queda lo que sigue en la hoja de estilos:
#   - T043 a T045 (Predicciones): `renderBalls`, el resumen (dashboard-hero-grid, last-draw-*, kpi) y las esferas de las
#     recomendaciones. frontend/src/components/Balls.test.tsx (una esfera por carácter, aria-label con el premio, `aria-hidden`
#     y el premio tal como llega; además lo vigila frontend/src/sin-relleno.test.ts), tabs/PrediccionesResumen.test.tsx y
#     tabs/Predicciones.test.tsx (esferas grandes doradas, verdes con reco-ml en ML, y «×N azar»).
#   - T040 (Terminaciones): esferas doradas medianas en modo estadístico, verdes y con reco-ml en modo ML.
#   - T049 (Análisis): el mapa de calor con su leyenda `heatmap-legend` y `cell-peak` desde el 90 % del máximo.
#   - T035 (Resultados): `prize-chip` con las clases prize-1/2/3, el guion de «sin dato» y los premios tal como llegan.
# Que las clases existan en la hoja de estilos lo comprueba TestStyleCSSCompleteness.


class TestStyleCSSCompleteness:
    def test_lotto_ball_variants_and_dashboard_classes_exist(self):
        css = _read("static/style.css")
        for selector in (
            ".lotto-balls",
            ".lotto-ball",
            ".ball-gold",
            ".ball-green",
            ".ball-purple",
            ".ball-hot",
            ".dashboard-hero-grid",
            ".last-draw-card",
            ".last-draw-prizes",
            ".dashboard-kpis",
            ".kpi-card",
            ".prize-chip",
            ".heatmap-table",
            ".heatmap-legend",
            ".cell-peak",
            "--surface-2",
        ):
            assert selector in css, f"Missing {selector} in static/style.css"

    def test_light_theme_overrides_preserved(self):
        css = _read("static/style.css")
        assert '[data-theme="light"]' in css
        assert '[data-theme="light"] .reco-card' in css
        assert '[data-theme="light"] .ball-gold' in css


def _lum(hexa: str) -> float:
    canales = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    r, g, b = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in canales]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _contraste(a: str, b: str) -> float:
    clara, oscura = sorted((_lum(a), _lum(b)), reverse=True)
    return (clara + 0.05) / (oscura + 0.05)


def test_contraste_en_tema_claro():
    """Mínimo 4.5:1 (WCAG AA) en los textos que se leían mal en tema claro."""
    css = _read("static/style.css")
    bloque = re.search(r'\[data-theme="light"\]\{([^}]*)\}', css).group(1)
    var = dict(re.findall(r"--([\w-]+):(#[0-9a-f]{6})", bloque))

    def color(selector):
        valor = re.search(re.escape(f'[data-theme="light"] {selector}') + r"\{[^}]*?(?<![-\w])color:([^;}]+)", css)
        assert valor, f"falta el color de {selector} en tema claro"
        nombre = re.fullmatch(r"var\(--([\w-]+)\)", valor.group(1))
        return var[nombre.group(1)] if nombre else valor.group(1)

    assert _contraste(var["text-muted"], "#ffffff") >= 4.5
    assert _contraste(var["text-muted"], var["bg-surface"]) >= 4.5      # encabezados de tabla
    assert _contraste(color(".num-cell"), "#ffffff") >= 4.5
    assert _contraste(var["accent-green"], "#ebfbf5") >= 4.5            # etiqueta verde: 10 % de #34d399 sobre blanco
    for extremo in ("#34d399", "#6ee7b7"):                              # degradado de las barras verdes
        assert _contraste(color(".bar-fill.green"), extremo) >= 4.5
