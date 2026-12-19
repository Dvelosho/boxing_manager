# Audio

Drop clips here. Paths are wired from `src/render/sprites.ts` (`AUDIO_PATHS`).
Playback goes through `src/utils/sfx.ts` (respects Configuración → Sonidos).
Background music is `src/utils/music.ts` (Configuración → Música).

| File | Cue | Notes |
|------|-----|--------|
| `punch.mp3` | Jab / light impact | Keep little or no leading silence |
| `punchf.mp3` | Stronger impact | cross, hook, uppercut, counters, heavy damage |
| `block.mp3` | Guard | Played at full cue volume so it cuts through punches |
| `evasion.mp3` | Successful dodge | Either boxer. Source clip was very quiet; loudness raised to sit with punches. |
| `bell.wav` | Round start | Rings should start immediately |
| `base.mp3` | App music loop | Ducks during `/pelea` and `/repeticion` |
| `battle.mp3` | Fight theme | Starts with the boxer presentation on `/evento/:id/pelea`, loops through the fight, stops when the fight ends |

Intro video: `packages/web-app/public/video/introduccion.mp4`

Audio pool size: 8 concurrent sources (spec B.3).

## Credits

- Bell: [friendlyjoe](https://freesound.org/people/friendlyjoe/) on Freesound
