# Audio

Drop clips here. Paths are wired from `src/render/sprites.ts` (`AUDIO_PATHS`).
Playback goes through `src/utils/sfx.ts` (respects Configuración → Sonidos).
Background music is `src/utils/music.ts` (Configuración → Música).

| File | Cue | Notes |
|------|-----|--------|
| `punch.mp3` | Jab / light impact | Keep little or no leading silence |
| `punchf.mp3` | Stronger impact | cross, hook, uppercut, counters, heavy damage |
| `block.mp3` | Guard | |
| `evasion.mp3` | Successful dodge | Either boxer. Rename from `evasion simple.mp3` (no spaces). |
| `bell.wav` | Round start | Rings should start immediately |
| `base.mp3` | App music loop | Ducks during `/pelea` and `/repeticion` |

Intro video: `packages/web-app/public/video/introduccion.mp4`

Audio pool size: 8 concurrent sources (spec B.3).

## Credits

- Bell: [friendlyjoe](https://freesound.org/people/friendlyjoe/) on Freesound
