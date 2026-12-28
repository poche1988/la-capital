# Water, vehicles and body: the San Andreas rules

How water, driving, damage and the player's body work, and which rules of GTA: San Andreas they follow. Only published behaviour and figures were used as a reference; no code, data or assets of that game are here.

## Water

`realWorld/waterField.ts` answers `waterAt(x, z)`: the height of the surface over the ground, the bed and the depth, or null on dry land. It covers the Paraná, its lagoons, the creeks, fountains and the Laguito of Parque Independencia.

- The river has its bed in the relief: 1.5 m deep by the shore, down to 7 m.
- Ponds and narrow creeks lie level with the ground, so their bed is dug by the function: it slopes from the shore to 2.4 m. Fountains are 35 to 80 cm deep. The seam between two sectors is not a shore.
- The city stands on one flat physics plane. Over a sheet of water that plane is left out of the collision query (`HOLE`); otherwise it would carry cars across the pond.

**Vehicles** (`vehicle/floating.ts`). Shallow water slows them down. Deeper, the wheels lose the ground, the engine dies, water gets in, the nose goes down and the car sinks. The driver has the breath of a diver to get out with E. Traffic and patrols do not drive into water. Sunk cars are removed once nobody sees them.

**Swimming** (`player/swim.ts`). Floating costs nothing, swimming fast uses stamina, diving uses breath, and without breath health goes down until the player drowns. `WaterFx.tsx` draws splashes, rings and wakes.

## Vehicles

| Rule | Here | File |
|---|---|---|
| Health | 1000; white smoke under 650, grey under 550, black under 390, on fire under 250 | `condition.ts` |
| Fire | explodes 5.5 s later, hurts and pushes what is near and can set off other cars; water puts it out | `condition.ts`, `bail.ts`, `combat/blasts.ts` |
| Bullets | cost health, burst tyres (the car pulls to that side), and the petrol cap blows it up | `condition.ts` |
| Mass | heavy vehicles push light ones | `shove.ts`, `kinds.ts` |
| Flight | the car leaves ramps and brows with the vertical speed it had; hard landings cost health | `flight.ts` |
| Jumps | a bonus from 41 m long, 4.9 m high or a full turn | `stunts.ts` |
| One wheel | Shift on a motorbike lifts the front wheel, or the rear one when braking; past the balance point it falls | `stunts.ts` |
| Jumping out | E while moving: the player rolls and gets hurt, the car goes on alone | `bail.ts` |

`world/spots.json` holds 12 ramps and 8 workshops, placed by `tools/worldgen/spots.mjs` on open ground away from streets. A workshop repairs and repaints the car and clears the stars, as Pay 'n' Spray does, but not with police watching.

From three stars the police close the street ahead with two patrol cars across it.

## Body and skills

Running flat out uses stamina. Falls hurt from about four metres. Four skills go from 0 to 1000 with practice (`player/skills.ts`): stamina, lungs, driving and motorbikes. Better drivers have more grip, better riders are harder to throw off.

## Controls

| Key | Action |
|---|---|
| E | in motion, jump out; in water, swim out of the vehicle |
| Shift | run or swim fast; on a motorbike, lift a wheel |
| F or left click (held) | dive |
| Space | swim up |
| Tab | skills |

On touch screens the same actions use the existing buttons.

## Limits

- Skills are kept in this browser and stunts only give points. In multiplayer the server must own skills, damage and any reward. No money is paid.
- Not done: shooting from a moving vehicle, climbing and ledges, police helicopter, boats, and weight or muscle.
- People other than the player do not swim: thrown into water, they stay on the bed.
- Depths are invented. No survey of the river or the lagoons was used.

## Tests

`waterField.test.ts`, `floating.test.ts`, `physics.test.ts`, `swim.test.ts` and `skills.test.ts`.

## Sources

- Handling: [MTA wiki, handling properties](https://wiki.multitheftauto.com/wiki/Template:Handling_Properties)
- Vehicle health: [open.mp](https://open.mp/docs/scripting/resources/vehiclehealth), [Grand Theft Wiki](https://www.grandtheftwiki.com/Vehicle_Damage)
- Swimming and lungs: [Grand Theft Wiki](https://www.grandtheftwiki.com/Swimming), [GTA Wiki](https://gta.wiki/w/Lung_capacity)
- Stamina and skills: [Wikibooks](https://en.wikibooks.org/wiki/Grand_Theft_Auto:_San_Andreas/Basics/Stats), [StrategyWiki](https://strategywiki.org/wiki/Grand_Theft_Auto:_San_Andreas/Stats), [GTA Wiki](https://gta.wiki/w/Stamina)
- Stunts: [GTA Wiki](https://gta.wiki/w/Stunting)
- Police and workshops: [wanted level](https://gta.wiki/w/Wanted_Level_in_GTA_San_Andreas), [Pay 'n' Spray](https://gta.wiki/w/Pay_%27n%27_Spray)
