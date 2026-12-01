"""Package desktop browser extensions from the same freshly built editor."""

import argparse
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


def manifest_bytes(target):
    if target in {"chrome-web-store", "edge"}:
        return (dist / "manifest.json").read_bytes()
    settings = manifest.copy()
    del settings["minimum_chrome_version"]
    settings["background"] = {"scripts": [manifest["background"]["service_worker"]]}
    settings["incognito"] = "not_allowed"
    if target == "firefox":
        del settings["version_name"]
        settings["version"] = version.replace("-rc.", "rc")
        settings["browser_specific_settings"] = {"gecko": {
            "id": "margin-pdf-annotator@vollero.github.io",
            "strict_min_version": "140.0",
            "data_collection_permissions": {"required": ["browsingActivity"]},
        }}
    return (json.dumps(settings, indent=2, ensure_ascii=False) + "\n").encode()


def package(target):
    output = root / "artifacts" / target
    output.mkdir(parents=True, exist_ok=True)
    archive = output / f"margin-{target}.zip"
    with zipfile.ZipFile(archive, "w") as bundle:
        for file in sorted(dist.rglob("*")):
            name = file.relative_to(dist)
            if file.is_symlink() or any(part.startswith(".") for part in name.parts):
                raise ValueError(f"Unexpected file in the extension build: {name}")
            if file.is_file():
                entry = zipfile.ZipInfo(name.as_posix())
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                data = manifest_bytes(target) if name.as_posix() == "manifest.json" else file.read_bytes()
                bundle.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    archive.with_suffix(".zip.sha256").write_bytes(f"{digest}  {archive.name}\n".encode("ascii"))
    print(f"{digest}  {archive.relative_to(root)}")


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("targets", nargs="*", metavar="BROWSER", help="chrome-web-store, firefox, edge or safari")
args = parser.parse_args()
for target in args.targets or ["chrome-web-store"]:
    if target not in {"chrome-web-store", "edge", "firefox", "safari"}:
        parser.error(f"unknown browser: {target}")
    package(target)
