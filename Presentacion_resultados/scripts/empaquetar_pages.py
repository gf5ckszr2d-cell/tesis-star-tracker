"""Package only the resources explicitly used by the presentation."""

import re
import shutil
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
PUBLIC = (
    "index.html", "styles/presentacion.css", "scripts/presentacion.js",
    "scripts/interacciones.js", "data/ensayos.js", "slides/contenido.js",
    "diagrams/figuras.js", "assets/estrella.svg", "assets/captura-piloto.png",
    "videos/clips.js",
    "laboratorio/patron_sintetico.html", "laboratorio/synthetic_pattern.css",
    "laboratorio/patron_rotacion_ui.js", "laboratorio/registro_ui.js",
    "laboratorio/registro.js", "laboratorio/capturas.csv", "laboratorio/ultima.png",
    "vendor/reveal/reveal.js", "vendor/reveal/reveal.css", "vendor/reveal/LICENSE",
    "vendor/katex/katex.min.js", "vendor/katex/katex.min.css", "vendor/katex/LICENSE",
    "vendor/d3/d3.min.js", "vendor/d3/LICENSE",
    "vendor/g5/synthetic_pattern.js", "vendor/g5/central_pattern.js",
    "vendor/g5/patron_rotacion.js", "vendor/g5/patron_concentrado.js",
    "vendor/fonts/inter-latin-wght-normal.woff2",
    "vendor/fonts/jetbrains-mono-latin-wght-normal.woff2",
    "vendor/fonts/Inter-LICENSE", "vendor/fonts/JetBrains-Mono-LICENSE",
)


def package(destination):
    destination.mkdir(parents=True, exist_ok=False)
    stylesheet = (SITE / "vendor/katex/katex.min.css").read_text()
    fonts = set(re.findall(r"url\((fonts/KaTeX_[\w-]+\.(?:woff2|woff|ttf))\)", stylesheet))
    if not fonts:
        raise ValueError("No se encontraron las fuentes de KaTeX.")
    manifest = (SITE / "videos/clips.js").read_text(encoding="utf-8")
    media = re.findall(r'\bsrc:\s*"([^"]*)"', manifest)
    if len(media) != 4:
        raise ValueError('Mantén las cuatro propiedades src con comillas dobles en clips.js.')
    if any(name and not re.fullmatch(r"videos/[A-Za-z0-9_-]+\.(mp4|webm)", name) for name in media):
        raise ValueError("Los clips deben ser archivos MP4 o WebM locales de videos/.")
    paths = [*PUBLIC, *("vendor/katex/" + f for f in sorted(fonts)), *(m for m in media if m)]
    for name in paths:
        source = SITE / name
        if source.is_symlink() or not source.resolve().is_relative_to(SITE):
            raise ValueError(f"Ruta ajena a la presentación: {name}")
        output = destination / name
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, output)
    (destination / ".nojekyll").touch()
    print(f"{len(paths)} archivos de presentación, más .nojekyll.")


if __name__ == "__main__":
    package(Path(sys.argv[1]))
