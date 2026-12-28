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

`murals.ts` draws 24 designs on one atlas. `clubZone(x, z)` says whose streets these are and how strongly: red and black around Parque Independencia and from there to the south and west, blue and yellow around the ground in Arroyito and the whole north. The centre is nobody's and the border is mixed. In the zone of a club about half of the low walls are painted, and most lamp posts. Walls and lamp posts use nicknames and colours only. The clubs' registered names and crests stay out, as CLAUDE.md asks.

## The two clubs in the street

- **Clothes** (`player/clubKit.ts`): halves in red and black, stripes in blue and yellow, or a dark hooded top. The crest on the chest is invented.
- **Supporters** walk all over the city: about 12 % of the people, over 40 % in the zone of their club. They keep the peace, though they defend themselves and their own.
- **The lads on the corner** (`social/gatherings.ts`, `social/barra.ts`): four men with a flag, and sometimes a bass drum, on the pavements of their zone. They recognise the shirt of the player within 20 m. Their own get a cheer. A rival is shouted at first, and attacked by one or two of them if they stay. Without a shirt nobody recognises the player, a drawn gun keeps them away, and painting in front of them is not forgiven.
- There are 40 seconds of peace when the game starts and after being knocked out.

## Street life

`game/social` puts kickabouts, mate circles and families in the parks. Everybody is instanced and only exists near the player.

`game/dogs` has French bulldogs and dachshunds on the lead, strays that sleep, wander, greet and chase motorbikes and bicycles, and police shepherds that get out of a stopped patrol car from two stars. Dogs find their way round houses with a short grid search (`route.ts`), made only when the straight line is blocked. Hitting a dog only scares it away.

## Tests

`villaHouses.test.ts`, `social.test.ts`, `barra.test.ts` and `dogs.test.ts`.

## Sources

- [RENABAP, national register of popular neighbourhoods](https://www.datos.gob.ar/dataset/habitat-registro-nacional-barrios-populares), through [OpenDataCordoba/barrios](https://github.com/OpenDataCordoba/barrios). Its licence is not confirmed: see ASSET_LICENSES.md.
- Names and estates: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL)
- Villa Banana: [enREDando](https://www.enredando.org.ar/?p=11040), [Rosario/12](https://www.pagina12.com.ar/diario/suplementos/rosario/18-43938-2014-05-11.html), [La Capital](https://www.lacapital.com.ar/opinion/la-urbanizacion-villa-banana-es-un-sueno-sus-vecinos-y-un-hito-todo-rosario-n2665928.html)
- Painted walls: [La Capital](https://www.lacapital.com.ar/la-ciudad/recrudecieron-la-ciudad-las-pintadas-newells-y-central-n2559769/amp)
