"""Build a reproducible skill ZIP from an explicit list of public files."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import re

root = Path(__file__).resolve().parents[1]
skill = root / "aether-codex-cleaner"
out = root / "dist"
out.mkdir(exist_ok=True)
files = ["LICENSE", "README.md", "INSTALL-LOG.md", "RestoreTools.ps1", "SKILL.md", "agents/openai.yaml"]
files.extend("scripts/" + item for item in (
    "Launch.ps1", "Metadata.ps1", "Runtime.ps1", "bridge-test.cjs", "bridge.cjs",
    "classification-test.cjs", "cleaner.cjs", "confirmation-test.cjs", "desktop.js",
    "manager-test.cjs", "metadata.cjs", "test.cjs"))
manifest = "SHA256SUMS.txt"
actual = set()
for f in skill.rglob("*"):
    if f.is_symlink():
        raise SystemExit("Refusing to package symbolic links")
    if f.is_file():
        actual.add(f.relative_to(skill).as_posix())
if actual - {manifest} != set(files):
    raise SystemExit("Unexpected or missing skill file. Review the file list.")
data = {name:(skill/name).read_bytes() for name in sorted(files)}
def digest(content):
    return sha256(content).hexdigest().upper()
if digest(data["scripts/desktop.js"]) not in data["SKILL.md"].decode():
    raise SystemExit("Check the desktop.js hash in SKILL.md")
data[manifest] = "".join(f"{digest(content)}  {name}\n" for name,content in data.items()).encode()
(skill/manifest).write_bytes(data[manifest])
version = re.search(r"^# Aether Codex Cleaner (\d+\.\d+\.\d+)$", data["SKILL.md"].decode(), re.M).group(1)
target = out/f"Aether-Codex-Cleaner-{version}-windows.zip"
with ZipFile(target, "w") as archive:
    for name, content in data.items():
        item = ZipInfo(f"{skill.name}/{name}", (2026,12,28,0,0,0))
        item.create_system = 3
        item.external_attr = 0o100644 << 16
        archive.writestr(item,content,compress_type=ZIP_DEFLATED,compresslevel=9)
with ZipFile(target) as archive:
    for name, content in data.items():
        if archive.read(f"{skill.name}/{name}") != content:
            raise SystemExit("Archive content mismatch")
(out/manifest).write_bytes(f"{digest(target.read_bytes())}  {target.name}\n".encode())
print(target.name, target.stat().st_size, digest(target.read_bytes()))
