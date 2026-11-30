# Komorebi web beta (Vercel)

The web version of the Komorebi app in `Komorebi/` (SwiftUI). It mirrors the Xcode project screen by screen, so the beta can be opened on any phone or laptop from the Vercel link. Vercel serves this folder as a static site (`vercel.json` at the repo root: `outputDirectory: web`, no build step).

## What's here

| File | Mirrors in the Swift app |
| --- | --- |
| `js/core.js` | `AppStore`, `AppState`, `StoryLibrary`/`StoryText`, `SoundEngine`, `NarrationPlayer`, `Haptics`, `Router`, `LoadingView` |
| `js/screens.js` | `TonightView`, `BookDetailView`, `KitsViews` + `Checkout`, `ProfileView`, `SettingsView`, `OnboardingView` |
| `js/reader.js` | `ReaderView` (pages, read-along, bookmark, comfort sheet) and `ListenView` (sleep timer, still awake, screen off) |
| `js/lantern.js` | `LanternView` + `BreathDetector` (microphone loudness only, nothing recorded) |
| `js/garden.js` | `GardenEngine` + `GardenController` + `GardenView` (saved garden, steady touch, one-tap raking) |
| `js/widgets.js` | `KomorebiWidgets` (go-to widget, story widget, Lock Screen, Live Activity), shown beside the phone on wide screens |
| `css/app.css` | `Palette`, `KFont` and the shared components |

Everything a person does is saved in this browser's `localStorage` (like the app's on-device save). Lantern thoughts are never saved.

## Keeping it in sync with Xcode

Images, fonts, sounds, narration and `stories.json` are copied from the Xcode project. After changing any of them, run from the repo root:

```
python web/sync-assets.py
```

It also converts the CAF ambient loops to WAV, because browsers can't play CAF.

### Read-along timings

`Komorebi/Komorebi/Resources/timings.json` says when each word of each story is spoken in its narration. Both the app and the web reader use it, so the highlighted sentence follows the voice and tapping a sentence starts the voice there. If a story's text or mp3 changes, rebuild it (speech recognition runs on your computer, not in the app):

```
pip install faster-whisper
# transcribe each Resources/audio/*.mp3 with word_timestamps=True into a folder of <story-id>.json files
python tools/align-narration.py <that-folder>
python web/sync-assets.py
```

The script's header explains the transcript format. Without timings.json, the reader falls back to estimating from sentence length.

When a SwiftUI screen changes, make the same change in the matching file above, so the Vercel link keeps matching what Xcode shows.

## Running it locally

```
cd web
python -m http.server 8000
```

Then open http://localhost:8000. Narration seeking needs a server that supports byte ranges (Vercel does; Python's simple server doesn't), so test the player on the Vercel link.

Deep links work as URL hashes, the same as the app's `komorebi://` links: `#open/garden`, `#lantern`, `#listen/yuki-onna`, `#kits`.
