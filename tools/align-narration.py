"""Builds Komorebi/Komorebi/Resources/timings.json: when each word of each story is spoken in its narration.

The reader uses it so the highlighted sentence matches the voice, and so tapping a sentence starts the voice there.

How it works:
1. Speech recognition (faster-whisper, run on a computer, not in the app) writes down every word it hears in
   each mp3 with its start time. Those transcripts go in a folder of <story-id>.json files.
2. This script lines the heard words up with the book's words (difflib), so every word in the book gets the time
   it is spoken. Words the recogniser missed get a time between their neighbours.

Word order is the order the reader shows the text: heading text, paragraph text, then poem stanza lines
(a poem's number label isn't counted). Words are split on whitespace, the same way the app splits them.

Run:  python tools/align-narration.py <folder-of-transcripts>
To make transcripts:  pip install faster-whisper, then transcribe each mp3 in Resources/audio with
word_timestamps=True and save {"duration": seconds, "words": [[word, start, end], ...]}.
"""
import difflib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "Komorebi", "Komorebi", "Resources")


def story_tokens(story):
    toks = []
    for b in story["blocks"]:
        if b["type"] in ("heading", "paragraph"):
            toks += (b.get("text") or "").split()
        elif b["type"] == "poem":
            for stanza in b.get("stanzas") or []:
                for line in stanza:
                    toks += line.split()
    return toks


def norm_parts(token):
    """'hut,—thinking' -> ['hut', 'thinking']; footnote marks like [1] are dropped."""
    token = re.sub(r"\[\d+\]", "", token.lower()).replace("’", "'")
    return [p for p in re.split(r"[^a-z0-9']+", token) if p.strip("'")]


def align(story, heard):
    toks = story_tokens(story)
    book, book_owner = [], []
    for i, t in enumerate(toks):
        for p in norm_parts(t):
            book.append(p.strip("'")); book_owner.append(i)
    ear, ear_time = [], []
    for w, start, _end in heard["words"]:
        for p in norm_parts(w):
            ear.append(p.strip("'")); ear_time.append(start)
    sm = difflib.SequenceMatcher(None, book, ear, autojunk=False)
    times = [None] * len(toks)
    matched = 0
    for a, b, n in sm.get_matching_blocks():
        # Single-word matches far from anything else are often coincidences ("the", "and"); keep runs of 2+.
        if n < 2:
            continue
        for k in range(n):
            owner = book_owner[a + k]
            if times[owner] is None:
                times[owner] = ear_time[b + k]
            matched += 1
    # Fill the gaps between known times, by position.
    known = [i for i, t in enumerate(times) if t is not None]
    if not known:
        raise SystemExit(f"{story['id']}: nothing lined up")
    for i in range(len(times)):
        if times[i] is not None:
            continue
        prev = max((k for k in known if k < i), default=None)
        nxt = min((k for k in known if k > i), default=None)
        if prev is None:
            times[i] = max(0.0, times[nxt] - (nxt - i) * 0.35)
        elif nxt is None:
            times[i] = times[prev] + (i - prev) * 0.35
        else:
            times[i] = times[prev] + (times[nxt] - times[prev]) * (i - prev) / (nxt - prev)
    # Keep it moving forwards.
    for i in range(1, len(times)):
        times[i] = max(times[i], times[i - 1])
    return [int(round(t * 100)) for t in times], matched / max(1, len(book))


def main():
    src = sys.argv[1]
    stories = json.load(open(os.path.join(RES, "stories.json"), encoding="utf-8"))
    out = {}
    for s in stories:
        path = os.path.join(src, s["id"] + ".json")
        if not os.path.exists(path):
            print("no transcript for", s["id"]); continue
        cs, cover = align(s, json.load(open(path, encoding="utf-8")))
        out[s["id"]] = cs
        print(f"{s['id']:14} {len(cs):6} words  {cover:5.1%} matched  first word {cs[0]/100:.1f}s  last {cs[-1]/100:.1f}s")
    note = "Centiseconds from the start of each narration mp3 to each word of the story (whitespace words, in reading order). Made by tools/align-narration.py."
    with open(os.path.join(RES, "timings.json"), "w", encoding="utf-8") as f:
        json.dump({"about": note, "stories": out}, f, separators=(",", ":"))


if __name__ == "__main__":
    main()
