import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { AdditiveBlending, DoubleSide, Matrix4, type InstancedMesh } from 'three'
import { reliefAt } from '../../world/relief'
import { nightUniform } from '../timeOfDay'
import { wetUniform } from '../weather/weather'
import type { Box } from '../world/types'
import { useQualitySettings } from '../quality/quality'

const transform = new Matrix4()
const uniforms = { night: nightUniform, wet: wetUniform }
const vertex = /* glsl */ `
  varying vec3 localPos, eye;
  void main(){
    localPos = position;
    eye = cameraPosition - instanceMatrix[3].xyz;
    gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position,1.);
  }`
const fragment = /* glsl */ `
  varying vec3 localPos, eye;
  uniform float night, wet;
  void main(){
    // Integrate from the entry surface, or from the eye when walking inside.
    bool inside = abs(eye.y)<3.4 && length(eye.xz)<.22+(3.4-eye.y)*.6;
    if (inside == gl_FrontFacing) discard;
    vec3 ray = normalize(localPos-eye);
    vec3 p = inside ? eye : localPos;
    float stepSize = inside ? length(localPos-eye)/10. : .86;
    float light = 0.;
    for(int i=0;i<10;i++){
      vec3 q = p + ray*((float(i)+.5)*stepSize);
      float h = 3.4-q.y;
      float radius = .22+.6*h;
      if(h<0. || h>6.8 || dot(q.xz,q.xz)>radius*radius) break;
      float profile = 1.-dot(q.xz,q.xz)/(radius*radius);
      light += profile*profile*(1.-smoothstep(4.,6.8,h))/(1.+h*h*.24);
    }
    float fade = 1.-smoothstep(44.,78.,length(eye));
    gl_FragColor = vec4(vec3(1.,.57,.23),light*stepSize*fade*night*(.044+.042*wet));
  }`

export function LampBeams({ heads }: { heads: readonly Box[] }) {
  const ref = useRef<InstancedMesh>(null)
  const { renderer, effects } = useQualitySettings()
  useFrame(({ camera }) => {
    const mesh = ref.current
    if (!mesh) return
    mesh.visible = nightUniform.value > .015
    if (!mesh.visible) return
    const p = camera.position
    let count = 0
    for (const { position: [x,y,z] } of heads) {
      if ((p.x-x)**2 + (p.z-z)**2 >= 78**2) continue
      mesh.setMatrixAt(count++, transform.makeTranslation(x,y-3.48+reliefAt(x,z),z))
    }
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
  })
  if (renderer !== 'webgl' || effects === 'off' || !heads.length) return null
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, heads.length]} frustumCulled={false}>
      <cylinderGeometry args={[.22,4.3,6.8,20]} />
      <shaderMaterial uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment}
        transparent depthWrite={false} side={DoubleSide} forceSinglePass blending={AdditiveBlending} />
    </instancedMesh>
  )
}
