# Water, vehicles, flight, radio and body: the San Andreas rules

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

`world/spots.json` holds 12 ramps and 10 workshops, placed by `tools/worldgen/spots.mjs`: the ramps on open ground away from streets, the workshops at the end of alleys. Both the workshops (T) and the paramotor (P) are on the map. A workshop repairs and repaints the car and clears the stars, as Pay 'n' Spray does, but not with police watching.

From three stars the police close the street ahead with two patrol cars across it.

## Bicycles

Three kinds: a mountain bike, a beach cruiser and the city's public bicycle (`vehicle/bikeSpecs.ts`, geometry in `bikes.ts`). They use the motorbike's physics with a speed limited by the legs: 6.4 m/s easy, 11.2 m/s with Shift, which uses stamina. They have no engine, never burn and cannot lift a wheel.

`world/stations.json` holds 90 docks of the public bicycles at their real places (`tools/worldgen/stations.mjs`). They are green dots on the map. Two more bicycles stand by the café of the Laguito.

## Paramotor

It waits by the café of the Laguito (`fly/`). E straps it on, running with W inflates the wing and takes off, W climbs, A/D turn, S brakes, Shift dives. The brakes soften the landing; held too long they stall the wing. Landing on water leaves the player swimming without the gear, and the paramotor is back at its place later. The flight model is `glider.ts`, pure and tested.

## Radio

Inside a vehicle, R and T change between ten real stations of Rosario, live (`audio/stations.ts`, `audio/radio.ts`). The last stop of the dial is silence. The browser plays the station's own public stream; nothing is recorded, passed on or stored. If the addresses of a station stop answering, a new one is looked up in the open directory radio-browser.info. The name shows for a few seconds when it changes, also when there is no signal; on phones 📻 moves to the next station, and the menu has both directions. Bicycles have no radio.

**Phones and tablets** (`audio/unlock.ts`): Safari only allows sound from a finished touch and silences Web Audio with the ring switch, so sound starts on `touchend` or `click`, the page declares itself a media player, and the context is resumed after a call.

## Jumping, climbing and fighting

- **Jump** (`player/jump.ts`): 1.07 m holding Space, 0.4 m with a tap. A press just before landing or just after leaving an edge still counts.
- **Climb**: Space in front of a ledge between 0.4 and 2.35 m high climbs it. In the air the hands grab the ledge, so a wall of about 3 m can be climbed with a jump.
- **Combination** (`combat/moves.ts`): jab, cross and kick; running, a flying kick. Kicks knock people down and get through a guard.
- **Guard and dodge**: X or the right button covers up, and a guard raised at the last moment parries. With Space it dodges.
- **Other people** (`combat/brawler.ts`): they keep their distance, circle, come in one or two at a time, throw one to three blows and get out. The better ones cover up or step back. Beaten ones run away.

## What the player holds

Keys 1 to 5, Q to go round them, or the bar on the screen: hands, revolver, knife and two spray cans (`combat/tools.ts`). The cans carry the colours of the player's club: red and black for Logo, blue and yellow for Chori.

- **Knife**: about twice the damage of a punch, a guard does not stop it, and it brings the police.
- **Spray cans** (`combat/Graffiti.tsx`): hold the left button or F to paint freehand on walls and ground, up to four metres away. Held still, the paint runs. Patrols that see it react. The paint lasts until the page is closed and only this player sees it: it gives no points or money. Shared paint has to be decided by the server.
- In water, at the wheel or in the air the hands are busy, and the same thing is back in them afterwards.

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
| F or left click | punch and kick |
| X or right click | guard; with Space, dodge |
| Space | jump or climb |
| 1 – 5, Q | choose what to hold |
| R / T | in a vehicle, next and previous station |

On touch screens the same actions use the buttons on screen (see the README) and vehicles can be steered by tilting the phone.

## Limits

- Skills are kept in this browser and stunts only give points. In multiplayer the server must own skills, damage and any reward. No money is paid.
- Not done: shooting from a moving vehicle, police helicopter, boats, and weight or muscle.
- People other than the player do not swim: thrown into water, they stay on the bed.
- The sound fix for iPhone and iPad follows Safari's documented rules and was not tried on a real device.
- Depths are invented. No survey of the river or the lagoons was used.

## Tests

`waterField.test.ts`, `floating.test.ts`, `physics.test.ts`, `swim.test.ts`, `skills.test.ts`, `bikes.test.ts`, `glider.test.ts`, `jump.test.ts`, `fighting.test.ts`, `tools.test.ts` and `radio.test.ts`.

## Sources

- Handling: [MTA wiki, handling properties](https://wiki.multitheftauto.com/wiki/Template:Handling_Properties)
- Vehicle health: [open.mp](https://open.mp/docs/scripting/resources/vehiclehealth), [Grand Theft Wiki](https://www.grandtheftwiki.com/Vehicle_Damage)
- Swimming and lungs: [Grand Theft Wiki](https://www.grandtheftwiki.com/Swimming), [GTA Wiki](https://gta.wiki/w/Lung_capacity)
- Stamina and skills: [Wikibooks](https://en.wikibooks.org/wiki/Grand_Theft_Auto:_San_Andreas/Basics/Stats), [StrategyWiki](https://strategywiki.org/wiki/Grand_Theft_Auto:_San_Andreas/Stats), [GTA Wiki](https://gta.wiki/w/Stamina)
- Stunts: [GTA Wiki](https://gta.wiki/w/Stunting)
- Police and workshops: [wanted level](https://gta.wiki/w/Wanted_Level_in_GTA_San_Andreas), [Pay 'n' Spray](https://gta.wiki/w/Pay_%27n%27_Spray)
