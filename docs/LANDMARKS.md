# Landmarks of Rosario

Original models of the city's best-known buildings, squares and walks. They replace the generated buildings that stood in their place. The two stadiums are separate (`COLOSO.md`, `GIGANTE.md`), and so are the lake, gardens and paths of Parque Independencia (`PARK.md`).

## What is modelled

| Area | Models |
| --- | --- |
| Civic centre | Monumento a la Bandera with the Propileo, Pasaje Juramento and pools; Palacio de los Leones; Cathedral; Correo; Museo Estévez; Palacio Vasallo; Plaza 25 de Mayo; La Bola de Nieve; Aduana; Estación Fluvial; Torre Aqualina |
| Peatonal Córdoba and San Martín | Paving, lanterns, trees, shops along both sides; Jockey Club, La Favorita, Palacio Fuentes, Club Español, Bolsa de Comercio, Palacio Minetti, Plaza Pringles |
| Theatres and houses | El Círculo, La Comedia, Palacio Cabanellas, Casa Fracassi |
| Plaza San Martín | The square, Facultad de Derecho, Sede de Gobierno, Museo de la Memoria |
| Bv. Oroño | Central walk with its tile pattern, two rows of palms, plane trees on both sidewalks, 10 m one-way carriageways |
| Stations | Rosario Norte, Rosario Central, Terminal Mariano Moreno, Mercado del Patio |
| River | Parque de España, MACRO (Silos Davis), Puerto Norte towers, Parque Urquiza amphitheatre and planetarium |
| Parque Independencia | Museo Castagnino and Museo Histórico Provincial (these replace the older park versions) |

## How it works

1. `tools/assets/landmarks/places.mjs`: origin of each landmark and the OpenStreetMap elements it is built from.
2. `node survey.mjs`: footprints, street fronts and the generated buildings to replace, into `survey.json` and `walks.json`. It reads OSM extracts from the git-ignored cache.
3. `blender --background --factory-startup --python build.py -- <names> [--preview] [--no-export]`: runs `models/*.py` with the kit in `kit.py`, writes the Meshopt GLBs in `client/public/landmarks` and `models.json`.
4. `node plan.mjs`: joins both into `client/src/game/realWorld/landmarks.json`. It moves landmark trees off asphalt and leaves out those that do not fit.

Run several `build.py` processes at once only with `--no-export`: they all write `models.json`.

In the client, `landmarkRules.ts` decides what the generated city leaves out:

- `hide`: generated buildings.
- `clear`: grounds with their own surface. Generated trees, benches and lawns go, and paths stop at the edge.
- `floors`: squares and walks at street level. The same, but pedestrians keep using the paths, which are no longer drawn.

`WIDTHS` in `places.mjs` narrows six streets of the old centre, whose surveyed fronts leave less room than the width of their map class.

`Landmarks.tsx` streams each model with its 250 m sector. Parts named `D_*` (mouldings, balusters, glazing bars) are drawn only within 95 m of the building. `hit` is the collision mesh. `landmarkMaterials.ts` maps material names to PBR materials, and stone is floodlit at night.

## Surveyed, measured, interpreted

- **Surveyed (OpenStreetMap):** positions, footprints, orientation, beds and paths of the squares, axis of the walks.
- **Published:** heights of the Monumento and of the Puerto Norte and Aqualina towers.
- **Measured from photographs and aerials (about 10 % error):** other heights, storeys, bays, domes, towers, colours.
- **Interpreted:** the façade of the Sede de Gobierno (no usable photograph found), rear façades and courtyards, exact position of single trees, lanterns and benches, most of the Puerto Norte gardens.

## Known differences

- The ground follows the relief ([RELIEF.md](RELIEF.md)), but the Propileo keeps its 2.8 m podium and the Parque de España walk its 4.4 m terrace with stairs, on levelled ground.
- Interiors are not modelled. Doors do not open.
- Other mansions of Bv. Oroño are still generated buildings: no reliable references were found for them, and inventing them was not wanted.
- The paper-boat sculpture and the Aduana roundabout are left out.
- Shop names on the pedestrian streets are invented.

## Checks

- `client/src/game/realWorld/landmarks.test.ts`: files, hidden buildings, streets left untouched, shops, no tree in a building or on asphalt.
- `tools/assets/landmarks.test.mjs`: known materials, compression, size and triangle budget.

## Sources

Consulted in December 2026: OpenStreetMap (ODbL), Wikimedia Commons categories of each building, Esri World Imagery. Photographs and aerials were only looked at.
