import { glowTexture } from './realWorld/water'
import { useGLTF } from '@react-three/drei'
import type { Mesh } from 'three'

const url = import.meta.env.BASE_URL + 'models/street.glb'
useGLTF.preload(url, false, true)

export type Part = 'Face' | 'Kit' | 'Hip' | 'Thigh' | 'Boot' | 'Hand' | 'LeftSleeve' | 'RightSleeve'
  | 'Denim' | 'Jacket' | 'Citizen' | 'Bark' | 'Cypress' | 'Canopy' | 'Galeria' | 'Toldo'
  | 'Litoral' | 'Glazing' | 'Trim' | 'Front' | 'Rear' | 'Alloy'

/** The GLB stores untransformed local meshes. Keep geometry in the loader cache across chunk changes. */
export function StreetGeometry({ name }: { name: Part }) {
  const { nodes } = useGLTF(url, false, true)
  const node = nodes[name] as Mesh | undefined
  if (!node?.geometry) throw new Error('Missing street mesh ' + name)
  return <primitive object={node.geometry} attach="geometry" />
}

export function StreetPart({ name, roughness = 0.8, metalness = 0 }: { name: Part; roughness?: number; metalness?: number }) {
  return (
    <mesh castShadow receiveShadow>
      <StreetGeometry name={name} />
      <meshStandardMaterial vertexColors roughness={roughness} metalness={metalness} side={2} />
    </mesh>
  )
}

const shade = glowTexture()

/** Soft contact under the chassis and shoes, including in diffuse evening light. */
export function GroundShade({ width, length, height }: { width: number; length: number; height: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={height}>
      <planeGeometry args={[width, length]} />
      <meshBasicMaterial color="#100f1d" map={shade} transparent opacity={0.8} depthWrite={false} />
    </mesh>
  )
}
