# CHARACTER_SYSTEM

## Character rendering and motion

### The neighbours (2026-12-29)
Everybody who is not a playable character (passers-by, drivers, riders, people who fight, groups in the parks, the demo map) is one of twelve neighbours described in `tools/assets/people/citizens.py`: six men and six women of different ages and builds, each with a face, clothes, shoes and hair of their own. They share the skeleton, the clips and the lighting of the player. The cloth of plain tops and trousers and the hair are grey in the picture and dyed in the game, so each neighbour can be met many times (`people/looks.ts`; the same id is always the same person in the same clothes, also in a fight or at the wheel).

- `people/crowd.ts` draws the crowd. The walk and the idle clip are baked once into a texture with every bone of every frame, and the vertex shader reads it, so hundreds of people cost no script time for their bones. Each neighbour is one instanced draw call per level of detail (`Far` about 3000 triangles, `Tiny` about 600 from 85 m).
- The nearest 4, 8 or 12 (by quality, within 34 m) are full figures (`Near`, 12,500 to 15,000 triangles) that also look at whoever comes close. Both kinds take the pose from the same clips and phase, so the change does not show.
- What a person brings to the GPU goes in **one** interleaved buffer. WebGPU allows eight vertex buffers per mesh and the skinned body takes six; one buffer per attribute works in WebGL and breaks Ultra.
- The materials exist twice: `people/citizenMaterial.ts` (GLSL) and `gpu/citizenNodes.ts` (TSL). Keep them in sync. COLOR_0 is a mask: red dyes the top, green the trousers, blue the hair, alpha is the roughness.
- `people/hands.ts`, `people/stance.ts` and `people/posture.ts` correct the library's clips when they load: open hands instead of fists, feet under the hips and arms hanging when standing, back and head up when walking. They apply to the player too. Fighters keep the original stance (`FIGHT_IDLE`), and whoever holds something closes the hand.
- `people/sidestep.ts`: people see the player coming and step aside; nobody walks through anybody. Running into somebody makes them stumble from 3.4 m/s and fall from 6 m/s. Each walker keeps to a lane on their right and leans out to pass others.

To rebuild them, with the MakeHuman assets and `ual.glb` in the caches described below, from `tools/assets/people`:
1. `uv run --python 3.13 --with numpy --with pillow python citizen_atlas.py <names>` paints the picture and the relief.
2. `blender --background --factory-startup --python citizen_build.py -- <names> look` builds the three levels of detail and renders them to `cache/people/out/<name>/`.
3. From `client`: `npx gltfpack@1.3.0 -i ../tools/worldgen/cache/people/<name>.glb -o public/people/<name>.glb -c -kn -km -vpf -vtf`. The two `f` options keep positions and texture coordinates as floats: without them each file gets its own scale and the shared poses no longer fit.
4. `node --test tools/assets/citizens.test.mjs` checks that all of them still share bones, order and rest pose.

`park/stride*.glb`, `park/walker_female.glb` and `park_stride.py` belong to the previous crowd and the game no longer loads them. `park/walker.glb` still supplies the clips.

### Motion
The rig's cycle lengths in `player/gait.ts` come from sampling the left
foot tip at 101 equally spaced times in Blender. Measure median horizontal
velocity over the low part of the step (within 4.5 cm of minimum height),
multiply by clip duration and record the frame of maximum forward reach.
Recalibrate after changing the skeleton or clips. The player's step rate
uses Rapier's allowed displacement. Turning lean only affects the torso.
Sidewalk routes are straight and ease into turns over 55 cm at each end.
The ragdoll uses gravity of 9.81 m/s² in the zero-gravity physics world,
with initial segment velocities derived from rotation around the pelvis.
Knees and elbows are hinges that only bend their own way and the other
joints have a limited reach; for the first 0.9 s the muscles still brace.
Walking is clip based and does not solve individual foot contacts on stairs.

References: [Three.js animation blending](https://threejs.org/manual/pages/animation-system.html),
[instancing](https://threejs.org/docs/pages/InstancedMesh.html),
[PBR materials](https://threejs.org/docs/pages/MeshStandardMaterial.html),
[Rapier joints](https://rapier.rs/docs/user_guides/rust/joints/),
[stride warping](https://dev.epicgames.com/documentation/unreal-engine/pose-warping-in-unreal-engine).

## Playable characters (2026-12-27)
Players pick a character on the start screen (`ui/HeroSelect.tsx`) while the city loads behind it. The list is `HEROES` in `client/src/game/player/cast.ts`; the choice is remembered, a reload in the same tab (switching to Ultra) skips the screen, and `?jugador=logo` links straight to one (the scripts in tools/screens use it). C, or the button in the menu, takes the shirt off: it swaps the `Shirt` mesh for the `Torso` mesh, also at the wheel.

### Adding a character
1. Once: download the CC0 [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) to `tools/worldgen/cache/people/sys`, and the targets, base mesh and game-engine rig of MPFB 2 to `cache/people/mpfb`. `cache/park/ual.glb` is the Quaternius library. None of it is versioned.
2. Describe the person in `tools/assets/people/cast.py`: body and face shape, skin tone, hair, beard, tattoos, shirt, shorts. Photos are only looked at for the description; they are never used as textures nor stored.
3. In `tools/assets/people`: `uv run --python 3.13 --with numpy --with pillow python textures.py <name>`, then `blender --background --factory-startup --python build.py -- <name> portraits`. The model lands in `cache/people/<name>.glb` and the renders in `cache/people/out/<name>/`.
4. `npx gltfpack@1.3.0 -i tools/worldgen/cache/people/<name>.glb -o client/public/people/<name>.glb -c -kn -km`, and `python portraits.py <name>` (Pillow) for the cards.
5. Add the name to `HEROES` and the file to `assets/manifest.json`.

`mhuman.py` fits the clothes to the shaped body and moves everything to the skeleton of the animation library by inverting linear blend skinning, so with the arms down the body has exactly its modelled shape. The shoulders hang 5 cm lower than on the library's mannequin (which looks shrugged); clips only rotate these bones, so all of them still work. Materials are found by name: Skin, Torso, Shirt, Legs, Shoes, Eyes, Brows, Hair, Chain.

### Aiming
`Human.animate(name, dt, rate, restart, upper)` plays one clip on the legs and another on the chest and arms (the clips are cut in two by bone name). `Human.aim(yaw, pitch)` then bends two vertebrae, so the player walks sideways or backwards while the revolver follows the camera. The gun hangs from the right hand; its grip is solved once from the aiming pose. Hidden rigs skip their matrix updates, and the seated player is one rig that changes seats instead of one per vehicle.

### Ragdolls and getting up
`Human.rise` and `rising` blend from the way the body lies to a crouch and then to standing. The packed clips have no track for bones that never move (`DEF-spine.001`), so `Human.straighten` returns every bone to its modelled pose after a ragdoll; without it the figure stays bent. `Human.mimic` copies the pose of another figure when somebody leaves a vehicle.

## Current (milestone M3a: procedural animation)
- `client/src/game/player/locomotion.ts`: pure state machine (idle / walk / jog / sprint / air / landing). Speed keyframes are interpolated, the stride phase advances with distance (no foot sliding), hips drop with leg flexion so the stance foot stays planted, landing squash scales with fall speed. Fully unit-tested (`locomotion.test.ts`).
- `avatarParts.ts` (`applyPose`): writes the pose onto the joints (hips/body, torso twist, head counter-twist, thighs, knees, shoulders, elbows).
- `Avatar.tsx`: articulated stylised avatar, half red / half black kit (fictional club colours).
- `PlayerController.tsx`: feeds speed, grounded and vertical velocity into the state machine. `window.__lc.locomotionDebug.override` (dev only) forces the input for screenshots.

## Skeletal rigs, fights and ragdolls (2026-12-24)
- The player and close pedestrians use the CC0 Quaternius UAL rig (humans.ts, useCitizens). walker.glb carries the locomotion clips; ight.glb adds Punch_Jab, Punch_Cross, Hit_Chest, Hit_Head and Death01, bound to the same bones by name. Clips without _Loop play once and hold their last frame.
- combat/combat.ts: shared fight state and the pure rules (hit cone, car footprint, launch velocity, damage, who fights back, brawl pairs). Tested in combat.test.ts.
- combat/StreetFights.tsx: walkers stay instanced in RealCrowd until something happens to them; then a skinned figure of the same neighbour replaces them (combat.removed hides the walker) and runs the hurt / fight / flee / walk-off / down states. Actors move with a short Rapier ray against walls.
- combat/ragdoll.ts: eleven dynamic capsules (hips, chest, head, arms, forearms, thighs, shins) placed on their bones and joined by ball joints at the bone heads; each frame the bones copy the body rotations. The world has no gravity (characters integrate their own), so each body gets a constant downward force. Ragdolls collide with the city, the player and the car but not with each other; the player, the car and the camera ignore dynamic bodies.
- combat/Blood.tsx + loodPool.ts: pooled instanced droplets with gravity that leave splats, and pools that spread under knocked-out bodies.
- Dev hook: window.__lc.combat, .input and .drive in development.

Jumping, climbing, the combination of blows, guard, dodge and how other people fight are in [GAMEPLAY.md](GAMEPLAY.md).

## Planned
- M3b: CC0 rigged humanoid (Quaternius / Kenney) with skeletal clips and cross-fades, behind the same `Pose`/state interface; recolourable parts (hair, skin, shirt, trousers, shoes, faction); enter/exit vehicle, flag carrying, painting clips.
- Spike: `pmndrs/ecctrl` (MIT) against the current kinematic controller.
