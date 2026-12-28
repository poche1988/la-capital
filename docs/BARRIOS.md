# Neighbourhoods

Informal settlements, Fonavi estates, painted walls, danger, street life and dogs.

## Settlements and estates

`tools/worldgen/barrios.mjs` writes `client/src/game/realWorld/barrios.json`; its header lists the inputs. It holds 78 outlines of settlements with their registered number of homes (Villa Banana among them), the Fonavi estates and the names of the neighbourhoods. The name of the place shows on the HUD when the player enters it (`ui/ZoneName.tsx`).

- **Outline and position** are the registered ones. The ground follows the city's relief.
- **Homes** (`villaHouses.ts`, `villaProps.ts`) are placed by rule inside the outline, among the buildings OpenStreetMap knows: bare brick, sheet roofs held down with weights, water tanks, narrow passages. They are not a survey of real houses.
- Only settlements inside the generated city are in the game. The island settlement of El Espinillo and the Refinería area, rebuilt since the register, are left out.

These are places where people live. The game shows homes, families and football there too, and names no real person.

## Danger

`dangerAt(x, z)` goes from 0 to 1: settlements 1, estates 0.85, other neighbourhoods up to 0.4, the centre 0.08. It sets how often the motochorros come and how many, the share of thieves on the street, and the packs of strays.

## Painted walls

`murals.ts` draws 24 designs on one atlas. Each block belongs to one of the two clubs, more often to the one whose ground is closer (`clubAt`). Walls and lamp posts use nicknames and colours only. The clubs' registered names and crests stay out, as CLAUDE.md asks.

## Street life

`game/social` puts kickabouts, mate circles and families in the parks. Everybody is instanced and only exists near the player.

`game/dogs` has French bulldogs and dachshunds on the lead, strays that sleep, wander, greet and chase motorbikes and bicycles, and police shepherds that get out of a stopped patrol car from two stars. Dogs find their way round houses with a short grid search (`route.ts`), made only when the straight line is blocked. Hitting a dog only scares it away.

## Tests

`villaHouses.test.ts`, `social.test.ts` and `dogs.test.ts`.

## Sources

- [RENABAP, national register of popular neighbourhoods](https://www.datos.gob.ar/dataset/habitat-registro-nacional-barrios-populares), through [OpenDataCordoba/barrios](https://github.com/OpenDataCordoba/barrios). Its licence is not confirmed: see ASSET_LICENSES.md.
- Names and estates: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL)
- Villa Banana: [enREDando](https://www.enredando.org.ar/?p=11040), [Rosario/12](https://www.pagina12.com.ar/diario/suplementos/rosario/18-43938-2014-05-11.html), [La Capital](https://www.lacapital.com.ar/opinion/la-urbanizacion-villa-banana-es-un-sueno-sus-vecinos-y-un-hito-todo-rosario-n2665928.html)
- Painted walls: [La Capital](https://www.lacapital.com.ar/la-ciudad/recrudecieron-la-ciudad-las-pintadas-newells-y-central-n2559769/amp)
