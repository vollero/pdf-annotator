"""Create the Chrome Web Store upload from the freshly built extension."""

import hashlib
import json
from pathlib import Path
import struct
import zipfile


root = Path(__file__).resolve().parents[1]
dist = root / "dist"
manifest = json.loads((dist / "manifest.json").read_text(encoding="utf-8"))
version = json.loads((root / "package.json").read_text(encoding="utf-8"))["version"]
if manifest["manifest_version"] != 3 or manifest.get("version_name", manifest["version"]) != version:
    raise ValueError("Expected a Manifest V3 build matching the package version")

icons = set(manifest["icons"].items()) | set(manifest["action"]["default_icon"].items())
for size, filename in icons:
    header = (dist / filename).read_bytes()[:24]
    if header[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", header[16:24]) != (int(size), int(size)):
        raise ValueError(f"Expected a {size} × {size} PNG at {filename}")

output = root / "artifacts" / "chrome-web-store"
output.mkdir(parents=True, exist_ok=True)
archive = output / "margin-chrome-web-store.zip"
with zipfile.ZipFile(archive, "w") as bundle:
    for file in sorted(dist.rglob("*")):
        name = file.relative_to(dist)
        if file.is_symlink() or any(part.startswith(".") for part in name.parts):
            raise ValueError(f"Unexpected file in the extension build: {name}")
        if file.is_file():
            # Fixed timestamps, permissions and order keep rebuilds comparable.
            entry = zipfile.ZipInfo(name.as_posix())
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, file.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)

digest = hashlib.sha256(archive.read_bytes()).hexdigest()
archive.with_suffix(".zip.sha256").write_bytes(f"{digest}  {archive.name}\n".encode("ascii"))
print(f"{digest}  {archive.relative_to(root)}")
