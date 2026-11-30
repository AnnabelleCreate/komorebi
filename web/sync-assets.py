"""Copy the shared assets from the Xcode project into the web app.

Run from the repo root after the iOS app's images, sounds, fonts or stories change:

    python web/sync-assets.py

- Komorebi/Komorebi/Resources/stories.json      -> web/data/stories.json
- Komorebi/Komorebi/Resources/timings.json      -> web/data/timings.json
- Komorebi/Komorebi/Resources/audio/*.mp3        -> web/audio/
- Komorebi/Komorebi/Resources/sounds/*.m4a       -> web/sounds/
- Komorebi/Komorebi/Resources/sounds/*.caf       -> web/sounds/*.wav  (browsers can't play CAF)
- Komorebi/Komorebi/Resources/Fonts/*.ttf        -> web/fonts/
- Komorebi/Komorebi/Assets.xcassets/*.imageset   -> web/img/
- Komorebi/KomorebiWidgets/Assets.xcassets/Widget*.imageset -> web/img/
"""
import os
import shutil
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "Komorebi", "Komorebi")
WIDGETS = os.path.join(ROOT, "Komorebi", "KomorebiWidgets")
WEB = os.path.join(ROOT, "web")


def copy(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copyfile(src, dst)


def caf_to_wav(src, dst):
    """Converts a linear PCM CAF file to WAV."""
    data = open(src, "rb").read()
    assert data[:4] == b"caff", src
    i, desc, pcm = 8, None, None
    while i < len(data):
        kind = data[i:i + 4]
        size = struct.unpack(">q", data[i + 4:i + 12])[0]
        body = data[i + 12:] if size < 0 else data[i + 12:i + 12 + size]
        if kind == b"desc":
            rate, fmt, flags, bpp, fpp, ch, bits = struct.unpack(">d4sIIIII", body[:32])
            assert fmt == b"lpcm", "only linear PCM CAF is supported"
            desc = (int(rate), flags, ch, bits)
        elif kind == b"data":
            pcm = body[4:]  # skip the edit count
        if size < 0:
            break
        i += 12 + size
    rate, flags, ch, bits = desc
    if not flags & 2 and bits == 16:  # big-endian samples -> little-endian
        pcm = b"".join(pcm[j + 1:j + 2] + pcm[j:j + 1] for j in range(0, len(pcm), 2))
    block = ch * bits // 8
    header = b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVE"
    header += b"fmt " + struct.pack("<IHHIIHH", 16, 1, ch, rate, rate * block, block, bits)
    header += b"data" + struct.pack("<I", len(pcm))
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    open(dst, "wb").write(header + pcm)


def main():
    res = os.path.join(APP, "Resources")
    copy(os.path.join(res, "stories.json"), os.path.join(WEB, "data", "stories.json"))
    if os.path.exists(os.path.join(res, "timings.json")):
        copy(os.path.join(res, "timings.json"), os.path.join(WEB, "data", "timings.json"))
    for name in os.listdir(os.path.join(res, "audio")):
        copy(os.path.join(res, "audio", name), os.path.join(WEB, "audio", name))
    for name in os.listdir(os.path.join(res, "sounds")):
        src = os.path.join(res, "sounds", name)
        if name.endswith(".caf"):
            caf_to_wav(src, os.path.join(WEB, "sounds", name[:-4] + ".wav"))
        else:
            copy(src, os.path.join(WEB, "sounds", name))
    for name in os.listdir(os.path.join(res, "Fonts")):
        if name.endswith(".ttf"):
            copy(os.path.join(res, "Fonts", name), os.path.join(WEB, "fonts", name))
    for catalog, only_widget in ((os.path.join(APP, "Assets.xcassets"), False), (os.path.join(WIDGETS, "Assets.xcassets"), True)):
        for entry in os.listdir(catalog):
            if not entry.endswith(".imageset") or (only_widget and not entry.startswith("Widget")):
                continue
            folder = os.path.join(catalog, entry)
            pngs = [f for f in os.listdir(folder) if f.lower().endswith((".png", ".jpg"))]
            if pngs:
                ext = os.path.splitext(pngs[0])[1].lower()
                copy(os.path.join(folder, pngs[0]), os.path.join(WEB, "img", entry[:-9] + ext))
    print("Synced assets into", WEB)


if __name__ == "__main__":
    main()
