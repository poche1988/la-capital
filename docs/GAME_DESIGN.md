# GAME_DESIGN

Source of truth for gameplay rules: factions (La Fiebre red/black, Los Guerreros blue/yellow, fictional and configurable), painting/territory, economy, progression. Starting resources: 10 L paint, 1000 currency, basic shirt, basic flag. Virtual currency is never redeemable; no gambling or paid randomisation; no pay-to-win territory.



## Factions and rivalry
The two factions are *inspired by* Rosario's football rivalry (Newell's Old Boys: red/black; Rosario Central: blue/yellow) but stay **fictional**: La Fiebre (red/black) and Los Guerreros (blue/yellow). No real club names, crests or logos. Each has a stadium district.

## NPC population (design brief, corrected 2026-12-23)
- The city has thousands of NPCs. **Only 20%** are club fans wearing a faction's colours (split evenly between La Fiebre and Los Guerreros). **80% are ordinary citizens** in everyday clothes, with no faction.
- Fans are barras bravas (hooligans). Fans are mostly found around **their own stadium**, and also in random neighbourhoods.
- **Assumed parameters** (all in `client/src/game/npc/population.ts`, `DEFAULT_POPULATION`): fanShare 0.2; hooliganShare 1 (all fans are barras); stadiumShare 0.5 (half of each club's fans near their stadium, 60 m radius; the rest roam neighbourhoods). Adjust there if the intent differs.
- `planPopulation(seed, total, anchors)` is a deterministic spawn plan (tested). Not yet rendered: needs stadium anchors (Phase 2) and the NPC avatar/AI. Citizen NPCs need varied clothes and skin/hair so the crowd looks natural.
- Gameplay tone: rivalry and territory (painting, walls, banners) plus arcade street violence, decided by the owner on 2026-12-24: fist fights, run-overs, ragdolls and blood, GTA-style. Guns were added at the owner's request on 2026-12-27 (below).

## Revolver and thugs (2026-12-27)
- The player carries a six-shot revolver with unlimited spare rounds. Q draws it or puts it away; with the mouse captured, the right button aims over the shoulder (crosshair, slower steps, tighter view) and the left one fires; R reloads, and pulling the trigger on an empty cylinder does too. It goes away when getting into a car.
- Touch: the button with what the player holds opens the choice; the revolver draws it and the punch button becomes FUEGO. A tap shoots the person in front (armed ones first). Holding it aims: the same thumb drags the sights, which lean slightly towards people, and letting go fires.
- Body shots do 38–46 damage (one drops a pedestrian, two a thug or an officer) and a head shot drops anybody. Walls and cars stop bullets.
- Firing near people earns one star; shooting somebody, and above all an officer, much more. Up to four bystanders within 28 m run.
- About 1 in 40 pedestrians is a thug (bald, tattooed arms, black vest) with a gun. They leave you alone until you hit them, fire within 28 m or keep the sights on them for 0.8 s. Then they close to about 13 m and shoot about once a second, worse from afar and at a moving target. They have 60 health and calm down if you drive away.
- Police officers carry a pistol. With one star they use their fists; with two or more, or if the player has the gun out, they draw, close to about 15 m and shoot every 1.6 s for 8–13 damage. They put it away once the player calms down or drives off. Up to six armed officers (three patrols) at once.
- Rules and numbers: `combat/gun.ts` (tested). Hits are decided in the browser; the server must decide them when multiplayer arrives.

## Cars (2026-12-27)
- Traffic uses real models common in Argentina, at their published size and with their recognisable shape, but without badges, logos or brand names on the bodywork. The generic hatchback and pickup are gone.
- Weights in `vehicle/kinds.ts` (`TRAFFIC`) follow the street: taxis and Gol most often; A3, Commander, BJ30 and the closed 4x4 rarely. White, silver and grey are the most common colours.
- Differences are small and arcade-like: the A3 and the Amarok V6 are the quickest, the Kangoo the slowest, pickups slide sooner.

## Traffic (2026-12-27)
- Cars follow the streets, turn at corners (mostly straight on and along the bigger streets), slow down for bends and give way to each other. They do not make U-turns; at the end of a dead end they stop.
- The map does not carry one-way signs. Only the two halves of an avenue get a direction, worked out from their position; other streets run both ways.
- Cars, patrols and motochorros appear out of sight: in the fog, behind a building or outside the picture, never closer than 45 m.

## Motorbikes and motochorros (2026-12-27)
- Two motorbikes, a 110 cc underbone and a 150 cc naked, ride in traffic. E takes one: the player pulls the rider off, swings a leg over and rides. The bike leans into turns and the left foot goes down when it stops.
- Running into something solid at more than 6 m/s, or being hit by a car at more than 2.2 m/s, brings the bike down. Riders come off as ragdolls with the speed they had, and the bike falls on its side and slides as a free body. Damage grows with speed; the player gets up after 1.3 to 3.4 s. E stands the bike up again.
- Motochorros ride in pairs, always in a cap, sports shirt and track pants. One pair at a time: the first about 40 s into the game, then every 75 s at the soonest. Within 24 m they slow down, the passenger fires 3 to 5 shots and they flee. They answer at once when shot at.
- Shooting the driver takes the bike down with both. Shooting the passenger leaves the driver, who runs. Whoever survives gets up, draws a gun and fights on foot.
- Rules and numbers: `vehicle/gang.ts`, `vehicle/moto.ts` (tested).

## Getting in and out, and the aerial camera (2026-12-27)
- The player walks round the car, never through it, opens the driver's door by its handle, grabs the driver by the arm, throws them to the ground, sits and pulls the door shut. Getting out is the reverse.
- V (or **Cámara** on touch) switches to a view from above while driving, higher at speed and looking ahead of the car. It returns to normal on foot.

## Fights and run-overs (2026-12-24)
- The player punches (F, left click with the mouse captured, or 👊 on touch). Jab and cross alternate; the cross hits harder. Punches turn towards and step into the nearest pedestrian ahead (or anyone within 1.8 m), so fights work on a phone.
- Pedestrians have 34 health (about three punches). A hit pedestrian flinches, then fights back or runs: fans fight back 80% of the time, citizens 40%. Fans of the victim's club within 10 m join in (at most three on the player); some bystanders run.
- Rival fans within 18 m of each other near the player start brawls; now and then two citizens standing close do too. NPC fights end in a knockout.
- A car at more than 3.5 m/s (about 13 km/h) sends a pedestrian flying as a ragdoll and loses some speed; slower, it just shoves them.
- Knocked-out pedestrians lie in a blood pool for up to 40 s and return to their route 60 s later.
- The player has 100 health and regenerates after 5 s without damage. At zero: "TE DESMAYASTE", then they wake up at the spawn point with full health and the fighters calm down.
- Not yet: injuries from falling, multiplayer authority (damage must move to the server when multiplayer arrives).
