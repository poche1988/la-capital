# GAME_DESIGN

Source of truth for gameplay rules: factions (La Fiebre red/black, Los Guerreros blue/yellow, fictional and configurable), painting/territory, economy, progression. Starting resources: 10 L paint, 1000 currency, basic shirt, basic flag. Virtual currency is never redeemable; no gambling or paid randomisation; no pay-to-win territory.



## Factions and rivalry
The two factions are *inspired by* Rosario's football rivalry (Newell's Old Boys: red/black; Rosario Central: blue/yellow) but stay **fictional**: La Fiebre (red/black) and Los Guerreros (blue/yellow). No real club names, crests or logos. Each has a stadium district.

## NPC population (design brief, corrected 2026-12-23)
- The city has thousands of NPCs. **Only 20%** are club fans wearing a faction's colours (split evenly between La Fiebre and Los Guerreros). **80% are ordinary citizens** in everyday clothes, with no faction.
- Fans are barras bravas (hooligans). Fans are mostly found around **their own stadium**, and also in random neighbourhoods.
- **Assumed parameters** (all in `client/src/game/npc/population.ts`, `DEFAULT_POPULATION`): fanShare 0.2; hooliganShare 1 (all fans are barras); stadiumShare 0.5 (half of each club's fans near their stadium, 60 m radius; the rest roam neighbourhoods). Adjust there if the intent differs.
- `planPopulation(seed, total, anchors)` is a deterministic spawn plan (tested). Not yet rendered: needs stadium anchors (Phase 2) and the NPC avatar/AI. Citizen NPCs need varied clothes and skin/hair so the crowd looks natural.
- Gameplay tone: rivalry and territory (painting, walls, banners), not graphic violence; to be defined in the design pass.
