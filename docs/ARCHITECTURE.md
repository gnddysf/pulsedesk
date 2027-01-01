# Architecture

## Why Electron

|                                   | Electron                 | Tauri                                | Native (Rust + wgpu) |
| --------------------------------- | ------------------------ | ------------------------------------ | -------------------- |
| System-audio capture on Windows   | Built in                 | Own WASAPI code                      | Own WASAPI code      |
| Click-through transparent windows | Built in, all platforms  | Built in, needs private API on macOS | Per-platform code    |
| WebGL engine                      | Same Chromium everywhere | WebView2, WKWebView, WebKitGTK       | Not applicable       |
| Installer size                    | Large                    | Small                                | Small                |
| Memory                            | Highest                  | On Windows also a Chromium runtime   | Lowest               |

The product is mostly shaders on transparent windows, so one predictable rendering engine on all
platforms is worth the larger download. Tauri's memory advantage is smallest on Windows, the
priority platform, because WebView2 is Chromium too. A native renderer would use the least memory,
at the price of building the control panel and three platform layers by hand.

The effects and the analyser do not depend on Electron, so they could move to another shell.

## Processes

```
 system mix ──▶ engine window (hidden)          main process
                capture ▸ FFT ▸ Analyzer        settings, tray, displays, autostart
                      │                               │
                      │ MessagePort, 60 Hz            │ IPC, only on change
                      ▼                               ▼
                overlay window (one per display)   control panel
                Renderer ▸ effect modules          Renderer (live preview)
```

- **Main** (`src/main`) decides which windows exist. `syncWindows()` is the only place that creates
  or destroys overlays and the engine. Anything not needed is destroyed, not hidden.
- **Engine** (`src/renderer/engine`) captures audio, runs the analyser and streams 70 floats per
  frame straight to each window, without passing through the main process.
- **Overlay** (`src/renderer/overlay`) draws the scene. `FrameLoop` caps the frame rate and stops
  completely in silence.
- **Panel** (`src/renderer/panel`) is the React UI. Its preview uses the overlay's renderer.

## Desktop layer

By default the overlay is a wallpaper, not a topmost window. `src/main/desktop-layer.ts` makes it a
child of the Windows shell, between the wallpaper and the icons, through a few Win32 calls made with
koffi. Every half second it also checks whether a window covers a display completely, and pauses
drawing there. Windows rebuilds the
wallpaper layer in front of the overlay whenever the background changes, so the same check restores
the order. Explorer destroys the overlay when it restarts; `syncWindows()` then recreates it.

## Audio analysis

`src/shared/audio.ts` is plain TypeScript with no browser dependencies. An FFT of 2048 samples is
reduced to 64 logarithmic bands from 35 Hz to 16 kHz, tilted by 3 dB per octave and smoothed with a
fast attack and slow release. Bass is below 250 Hz, mid up to 4 kHz, treble above. Beats are rises of
the bass well above its recent average.

The shape of the picture comes from the loudest recent band and the 42 dB below it; its size follows
the actual loudness. Loopback audio is tapped before the system volume, so `src/main/system-volume.ts`
reads the volume and mute state separately and the analyser scales by them.

## Settings

One JSON file in the user-data directory, written atomically. `sanitizeSettings` is the only way
in: it clamps, repairs and fills gaps, so older, newer or hand-edited files load safely. An
unreadable file is kept as `settings.json.corrupt`.

## Security and privacy

All windows are sandboxed and context-isolated under a strict Content Security Policy. Only the
engine may open audio. The capture API insists on a video track; PulseDesk hands it the engine's own
blank page and stops it at once, so the screen is never captured. Audio is analysed in memory and
never stored. The app makes no network requests.
