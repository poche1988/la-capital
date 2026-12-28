import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, Vector2 } from 'three'

// A shared, tileable random lattice. Hardware interpolation and mipmaps keep
// distant cloud edges stable when the camera moves.
export function weatherNoise() {
  const bytes = new Uint8Array(256*256)
  let state = 317
  for (let i=0;i<bytes.length;i++) {
    state = (Math.imul(1664525,state)+1013904223) >>> 0
    bytes[i] = state >>> 24
  }
  const map = new DataTexture(bytes,256,256,RedFormat)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

export const cloudWind = new Vector2()
export const cloudShader = /* glsl */ `
uniform sampler2D skyNoise;
uniform vec2 cloudWind;
float skyLayer(vec2 v){
  vec2 p = v * 256.;
  vec2 f = fract(p);
  return texture2D(skyNoise, (floor(p) + f*f*(3.-2.*f) + .5) / 256.).r;
}
float clouds(vec2 p){
  mat2 r = mat2(1.67,1.21,-1.21,1.67);
  float n = .50*skyLayer(p);
  p = r*p; n += .26*skyLayer(p);
  p = r*p; n += .14*skyLayer(p);
  p = r*p; n += .07*skyLayer(p);
  return n + .03*skyLayer(r*p);
}
vec3 cloudLight(vec3 sky, vec3 ray, vec3 sun, float cover, float night){
  vec2 p = ray.xz * .022 / max(.055,ray.y+.045) + cloudWind;
  float n = clouds(p);
  float cut = mix(.66,.17,cover);
  float density = smoothstep(cut-.055,cut+.14,n);
  float facing = max(0.,dot(ray,sun));
  float lit = smoothstep(-.15,.24,sun.y);
  vec3 ambient = mix(vec3(.012,.02,.048),vec3(.44,.53,.66),lit);
  vec3 sunlight = mix(vec3(1.9,.57,.24),vec3(1.18,1.16,1.09),smoothstep(.06,.52,sun.y));
  float edge = 1.-smoothstep(cut,cut+.24,n);
  float scatter = (.38+.62*edge)*(1.-.85*cover)*(1.-night);
  vec3 cloud = ambient*(1.-.45*cover) + sunlight*scatter*(.7+1.4*pow(facing,8.));
  cloud += sunlight*pow(facing,64.)*edge*scatter*2.;
  return mix(sky,cloud,density*smoothstep(.015,.14,ray.y)*.94);
}
`
