/**
 * Urban density model for Rosario, shared by the client and tools/worldgen (pure, no imports):
 * towers in the microcentro and along Bulevar Oroño, one or two storeys in the outer barrios.
 */
import { latLonToWorld } from './geoProjection.ts'

export const STOREY = 3.2

const centre = latLonToWorld(-32.9468, -60.6393) // Plaza 25 de Mayo
const oronoA = latLonToWorld(-32.9335, -60.6476)
const oronoB = latLonToWorld(-32.9785, -60.6472)

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t))
}

/** 0 in the microcentro / on Oroño, 1 in the outer barrios. */
export function urbanFalloff(x: number, z: number): number {
  const d = Math.min(Math.hypot(x - centre.x, z - centre.z), distToSegment(x, z, oronoA.x, oronoA.z, oronoB.x, oronoB.z) * 1.6)
  return Math.max(0, Math.min(1, (d - 500) / 2500))
}

/** Deterministic 0..1 from a string. */
export function hash01(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10000) / 10000
}

/** Storeys for a building without height tags. */
export function zoneLevels(x: number, z: number, id: string): number {
  const f = urbanFalloff(x, z)
  const r = hash01(id)
  const max = 2 + (1 - f) * (1 - f) * 12 // up to 14 storeys downtown
  const min = f > 0.6 ? 1 : 2 + (1 - f) * 2
  return Math.max(1, Math.round(min + (max - min) * r * r))
}
