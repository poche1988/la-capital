# El Coloso (Estadio Marcelo Bielsa)

Model of the stadium and of the club's grounds as they stood in December 2026, with the Lionel Messi tier (20 July 2025) and the pitch-level boxes of the west stand (2025).

Code, all in `client/src/game/realWorld/`:

- `coloso.ts`: stands, upper tiers, roof, boxes, pitch side (pure geometry). `colosoClub.ts`: perimeter fence, gates, members' office, arena, pools, ticket office. `colosoGrounds.ts`: ground surfaces, palms and the mapped features it replaces.
- `colosoNight.ts`: red lighting. `colosoArt.ts`: texture atlas and signs drawn on a canvas. `ColosoStadium.tsx`: materials, night lighting, close-up seats, collider.
- `colosoKit.ts` on top of `stadiumKit.ts`, `stadiumMesh.ts` and `StadiumSeats.tsx`, which are shared with the [Gigante de Arroyito](GIGANTE.md).

Checks: `coloso.test.ts`, and `tools/screens/coloso.mjs`, which walks out by the corners and up to every upper tier in the real game (`node coloso.mjs medium messi` runs one part).

## Orientation and stands

The pitch runs north to south, turned 1.64 degrees. The front line of the stands comes from OpenStreetMap.

| Side | Stand | In the model |
| --- | --- | --- |
| North | Popular Norte ("Palomar") | Lower terrace, red with black. Above it, the **Lionel Andrés Messi** tier: 13 bare precast frames, red to the left and black to the right seen from the pitch, a white "10", crown LIONEL MESSI. Access described below |
| South | Popular Sur | Lower terrace. Above it, the **Diego Armando Maradona** tier: same split, "10", crown DIEGO A. MARADONA |
| East | Platea Este | Lower seats. Above them, the **Maximiliano Rodríguez** tier: club shield in the seats, crown MAXI RODRÍGUEZ, MR11 on the shoulders |
| West | La Visera, "Gerardo Martino" | Seats under the 1929 cantilever roof, fascia with the club's and the stadium's names and a lit shield in its middle, 22 boxes at pitch level, stairs with glazed booths |

Published capacity: Messi 7,000; lower east 3,936; Maxi Rodríguez 2,429; west 5,605; about 49,000 in all.

## Access to the Messi tier

`MESSI_STAIRS` in `coloso.ts`. Two outer stairs (gates 7A west, 7B east) run from the yard straight at the building: black steel, 6.6 m wide in two concrete lanes, mesh on both sides, five flights with 2.5 m landings. They end on the second floor (8.3 m). From there a concrete flight inside, behind the rear columns, climbs one bay towards the centre up to the gallery (12.7 m) and the vomitories.

Heights, width and landings come from the 2026 aerial photograph, with the camera solved from the pitch and the stand (error under 5 pixels); the building's three floors, bays and braces from Cadena 3's photograph of its back. The lowest flights are outside the picture and repeat the visible rhythm; the arch with the gate number at the foot is an addition.

## Night

`colosoNight.ts` works out the red wall washers of the outer faces once and lays them over the building as one additive mesh, so they add no lights to the scene. Layout and strength follow the user's description; no photograph of them was found. The shield on the visor (`BADGE`) is a light box.

## Outside

- **Perimeter:** chain-link mesh with barbed wire on a low black wall and red posts, bars or solid wall, by stretch, with the numbered gates.
- **North-west:** entrance arch, round members' kiosk with its windows, office tower and covered arena.
- **West:** small arena, pool under its white tent, open pool, sheds and court.
- **East:** street front of the Maxi Rodríguez tier (red and black base, tall banners, white doors), ticket office, small football pitches, car park.

Gates are left open so the player can walk in.

## Published, measured, interpreted

- **Published:** names, opening dates, capacities, number of frames of the Messi tier, number and area of the boxes.
- **Surveyed (OpenStreetMap):** pitch, stands, arena and most of the perimeter.
- **Measured from photographs (about 10% error):** all heights, row counts, lettering and floodlight towers (40 m). No published section was found.
- **Interpreted:** exact position of the kiosk and the office tower, layout of the stairs of the Maradona and Maxi Rodríguez tiers, interiors, fence style where no photograph shows it.
- **Left out:** the 24 upper west boxes announced on 3 November 2026; nothing showed them built.
- **"1974" on the lower north stand:** on photographs up to mid 2025, gone from those of 2026. `PALOMAR_1974` in `coloso.ts` brings it back.

## Names

The game uses fictional clubs and no crests (`GAME_DESIGN.md`). The club's name becomes CLUB LA LEPRA, its shield is a drawing of our own with the initials NOB, which the user asked for, sponsors are replaced by the game's own name, and there are no portraits. The names of the stands, which the user asked for, are real.

## Sources

Consulted in December 2026. Photographs were only looked at; none is in the repository or used as a texture.

- OpenStreetMap, way 462624889 and its surroundings (ODbL)
- rosario3.com, lacapital.com.ar, infobae.com, lanacion.com.ar, airedesantafe.com.ar, cadena3.com, 341media.com.ar, conclusion.com.ar, agenciafe.com, cuestiondedesarrollo.com.ar: works, opening, names, capacities
- redboing.com: upper west boxes (November 2026)
- stadiumdb.com, Wikipedia (es, en) and Wikimedia Commons (aerial photograph of 2026)
