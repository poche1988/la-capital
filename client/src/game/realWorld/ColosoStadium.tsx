import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import { useMemo } from 'react'
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { useQualitySettings } from '../quality/quality'
import { nightGlows } from '../timeOfDay'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { BADGE, buildColoso, SCREENS, seatSpots } from './coloso'
import { badgeTexture, colosoAtlas, colosoScreen, signTextures, wireTexture } from './colosoArt'
import { redWash, washers } from './colosoNight'
import { netTexture } from './giganteArt'
import { geometry, instances, plasterMaterial } from './stadiumMesh'
import { Seats } from './StadiumSeats'
import type { StadiumInfo } from './types'
import { glowTexture } from './water'

let shared: ReturnType<typeof makeMaterials> | null = null
function makeMaterials() {
  const [atlas, writing] = [colosoAtlas(), signTextures()]
  const bowl = new MeshStandardMaterial({ map: atlas, roughness: 0.7, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: 0 })
  const signs = new MeshStandardMaterial({ map: writing, roughness: 0.55, alphaTest: 0.5, emissive: '#ffffff', emissiveMap: writing, emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const glass = new MeshStandardMaterial({ color: '#1d262c', roughness: 0.12, metalness: 0.55, envMapIntensity: 1.3, emissive: '#ffcf8a', emissiveIntensity: 0 })
  const lamp = new MeshStandardMaterial({ color: '#d9d8cf', emissive: '#fff3d2', emissiveIntensity: 0, roughness: 0.4 })
  const flood = new MeshBasicMaterial({ map: glowTexture(), color: '#a9d67e', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })
  const wash = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  // The shield on the visor is a light box: bright at night, with a halo around it.
  const crest = badgeTexture()
  const badge = new MeshStandardMaterial({ map: crest, roughness: 0.35, alphaTest: 0.5, emissive: '#ffffff', emissiveMap: crest, emissiveIntensity: 0.25 })
  const halo = new MeshBasicMaterial({ map: glowTexture(), color: '#ff5a50', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false })
  const glow = (target: object, prop: string, base: number, gain: number): void => void nightGlows.push({ target: target as Record<string, unknown>, prop, base, gain })
  // The ground lights up at dusk as on a match night.
  glow(bowl, 'emissiveIntensity', 0, 0.6)
  glow(signs, 'emissiveIntensity', 0, 0.7)
  glow(glass, 'emissiveIntensity', 0, 0.35)
  glow(lamp, 'emissiveIntensity', 0, 9)
  glow(wash, 'opacity', 0, 1)
  glow(badge, 'emissiveIntensity', 0.25, 1.1)
  glow(halo, 'opacity', 0, 0.4)
  glow(flood, 'opacity', 0, 0.22)
  const wire = (kind: 'chain' | 'bars') => new MeshStandardMaterial({ map: wireTexture(kind), transparent: true, side: DoubleSide, depthWrite: false, roughness: 0.6 })
  return {
    bowl, signs, glass, lamp, flood, wash, badge, halo,
    frame: plasterMaterial(),
    steel: new MeshStandardMaterial({ roughness: 0.45, metalness: 0.25 }),
    chain: wire('chain'),
    bars: wire('bars'),
    screen: new MeshBasicMaterial({ map: colosoScreen(), toneMapped: false }),
    net: new MeshStandardMaterial({ map: netTexture(), transparent: true, side: DoubleSide, depthWrite: false, roughness: 1 }),
  }
}
const materials = () => (shared ??= makeMaterials())

/** El Coloso and the club around it: see coloso.ts and colosoClub.ts for the model, docs/COLOSO.md for the sources. */
export function Coloso({ info }: { info: StadiumInfo }) {
  const { shadows } = useQualitySettings()
  const built = useMemo(() => {
    const model = buildColoso(info)
    const box = new BoxGeometry(1, 1, 1)
    const red = redWash(model.frame, washers().map((w) => ({ ...w, at: model.toWorld(...w.at) })), 0)
    const wash = new BufferGeometry()
    wash.setAttribute('position', new BufferAttribute(red.position, 3))
    wash.setAttribute('color', new BufferAttribute(red.color, 3))
    return {
      model, box, wash, bowl: geometry(model.bowl, true), frame: geometry(model.frame, false), signs: geometry(model.signs, true), glass: geometry(model.glass, false),
      chain: geometry(model.chain, true), bars: geometry(model.bars, true),
      rails: instances(model.rails, box, materials().steel), lamps: instances(model.lamps, box, materials().lamp),
    }
  }, [info])
  useDisposeOnUnmount(built, (b) => {
    for (const r of [b.box, b.wash, b.bowl, b.frame, b.signs, b.glass, b.chain, b.bars, b.rails, b.lamps]) r.dispose()
  })
  const spots = useMemo(() => seatSpots(info), [info])
  const { heading, toWorld } = built.model
  const m = materials()
  return (
    <>
      <mesh geometry={built.bowl} material={m.bowl} castShadow={shadows} receiveShadow />
      <mesh geometry={built.frame} material={m.frame} castShadow={shadows} receiveShadow />
      <mesh geometry={built.wash} material={m.wash} />
      <mesh geometry={built.signs} material={m.signs} receiveShadow />
      <mesh geometry={built.glass} material={m.glass} receiveShadow />
      <mesh geometry={built.chain} material={m.chain} />
      <mesh geometry={built.bars} material={m.bars} />
      <primitive object={built.rails} />
      <primitive object={built.lamps} />
      {shadows && <Seats spots={spots} />}
      {SCREENS.map((s) => (
        <mesh key={s.n} position={[...toWorld(s.e, s.y, s.n)]} rotation-y={heading(...s.face)} material={m.screen}>
          <planeGeometry args={[5.4, 3.3]} />
        </mesh>
      ))}
      <mesh position={[...toWorld(BADGE.e, BADGE.y, BADGE.n)]} rotation-y={heading(1, 0)} material={m.badge}>
        <planeGeometry args={[BADGE.width, BADGE.height]} />
      </mesh>
      <mesh position={[...toWorld(BADGE.e - 0.12, BADGE.y, BADGE.n)]} rotation-y={heading(1, 0)} material={m.halo}>
        <planeGeometry args={[6, 6]} />
      </mesh>
      <mesh position={[...toWorld(0, 0.13, 0)]} rotation={[-Math.PI / 2, 0, heading(0, 1)]} material={m.flood}>
        <planeGeometry args={[150, 190]} />
      </mesh>
      {([1, -1] as const).map((s) => (
        <group key={s} position={[...toWorld(0, 0, s * 52.4)]} rotation-y={heading(0, -s)}>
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
