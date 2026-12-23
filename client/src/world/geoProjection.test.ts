import { describe, expect, it } from 'vitest'
import { CHUNK_SIZE, latLonToWorld, METRES_PER_DEG_LAT, METRES_PER_DEG_LON, worldToChunkCoords, worldToLatLon } from './geoProjection'

describe('geoProjection', () => {
  it('puts the Monumento a la Bandera at the origin', () => {
    const p = latLonToWorld(-32.947713, -60.630465)
    expect(p.x).toBeCloseTo(0, 6)
    expect(p.z).toBeCloseTo(0, 6)
  })
  it('uses the WGS84 scale for -32.95°', () => {
    expect(METRES_PER_DEG_LAT).toBeCloseTo(110908, -1)
    expect(METRES_PER_DEG_LON).toBeCloseTo(93491, -2)
  })
  it('x grows east and z grows south', () => {
    const east = latLonToWorld(-32.947713, -60.62)
    const north = latLonToWorld(-32.9, -60.630465)
    expect(east.x).toBeGreaterThan(0)
    expect(north.z).toBeLessThan(0)
  })
  it('round-trips', () => {
    const { x, z } = latLonToWorld(-32.95, -60.66)
    const back = worldToLatLon(x, z)
    expect(back.lat).toBeCloseTo(-32.95, 9)
    expect(back.lon).toBeCloseTo(-60.66, 9)
  })
  it('names chunks', () => {
    expect(CHUNK_SIZE).toBe(250)
    expect(worldToChunkCoords(10, 10)).toBe('chunk_0_0')
    expect(worldToChunkCoords(-1, 251)).toBe('chunk_-1_1')
  })
})
