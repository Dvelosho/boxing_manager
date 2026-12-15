# Arte del combate: dónde dejar los archivos

Los archivos de esta carpeta son **placeholders generados por script** (formas
simples, no arte final). Mientras `fighters.json` tenga `"placeholder": true`,
el ring usa el **rig vectorial cómic** (figuras planas procedurales) y solo
aprovecha las texturas del ring. Con `"placeholder": false` se usan los atlas
del boxeador. Si falta una capa o un estado, el juego cae al rig procedural.

Contrato completo: `docs/necesidades-de-arte.md` (secciones 3.3 y 3.6).

## Boxeador

| Regla | Valor |
|---|---|
| Vista | Lateral, **mirando a la derecha** (es el boxeador azul, A). El rojo (B) es el mismo dibujo espejado por código. |
| Fotograma | **256×256 px**, todos iguales, fondo transparente, sin sombra ni texto. |
| Pivote | **Centro de los pies**: x = 50 %, y = 92 % del fotograma. De pie, el boxeador mide ~200 px. |
| Ritmo | 12 fps. Un estado puede tener **1 fotograma (pose fija)** o varios (spritesheet); el código lee la cantidad del atlas. |
| Capas | Un atlas por capa, mismos fotogramas y posiciones. Las capas con tinte van en **grises claros** (el tinte multiplica). |

Atlas: `boxer-media-<capa>.png` + `boxer-media-<capa>.json` (formato «JSON Hash»
de TexturePacker, Free Texture Packer o Aseprite) con fotogramas
`<estado>_<nn>.png` (`jab_00.png`, `jab_01.png`…). La lista `animations` del
JSON es opcional: si no está, se arma con esos nombres.

| Capa (atrás → adelante) | Tinte que pone el código |
|---|---|
| `piel` | Tono de piel |
| `pantalon` | Color de la esquina, oscuro |
| `guantes` | Color de la esquina (azul A / rojo B) |
| `contorno-detalles` | Ninguno: va a color final (línea, ojos, vendas, zapatillas) |

Opcionales: `zapatillas` (tinte `shoes`) y `pelo` (tinte `hair`). Para agregar o
quitar capas, edita `fighters.json` (lista `layers`, en orden de dibujo).

### Estados (nombres exactos)

Obligatorios (etapa 1, al menos 1 pose cada uno): `idle` (guardia), `jab`,
`cross`, `hook`, `uppercut`, `dodge` (esquiva), `block` (bloqueo), `stagger`
(golpeado), `wobble` (tambaleo, tras levantarse o al recibir un contragolpe),
`kd` (caído: termina acostado), `getup` (levantarse), `ko`, `victory`.

Opcionales: `down_loop` (en la lona durante la cuenta), `hit_body`, `walk`,
`guard_up`, `clinch`, `breathe`, `defeat`, y variantes de esquiva del rig cómic
`dodge_slip_l`, `dodge_slip_r`, `dodge_pull` (si faltan → `dodge`). Si faltan
otros, se usa el fallback del contrato (`down_loop` → último fotograma de `kd`,
`wobble` → `stagger`, `guard_up` → `block`, el resto → `idle`). Los placeholders
omiten `guard_up` y `breathe` a propósito para probar ese respaldo.

## Ring (`ring/`)

| Archivo | Tamaño | Dónde va |
|---|---|---|
| `ring-fondo.png` | 1280×720 | Detrás de todo, cubre el lienzo |
| `ring-publico.png` | 1280×360, transparente | Borde inferior al 60 % de la altura; salta en caídas y KO |
| `ring-lona.png` | 1280×720, transparente | Lona, postes y cuerdas de atrás; los pies pisan al 72 % de la altura |
| `ring-cuerdas.png` | 1280×720, transparente | Cuerdas delanteras, **por delante** de los boxeadores |

Puedes entregar WebP en lugar de PNG: cambia la extensión en `fighters.json`.

## Después de reemplazar archivos

- Quita `"placeholder": true` de `fighters.json`.
- No hace falta tocar el service worker: cada build calcula un hash de
  `public/sprites` y `public/audio`, cambia el nombre de la caché y agrega
  `?v=<hash>` a las URLs del arte, así que los jugadores reciben los archivos
  nuevos aunque tengan el mismo nombre.
- Para volver a generar los placeholders:
  `pnpm --filter @boxing-manager/web-app art:placeholders` (sobrescribe esta carpeta).
- Presupuesto: todos los assets estáticos juntos por debajo de ~5 MB; atlas de
  hasta 2048×2048.
