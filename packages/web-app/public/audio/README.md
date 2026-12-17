# Audio

Drop clips here. Paths are wired from `src/render/sprites.ts` (`AUDIO_PATHS`).
Silent / missing clips are OK until real assets land.

| File | Cue | Notes |
|------|-----|--------|
| `punch.mp3` | Impact | |
| `block.mp3` | Guard | |
| `bell.wav` | Round start/end | Prefer short hit (~1s). If the WAV is longer and the ring is only in the first second, trim later in code or export a short clip. |
| `crowd.mp3` | Ambient (loop, low volume) | |

**Campana (friendlyjoe / Freesound):** put your file as:

`packages/web-app/public/audio/bell.wav`

(replace the empty placeholder). WAV is fine in the browser; no need to convert to MP3 unless you want a smaller file.

Audio pool size: 8 concurrent sources (spec B.3).

## Credits

- Bell: [friendlyjoe](https://freesound.org/people/friendlyjoe/) on Freesound
