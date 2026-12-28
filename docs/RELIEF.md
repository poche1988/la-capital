# Relief, bridges and groves

Rosario stands on a plateau about 25 m above the sea that drops to the Paraná (about 4 m) in a ravine, and the Circunvalación crosses the avenues on bridges with ramps and loops. This page covers how both are built, and how the big parks are planted.

## The idea: a flat world, drawn on the hill

Game logic, physics and streaming use **flat** coordinates: `y` is the height over the ground of the place, and the physics ground is still one half-space at 0. The relief is added when drawing: the vertex shader of every material raises each vertex by the ground height at its (x, z). Walkers, cars, trees, shadows and effects follow the hill without knowing about it.

- `client/src/world/relief.ts`: loads `relief/relief.bin` and answers `reliefAt(x, z)`, in metres from y = 0 (25 m above the sea). A sample every 25 m, and every 5 m in the 615 rough sectors. Without the file the city is flat and still plays.
- `client/src/game/realWorld/reliefWarp.ts`: the same function in GLSL, inserted in three's shader chunks (colour and shadow passes), and the frustum test, which must use the drawn height.
- `client/src/game/gpu/reliefNodes.ts`: the twin for Ultra (WebGPU), through `NodeMaterial.setupPosition`.
- `drape.ts`: cuts ground triangles along the cells of the relief, so that streets, lawns and landmark models lie on the surface instead of cutting through it.
- `buildingLevel.ts`: buildings stay level. They stand at the highest ground of their plot, on a base that reaches the lowest.
- Level pieces (buildings, bridges, the river) carry the attribute `aLift`, which replaces the ground height. In WebGL their materials also need the define `RELIEF_LEVEL`, and their meshes `customDepthMaterial={levelDepth}`; the WebGPU path only looks at the attribute.

New code: keep working in flat coordinates. Only use `reliefAt` for something that needs the drawn height, such as the camera or the shape of a level piece.

## Heights

`tools/worldgen/relief.py` starts from the Copernicus GLO-30 surface model, which includes roofs and crowns. It takes the lower of an opening that removes anything narrower than 150 m and a low percentile of a 600 m window, then smooths. The river is level at 4 m, and the bank follows the mapped shoreline. The bed goes on under it, 1.5 m deep by the shore and up to 7 m further in. Creek mouths that open into the river are lowered to its level ([GAMEPLAY.md](GAMEPLAY.md) covers what water does). The Monumento, Parque de España and the Anfiteatro have levelled ground.

## Bridges

OpenStreetMap says which roads are bridges and what passes under them, not how high they are. `tools/worldgen/bridges.py` works the heights out:

1. Every deck clears what it crosses: road, railway or water.
2. From there the road comes down along the network at the slope of its class, through ramps and loops; streets that pass below stay on the ground.
3. Heights are smoothed. The steepest stretch of the Circunvalación comes out at 8.4 %.

Result: 211 bridges, 357 crossings and 518 raised stretches of road. Output:

- `client/public/relief/bridges/<sector>.bin` (160 sectors, 12 MB, 4–5 MB compressed): decks, piers, parapets, banks, markings and lamps, in drawn heights. `Bridges.tsx` streams them with the sectors.
- `client/src/game/realWorld/bridges.json`: the raised stretches with their heights, and which 5 m cells are covered.

In play, `floorAt(x, z, y)` gives the surface under something at height `y`, so one can be on a deck or under it. The player walks on trimesh colliders. Cars follow `floorAt` with their slope and only collide with the parapets. Traffic takes its height from the road (`Street.ys`).

## Groves

`GROVES` in `trees.ts` sets tree spacing, clearings and height for each named park or square: Urquiza, Hipólito Yrigoyen, Regional Sur, Alem, Bandera, España, Scalabrini Ortiz and the rest. Parque Independencia has its own layout (`park.py`), with 6,074 trees instead of 1,358. No tree stands on a street, a path, a building or a bridge bank.

## Regenerate

From `tools/worldgen`, in this order (they read the ignored `cache/relief` and the built map):

```
uv run --python 3.13 --with rasterio --with numpy --with scipy --with pillow python relief.py
uv run --python 3.13 --with numpy --with scipy --with shapely python bridges.py
```

`bridges.py` needs the heights of `relief.py`. Publish `relief/` with every release.

## Limits

- The source has a 30 m grid: the shape of the ravine is right, small steps and walls are not there. The IGN's 5 m model would be better but needs a request to the institute.
- Bridge heights are estimates from clearances, not surveys.
- No census of the trees in the parks was found. Densities are estimates; the municipal census only counts street trees.
- Pedestrians do not use the footbridges. Some medians keep thin slivers of grass between ramps.

## Tests

`relief.test.ts` checks the drop at the Monumento and Urquiza, joints between sectors, draping, level buildings, bridge files, continuous heights and slopes, and being on or under a deck. `trees.test.ts` and `roadGraph.test.ts` cover the groves and the ramps.

## Sources

- Copernicus DEM GLO-30: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
- OpenStreetMap contributors, ODbL.
