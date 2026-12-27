import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import { useMemo } from 'react'
import { AdditiveBlending, BoxGeometry, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, type Texture } from 'three'
import { useQualitySettings } from '../quality/quality'
import { nightGlows } from '../timeOfDay'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { buildGigante, seatSpots } from './gigante'
import { gateTexture, giganteAtlas, netTexture, screenTexture, tierColors, tunnelTexture } from './giganteArt'
import { stadiumFrame } from './stadiumKit'
import { geometry, instances, plasterMaterial } from './stadiumMesh'
import { Seats } from './StadiumSeats'
import type { StadiumInfo } from './types'
import { glowTexture } from './water'

let shared: ReturnType<typeof makeMaterials> | null = null
function makeMaterials() {
  const atlas = giganteAtlas()
  const bowl = new MeshStandardMaterial({ map: atlas, roughness: 0.62, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: 0 })
  const lamp = new MeshStandardMaterial({ color: '#d9d8cf', emissive: '#fff3d2', emissiveIntensity: 0, roughness: 0.4 })
  const screen = new MeshBasicMaterial({ map: screenTexture(), toneMapped: false })
  const flood = new MeshBasicMaterial({ map: glowTexture(), color: '#a9d67e', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })
  const glow = (target: object, prop: string, base: number, gain: number): void => void nightGlows.push({ target: target as Record<string, unknown>, prop, base, gain })
  // Match lighting: the bowl, the pitch and the pylons light up together at dusk.
  glow(bowl, 'emissiveIntensity', 0, 0.6)
  glow(lamp, 'emissiveIntensity', 0, 9)
  glow(flood, 'opacity', 0, 0.22)
  const board = (map: Texture) => new MeshStandardMaterial({ map, roughness: 0.6 })
  return {
    bowl, lamp, screen, flood,
    frame: plasterMaterial(),
    steel: new MeshStandardMaterial({ roughness: 0.45, metalness: 0.25 }),
    net: new MeshStandardMaterial({ map: netTexture(), transparent: true, side: DoubleSide, depthWrite: false, roughness: 1 }),
    club: board(gateTexture('club')),
    ground: board(gateTexture('ground')),
    tunnel: board(tunnelTexture()),
  }
}
const materials = () => (shared ??= makeMaterials())

/** Gigante de Arroyito: see gigante.ts for the model and docs/GIGANTE.md for the sources. */
export function Gigante({ info }: { info: StadiumInfo }) {
  const { shadows } = useQualitySettings()
  const built = useMemo(() => {
    const model = buildGigante(info)
    const box = new BoxGeometry(1, 1, 1)
    return { model, box, bowl: geometry(model.bowl, true), frame: geometry(model.frame, false), rails: instances(model.rails, box, materials().steel), lamps: instances(model.lamps, box, materials().lamp) }
  }, [info])
  useDisposeOnUnmount(built, (b) => {
    for (const r of [b.box, b.bowl, b.frame, b.rails, b.lamps]) r.dispose()
  })
  const spots = useMemo(() => seatSpots(info, tierColors), [info])
  const { heading } = built.model
  const at = stadiumFrame(info).toWorld
  const m = materials()
  return (
    <>
      <mesh geometry={built.bowl} material={m.bowl} castShadow={shadows} receiveShadow />
      <mesh geometry={built.frame} material={m.frame} castShadow={shadows} receiveShadow />
      <primitive object={built.rails} />
      <primitive object={built.lamps} />
      {shadows && <Seats spots={spots} />}
      <mesh position={[...at(0, 28.4, -89.34)]} rotation-y={heading(0, 1)} material={m.screen}>
        <planeGeometry args={[24.2, 11.8]} />
      </mesh>
      <mesh position={[...at(0, 0.13, 0)]} rotation={[-Math.PI / 2, 0, heading(0, 1)]} material={m.flood}>
        <planeGeometry args={[150, 190]} />
      </mesh>
      {([['club', 9.07, 14, 2.1], ['ground', 6.3, 14.8, 2.5]] as const).flatMap(([name, y, w, h]) =>
        ([1, -1] as const).map((s) => (
          <mesh key={name + s} position={[...at(139.2 + s * 0.53, y, 1.6)]} rotation-y={heading(s, 0)} material={m[name]}>
            <planeGeometry args={[w, h]} />
          </mesh>
        )),
      )}
      <mesh position={[...at(40.18, 3.4, 0)]} rotation-y={heading(-1, 0)} material={m.tunnel}>
        <planeGeometry args={[4.6, 1.5]} />
      </mesh>
      {([1, -1] as const).map((s) => (
        <group key={s} position={[...at(0, 0, s * 52.68)]} rotation-y={heading(0, -s)}>
          <mesh position={[0, 1.15, -1.9]} rotation-x={0.14} material={m.net}>
            <planeGeometry args={[7.32, 2.4]} />
          </mesh>
          <mesh position={[0, 2.36, -0.87]} rotation-x={-Math.PI / 2} material={m.net}>
            <planeGeometry args={[7.32, 1.75]} />
          </mesh>
          {([1, -1] as const).map((k) => (
            <mesh key={k} position={[k * 3.66, 1.2, -0.95]} rotation-y={Math.PI / 2} material={m.net}>
              <planeGeometry args={[1.9, 2.4]} />
            </mesh>
          ))}
        </group>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[built.model.collider.vertices, built.model.collider.indices]} />
      </RigidBody>
    </>
  )
}
