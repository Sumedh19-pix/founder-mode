# Pixelworld: Founder Mode

A 2D open-world RPG engine in high-density pixel art, and its first world: **Founder Mode**, a
multiplayer startup simulator set in San Francisco. Everyone plays in one shared, persistent city.

You land at SFO with $12,000 and an idea. Take BART into the city, rent a studio (or a room in a
hacker house), plan your company over coffee, incorporate, build the first version, launch it,
and then go find customers, investors and hires: in coffee shops and parks, at the port, in law
offices and VC firms in Jackson Square, by knocking on doors in the Sunset. Every person you meet
has a job, an industry, a net worth, a personality and things they would or wouldn't do for you;
type anything to them and they answer in character. Raise, hire, lease an office, decorate it,
fight rivals (and other players: sue them, dunk on them on Y), go to court, go to jail if you lie to
investors, and ring the bell at the IPO. Caltrain runs down to the Peninsula, where Sand Hill Road's
venture firms write the big checks.

## Download and play (Mac)

Get `Founder-Mode-mac-arm64.zip` from the [latest release](../../releases/latest), unzip it, and
open `Founder Mode.app`. It is built for Apple Silicon Macs (M1 or newer). The app is not signed
by Apple, so the first launch may need **right-click -> Open**. The app runs the whole game on
your Mac: no terminal, no browser, no account.

## How to play

You land at SFO with $12,000 and one idea. Follow the mission box at the top left. Each chapter
has 6 or 7 short missions, and there are 7 chapters and 4 endings. The side map (N) shows the
area and numbered mission markers; click a marker to set the yellow arrow.

You play as one of three founders (Sumedh, Yedhu or Atharv). Your two friends walk with you and
have their own voices and topics. You can also make a custom character: that character travels
alone, and the story still works.

| Key | What it does |
| --- | --- |
| WASD or arrow keys | Move (hold Shift to run), or click where you want to go |
| E (or Space, Enter) | Use the world: doors, seats, beds, pickups, shop staff, Rhea |
| 1 / 2 | Talk to your founders by name (founders only) |
| N | Show or hide the side map and mission markers |
| P or Tab | Phone: goals, company, offers, Waymore, Zillo, DoorDosh, map |
| M | Full map |
| T | Chat with real players nearby |
| V | Get in or out of your own vehicle |
| Cmd+S (or Esc -> Save) | Save now (the game also autosaves often; look for "Saved" under the clock) |

Building your product is a short coding mini-game. A clean round gives more progress. Higher
engineering level makes each build round faster.

## Run it from source

Needs [Bun](https://bun.sh).

```sh
bun install
bun run dev        # http://localhost:5281 (Vite) with the world server on 5282
bun test           # city integrity, NPCs, economy, server guard rails
bun run build      # dist/client
bun run serve      # the server alone, serving dist/client on $PORT (default 3000)
```

The world is saved to `data/world.db` (SQLite). Characters belong to a random key the browser keeps
in localStorage: no sign-in, and Community can frame the game.

### The Mac app

`Founder Mode.app` opens the game in its own window, with no terminal and no browser. It starts the
same server on a fixed local port, keeps one process tree, and stops the server when you close the
window. Its world is saved in `~/Library/Application Support/Founder Mode/data`. `bun run dev`
uses the same save folder on a Mac.

## Credits

All music and sound effects are synthesised in the game code and are licensed CC0 1.0 (public
domain). The typeface is Pixelify Sans (SIL Open Font License 1.1). See [CREDITS.md](CREDITS.md)
for the full list.

```sh
bun run app:build   # writes Founder Mode.app here, and in build/app/mac-arm64
bun run app         # run the app from the source tree (needs a build first)
```

`bun run dev` is unchanged and still the way to test in a browser.

### The model

Characters, the idea judge, launches, campaigns, planning meetings, social posts and the court are
voiced by DeepSeek V4.1 Flash through the Freebuff API (`https://freebuff.com/api/v1/paid/chat/completions`,
model `deepseek-v4.1-flash`, routed to Luminal). Set one environment variable on the server:

- `FREEBUFF_API_KEY`: a Freebuff API key (`fb_live_...`) from freebuff.com/account/api.
- `DEEPSEEK_API_KEY` (optional): DeepSeek's own API, tried if the Freebuff API fails.

With a model, a person speaks first when you walk up to them (about the place, the hour, the news and
what they remember of you), and what strangers say as you pass is rewritten every eight minutes from
the latest headlines and companies.

With neither, every character and judge runs on built-in rules, and the game is fully playable.
The server caps model spend at $150 a UTC day, 16 calls at once and 600 a minute; each player gets
20 calls a minute and 600 a day. The model only proposes: every amount it offers is clamped by
the server to what that character could really do (an angel with $25K-$250K checks never writes
a billion, whatever the player types).

### Deploy (Render)

The `Dockerfile` builds the page and bundles the server. On Render: a Docker web service with
root directory `templates/pixelworld`, health check `/healthz`, one instance, and a persistent disk
mounted at `/app/data` (the world lives there; without a disk it resets on every deploy). Set
`FREEBUFF_API_KEY` as a secret. Never add `X-Frame-Options` or a `frame-ancestors` CSP: Community
plays the game in a frame.

## How it's built

```
src/engine/          the engine: knows nothing about San Francisco
  art/pix.ts         a pixel buffer and every drawing primitive (no DOM)
  art/people.ts      people from a Look: four directions, walk cycle, sitting, swimming
  ground.ts          outdoor ground from vector shapes (land, parks, streets) painted per pixel
  room.ts            indoor maps: a builder and the floor and wall painter
  render.ts          chunked ground, y-sorted sprites, night lights, fog, name tags, bubbles
  actors.ts input.ts path.ts types.ts math.ts
src/worlds/sf/       the San Francisco world
  geo.ts             the real coastline, parks, neighbourhoods and named streets (lat/lon)
  city.ts            builds a region from a spec: street grid, landmarks, a building on every block, props
  peninsula.ts       the second region: Palo Alto, Stanfurd, Sand Hill Road, Menlo Park, Mountain View
  regions.ts         lookups across regions
  places.ts          what buildings are (cafes, VC firms, hacker houses, parody big-tech HQs...)
  interiors.ts       a layout for every kind of place
  maps.ts units.ts   every map by id; apartments and office suites to rent
  npcs.ts people.ts  who people are, crowds per company, keys that rebuild anyone
  sim.ts story.ts    the startup economy and the storyline
  items.ts events.ts everything with a price; the daily networking events
  art/               props, furniture, vehicles, buildings and landmarks (see art/ART.md)
src/shared/          the clock, the saved state, the wire protocol
src/client/          the game loop and the React HUD, dialogs, phone and panels
server/              the shared world (world.ts), every action (actions.ts), the model (ai.ts, prompts.ts)
scripts/artboard.ts  renders art and map regions to PNG without a browser
```

Everything is drawn in code. `bun scripts/artboard.ts objects|vehicles|buildings|people|overview|map x y w h`
writes PNGs to look at.

### Making another world

A world is a module like `src/worlds/sf`: it supplies maps (`GameMap`: a ground painter, walkable
cells, placed objects, doors, NPC spawns), object kinds (`ObjectKind`: a footprint, a sprite painter,
what using it does) and its rules. The engine draws, moves people, finds paths and handles doors.
Add a building kind in `places.ts`, a layout in `interiors.ts`, a prop or piece of furniture in
`art/`, an NPC role in `npcs.ts`, a story step in `story.ts`.

## What's in the city

Neighbourhoods from the Presidio to Bayview and the Sunset to the Embarcadero, each with its own
buildings, rents and industries; Golden Gate Park (with the bison), Dolores Park (with the dogs),
Ocean Beach bonfires, Twin Peaks, Lands End, Crissy Field, the Golden Gate and Bay bridges,
Alcatraz by ferry, Treasure Island. Landmarks: Sellforce Tower, the Transamerica Pyramid, the
Ferry Building, City Hall, Coit Tower, the Palace of Fine Arts, Sutro Tower, the Bay Ballpark, the
Chaise Center, Moscone, SFMoMA, the Transit Center's rooftop park, the Hall of Justice (court and
jail), Why Combinator, the Longterm Exchange. BART, Caltrain, ferries, Lemon scooters, Bay Wheelz
bikes, Waymore robotaxis, your own car. Coffee shops, taquerias, fine dining for investor dinners,
bars, gyms, climbing gyms, coworking, banks, law firms, marketing agencies, recruiters, factories,
shipping companies at the port, fish markets, Fjord for furniture, the Pear Store, Patagucci.

The Peninsula, by Caltrain or a $95 Waymore: University Ave in Palo Alto, the Stanfurd campus (its
tower, the Main Quad, CS and the business school, students to hire), Sand Hill Road's venture firms and
the Rosebud bar, Facespace in Menlo Park, Gargle in Mountain View. Traffic drives the straight stretches of every street near you in the
right-hand lane: cars, Waymores and buses keep their distance, stop for you and turn at the ends;
cable cars ride the tracks on Powell and California.
