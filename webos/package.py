"""Package the upstream browser build and its notices for the WebOS editor host."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
out = parser.parse_args().output.resolve()
if out.is_relative_to(root) or out.exists():
    parser.error("choose a new directory outside the checkout")

def git(*args):
    return subprocess.check_output(["git", *args], cwd=root, text=True).strip()

if git("status", "--porcelain"):
    parser.error("commit the source before building")
env = dict(os.environ, GEOLIBRE_APP_BASE="./", GEOLIBRE_EMBED="1", GEOLIBRE_WEBOS="1")
subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=root, check=True)
subprocess.run(["npm", "run", "build", "-w", "geolibre-desktop"], env=env, cwd=root, check=True)
dist = root / "apps/geolibre-desktop/dist"
subprocess.run(["node", "scripts/scan-credentials.mjs", str(dist)], cwd=root, check=True)
out.mkdir(parents=True)
shutil.copytree(dist, out / "native")
entry = out / "native/index.html"
entry.write_text(entry.read_text().replace('<html lang="en">','<html lang="en" data-editor="geolibre">').replace('<head>', '<head>\n    <script src="./scoped-editor-storage.js"></script>', 1))
shutil.copyfile(root / "webos/app.mjs", out / "index.mjs")
legal = out / "legal"
legal.mkdir()
for src in ("LICENSE", "docs/third-party-licenses.md", "node_modules/maplibre-gl/LICENSE.txt"):
    shutil.copyfile(root / src, legal / ("MapLibre-LICENSE.txt" if src.startswith("node_modules/") else Path(src).name))
def digest(path):
    return hashlib.file_digest(path.open("rb"), "sha256").hexdigest()
files = [{"path": p.relative_to(out).as_posix(), "bytes": p.stat().st_size, "sha256": digest(p)}
         for p in sorted(out.rglob("*")) if p.is_file()]
receipt = {"schema":"webos-component-build/1", "component":"geolibre", "sourceCommit":git("rev-parse","HEAD"),
           "sourceTree":git("rev-parse","HEAD^{tree}"), "npmLockSHA256":digest(root/"package-lock.json"), "files":files}
(out / "component-build.json").write_text(json.dumps(receipt, indent=2) + "\n")
