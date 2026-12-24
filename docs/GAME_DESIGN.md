# GAME_DESIGN

Source of truth for gameplay rules: factions (La Fiebre red/black, Los Guerreros blue/yellow, fictional and configurable), painting/territory, economy, progression. Starting resources: 10 L paint, 1000 currency, basic shirt, basic flag. Virtual currency is never redeemable; no gambling or paid randomisation; no pay-to-win territory.



## Factions and rivalry
The two factions are *inspired by* Rosario's football rivalry (Newell's Old Boys: red/black; Rosario Central: blue/yellow) but stay **fictional**: La Fiebre (red/black) and Los Guerreros (blue/yellow). No real club names, crests or logos. Each has a stadium district.

## NPC population (design brief, corrected 2026-12-23)
- The city has thousands of NPCs. **Only 20%** are club fans wearing a faction's colours (split evenly between La Fiebre and Los Guerreros). **80% are ordinary citizens** in everyday clothes, with no faction.
- Fans are barras bravas (hooligans). Fans are mostly found around **their own stadium**, and also in random neighbourhoods.
- **Assumed parameters** (all in `client/src/game/npc/population.ts`, `DEFAULT_POPULATION`): fanShare 0.2; hooliganShare 1 (all fans are barras); stadiumShare 0.5 (half of each club's fans near their stadium, 60 m radius; the rest roam neighbourhoods). Adjust there if the intent differs.
- `planPopulation(seed, total, anchors)` is a deterministic spawn plan (tested). Not yet rendered: needs stadium anchors (Phase 2) and the NPC avatar/AI. Citizen NPCs need varied clothes and skin/hair so the crowd looks natural.
- Gameplay tone: rivalry and territory (painting, walls, banners) plus arcade street violence, decided by the owner on 2026-12-24: fist fights, run-overs, ragdolls and blood, GTA-style. No guns yet.

## Fights and run-overs (2026-12-24)
- The player punches (F, left click with the mouse captured, or 👊 on touch). Jab and cross alternate; the cross hits harder. Punches turn towards and step into the nearest pedestrian ahead (or anyone within 1.8 m), so fights work on a phone.
- Pedestrians have 34 health (about three punches). A hit pedestrian flinches, then fights back or runs: fans fight back 80% of the time, citizens 40%. Fans of the victim's club within 10 m join in (at most three on the player); some bystanders run.
- Rival fans within 18 m of each other near the player start brawls; now and then two citizens standing close do too. NPC fights end in a knockout.
- A car at more than 3.5 m/s (about 13 km/h) sends a pedestrian flying as a ragdoll and loses some speed; slower, it just shoves them.
- Knocked-out pedestrians lie in a blood pool for up to 40 s and return to their route 60 s later.
- The player has 100 health and regenerates after 5 s without damage. At zero: "TE DESMAYASTE", then they wake up at the spawn point with full health and the fighters calm down.
- Not yet: police or wanted level, weapons, injuries from falling, multiplayer authority (damage must move to the server when multiplayer arrives).
