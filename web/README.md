# Komorebi web beta (Vercel)

This folder is the interactive web version of the Komorebi beta. Vercel serves it as a static site (see `vercel.json` at the repo root: `outputDirectory: web`, no build step).

- `index.html` is the whole app: Tonight, reading and audiobook, sand garden, lantern, kit of the month checkout, Live Activity and lock screen preview.
- `audio/` holds the narrated audiobooks (LibriVox, public domain), loaded as `audio/<story-id>.mp3`.

The native SwiftUI app lives in `Komorebi/` and is built by GitHub Actions. Vercel cannot run it; it only serves this folder.
