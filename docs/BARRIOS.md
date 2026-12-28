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

`murals.ts` draws 40 designs on one atlas (16 for each club, 8 for the neighbourhood), with the drawings of `muralFigures.ts`. `clubZone(x, z)` says whose streets these are and how strongly: red and black around Parque Independencia and from there to the south and west, blue and yellow around the ground in Arroyito and the whole north. The centre is nobody's and the border is mixed. In the zone of a club about half of the low walls are painted, and most lamp posts. One painted wall in six carries nothing but the shield of the club (`crest.ts`): the invented one of the stands, halved with "NOB", and its counterpart in blue and yellow stripes with "CAR". The clubs' registered names and real crests stay out, as CLAUDE.md asks. The 1993 shirt on the number ten carries the word YAMAHA in plain letters at the owner's request, without the trade mark's logo. Beside a ground (`guardOf`, full up to 450 m and gone at 950 m) the rival writes nothing.

What the walls say is mostly for the other side, and it is what supporters really use:

| On the wall | What it is about | Source |
| --- | --- | --- |
| Sin aliento, parlantes, the crossed-out loudspeaker, "aliento sí, parlantes no" | Red and black say the shouting of the other end came out of loudspeakers. Edgardo Bauza called it a lie. | [Revista LIS](https://dialnet.unirioja.es/descarga/articulo/5837711.pdf), [Rosario Nuestro](https://www.rosarionuestro.com/sostengo-que-lo-del-mote-sin-aliento-es-una-mentira-de-los-hinchas-de-newells) |
| Secanucas | Somebody who does menial favours for the powerful; about the 2025 league title. | [Jot Down](https://sport.jotdown.es/2026/01/16/secanuca-la-palabra-del-ano-en-el-futbol-argentino/), [Radio Gol](https://www.radiogol.com.ar/destacadas/d1/del-festejo-de-central-al-zarpazo-de-coccaro-estallaron-los-memes-tras-el-dramatico-final-del-clasico-rosarino-226421/) |
| 23-5-2010 | Relegation of the blue and yellow. | [Wikipedia](https://es.wikipedia.org/wiki/Club_Atl%C3%A9tico_Rosario_Central) |
| The ten in the 1993 shirt | Maradona played for the red and black in 1993. | [La Capital](https://www.lacapital.com.ar/ovacion/maradona-y-newells-una-historia-intima-n2625958.html) |
| Pecho frío, the penguin, hijo eterno, +18 | The coach of the red and black complained of his own quiet crowd in 1987; the leaflets dropped from a paramotor in March 2024 carried the penguin and the +18. | [Ser Argentino](https://www.serargentino.com/gente/como-hablamos/de-donde-viene-la-expresion-pecho-frio), [442](https://442.perfil.com/noticias/futbol/la-increible-e-ingeniosa-cargada-de-central-durante-el-partido-de-newells.phtml) |
| 23-11-97, el día del abandono, canalla 4 frío 0 | The 4-0 that ended early because the rival had too few players left. | [Urgente 24](https://urgente24.com/eternals/el-dia-del-abandono-cuando-rosario-central-fulmino-a-newells), [442](https://442.perfil.com/noticias/futbol/gastada-a-newells-el-polemico-mensaje-de-central-en-medio-de-la-pandemia.phtml) |
| La palomita, 19-12-71 | Aldo Poy's diving header in the semifinal. | [La Nación](https://www.lanacion.com.ar/lifestyle/50-anos-de-la-palomita-de-poy-el-rito-canalla-que-socava-la-grieta-mas-profunda-de-la-ciudad-de-nid17122021/) |
| El padre más antiguo | The club's own post after the derby of 2023. | [TNT Sports](https://tntsports.com.ar/ligaprofesional/cargada-rosario-central-newells-clasico-padre-mas-antiguo-17-20230930-0156.html) |
| El Che | A supporter of the blue and yellow, painted all over the city. | [442](https://442.perfil.com/noticias/opinion/2017-08-06-549323-la-guerra-de-las-brochas.phtml) |
| Acá manda… | The phrase of the war of paint between the two. | [La Capital](https://www.lacapital.com.ar/la-ciudad/la-guerra-pintadas-los-colores-newells-y-central-ya-se-expande-toda-la-ciudad-n10101555.html) |

Threats, and insults about origin, sexuality or gender, are also part of the real thing and were left out.

## The two clubs in the street

- **Clothes** (`player/clubKit.ts`): halves in red and black, stripes in blue and yellow, or a dark hooded top. The crest on the chest is invented.
- **Supporters** walk all over the city: about 12 % of the people, over 40 % in the zone of their club. They keep the peace, though they defend themselves and their own.
- **The lads on the corner** (`social/gatherings.ts`, `social/barra.ts`): four men with a flag, and sometimes a bass drum, on the pavements of their zone. They recognise the shirt of the player within 20 m. Their own get a cheer. A rival is shouted at first, and attacked by one or two of them if they stay. Without a shirt nobody recognises the player, a drawn gun keeps them away, and painting in front of them is not forgiven. Beside their ground there are more groups, they notice from 32 m and whoever stays gets several of them.
- **Their walls** (`social/defend.ts`, applied in `combat/StreetFights.tsx`): in the streets of a club nobody paints the colours of the other. They shout, and one to two and a half seconds later the lads and the supporters within 24–50 m go for the painter, up to four at once. Near the ground two more come running if the street was empty. A blow stops the can, and whoever is knocked out finds the paint covered.
- There are 40 seconds of peace when the game starts and after being knocked out.

- **Their own** (`social/allies.ts`): when the police, the other club or a gunman goes for the player, the lads and supporters of the player's club within 38 m run over and take them on: two anywhere, three in their own streets, four near their ground, where two more come if nobody was in sight. An attacker who is hit turns on whoever hit them and goes back to the player afterwards. It works the same for either club.
- **Songs**: beside their ground a group sings now and then ([AUDIO.md](AUDIO.md)).

## Limits and names

`limits.json` holds the outline of every neighbourhood as the city draws it, and `nameAt(x, z)` looks a place up: settlement first, then neighbourhood. The HUD shows the name on crossing the line. Written by `tools/worldgen/limits.mjs` from two layers of the Municipalidad de Rosario ([popular names](https://datosabiertos.rosario.gob.ar/dataset/identidades-barriales), [official neighbourhoods](https://datosabiertos.rosario.gob.ar/dataset/barrios)), under the Open Data Commons Attribution License.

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
