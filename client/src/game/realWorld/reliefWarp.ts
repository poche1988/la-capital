import { ClampToEdgeWrapping, DataTexture, FloatType, Frustum, NearestFilter, RedFormat, ShaderChunk, ShaderLib, Sphere, Vector4, type IUniform, type Mesh, type Object3D, type Sprite } from 'three'
import { relief, reliefAt, TILE } from '../../world/relief'

/**
 * Draws the flat game world on the relief: every vertex goes up or down with the ground under it, in the colour and the
 * shadow passes alike. Import this before any material compiles. The WebGPU counterpart is in gpu/reliefNodes.ts.
 */

/** Tiles per row of the atlas texture. */
export const ATLAS = 24

function sheet(data: Float32Array, width: number, height: number): DataTexture {
  const t = new DataTexture(data as unknown as Uint8Array, width, height, RedFormat, FloatType)
  t.minFilter = t.magFilter = NearestFilter
  t.wrapS = t.wrapT = ClampToEdgeWrapping
  t.needsUpdate = true
  // Materials clone their uniforms; all of them must read this very texture.
  t.clone = () => t
  return t
}

const blank = (): DataTexture => sheet(new Float32Array(1), 1, 1)
/** First sector (x, z), sectors along x and along z; zeros while there is no relief. */
const frame = new Vector4()
frame.clone = () => frame
/** x: 1 draws the relief, 0 leaves things flat. */
const shown = new Vector4(1, 0, 0, 0)
shown.clone = () => shown

export const reliefTextures = { coarse: blank(), atlas: blank(), index: blank() }
export const reliefFrame = frame
const uniforms: Record<string, IUniform> = {
  reliefCoarse: { value: reliefTextures.coarse },
  reliefAtlas: { value: reliefTextures.atlas },
  reliefIndex: { value: reliefTextures.index },
  reliefFrame: { value: frame },
  reliefShown: { value: shown },
}

export const RELIEF_GLSL = /* glsl */ `
#ifndef RELIEF
#define RELIEF
uniform highp sampler2D reliefCoarse;
uniform highp sampler2D reliefAtlas;
uniform highp sampler2D reliefIndex;
uniform highp vec4 reliefFrame;
uniform highp vec4 reliefShown;
float reliefFacet(highp sampler2D t, ivec2 o, vec2 g, float cells) {
  vec2 q = min(floor(g), vec2(cells - 1.0));
  vec2 f = g - q;
  ivec2 i = o + ivec2(q);
  float b = texelFetch(t, i + ivec2(1, 0), 0).r;
  float c = texelFetch(t, i + ivec2(0, 1), 0).r;
  if (f.x + f.y <= 1.0) {
    float a = texelFetch(t, i, 0).r;
    return a + (b - a) * f.x + (c - a) * f.y;
  }
  float d = texelFetch(t, i + ivec2(1, 1), 0).r;
  return d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y);
}
float reliefAt(vec2 p) {
  if (reliefFrame.z * reliefShown.x < 0.5) return 0.0;
  vec2 s = clamp(p / 250.0 - reliefFrame.xy, vec2(0.0), reliefFrame.zw - 1e-4);
  vec2 k = floor(s);
  vec2 f = s - k;
  int tile = int(texelFetch(reliefIndex, ivec2(k), 0).r);
  if (tile < 0) return reliefFacet(reliefCoarse, ivec2(k) * 10, f * 10.0, 10.0);
  return reliefFacet(reliefAtlas, ivec2(tile % ${ATLAS}, tile / ${ATLAS}) * ${TILE}, f * 50.0, 50.0);
}
/** Buildings carry their own level; everything else goes with the ground under it. */
#ifdef RELIEF_LEVEL
attribute float aLift;
float reliefLift(vec2 p) { return aLift * reliefShown.x; }
#else
float reliefLift(vec2 p) { return reliefAt(p); }
#endif
/** Slope of the ground along x and z, evened out over a few metres. */
vec2 reliefSlope(vec2 p) {
  return vec2(reliefAt(p + vec2(4.0, 0.0)) - reliefAt(p - vec2(4.0, 0.0)), reliefAt(p + vec2(0.0, 4.0)) - reliefAt(p - vec2(0.0, 4.0))) / 8.0;
}
#endif`

const once = 'RELIEF_WARP'
const chunks = ShaderChunk as unknown as Record<string, string>
if (!chunks.project_vertex!.includes(once)) {
  // In the vertex shader of every built-in material, the shadow ones included.
  chunks.logdepthbuf_pars_vertex += RELIEF_GLSL
  chunks.project_vertex = /* glsl */ `// ${once}
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
#ifdef RELIEF
  mvPosition = modelMatrix * mvPosition;
  mvPosition.y += reliefLift(mvPosition.xz);
  mvPosition = viewMatrix * mvPosition;
#else
  mvPosition = modelViewMatrix * mvPosition;
#endif
gl_Position = projectionMatrix * mvPosition;`
  chunks.worldpos_vertex = chunks.worldpos_vertex!.replace('worldPosition = modelMatrix * worldPosition;', `worldPosition = modelMatrix * worldPosition;
#ifdef RELIEF
  worldPosition.y += reliefLift(worldPosition.xz);
#endif`)
  for (const lib of Object.values(ShaderLib)) {
    if (!lib.vertexShader.includes('logdepthbuf_pars_vertex')) continue
    Object.assign(lib.uniforms, uniforms)
    lib.vertexShader = lib.vertexShader.replace('vec4 mvPosition = modelViewMatrix[ 3 ];', `vec4 mvPosition = modelMatrix[ 3 ];
  mvPosition.y += reliefAt(mvPosition.xz);
  mvPosition = viewMatrix * mvPosition;`)
  }

  // Whether something is in view depends on where it is drawn.
  const ball = new Sphere()
  const lift = (): void => {
    if (!frame.z || !shown.x) return
    ball.center.y += reliefAt(ball.center.x, ball.center.z)
    // The ground may rise or fall within the sphere, never more than from the plateau to the river.
    ball.radius += Math.min(24, ball.radius * 0.5)
  }
  Frustum.prototype.intersectsObject = function (object: Object3D) {
    const o = object as Mesh & { boundingSphere?: Sphere | null; computeBoundingSphere?(): void }
    if (o.boundingSphere !== undefined) {
      if (o.boundingSphere === null) o.computeBoundingSphere!()
      ball.copy(o.boundingSphere!)
    } else {
      if (o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere()
      ball.copy(o.geometry.boundingSphere!)
    }
    ball.applyMatrix4(object.matrixWorld)
    // The WebGPU screen passes draw a quad that is not part of the city.
    if (!(object as { isQuadMesh?: boolean }).isQuadMesh) lift()
    return this.intersectsSphere(ball)
  }
  Frustum.prototype.intersectsSprite = function (sprite: Sprite) {
    ball.center.set(0, 0, 0)
    ball.radius = 1.42
    ball.applyMatrix4(sprite.matrixWorld)
    lift()
    return this.intersectsSphere(ball)
  }
}

function fill(t: DataTexture, data: Float32Array, width: number, height: number): void {
  t.image = { data: data as unknown as Uint8Array, width, height } as DataTexture['image']
  t.needsUpdate = true
}

/** Hands the loaded relief to the shaders. Call before the city is first drawn. */
export function uploadRelief(): void {
  const r = relief()
  if (!r) return
  const count = r.tiles.length / (TILE * TILE)
  const [w, h] = [ATLAS * TILE, Math.max(1, Math.ceil(count / ATLAS)) * TILE]
  const atlas = new Float32Array(w * h)
  for (let t = 0; t < count; t++)
    for (let j = 0; j < TILE; j++) atlas.set(r.tiles.subarray((t * TILE + j) * TILE, (t * TILE + j + 1) * TILE), (Math.floor(t / ATLAS) * TILE + j) * w + (t % ATLAS) * TILE)
  fill(reliefTextures.coarse, r.coarse, r.nx * 10 + 1, r.nz * 10 + 1)
  fill(reliefTextures.atlas, atlas, w, h)
  fill(reliefTextures.index, r.index, r.nx, r.nz)
  frame.set(r.cx, r.cz, r.nx, r.nz)
}

