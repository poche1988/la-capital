# CHARACTER_SYSTEM

## Current (milestone M3a: procedural animation)
- `client/src/game/player/locomotion.ts`: pure state machine (idle / walk / jog / sprint / air / landing). Speed keyframes are interpolated, the stride phase advances with distance (no foot sliding), hips drop with leg flexion so the stance foot stays planted, landing squash scales with fall speed. Fully unit-tested (`locomotion.test.ts`).
- `avatarParts.ts` (`applyPose`): writes the pose onto the joints (hips/body, torso twist, head counter-twist, thighs, knees, shoulders, elbows).
- `Avatar.tsx`: articulated stylised avatar, half red / half black kit (fictional club colours).
- `PlayerController.tsx`: feeds speed, grounded and vertical velocity into the state machine. `window.__lc.locomotionDebug.override` (dev only) forces the input for screenshots.

## Skeletal rigs, fights and ragdolls (2026-12-24)
- The player and close pedestrians use the CC0 Quaternius UAL rig (humans.ts, useHumans). walker.glb carries the locomotion clips; ight.glb adds Punch_Jab, Punch_Cross, Hit_Chest, Hit_Head and Death01, bound to the same bones by name. Clips without _Loop play once and hold their last frame.
- combat/combat.ts: shared fight state and the pure rules (hit cone, car footprint, launch velocity, damage, who fights back, brawl pairs). Tested in combat.test.ts.
- combat/StreetFights.tsx: walkers stay instanced in RealCrowd until something happens to them; then one of eight skinned actors replaces them (combat.removed hides the walker) and runs the hurt / fight / flee / walk-off / down states. Actors move with a short Rapier ray against walls.
- combat/ragdoll.ts: eleven dynamic capsules (hips, chest, head, arms, forearms, thighs, shins) placed on their bones and joined by ball joints at the bone heads; each frame the bones copy the body rotations. The world has no gravity (characters integrate their own), so each body gets a constant downward force. Ragdolls collide with the city, the player and the car but not with each other; the player, the car and the camera ignore dynamic bodies.
- combat/Blood.tsx + loodPool.ts: pooled instanced droplets with gravity that leave splats, and pools that spread under knocked-out bodies.
- Dev hook: window.__lc.combat, .input and .drive in development.

## Planned
- M3b: CC0 rigged humanoid (Quaternius / Kenney) with skeletal clips and cross-fades, behind the same `Pose`/state interface; recolourable parts (hair, skin, shirt, trousers, shoes, faction); enter/exit vehicle, flag carrying, painting clips.
- Spike: `pmndrs/ecctrl` (MIT) against the current kinematic controller.
