"""Stage the static site into a fresh output directory without editing game files."""
import argparse
from pathlib import Path
from shutil import copyfile, copytree

ROOT = Path(__file__).resolve().parents[1]
ASSETS = (
    "LICENSE", "build/three.module.js", "build/three.core.js",
    "examples/fonts/LICENSE", "examples/fonts/optimer_bold.typeface.json",
    "examples/jsm/loaders/FontLoader.js", "examples/jsm/geometries/TextGeometry.js",
    "examples/jsm/utils/BufferGeometryUtils.js", "examples/jsm/objects/MarchingCubes.js",
    "examples/jsm/controls/OrbitControls.js", "examples/jsm/geometries/RoundedBoxGeometry.js",
)


def stage(destination):
    output = destination.resolve()
    output.mkdir(parents=True, exist_ok=True)
    if any(item.name != "beam-duel" for item in output.iterdir()):
        raise SystemExit("Use a fresh output directory containing at most a beam-duel export.")
    game = output / "beam-duel"
    if game.exists() and not all((game / path).is_file() for path in ("index.html", "lab/index.html")):
        raise SystemExit("Incomplete game export. Both entry pages are required.")
    for asset in ASSETS:
        relative = Path("node_modules/three") / asset
        target = output / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        copyfile(ROOT / relative, target)
    copyfile(ROOT / "index.html", output / "index.html")
    copytree(ROOT / "experience", output / "experience")
    (output / ".nojekyll").touch()
    if game.exists():
        entry = output / "experience/index.html"
        html = entry.read_text(encoding="utf-8")
        placeholder = "<h2>Game coming soon</h2>"
        if html.count(placeholder) != 1:
            raise SystemExit("Unexpected ending markup.")
        entry.write_text(html.replace(placeholder, '<h2><a href="../beam-duel/">Enter Beam Duel</a></h2>'),
                         encoding="utf-8")
    print("Combined site" if game.exists() else "Presentation only", output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, nargs="?", default=ROOT / "dist")
    stage(parser.parse_args().destination)
