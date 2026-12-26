/** Pooled flashes, bullet trails, dust and holes, drawn by <Gunfire />. */
export interface Trail { ax: number; ay: number; az: number; bx: number; by: number; bz: number; age: number }
export interface Flash { x: number; y: number; z: number; age: number; turn: number }
export interface Grit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; spark: boolean }
export interface Hole { x: number; y: number; z: number; nx: number; ny: number; nz: number }

export const TRAILS = 12
export const GRIT = 120
export const HOLES = 60
export const trails: Trail[] = []
export const flashes: Flash[] = []
export const grit: Grit[] = []
export const holes: Hole[] = []
let nextHole = 0

export function spawnShot(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
  if (trails.length >= TRAILS) trails.shift()
  trails.push({ ax, ay, az, bx, by, bz, age: 0 })
  if (flashes.length >= 6) flashes.shift()
  flashes.push({ x: ax, y: ay, z: az, age: 0, turn: Math.random() * Math.PI })
}

/** Dust and chips off whatever the bullet hit; `metal` throws sparks and `mark` leaves a hole. */
export function spawnImpact(x: number, y: number, z: number, nx: number, ny: number, nz: number, metal: boolean): void {
  for (let i = 0; i < 9; i++) {
    if (grit.length >= GRIT) grit.shift()
    const k = 1 + Math.random() * 2.6
    grit.push({
      x, y, z,
      vx: nx * k + (Math.random() - 0.5) * 2.2,
      vy: ny * k + Math.random() * 1.8,
      vz: nz * k + (Math.random() - 0.5) * 2.2,
      life: 0.35 + Math.random() * 0.35,
      size: 0.6 + Math.random(),
      spark: metal,
    })
  }
  // Cars move and get dented: a hole would float in the air.
  if (!metal) holes[nextHole++ % HOLES] = { x: x + nx * 0.012, y: y + ny * 0.012, z: z + nz * 0.012, nx, ny, nz }
}
