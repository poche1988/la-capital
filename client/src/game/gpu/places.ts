import { Object3D, type Scene } from 'three'

/**
 * three works out where everything is once for each picture it draws of the scene (the view and the shadows), also the
 * thousands of bones of people nobody sees. This does it once a frame and leaves out what is hidden, until it shows.
 */
const whole = Object3D.prototype.updateMatrixWorld
const behind = new WeakSet<Object3D>()
let skipping = false

/** Only while `settle` runs: anybody else who asks for a matrix gets it, hidden or not. */
Object3D.prototype.updateMatrixWorld = function (this: Object3D, force?: boolean): void {
  if (!skipping) return whole.call(this, force)
  if (!this.visible) return void behind.add(this)
  // Its parents may have moved while it was hidden.
  whole.call(this, behind.delete(this) || force)
}

export function settle(scene: Scene): void {
  scene.matrixWorldAutoUpdate = false
  skipping = true
  try {
    scene.updateMatrixWorld()
  } finally {
    skipping = false
  }
}
