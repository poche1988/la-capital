# CHARACTER_SYSTEM

## Current (milestone M3a: procedural animation)
- `client/src/game/player/locomotion.ts`: pure state machine (idle / walk / jog / sprint / air / landing). Speed keyframes are interpolated, the stride phase advances with distance (no foot sliding), hips drop with leg flexion so the stance foot stays planted, landing squash scales with fall speed. Fully unit-tested (`locomotion.test.ts`).
- `avatarParts.ts` (`applyPose`): writes the pose onto the joints (hips/body, torso twist, head counter-twist, thighs, knees, shoulders, elbows).
- `Avatar.tsx`: articulated stylised avatar, half red / half black kit (fictional club colours).
- `PlayerController.tsx`: feeds speed, grounded and vertical velocity into the state machine. `window.__lc.locomotionDebug.override` (dev only) forces the input for screenshots.

## Planned
- M3b: CC0 rigged humanoid (Quaternius / Kenney) with skeletal clips and cross-fades, behind the same `Pose`/state interface; recolourable parts (hair, skin, shirt, trousers, shoes, faction); enter/exit vehicle, flag carrying, painting clips.
- Spike: `pmndrs/ecctrl` (MIT) against the current kinematic controller.
