/** Wraps an angle difference into [-π, π) so the camera turns the short way round. */
export function wrapAngle(a: number): number {
  return a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2))
}

/**
 * Camera yaw that sits behind the car, also when reversing (the camera direction is focus → eye,
 * the car's forward is (sin yaw, cos yaw)).
 */
export function chaseYaw(carYaw: number): number {
  return carYaw + Math.PI
}
