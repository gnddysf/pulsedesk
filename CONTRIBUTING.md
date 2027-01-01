# Contributing to PulseDesk

Bug reports, effects, translations and platform fixes are all welcome.

## Setup

You need Node.js 22.12 or newer.

```sh
npm install
npm run dev
```

On Windows, keep the checkout in a short path. Building the installer fails when file paths exceed
260 characters.

## Before you open a pull request

```sh
npm run format
npm run typecheck
npm test
npm run test:e2e
```

`test:e2e` opens the real app several times and, on Windows, plays a few quiet tones to verify
system-audio capture. Pause your music first. Each run uses a temporary profile, so your own
PulseDesk settings are not touched.

Tests should fail when the behaviour they describe breaks. If something cannot be tested
automatically, say so in the pull request and describe how you checked it by hand.

## Adding an effect

1. Add an id to `EFFECT_IDS` in `src/shared/settings.ts`. Old settings files pick it up by themselves.
2. Create `src/renderer/gfx/effects/<id>.ts`. Most effects are one call to `quadEffect`: a fragment
   shader plus the screen regions it touches. `ambient-glow.ts` is a good starting point.
   Effects with their own geometry implement `EffectDefinition` directly, like `particle-storm.ts`.
3. Register it in `src/renderer/gfx/registry.ts`.
4. Add an `fx.<id>` description to both languages in `src/shared/i18n.ts`.

The type checker reports any step you miss, and the end-to-end suite then checks that the effect
draws something in the right part of the screen.

Shader notes:

- Finish with `emit(light)`. It produces the premultiplied alpha the desktop compositor needs.
- Never pass a negative base to `pow()`; use `sq(x)` for squares. It is undefined in GLSL and blanks
  the whole frame on some GPUs.
- Keep `regions` tight. Pixels outside them cost nothing.

## Adding a language

Add a dictionary next to `tr` in `src/shared/i18n.ts` and extend the `Language` type.
