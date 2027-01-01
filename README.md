# PulseDesk

[![Downloads](https://img.shields.io/github/downloads/gnddysf/pulsedesk/total?color=8b3dff)](https://github.com/gnddysf/pulsedesk/releases/latest)
[![Latest release](https://img.shields.io/github/v/release/gnddysf/pulsedesk?color=2f7bff)](https://github.com/gnddysf/pulsedesk/releases/latest)

Your desktop, moving to whatever your computer is playing. PulseDesk listens to the system's sound
output and draws light around the edges and in the middle of your desktop, in front of the wallpaper
and behind your icons and windows.

![The PulseDesk control panel](docs/studio.png)

- **Reacts to real sound.** Music, games, videos: anything Windows plays, split into bass, mid and
  treble, with beat detection.
- **Eight effects** that can be combined freely: Edge Spectrum, Neon Waves, Particle Storm, Audio
  Rings, Ambient Glow, Radial Pulse, Bottom Visualizer and Flow Motion.
- **Yours to tune.** Sensitivity, speed, size, opacity and colors per effect, plus shared themes.
- **Profiles** to save, switch from the tray, export and import.
- **Every monitor**, each of which can be switched off.
- **Stays out of the way.** It lives on the desktop like a wallpaper, or on top of everything if you
  prefer. It stops rendering in silence, and while a maximized window hides the desktop.
- **Local.** No account, no network requests, no recording.

The interface is available in English and Turkish.

## Platform support

|                | Windows 10/11                                                                                | macOS                                                                                    | Linux                                      |
| -------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------ |
| Status         | **Supported**                                                                                | Experimental, untested                                                                   | Experimental, untested                     |
| System sound   | Built in                                                                                     | Needs a virtual input such as [BlackHole](https://github.com/ExistentialAudio/BlackHole) | Needs a monitor source exposed as an input |
| Desktop layer  | Behind the icons on Windows 11 24H2 and newer. In front of them on older versions (untested) | Expected to work                                                                         | Depends on the desktop environment         |
| On-top layer   | Yes                                                                                          | Expected to work                                                                         | X11 or XWayland                            |
| Start at login | Yes                                                                                          | Expected to work                                                                         | Yes, XDG autostart                         |

Development and testing happen on Windows. macOS and Linux packages are built automatically, but
nobody has confirmed them on real machines yet. Reports are very welcome.

## Install

Download the latest package from the [Releases page](https://github.com/gnddysf/pulsedesk/releases). Builds are not code-signed yet, so Windows
SmartScreen and macOS Gatekeeper will ask you to confirm the first launch.

## Use

1. Play something. The preview and the desktop react at once. **Test signal** shows the effects
   without any sound.
2. Turn effects on in the Studio and select one to tune it.
3. Save the result under **Profiles**.
4. Close the window. PulseDesk keeps running in the tray.

`Ctrl+Alt+P` hides or shows the overlay from anywhere.

### Good to know

- With effects set to show on top of everything, games in _exclusive_ fullscreen draw over every other window, PulseDesk included. Use borderless
  fullscreen.
- Programs that take exclusive control of the audio device bypass the system mix and cannot be heard.
- Effects appear in screenshots and screen sharing. Hide it with the shortcut first.

### Performance

Measured with `tests/perf/measure.ts` on a 2018 laptop (Core i5-8300H, integrated UHD 630 graphics,
one 1920 × 1080 display at 60 Hz) with default settings:

|                              | CPU | GPU | Memory |
| ---------------------------- | --- | --- | ------ |
| In the tray, nothing playing | 1%  | 0%  | 193 MB |
| Music, Edge Lights profile   | 4%  | 34% | 169 MB |
| Music, Full Party profile    | 4%  | 58% | 177 MB |

GPU load is mostly a matter of pixels, so it grows with resolution and the number of displays. Limiting the frame rate to 30 roughly halves it.

If you need less, lower **Render resolution** or the frame rate limit in Settings.

## Build from source

Requires Node.js 22.12 or newer.

```sh
git clone https://github.com/gnddysf/pulsedesk.git
cd pulsedesk
npm install
npm run dev
```

| Command             |                                                                           |
| ------------------- | ------------------------------------------------------------------------- |
| `npm test`          | Unit tests                                                                |
| `npm run test:e2e`  | Opens the real app and checks overlay, effects, settings and system audio |
| `npm run typecheck` | Type check                                                                |
| `npm run dist`      | Packages for the current platform, into `release/`                        |

[Architecture](docs/ARCHITECTURE.md) explains how it fits together, and
[Contributing](CONTRIBUTING.md) shows how to add an effect.

## License

[MIT](LICENSE). The bundled Instrument Sans typeface is licensed under the
[SIL Open Font License](https://openfontlicense.org).
