#!/usr/bin/env python3
"""
Salman PWA Offline MP3 Audio Generator
Uses Microsoft Edge Neural TTS (100% Free, No API Key Required!)
Voices:
  - Persian (fa): fa-IR-DilaraNeural
  - Arabic  (ar): ar-SA-ZariyahNeural

Usage:
  pip install edge-tts
  python scripts/generate_audio.py
"""
import asyncio
import json
import os
import re
import sys
from pathlib import Path

try:
    import edge_tts
except ImportError:
    print("ERROR: 'edge-tts' is not installed. Run: pip install edge-tts")
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "audio_manifest.json"
SW_PATH = ROOT / "sw.js"

CONCURRENCY = 5
MAX_RETRIES = 3


async def synth_one(sem: asyncio.Semaphore, item: dict) -> tuple[str, bool]:
    out_path = ROOT / item["file"]
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if out_path.exists() and out_path.stat().st_size > 500:
        return item["file"], True

    async with sem:
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                communicate = edge_tts.Communicate(
                    text=item["text"],
                    voice=item["voice"],
                    rate="-5%",
                )
                await communicate.save(str(out_path))
                if out_path.exists() and out_path.stat().st_size > 200:
                    return item["file"], True
            except Exception as exc:
                print(f"  [retry {attempt}/{MAX_RETRIES}] {item['id']}: {exc}")
                await asyncio.sleep(1.5 * attempt)
        return item["file"], False


def update_service_worker(generated_files: list[str]) -> None:
    if not SW_PATH.exists():
        return
    sw_text = SW_PATH.read_text(encoding="utf-8")
    asset_lines = ",\n".join(f"  './{p}'" for p in sorted(generated_files))
    replacement = f"// AUDIO_ASSETS_START\nconst AUDIO_ASSETS = [\n{asset_lines}\n];\n// AUDIO_ASSETS_END"
    new_sw = re.sub(
        r"// AUDIO_ASSETS_START[\s\S]*?// AUDIO_ASSETS_END",
        replacement,
        sw_text,
    )
    SW_PATH.write_text(new_sw, encoding="utf-8")
    print(f"Updated sw.js with {len(generated_files)} cached offline MP3 files.")


async def main() -> None:
    data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    items = data["items"]
    print(f"Generating {len(items)} native Persian & Arabic MP3 files...")

    sem = asyncio.Semaphore(CONCURRENCY)
    tasks = [synth_one(sem, it) for it in items]
    results = await asyncio.gather(*tasks)

    ok_files = [path for path, ok in results if ok]
    failed = [path for path, ok in results if not ok]

    print(f"Done! Success: {len(ok_files)}/{len(items)}")
    if failed:
        print(f"Failed ({len(failed)}):", failed[:10])

    update_service_worker(ok_files)

    if len(ok_files) < len(items) * 0.8:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
