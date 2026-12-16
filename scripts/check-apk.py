"""Compare the Capacitor payload with this checkout, before publication."""
from pathlib import Path
import sys
import zipfile


def verify(path):
    with zipfile.ZipFile(path) as package:
        damaged = package.testzip()
        if damaged:
            raise SystemExit(f"Corrupt ZIP entry: {damaged}")
        for name in ("AndroidManifest.xml", "classes.dex"):
            if not package.getinfo(name).file_size:
                raise SystemExit(f"Empty {name}")
        sources = [Path("index.html"), *Path("src").rglob("*")]
        checked = 0
        for source in sources:
            if source.is_file():
                asset = "assets/public/" + source.as_posix()
                if package.read(asset) != source.read_bytes():
                    raise SystemExit(f"Web asset mismatch: {source}")
                checked += 1
        print(f"Verified {checked} assets in {path}")


if __name__ == "__main__":
    verify(sys.argv[1])
