# Audio

Drop clips here. Paths are wired from `src/render/sprites.ts` (`AUDIO_PATHS`).
Playback goes through `src/utils/sfx.ts` (respects Configuración → Sonidos).

| File | Cue | Notes |
|------|-----|--------|
| `punch.mp3` | Jab / light impact | |
| `punchf.mp3` | Stronger impact | cross, hook, uppercut, counters, heavy damage |
| `block.mp3` | Guard | |
| `bell.wav` | Round start | Prefer short hit (~1s). Long tails can be trimmed later. |

Audio pool size: 8 concurrent sources (spec B.3).

## Credits

- Bell: [friendlyjoe](https://freesound.org/people/friendlyjoe/) on Freesound
