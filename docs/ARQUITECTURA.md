# Streets of Rosario: houses, traffic lights, petrol stations and bars

## Houses of each neighbourhood

`client/src/game/realWorld/houses.ts` decides what kind of house every low building is, and `facadeMesh.ts` /
`facadeShader.ts` build it. The map gives the outline of each of the city's buildings (Overture, OpenStreetMap), but for
nine out of ten neither their height nor their style: **the mix of each neighbourhood is our reading of its history, not
a survey**, and a given address will not match the real house.

| Kind | What it looks like |
| --- | --- |
| `chorizo` | Italian front on the pavement line: one storey of 4.7 m, narrow tall openings, pilasters, cornice, balusters, door to one side |
| `petit` | Town house of two or three floors in imitation stone, slate mansard |
| `racional` | Plain render, a long slab over the windows, roller blinds |
| `chalet` | Red tiled gable (or a skirt of tiles), stone foot, chimney |
| `ingles` | Railway brick, light lintels, sheet or tile gable |
| `obra` | Built by its owners: bare brick or render, upper floor unfinished, barred windows, irons waiting for the next floor, tank |

Shares by group of neighbourhoods are in `MIXES`; which neighbourhood belongs to which group, in `BARRIOS`. Limits are the
city's own (`docs/BARRIOS.md`). What the sources say:

- Italian builders shaped the fronts of the *casa chorizo*: [Museo de la Memoria Gringa](https://www.fhuc.unl.edu.ar/portalgringo/museoaltrocche/fotos_casa_italianizante.html), [RosarioEsMás](https://www.rosarioesmas.com/page/noticias/id/155/title/La-inmigraci%C3%B3n-italiana-y-la-arquitectura-rosarina).
- Fisherton was laid out from 1888 for British railway staff: [tripin.travel](https://tripin.travel/fisherton-rosario/).
- Acindar has red tiled gables, 1957 and 1976: [La Capital](https://www.lacapital.com.ar/la-ciudad/acindar-el-barrio-que-una-aceria-fundo-como-una-gran-familia-n10250466.html).
- Echesortu began with the Jewell brothers' houses for railway employees: [Conclusión](https://www.conclusion.com.ar/la-ciudad/barrio-echesortu-una-ciudad-de-gran-corazon-dentro-de-rosario/07/2023/).

No source was found for the other neighbourhoods; their mix is an estimate.

## Traffic lights

`tools/worldgen/signals.mjs` puts the city's 903 official corners with lights ("Esquinas semaforizadas", Municipalidad de
Rosario, ODC-By) on the street network: 815 fall on a crossing of our map. `world/signals.ts` is the clock (green 24 s for the
bigger street and 17 s for the other, amber 3 s, all red 1.4 s, red with amber before the green), shared by the lamps
(`TrafficLights.tsx`) and by the drivers (`redAhead`). The timings are ours: the city does not publish them.

## Petrol stations

`tools/worldgen/fuel.mjs`: every station OpenStreetMap has inside our map, 90, with the real outline of the canopy where it is
mapped (69), and the shop. The other canopies are a clean rectangle at the right address. Company colours and plain lettering, no logos.

## Bars and restaurants

`tools/worldgen/venues.mjs`: 619 places with their name on the wall they have in the city, from OpenStreetMap and the
[catalogue of notable bars](https://puntobiz.com.ar/negocios/uno-por-uno-la-lista-de-bares-y-bodegones-notables-de-rosario-202441910380).
Fronts are made up from the kind of place, except for what is written about: the
[eight-metre guitar](https://www.impulsonegocios.com/asi-es-el-nuevo-rock-fellers-abre-este-mediodia-imagenes-exclusivas/) of Rock & Feller's,
and the *fileteado* sign and iron pergola of Bar Blanco and the orange sign of El Rosarino
([La Capital](https://www.lacapital.com.ar/la-ciudad/los-nueve-bares-historicos-mas-antiguos-rosario-que-siguen-funcionando-n10124748.html)).
No open photographs of the other fronts were found.
