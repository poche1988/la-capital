import { Color } from 'three'

export type Club = 'fiebre' | 'guerreros'
/**
 * Clothes of the two clubs, named by the colour a walker is given: the shaders recognise it and draw the shirt or the
 * hooded top instead of a plain one. The crests are made up (CLAUDE.md: no official logos).
 */
export const KIT: Readonly<Record<Club, { readonly shirt: string; readonly hood: string }>> = {
  fiebre: { shirt: '#c8222a', hood: '#8c1418' },
  guerreros: { shirt: '#2a4fa8', hood: '#14264f' },
}
/** Dyes of the patterns. */
export const DYE = { red: '#c0141c', black: '#141214', blue: '#1c3f9f', yellow: '#f0bd1a', navy: '#1b3370', white: '#f2efe6' } as const

const glsl = (hex: string): string => `vec3(${new Color(hex).toArray().map((v) => v.toFixed(5)).join(', ')})`
/** `clubCloth(c, p)`: what a shirt of colour `c` looks like at `p`, in the pose the figure was modelled in (metres). */
export const CLOTH_GLSL = `
bool clubIs(vec3 a, vec3 b) { return distance(a, b) < 0.004; }
bool clubHood(vec3 c) { return clubIs(c, ${glsl(KIT.fiebre.hood)}) || clubIs(c, ${glsl(KIT.guerreros.hood)}); }
vec3 clubCloth(vec3 c, vec3 p) {
  bool redHood = clubIs(c, ${glsl(KIT.fiebre.hood)});
  bool blueHood = clubIs(c, ${glsl(KIT.guerreros.hood)});
  bool red = redHood || clubIs(c, ${glsl(KIT.fiebre.shirt)});
  bool blue = blueHood || clubIs(c, ${glsl(KIT.guerreros.shirt)});
  if (!red && !blue) return c;
  float w = max(fwidth(p.x), 0.0005);
  vec3 a = red ? ${glsl(DYE.red)} : ${glsl(DYE.blue)};
  vec3 b = red ? ${glsl(DYE.black)} : ${glsl(DYE.yellow)};
  float half_ = smoothstep(-w, w, p.x);
  float band = abs(fract(p.x / 0.13 + 0.25) - 0.5) * 0.13;
  vec3 cloth = red ? mix(b, a, half_) : mix(b, a, smoothstep(-w, w, band - 0.0325));
  if (redHood || blueHood) {
    float chest = smoothstep(-w, w, 0.045 - abs(p.y - 1.19));
    cloth = mix(red ? b : ${glsl(DYE.navy)}, red ? a : b, chest);
  }
  vec2 q = (p.xy - vec2(0.085, 1.33)) / 0.05;
  float side = q.y > 0.0 ? 0.85 : 0.85 * sqrt(max(0.0, 1.0 - q.y * q.y / 1.44));
  if (p.z > 0.0 && abs(q.x) < side && q.y < 1.0 && q.y > -1.2) {
    bool rim = abs(q.x) > side - 0.2 || q.y > 0.8;
    cloth = rim ? ${glsl(DYE.white)} : q.x * (q.y - 0.1) > 0.0 ? a : b;
  }
  return cloth;
}
`
