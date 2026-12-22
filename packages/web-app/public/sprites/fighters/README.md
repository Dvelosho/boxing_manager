# Arte del combate: dónde dejar los archivos

Los archivos de esta carpeta son **placeholders generados por script** (formas
simples, no arte final). Mientras `fighters.json` tenga `"placeholder": true`,
el ring usa el **rig vectorial cómic** (figuras planas procedurales) y solo
aprovecha las texturas del ring. Con `"placeholder": false` se usan los atlas
del boxeador. Si falta una capa o un estado, el juego cae al rig procedural.

Contrato completo: `docs/necesidades-de-arte.md` (secciones 3.3 y 3.6).

## Decisiones de producto (JUE-198)

| Tema | Decisión |
|---|---|
| Alcance | Solo **pelea** (entrenar/cuerda después). |
| Personaje | **Uno solo** (misma silueta para A y B). |
| Color | Solo cambia el **tinte** (guantes/pantalón = esquina azul/roja; piel igual). |
| Entrega | Placeholders + cableado **ahora**; sheets pixel reales **después**. |

## Boxeador

| Regla | Valor |
|---|---|
| Vista | Lateral, **mirando a la derecha** (es el boxeador azul, A). El rojo (B) es el mismo dibujo espejado por código. |
| Fotograma | **256×256 px**, todos iguales, fondo transparente, sin sombra ni texto. |
| Pivote | **Centro de los pies**: x = 50 %, y = 92 % del fotograma. De pie, el boxeador mide ~200 px. |
| Ritmo | 12 fps. Un estado puede tener **1 fotograma (pose fija)** o varios (spritesheet); el código lee la cantidad del atlas. |
| Capas | Un atlas por capa, mismos fotogramas y posiciones. Las capas con tinte van en **grises claros** (el tinte multiplica). Un personaje base; A/B solo cambian color. |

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

Opcionales en placeholders (JUE-198): `down_loop`, `hit_body`, `dodge_slip_l`,
`dodge_slip_r`, `dodge_pull`. Fuera del atlas de 64 frames (usan fallback):
`walk`, `guard_up`, `clinch`, `breathe`, `defeat`. Si faltan estados, se usa el
fallback del contrato (`down_loop` → último fotograma de `kd`, `wobble` →
`stagger`, `guard_up` → `block`, el resto → `idle`).

### Demo pixel (evaluación)

El pack de prueba vive en `art-src/pixel-art-boxer-demo/`. El atlas que usa la
pelea se regenera con `python3 scripts/build-pixel-demo-art.py` y queda en
`pixel-demo/`. En la pelea, el botón **Gráficos pixel** (también en
Configuración) cambia entre el rig cómic y ese demo. El demo no trae gancho,
uppercut ni esquiva: esos estados usan el respaldo del contrato. Los dos
boxeadores se ven del mismo color.

### Cómo meter el arte pixel final

1. Reemplazá los PNG/JSON de cada capa (mismos nombres de frame `<estado>_NN`).
2. Capas tintables en **grises claros**; `contorno-detalles` a color final.
3. En `fighters.json` poné `"placeholder": false`.
4. Regenerá solo si querés volver a formas: `pnpm --filter @boxing-manager/web-app art:placeholders`.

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
