"""Create the manual installer and SHA-256 list from staged release files."""
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

stage = Path("dist/stable/initiative-tracker")
receipt = json.loads((stage.parent / "checksums.json").read_text(encoding="utf-8"))
manifest = json.loads((stage / "manifest.json").read_text(encoding="utf-8"))
if manifest["id"] != stage.name or manifest["version"] != receipt["version"]:
    raise ValueError("The staged manifest and build receipt do not agree.")

archive = stage.parent / f"{stage.name}-{manifest['version']}.zip"
with ZipFile(archive, "w") as zipped:
    for name, expected in sorted(receipt["files"].items()):
        content = (stage / name).read_bytes()
        if sha256(content).hexdigest() != expected:
            raise ValueError(f"The staged file {name} does not match the build receipt.")
        entry = ZipInfo(f"{stage.name}/{name}")
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        zipped.writestr(entry, content, compress_type=ZIP_DEFLATED, compresslevel=9)

assets = ("main.js", "manifest.json", "styles.css")
hashes = {name: receipt["files"][name] for name in assets}
hashes[archive.name] = sha256(archive.read_bytes()).hexdigest()
(stage.parent / "SHA256SUMS.txt").write_text(
    "".join(f"{value}  {name}\n" for name, value in hashes.items()), encoding="utf-8", newline="\n"
)
print(archive)
