/** Mean linear luminance of the concrete and plaster albedo maps, to use them as neutral grain. */
export const MEAN_CONCRETE = 0.464
export const MEAN_PLASTER = 0.273

/**
 * The facade panel function, written once and compiled for both renderers: GLSL for WebGL and, through `toWgsl`, WGSL for
 * the WebGPU preset. It is therefore limited to the subset both share: typed locals with an initialiser, no ternaries,
 * no loops, no swizzle writes, and no scalar/vector mixing inside min/max/clamp/step.
 *
 * `facadeBay` works in metres on the panel (x to the right, y up, seen from the street). `ray` is the view direction into
 * the wall, scaled so it advances one metre in depth. Openings are really recessed: the ray is carried to the depth of the
 * pane, so jambs, lintel and sill appear with the right parallax; behind the glass it continues into a furnished room
 * (interior mapping). Result columns:
 *   0 rgb colour, a coverage (0 = bare wall)   1 rgb emitted light, a glass
 *   2 xy normal tilt, z roughness, w wall shade  3 xy sign uv, z sign weight, w blinds
 */
export const FACADE_GLSL = `
float fRand(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float fLine(float d, float w, float f) { return clamp((w * 0.5 - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, w / f); }
float fSpan(float x, float a, float b, float f) { return clamp((x - a) / f + 0.5, 0.0, 1.0) * clamp((b - x) / f + 0.5, 0.0, 1.0); }
float fBox(vec2 p, vec2 a, vec2 b, vec2 f) { return fSpan(p.x, a.x, b.x, f.x) * fSpan(p.y, a.y, b.y, f.y); }
float fRibs(float x, float period, float f) { return mix(abs(fract(x / period) - 0.5) * 2.0, 0.5, clamp(f / period * 1.6, 0.0, 1.0)); }
float fNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (vec2(3.0) - 2.0 * f);
  float n = i.x + i.y * 57.0;
  return mix(mix(fRand(n), fRand(n + 1.0), u.x), mix(fRand(n + 57.0), fRand(n + 58.0), u.x), u.y);
}
vec3 fHue(float n) { return vec3(0.5) + 0.5 * cos(6.2832 * (vec3(n) + vec3(0.0, 0.33, 0.67))); }
vec3 fRoom(vec2 q, vec2 size, float depth, vec3 ray, float id, float shop) {
  float rx = ray.x + 0.0001;
  float ry = ray.y + 0.0001;
  float tx = (step(0.0, rx) * size.x - q.x) / rx;
  float ty = (step(0.0, ry) * (size.y - 0.22) - q.y) / ry;
  float t = max(min(min(tx, ty), depth), 0.0);
  vec2 h = q + ray.xy * t;
  float back = step(depth - 0.001, t);
  float side = (1.0 - back) * step(tx, ty);
  float across = mix(t, h.x, back);
  vec3 paint = mix(vec3(0.72, 0.66, 0.56), fHue(fRand(id + 4.1)) * 0.6 + vec3(0.2), 0.22);
  vec3 wall = paint * mix(0.62, 0.8, back);
  float sofa = step(h.y, 0.55 + 0.9 * fRand(floor(across / 0.9) + id)) * step(0.3, fRand(floor(across / 0.9) + id * 1.7));
  wall = mix(wall, paint * vec3(0.22, 0.17, 0.14), sofa * (1.0 - shop));
  float art = fBox(vec2(across, h.y), vec2(1.1, 1.35), vec2(1.9, 1.95), vec2(0.03, 0.03)) * step(0.45, fRand(id + 8.3));
  wall = mix(wall, fHue(fRand(id + 2.9)) * 0.45, art * (1.0 - shop));
  // Shops differ in shelf spacing, size of the goods and how high they are stacked.
  float pitch = 0.3 + 0.35 * fRand(id + 14.3);
  float grain = 0.07 + 0.4 * fRand(id + 15.9) * fRand(id + 16.3);
  float stacked = 0.95 + 1.4 * fRand(id + 17.1);
  float row = floor(h.y / pitch);
  float item = fRand(floor(across / grain) + row * 37.0 + id);
  float stock = step(fract(h.y / pitch), 0.35 + 0.5 * item) * step(0.12, item);
  vec3 goods = mix(vec3(0.17, 0.13, 0.1), mix(fHue(item * 5.3), vec3(0.5, 0.38, 0.26), 0.78) * 0.55, stock);
  wall = mix(wall, goods, shop * step(h.y, stacked));
  float up = step(0.0, ry);
  float lamp = smoothstep(0.45, 0.2, length(vec2(h.x - size.x * 0.5, t - depth * 0.45)));
  vec3 level = mix(vec3(0.3, 0.2, 0.13) * mix(1.0, 1.5, shop), vec3(0.72, 0.7, 0.66) + vec3(2.2) * lamp, up);
  vec3 c = mix(level, wall, min(1.0, back + side));
  return c * (1.0 / (1.0 + 0.1 * t * t));
}
vec3 fJoinery(float style) {
  vec3 c = vec3(0.8, 0.8, 0.78);
  if (style > 0.5) { c = vec3(0.13, 0.2, 0.13); }
  if (style > 1.5) { c = vec3(0.09, 0.09, 0.1); }
  if (style > 2.5) { c = vec3(0.045, 0.045, 0.05); }
  if (style > 3.5) { c = vec3(0.42, 0.39, 0.33); }
  if (style > 4.5) { c = vec3(0.24, 0.12, 0.06); }
  if (style > 5.5) { c = vec3(0.72, 0.7, 0.64); }
  if (style > 6.5) { c = vec3(0.17, 0.12, 0.08); }
  return c;
}
vec3 fBlinds(float style) {
  vec3 c = vec3(0.74, 0.73, 0.69);
  if (style > 0.5) { c = vec3(0.16, 0.25, 0.16); }
  if (style > 1.5) { c = vec3(0.4, 0.24, 0.12); }
  if (style > 2.5) { c = vec3(0.32, 0.32, 0.33); }
  if (style > 3.5) { c = vec3(0.62, 0.55, 0.42); }
  if (style > 4.5) { c = vec3(0.3, 0.16, 0.08); }
  if (style > 5.5) { c = vec3(0.7, 0.64, 0.52); }
  if (style > 6.5) { c = vec3(0.6, 0.6, 0.58); }
  return c;
}
mat4 facadeBay(vec2 p, vec2 size, float code, float id, float night, vec3 ray, vec2 px, vec3 sun) {
  float kind = code - 16.0 * floor(code / 16.0);
  float style = floor(code / 64.0);
  float era = style - 4.0 * floor(style / 4.0);
  float rnd = fRand(id);
  float day = 1.0 - night;
  vec4 none = vec4(0.0, 0.0, 0.0, 0.0);
  if (kind < 0.5) { return mat4(none, none, vec4(0.0, 0.0, 0.9, 1.0), none); }
  if (kind > 6.5 && kind < 7.5) { return mat4(none, none, vec4(0.0, 0.0, 0.95, 1.0), none); }
  // Parapet of small columns, with the sky behind.
  if (kind > 10.5) {
    float along = abs(fract(p.x / 0.27) - 0.5) * 0.27;
    float t = clamp((p.y - 0.16) / max(size.y - 0.3, 0.1), 0.0, 1.0);
    float belly = 0.05 + 0.045 * sin(3.1416 * min(1.0, t * 1.35)) + 0.03 * step(0.9, t) + 0.03 * step(t, 0.07);
    float gap = clamp((along - belly) / px.x + 0.5, 0.0, 1.0) * fSpan(p.y, 0.14, size.y - 0.14, px.y) * fSpan(p.x, 0.16, size.x - 0.16, px.x);
    gap = mix(gap, gap * 0.5, clamp(px.x * 9.0 - 0.4, 0.0, 1.0));
    return mat4(vec4(mix(vec3(0.02, 0.025, 0.04), vec3(0.3, 0.36, 0.43), day), gap), none, vec4(0.0, 0.0, 0.9, 1.0 - 0.25 * smoothstep(0.02, 0.0, along - belly) * (1.0 - gap) * step(belly * 0.55, along)), none);
  }
  float barred = step(9.5, kind);
  if (barred > 0.5) { kind = 1.0; }
  if (kind > 8.5) {
    float edge = max(fSpan(p.y, size.y - 0.06, size.y + 1.0, px.y), fLine(p.x, 0.05, px.x));
    return mat4(vec4(mix(vec3(0.12, 0.19, 0.2), vec3(0.3, 0.3, 0.31), edge), 1.0), vec4(0.0, 0.0, 0.0, 0.55 * (1.0 - edge)), vec4(0.0, 0.0, mix(0.08, 0.4, edge), 1.0), none);
  }
  float w = 1.7;
  float h = 1.25;
  float sill = 1.0;
  float depth = 0.2;
  if (era > 0.5) { w = 1.1; h = 2.1; sill = 0.6; depth = 0.3; }
  if (era > 1.5) { w = 1.4; h = 1.4; sill = 0.9; depth = 0.22; }
  if (era > 2.5) { w = 2.35; h = 1.85; sill = 0.5; depth = 0.18; }
  if (kind > 1.5 && kind < 2.5) { h = sill + h; sill = 0.05; h = min(h, 2.3); w = max(w, 1.2); }
  if (kind > 2.5 && kind < 3.5) { w = 0.6; h = 0.55; sill = 1.6; depth = 0.14; }
  if (kind > 3.5 && kind < 4.5) { w = 1.02 + 0.35 * step(0.5, era) * step(era, 1.5); h = 2.25 + 0.4 * step(0.5, era) * step(era, 1.5); sill = 0.0; depth = 0.26; }
  if (kind > 4.5 && kind < 5.5) { w = size.x - 0.5; h = 2.4; sill = 0.0; depth = 0.3; }
  if (kind > 5.5 && kind < 6.5) { w = 2.75; h = 2.3; sill = 0.0; depth = 0.22; }
  if (kind > 7.5) { w = 2.5; h = 2.55; sill = 0.0; depth = 0.9; }
  // Rooms four metres and a half high: openings to match, with a fanlight over the door.
  if (era > 0.5 && era < 1.5 && size.y > 3.9) {
    if (kind < 1.5) { h = 2.75; sill = 0.55; w = 1.15; }
    if (kind > 3.5 && kind < 4.5) { h = 3.3; w = 1.3; }
    if (kind > 1.5 && kind < 2.5) { h = 2.95; }
  }
  w = min(w, size.x - 0.4);
  h = min(h, size.y - sill - 0.32);
  vec2 lo = vec2((size.x - w) * 0.5, sill);
  vec2 hi = lo + vec2(w, h);
  float open = fBox(p, lo, hi, px);
  float shade = 1.0;
  float cover = open;
  vec3 trim = vec3(0.52, 0.5, 0.46);
  // Sill, drip shadow and the rain streaks it leaves on the wall below.
  float isWindow = step(kind, 3.5);
  float ledge = isWindow * step(0.3, sill) * fBox(p, vec2(lo.x - 0.09, lo.y - 0.08), vec2(hi.x + 0.09, lo.y), px);
  shade = shade * (1.0 - 0.38 * isWindow * step(0.3, sill) * fBox(p, vec2(lo.x - 0.07, lo.y - 0.2), vec2(hi.x + 0.07, lo.y - 0.08), px + vec2(0.05, 0.05)));
  float column = floor(p.x * 13.0);
  float streak = mix(fRand(column + id), fRand(column + 1.0 + id), smoothstep(0.0, 1.0, fract(p.x * 13.0)));
  float below = clamp((lo.y - p.y) / 1.1, 0.0, 1.0);
  shade = shade * (1.0 - 0.34 * isWindow * streak * streak * step(p.y, lo.y) * (1.0 - below) * fSpan(p.x, lo.x - 0.1, hi.x + 0.1, 0.12));
  // Old houses: raised plaster surround and a small cornice over the opening.
  float old = step(0.5, era) * step(era, 1.5) * step(kind, 4.5) * (1.0 - step(2.5, kind) * step(kind, 3.5));
  float around = old * fBox(p, vec2(lo.x - 0.14, lo.y), vec2(hi.x + 0.14, hi.y + 0.14), px) * (1.0 - open);
  float hood = old * fBox(p, vec2(lo.x - 0.26, hi.y + 0.14), vec2(hi.x + 0.26, hi.y + 0.26), px);
  shade = shade * (1.0 - 0.4 * old * fBox(p, vec2(lo.x - 0.24, hi.y), vec2(hi.x + 0.24, hi.y + 0.14), px + vec2(0.03, 0.05)));
  float rim = old * max(fLine(p.x - lo.x + 0.14, 0.025, px.x), fLine(p.x - hi.x - 0.14, 0.025, px.x)) * fSpan(p.y, lo.y, hi.y + 0.14, px.y);
  cover = max(cover, max(ledge, max(around, hood)));
  if (cover < 0.003) {
    if (kind < 4.5 || kind > 5.5) { return mat4(none, none, vec4(0.0, 0.0, 0.9, shade), none); }
  }
  vec3 stucco = trim * (1.0 + 0.25 * hood) * (1.0 - 0.35 * rim) * (1.0 - 0.3 * around * fSpan(p.y, hi.y + 0.02, hi.y + 0.14, 0.06));
  // Carry the ray to the pane.
  vec2 q = p + ray.xy * depth;
  float pane = fBox(q, lo, hi, px * 1.4);
  float jamb = 0.62;
  if (q.y > hi.y) { jamb = 0.36; }
  if (q.y < lo.y) { jamb = 0.85; }
  vec2 s = q + sun.xy * (depth / max(sun.z, 0.06));
  float sunlit = fBox(s, lo, hi, px + vec2(0.03, 0.03)) * step(0.02, sun.z) * step(0.0, sun.y);
  float lightIn = mix(0.55, 1.0, sunlit);
  vec3 col = trim * jamb;
  vec3 glow = vec3(0.0);
  float glass = 0.0;
  float rough = 0.85;
  float blind = 0.0;
  vec3 label = vec3(0.0);
  vec2 tilt = vec2(fRand(id + 1.3) - 0.5, fRand(id + 5.7) - 0.5) * 0.035;
  vec2 g = q - lo;
  vec3 joinery = fJoinery(style);
  vec3 warm = mix(vec3(1.0, 0.66, 0.34), vec3(0.8, 0.88, 1.0), step(0.78, fRand(id + 6.1)));
  if (kind < 3.5) {
    float frame = 1.0 - fBox(g, vec2(0.06, 0.06), vec2(w - 0.06, h - 0.06), px);
    frame = max(frame, fLine(g.x - w * 0.5, 0.075, px.x));
    if (era > 0.5 && era < 1.5) { frame = max(frame, max(fLine(g.y - h * 0.74, 0.07, px.y), fLine(g.y - h * 0.37, 0.035, px.y))); }
    if (era > 1.5 && era < 2.5) { frame = max(frame, max(fLine(g.y - h * 0.5, 0.035, px.y), max(fLine(g.x - w * 0.25, 0.03, px.x), fLine(g.x - w * 0.75, 0.03, px.x)))); }
    float lit = night * step(0.58, rnd) * (0.45 + 0.75 * fRand(id + 7.7));
    vec3 room = fRoom(q, size, 3.4, ray, id, 0.0);
    // Curtains: none, drawn to the sides, or a sheer across the whole window.
    float pick = fRand(id + 3.7);
    float gap = step(pick, 0.8) * (0.12 + 0.36 * fRand(id + 9.1));
    float drape = step(0.3, pick) * clamp((abs(g.x / w - 0.5) - gap) * w / px.x + 0.5, 0.0, 1.0);
    drape = drape * mix(0.94, 0.72, step(0.8, pick));
    float fold = mix(0.86 + 0.14 * sin(g.x * 44.0 + 3.0 * sin(g.x * 9.0 + id)), 0.86, clamp(px.x * 9.0, 0.0, 1.0));
    vec3 cloth = mix(vec3(0.78, 0.75, 0.68), fHue(fRand(id + 2.2)) * 0.5 + vec3(0.22), 0.35 * step(0.7, fRand(id + 4.9))) * fold;
    vec3 inside = room * (vec3(0.16 * day + 0.012) + warm * lit * 1.5);
    vec3 cloths = cloth * (vec3(0.27 * day * lightIn + 0.012) + warm * lit * 0.8);
    glow = mix(inside, cloths, drape) * (1.0 - frame);
    glass = 1.0 - frame;
    col = mix(vec3(0.02, 0.025, 0.028), joinery * lightIn, frame);
    rough = mix(0.06, 0.55, frame);
    // Roller blinds, the signature of the Rosario apartment block: each window stopped at its own height.
    float drop = fRand(id + 11.3);
    float shut = 0.07;
    if (drop > 0.4) { shut = 0.1 + 0.5 * fRand(id + 12.9); }
    if (drop > 0.78 - 0.1 * night) { shut = 1.0; }
    if (kind > 2.5) { shut = 0.0; }
    blind = clamp((g.y - h * (1.0 - shut)) / px.y + 0.5, 0.0, 1.0) * step(0.001, shut);
    float slat = fRibs(g.y, 0.055, px.y);
    vec3 roll = fBlinds(style) * (0.66 + 0.34 * slat) * (0.88 + 0.2 * fRand(id + 13.1)) * lightIn;
    roll = roll * (1.0 - 0.45 * fSpan(g.y, h * (1.0 - shut), h * (1.0 - shut) + 0.04, px.y));
    col = mix(col, roll, blind);
    glow = glow * (1.0 - blind) + warm * (lit * 0.05 * blind * (1.0 - slat));
    glass = glass * (1.0 - blind);
    rough = mix(rough, 0.62, blind);
  }
  if (kind > 3.5 && kind < 4.5) {
    vec3 wood = mix(joinery, mix(vec3(0.24, 0.12, 0.055), vec3(0.1, 0.16, 0.13), step(0.6, rnd)), 0.75);
    float transom = step(2.05, g.y);
    float mid = old * fLine(g.x - w * 0.5, 0.02, px.x);
    float half_ = mix(w, w * 0.5, old);
    float cell = fract(g.x / half_) * half_;
    float panelLow = fBox(vec2(cell, g.y), vec2(0.11, 0.18), vec2(half_ - 0.11, 0.86), px);
    float panelTop = fBox(vec2(cell, g.y), vec2(0.11, 1.0), vec2(half_ - 0.11, 1.93), px);
    float inner = max(fBox(vec2(cell, g.y), vec2(0.15, 0.22), vec2(half_ - 0.15, 0.82), px), fBox(vec2(cell, g.y), vec2(0.15, 1.04), vec2(half_ - 0.15, 1.89), px));
    float groove = max(panelLow, panelTop) - inner;
    float grain = 0.9 + 0.1 * sin(g.x * 90.0 + 4.0 * sin(g.y * 3.0 + id)) * clamp(1.0 - px.x * 40.0, 0.0, 1.0);
    col = wood * grain * (1.0 - 0.5 * groove) * (1.0 - 0.6 * mid) * lightIn;
    float knob = smoothstep(0.045, 0.025, length(vec2(g.x - w * mix(0.88, 0.57, old), g.y - 1.02)));
    col = mix(col, vec3(0.62, 0.45, 0.18), knob);
    rough = 0.5;
    float pan = transom * fBox(g, vec2(0.07, 2.1), vec2(w - 0.07, h - 0.06), px);
    glass = pan;
    col = mix(col, vec3(0.03), pan);
    glow = vec3(0.75, 0.6, 0.4) * pan * (0.05 * day + night * step(0.4, rnd) * 0.7);
  }
  if (kind > 5.5 && kind < 6.5) {
    vec3 metal = mix(vec3(0.46, 0.46, 0.44), mix(vec3(0.28, 0.15, 0.08), vec3(0.16, 0.2, 0.19), step(0.75, rnd)), step(0.5, rnd));
    float rib = mix(fRibs(g.y, 0.13, px.y), fRibs(g.x, 0.2, px.x), step(0.35, fRand(id + 2.0)));
    col = metal * (0.6 + 0.4 * rib) * lightIn * (1.0 - 0.25 * clamp(1.0 - g.y * 1.4, 0.0, 1.0));
    col = col * (1.0 - 0.7 * fLine(g.x - w * 0.5, 0.025, px.x));
    rough = 0.55;
  }
  if (kind > 7.5) {
    float frame = max(1.0 - fBox(g, vec2(0.05, 0.05), vec2(w - 0.05, h - 0.05), px), max(fLine(g.x - w * 0.3, 0.05, px.x), max(fLine(g.x - w * 0.7, 0.05, px.x), fLine(g.y - 2.1, 0.05, px.y))));
    vec3 hall = fRoom(q, size, 5.0, ray, id, 0.0);
    glow = hall * (0.2 * day + 1.1 * night) * vec3(1.0, 0.86, 0.68) * (1.0 - frame);
    glass = 1.0 - frame;
    col = mix(vec3(0.02), vec3(0.06, 0.06, 0.065) * lightIn, frame);
    rough = mix(0.05, 0.4, frame);
  }
  if (kind > 4.5 && kind < 5.5) {
    float closed = step(fRand(id + 21.0), 0.2 + 0.32 * night);
    float frame = max(1.0 - fBox(g, vec2(0.05, 0.32), vec2(w - 0.05, h - 0.05), px), max(fLine(g.x - w * 0.34, 0.05, px.x), max(fLine(g.x - w * 0.66, 0.05, px.x), fLine(g.y - 2.05, 0.04, px.y))));
    vec3 store = fRoom(q, size, 4.5, ray, id, 1.0);
    vec3 lamp = mix(vec3(1.0, 0.82, 0.58), vec3(0.9, 0.96, 1.0), step(0.55, rnd));
    float mirror = fRibs(g.y, 0.09, px.y);
    vec3 shutter = mix(vec3(0.4, 0.4, 0.39), mix(vec3(0.15, 0.22, 0.27), vec3(0.3, 0.13, 0.1), step(0.5, fRand(id + 23.0))), step(0.55, fRand(id + 22.0))) * (0.62 + 0.38 * mirror) * (1.0 - 0.3 * clamp(1.0 - g.y * 1.6, 0.0, 1.0));
    glow = store * lamp * (0.4 * day + 1.35 * night) * (1.0 - frame) * (1.0 - closed);
    glass = (1.0 - frame) * (1.0 - closed);
    col = mix(mix(vec3(0.02), joinery * 0.8, frame), shutter, closed) * lightIn;
    rough = mix(mix(0.05, 0.5, frame), 0.5, closed);
    float top = min(size.y - 0.04, 3.14);
    float board = fBox(p, vec2(lo.x, 2.73), vec2(hi.x, top), px) * step(3.0, size.y);
    float pick = floor(fRand(id + 31.0) * 31.99);
    vec2 at = clamp((p - vec2(lo.x, 2.73)) / vec2(w, max(top - 2.73, 0.1)), vec2(0.01, 0.03), vec2(0.99, 0.97));
    label = vec3((pick - 4.0 * floor(pick / 4.0) + at.x) / 4.0, (floor(pick / 4.0) + at.y) / 8.0, board);
    cover = max(cover, board);
  }
  // Iron bars in front of the window.
  vec2 r = p - lo;
  float bar = barred * max(fLine(fract(r.x / 0.13) * 0.13 - 0.065, 0.02, px.x), max(fLine(r.y - h * 0.12, 0.03, px.y), fLine(r.y - h * 0.88, 0.03, px.y)));
  bar = max(bar, barred * fLine(abs(fract(r.x / 0.26) - 0.5) * 0.26 - abs(fract(r.y / 0.4) - 0.5) * 0.2, 0.014, px.x) * step(0.5, fRand(id + 41.0)));
  col = mix(col, vec3(0.03, 0.032, 0.035) + vec3(0.5) * step(0.7, fRand(id + 43.0)), bar);
  glow = glow * (1.0 - bar);
  glass = glass * (1.0 - bar);
  col = mix(trim * jamb, col, max(pane, bar));
  col = mix(stucco, col, open);
  glow = glow * pane * open;
  glass = glass * pane * open;
  rough = mix(0.88, rough, pane * open);
  return mat4(vec4(col, cover), vec4(glow, glass), vec4(tilt * glass, rough, shade), vec4(label, blind * pane * open));
}
`

/** Rewrites the shared subset above as WGSL, with `facadeBay` first because three parses the first declaration. */
export function toWgsl(source: string): string {
  const type = (t: string) => (t === 'float' ? 'f32' : t === 'mat4' ? 'mat4x4f' : `${t}f`)
  const out = source
    .replace(/^(float|vec[234]|mat4) (\w+)\(([^)]*)\) \{/gm, (_, ret: string, name: string, args: string) =>
      `fn ${name}(${args.split(',').map((a) => a.trim().split(' ')).map(([t = '', n]) => `${n}: ${type(t)}`).join(', ')}) -> ${type(ret)} {`)
    .replace(/(^|[\s{])(float|vec[234]) (\w+) = /g, (_, lead: string, t: string, name: string) => `${lead}var ${name}: ${type(t)} = `)
    .replace(/\b(vec[234])\(/g, '$1f(')
    .replace(/\bmat4\(/g, 'mat4x4f(')
  const main = out.indexOf('fn facadeBay')
  return out.slice(main) + out.slice(0, main)
}
