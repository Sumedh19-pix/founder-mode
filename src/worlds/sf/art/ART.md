# Art conventions (San Francisco world)

All art is painted in code into a `Pix` (`src/engine/art/pix.ts`): no image files. Read `pix.ts` first;
its methods (`rect`, `ellipse`, `poly`, `line`, `gradV`, `noise`, `outline`, `text`, `blit`) and colour
helpers (`hex`, `rgb`, `shade`, `hueShade`, `mix`, `withAlpha`) are the whole toolkit.
`src/engine/art/people.ts` is a worked example of the style.

## The look

- **High-density pixel art.** A tile is 32 x 32 art pixels; a person is 32 x 48. That is twice the detail of
  a 16 px game, so use it: panel lines on cars, wood grain, leaves in clusters, window mullions, tiny
  labels in the 3x5 font. Every pixel is placed on purpose: no blur, no smooth gradients (use `gradV` with
  3-5 bands), no anti-aliasing.
- **Top-down 3/4 view**, like Pokemon or Stardew Valley: you see the top of things and their front (south)
  face. A table shows its top and a strip of its front edge; a fridge shows mostly its front.
- **Light from the upper left.** Lit faces use `hueShade(c, 1.1..1.25)`, shadowed faces `hueShade(c, 0.7..0.85)`
  (shadows lean cool, lights warm). Give every solid object a soft contact shadow under it
  (`ellipse` or `rect` in `rgb(0, 0, 0, 60..80)`), painted first.
- **Outlines:** a dark, slightly purple outline (`rgb(28, 22, 38)`) on characters and small props; large
  things (buildings, big furniture) use a darkened version of their own colour for edges instead.
- **Palette:** muted, warm, a little desaturated, with saturated accents. San Francisco: fog greys, pastel
  stucco, International Orange (`#c0362c`) for the Golden Gate, bay blues, eucalyptus greens, Muni red.
- **Parody brands, never real ones.** Lemon (scooters), Bay Wheelz (bikes), Waymore (robotaxis), Tezla,
  Cyberbruck, Equilibrium (gym), Fjord (furniture), Pear (computers), DoorDosh, Amazin, Blue Beaker and Phils
  (coffee), Sellforce (the tower). No real logos.

## Sizes and anchors

- `ObjectKind.foot` is the footprint in tiles (its tiles are solid unless `solid: false`).
- `ObjectKind.size` is the sprite in art pixels. By default the sprite is centred across the footprint and
  its bottom edge sits on the footprint's bottom edge, so tall things (trees, lamps, fridges) rise above
  their footprint. Override with `offset` only when needed.
- The sprite's bottom rows are where it touches the ground: put the contact shadow there.
- `layer: 'floor'` for flat things (rugs, mats, painted lines) that people walk over (also `solid: false`).
- Wall things (posters, menu boards, wall shelves, elevator doors) carry `tags: ['wall']`: the interior builder
  places them on the wall band (the two tile rows above the floor), so they are painted flat, front-on.
- `frames` / `fps` for animation (fountains, blinking server racks, flags, sea lions). `paint(p, frame, variant)`
  must paint frame `frame` of variant `variant` into a clear `Pix` of exactly `size`.
- `variants`: colour or content variations of one kind (a car in five colours, billboard ads). `variant` is
  any integer; use it modulo your count.
- `glow(p, frame, variant)`: optional. Paint ONLY the pixels that emit light (lit screens, bulbs, neon) on a
  clear buffer of the same size; they are drawn over the night darkness.
- `light: { radius, color }`: a soft pool of light at night (lamps, signs), radius in tiles.
- `use`: what the player does with it (`sit`, `sleep`, `work`, `eat`, `cook`, `exercise`, `swim`, `ride`,
  `read`, `plan`, `play`, `shop`, `computer`, `look`, `call`, `transit`, `board`).
- Furniture the player can buy has `price` (USD), `category` (`bed`, `seating`, `table`, `desk`, `storage`,
  `kitchen`, `bath`, `decor`, `plant`, `light`, `tech`, `fun`, `fitness`, `office`) and `comfort` (0-10: how much it
  lifts a room's mood).

## Checking your work

`bun scripts/artboard.ts objects [idFilter] --out <dir>` renders every object kind to `<dir>/objects.png`
(`vehicles`, `buildings` likewise). Open the PNG and look at it; fix what reads badly at 1x and 2x.
