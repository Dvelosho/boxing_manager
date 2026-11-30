# Sprites

| Path | Use |
|------|-----|
| `icon-192.png` / `icon-512.png` | PWA icons (generated placeholders) |
| `fighters/` | Combat art: boxer atlases per layer, ring layers and `fighters.json` (placeholders for now; see `fighters/README.md`) |

`PixiRenderer` loads `fighters/fighters.json` and draws procedural figures for
anything missing. Keep total static assets under ~5 MB.
