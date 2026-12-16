"""Build the optional local full-text index of timestamped lecture passages."""
from pathlib import Path
from urllib.request import urlopen
import hashlib
import json
import re
import sqlite3
import zipfile

ROOT = Path(__file__).resolve().parents[1] / ".cache"
COMMIT = "f845c1364dbf98114f80bfeb43586ef4c5d9a7fe"
URL = f"https://codeload.github.com/pdrrr3/predictive-history-transcripts/zip/{COMMIT}"
SHA256 = "c28e48b0edb786ffa7a6dfce6fb0003cb83fa1d6f36c8df86382343b0bd47caa"


def passages(segments):
    words = []
    for segment in segments:
        if not words:
            start = max(0, int(segment["start"]))
        words.extend(segment["text"].split())
        if len(words) >= 85:
            yield start, " ".join(words)
            words = []
    if words:
        yield start, " ".join(words)


def main():
    ROOT.mkdir(exist_ok=True)
    archive = ROOT / "ph-transcripts.zip"
    if not archive.exists():
        with urlopen(URL, timeout=45) as response:
            data = response.read(16 << 20)
        if hashlib.sha256(data).hexdigest() != SHA256:
            raise ValueError("Unexpected archive checksum")
        archive.write_bytes(data)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Cached transcript archive failed verification")
    # Keep this research index out of the public assets and out of version control.
    with sqlite3.connect(ROOT / "ph-search.sqlite") as db, zipfile.ZipFile(archive) as source:
        db.execute("BEGIN")
        db.execute("DROP TABLE IF EXISTS passage")
        db.execute("CREATE VIRTUAL TABLE passage USING fts5(id UNINDEXED, start UNINDEXED, body)")
        for name in source.namelist():
            match = re.search(r"/transcripts/.*_([A-Za-z0-9_-]{11})\.json$", name)
            if not match:
                continue
            video = json.loads(source.read(name))
            key = video.get("id") or match[1]
            if key != match[1]:
                raise ValueError("Video id mismatch in " + name)
            db.executemany("INSERT INTO passage VALUES (?,?,?)", (
                (key, start, text) for start, text in passages(video["transcript"]["segments"])
            ))
        count, total = db.execute("SELECT COUNT(DISTINCT id), COUNT(*) FROM passage").fetchone()
        print(f"Indexed {count} transcripts, {total} passages")


if __name__ == "__main__":
    main()
