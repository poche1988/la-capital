/** Structural subset of the Rapier world needed to build the player's character controller. */
interface ControllerFactory<C> {
  createCharacterController(offset: number): C
}

interface ConfigurableController {
  setUp(up: { x: number; y: number; z: number }): void
  enableAutostep(maxHeight: number, minWidth: number, includeDynamicBodies: boolean): void
  enableSnapToGround(distance: number): void
  setSlideEnabled(enabled: boolean): void
}

export const CHARACTER = {
  skinWidth: 0.02,
  /** Highest step (kerb, median) the character walks up without jumping. */
  maxStepHeight: 0.35,
  minStepWidth: 0.15,
  snapToGround: 0.3,
} as const

/** One place defines how the player collides, shared by the game and its physics tests. */
export function createPlayerController<C extends ConfigurableController>(world: ControllerFactory<C>): C {
  const controller = world.createCharacterController(CHARACTER.skinWidth)
  controller.setUp({ x: 0, y: 1, z: 0 })
  controller.enableAutostep(CHARACTER.maxStepHeight, CHARACTER.minStepWidth, false)
  controller.enableSnapToGround(CHARACTER.snapToGround)
  controller.setSlideEnabled(true)
  return controller
}
