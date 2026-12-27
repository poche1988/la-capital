# Graphics handoff

Read [GRAPHICS_OVERHAUL.md](GRAPHICS_OVERHAUL.md) first. This page lists what is left.

## Not done

- **Terrain.** The park is flat. No elevation or shaped lake bed.
- **Shadows and light.** One shadow map that follows the player. No cascades and no baked light.
- **Architecture, vehicles and characters.** Untouched in this pass.
- **Night.** Park lamps do not light their surroundings. The original had the same limit.
- **Textures.** JPG and PNG. KTX2 would lower GPU memory use.
- **Trees.** Levels switch without a crossfade, and the distant image has one viewing angle. EZ Tree was not tried.
- **Traffic lights.** None. Zebras are visual only, and drivers do not yield at them.

## Known defects

- The player can walk on the lake.
- Small tan triangles remain where some park paths end, visible south of the avenue crossing.
- Wide bare-earth verges run along several park streets.

## Suggested order

1. Reduce `updateMatrixWorld`: freeze matrices of static objects and reuse vehicles instead of mounting them.
2. Lake collision and shore terrain.
3. Cascaded shadows on high, with a measured budget.
4. Lamp light at night, then facades and vehicles.

## Working rules

- Measure by alternating both versions on the real GPU. A single run is noise.
- `polygonOffset` order on the ground: land -1, sidewalk -2, asphalt -3, paint -5, lamp pools -6.
- Ultra uses node materials and ignores `onBeforeCompile`. Shader changes need a version in `client/src/game/gpu`.
- The owner's reference image was mentioned in the brief but never received.
- El Coloso and the Gigante de Arroyito must not be restyled without asking.
