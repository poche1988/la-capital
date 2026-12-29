# La Capital

[Play La Capital in your browser](https://poche1988.github.io/la-capital/)

Explore Rosario on foot or by car, starting near El Coloso. This 3D prototype is single-player. See the [roadmap](docs/ROADMAP.md) for multiplayer plans.

## Run locally

With Node.js 22.18+ installed, clone only the source branch to keep the generated city off your disk.

```sh
git clone --single-branch --branch main https://github.com/poche1988/la-capital.git
cd la-capital/client
npm ci
npm run dev
```

Open [localhost:5180](http://localhost:5180/). Vite uses this port exclusively. The game streams nearby sectors over the internet. For the small procedural test scene, open [the demo](http://localhost:5180/?map=demo).

## Controls

- Move with WASD, run with Shift or by holding Space, jump with Space and enter or leave the car with E.
- Pick your character on the start screen (👤 in the panel changes it later). C takes the shirt off or puts it back on.
- Q draws the revolver: right button aims, left button fires, R reloads. A few pedestrians are armed thugs who shoot back.
- Punch with F, or left click while the mouse is captured and the revolver is away. Pedestrians fight back, call their mates or run; rival fans brawl on their own. Run people over with the car. If your health bar empties you wake up at the start.
- Use the mouse or arrow keys to look around. Scroll to zoom.
- Press M or click the minimap to see Rosario. Scroll or use + and − to zoom and drag to pan. **Mi ubicación** centres on the player and **Ver ciudad** restores the city view. Press M or Esc to close.
- Press T to cycle the time of day and Y to pause or resume the clock.
- While driving, the camera swings back behind the car 1.5 s after you stop aiming it.
- **Cars and police**: you start next to your own open red 4x4. Traffic is what drives around Rosario: Gol, Bora, Polo, Fox, 208, C3, Cronos, Prisma, Etios, Corolla, A3, Sandero, Kangoo, EcoSport, Commander, BJ30, Hilux, Amarok, Ranger and black taxis with a yellow roof. E near any car walks to the driver's door, opens it and gets in, yanking the driver out if there is one (carjacking). Crimes earn up to five stars on the HUD; patrol cars with sirens chase you, officers get out and fight (from two stars, or if you draw your gun, they shoot), and if they knock you out or box you in you get «TE AGARRÓ LA POLICÍA». Stay out of sight to cool off.
- **Motorbikes**: E takes one, parked or with somebody on it. Hit something hard and you fly off; E stands the bike up again. Watch out for the motochorros, armed pairs in caps who shoot and run.
- **Aerial camera**: V while driving switches to a view from above and back.
- **Drifts**: Space (or «Freno» on phones) is the handbrake. Hard turns slide, tyres smoke and leave black marks on dry asphalt; on a wet street the car brakes longer, slides more and throws spray.
- **Real time and weather of Rosario**: the sun, the night, clouds, rain, wet streets, lightning and thunder follow the real city live (Open-Meteo). The menu shows the time, temperature and sky.
- **Menú › Ajustes › Ultra** uses WebGPU (desktop Chrome and Edge, Safari 26). It adds global illumination, reflections on the river and on wet streets, temporal anti-aliasing and clouds. It needs a strong graphics card. Picking it reloads the page, and if WebGPU fails the game falls back to High.
- Sound is generated in the browser: engine, tyres, punches and the city. **Menú › Ajustes** mutes or unmutes it, and the choice is remembered.
- **Menu**: ☰, Esc, P or Tab. It pauses the game and holds the player (change player, shirt, health, skills, records), the settings (quality, sound, radio, fullscreen, FPS) and a manual written for the device in use.

### Phones and tablets

Touch screens get on-screen controls automatically (add `?touch=1` to force them on a desktop):

- **Joystick** (left thumb, wherever it lands): walk; push to the edge to run. In the car it accelerates, brakes, reverses and steers.
- **📱 Tilt steering**: at the wheel, lean the phone like a steering wheel; the right thumb accelerates and the left one brakes and reverses. The game offers it the first time you drive. The 📱 / 🕹 button switches, and **Menú › Ajustes** has the sensitivity and centres it. iPhones ask for permission.
- **Swipe the scene** to look around and **pinch** to zoom.
- **👊** punches, **⤒** jumps and **🛡** guards. The button with what you hold opens the choice of hands, revolver, knife and spray cans. The revolver turns 👊 into **FUEGO**: tap to shoot whoever is in front, hold to aim (drag to move the sights) and let go to fire. **Subir / Bajar** appears next to a vehicle, **Cámara** switches to the aerial view and **📻** changes the station.
- Tap the minimap for the full map. Everything else is in **☰**, fullscreen included where the browser allows it.
- Phones start on the low quality preset; the choice in the menu is remembered.

## World data

The [published world](https://github.com/poche1988/la-capital/tree/gh-pages/world) contains 2,438 sectors of 250 × 250 m around Rosario, bounded by the Circunvalación and the Paraná. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under the ODbL.

To regenerate the city locally, run `node src/build.ts rosario` in `tools/worldgen/` and restart Vite. It detects `client/public/world/index.json` at startup. Set `VITE_WORLD_URL` in `client/.env.local` to use another world directory. See [world generation](docs/WORLD_GENERATION.md).

## Publishing

GitHub Pages serves the root of `gh-pages`. To update the game, run `npm run build -- --base=/la-capital/` from `client/`. In a separate checkout of `gh-pages`, replace `index.html`, `assets/`, `landmarks/`, `models/`, `park/`, `people/`, `relief/` and `textures/` with their counterparts from `client/dist/`. Keep `.nojekyll` and the complete `world/` directory unless publishing newly generated data. Commit and push the updated branch.

## Optional server

For backend development, use .NET SDK 11 and Docker Desktop. Run `docker compose up -d db` in the repository root and `dotnet run --project src/LaCapital.Api` in `server/`. The browser prototype runs independently.

## Visual checks

With the dev server running, run `npm ci` and `npx playwright install chromium` in `tools/screens/`, then `node shot.mjs out '[[150,0,-1.57,0.25,30]]' --spawn --map --hour 19`. Use these screenshots for visual checks only. Measure frame rates on the target device.
