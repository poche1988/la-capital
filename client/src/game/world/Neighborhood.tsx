import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { memo } from 'react'
import { BufferGeometry, Vector3 } from 'three'
import { Instances } from './Instances'
import type { NeighborhoodData } from './neighborhoodData'
import type { Rect } from './types'

/** Triangular prism, 1 m in every dimension, ridge along x, base at y = -0.5. */
const ROOF_GEOMETRY = (() => {
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
  const [a, b, c, d] = [v(-0.5, -0.5, -0.5), v(0.5, -0.5, -0.5), v(0.5, -0.5, 0.5), v(-0.5, -0.5, 0.5)]
  const [r0, r1] = [v(-0.5, 0.5, 0), v(0.5, 0.5, 0)]
  const geometry = new BufferGeometry().setFromPoints([
    a, r1, r0, a, b, r1, // north slope
    d, r0, r1, d, r1, c, // south slope
    a, r0, d, // west gable
    b, c, r1, // east gable
    a, d, c, a, c, b, // underside
  ])
  geometry.computeVertexNormals()
  return geometry
})()

const WALL_MARGIN = 4
const WALL_HEIGHT = 20

function WorldBoundary({ bounds }: { bounds: Rect }) {
  const cx = (bounds.x0 + bounds.x1) / 2
  const cz = (bounds.z0 + bounds.z1) / 2
  const hx = (bounds.x1 - bounds.x0) / 2 + WALL_MARGIN
  const hz = (bounds.z1 - bounds.z0) / 2 + WALL_MARGIN
  return (
    <>
      <CuboidCollider args={[hx, WALL_HEIGHT, 1]} position={[cx, WALL_HEIGHT, cz - hz]} />
      <CuboidCollider args={[hx, WALL_HEIGHT, 1]} position={[cx, WALL_HEIGHT, cz + hz]} />
      <CuboidCollider args={[1, WALL_HEIGHT, hz]} position={[cx - hx, WALL_HEIGHT, cz]} />
      <CuboidCollider args={[1, WALL_HEIGHT, hz]} position={[cx + hx, WALL_HEIGHT, cz]} />
    </>
  )
}

/** Renders the generated neighbourhood with instanced meshes and a single static physics body. */
export const Neighborhood = memo(function Neighborhood({ data }: { data: NeighborhoodData }) {
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[2000, 2000]} />
        <meshLambertMaterial color="#7d8660" />
      </mesh>

      <Instances items={data.flats} receiveShadow>
        <boxGeometry />
        <meshLambertMaterial />
      </Instances>
      <Instances items={data.solids} castShadow receiveShadow>
        <boxGeometry />
        <meshLambertMaterial />
      </Instances>
      <Instances items={data.windows}>
        <boxGeometry />
        <meshLambertMaterial />
      </Instances>
      <Instances items={data.roofs} castShadow receiveShadow>
        <primitive object={ROOF_GEOMETRY} attach="geometry" />
        <meshLambertMaterial />
      </Instances>
      <Instances items={data.trunks} castShadow>
        <cylinderGeometry args={[0.5, 0.5, 1, 6]} />
        <meshLambertMaterial />
      </Instances>
      <Instances items={data.crowns} castShadow>
        <icosahedronGeometry args={[0.5, 1]} />
        <meshLambertMaterial flatShading />
      </Instances>

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[500, 0.5, 500]} position={[0, -0.5, 0]} />
        {data.colliders.map((box, i) => (
          <CuboidCollider
            key={i}
            args={[box.scale[0] / 2, box.scale[1] / 2, box.scale[2] / 2]}
            position={[box.position[0], box.position[1], box.position[2]]}
          />
        ))}
        <WorldBoundary bounds={data.layout.bounds} />
      </RigidBody>
    </>
  )
})

