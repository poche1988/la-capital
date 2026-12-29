/**
 * Compresses textures on the graphics card into BC7 (mode 6: one line of colour for each block of 4×4 texels, 16 steps
 * along it, and 8 bits per channel at its ends). It takes a quarter of the memory and the eye does not tell it apart.
 */
const WGSL = /* wgsl */ `
struct Job { width: u32, height: u32, offset: u32, srgb: u32 }
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> blocks: array<vec4u>;
@group(0) @binding(2) var<uniform> job: Job;
@group(0) @binding(3) var<storage, read_write> lost: atomic<u32>;

const W = array<f32, 16>(0., 4., 9., 13., 17., 21., 26., 30., 34., 38., 43., 47., 51., 55., 60., 64.);
var<private> px: array<vec4f, 16>;

fn encoded(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(0.)), vec3f(1. / 2.4)) - .055, c * 12.92, c <= vec3f(.0031308)); }

struct End { bits: vec4u, p: u32 }
/** The nearest colour that can be written down: 7 bits per channel, and one more that all four share. */
fn quantize(c: vec4f, opaque: bool) -> End {
  var best = End(vec4u(0u), 0u);
  var least = 1e9;
  for (var p = 0u; p < 2u; p++) {
    if (opaque && p == 0u) { continue; }
    let q = clamp(round((c - f32(p)) * .5), vec4f(0.), vec4f(127.));
    let d = q * 2. + f32(p) - c;
    let e = dot(d, d);
    if (e < least) { least = e; best = End(vec4u(q), p); }
  }
  return best;
}
fn value(e: End) -> vec4f { return vec4f(e.bits * 2u + e.p); }

struct Fit { a: End, b: End, steps: array<u32, 16>, error: f32 }
fn fit(a: vec4f, b: vec4f, opaque: bool) -> Fit {
  var f: Fit;
  f.a = quantize(a, opaque);
  f.b = quantize(b, opaque);
  let start = value(f.a);
  let along = value(f.b) - start;
  let size = max(dot(along, along), 1e-6);
  for (var i = 0u; i < 16u; i++) {
    let guess = i32(round(clamp(dot(px[i] - start, along) / size, 0., 1.) * 15.));
    var least = 1e9;
    for (var s = max(guess - 1, 0); s <= min(guess + 1, 15); s++) {
      let d = floor(start + along * W[s] / 64. + .5) - px[i];
      let e = dot(d, d);
      if (e < least) { least = e; f.steps[i] = u32(s); }
    }
    f.error += least;
  }
  return f;
}

var<private> word: vec4u;
var<private> at: u32;
fn put(v: u32, bits: u32) {
  let i = at / 32u;
  let s = at % 32u;
  word[i] |= v << s;
  if (s + bits > 32u) { word[i + 1u] |= v >> (32u - s); }
  at += bits;
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let wide = (job.width + 3u) / 4u;
  if (id.x >= wide || id.y >= (job.height + 3u) / 4u) { return; }
  var mean = vec4f(0.);
  var opaque = true;
  for (var i = 0u; i < 16u; i++) {
    let t = min(id.xy * 4u + vec2u(i % 4u, i / 4u), vec2u(job.width - 1u, job.height - 1u));
    var c = textureLoad(source, t, 0);
    if (job.srgb == 1u) { c = vec4f(encoded(c.rgb), c.a); }
    px[i] = round(c * 255.);
    if (px[i].a < 255.) { opaque = false; }
    mean += px[i] / 16.;
  }
  // The direction in which the colours of the block spread the most.
  var spread = mat4x4f();
  for (var i = 0u; i < 16u; i++) {
    let d = px[i] - mean;
    spread += mat4x4f(d * d.x, d * d.y, d * d.z, d * d.w);
  }
  var axis = vec4f(spread[0][0], spread[1][1], spread[2][2], spread[3][3]) + vec4f(.01, .02, .015, 0.);
  // From the channel that varies most, with the signs it has towards the others.
  var top = 0u;
  for (var i = 1u; i < 4u; i++) { if (axis[i] > axis[top]) { top = i; } }
  axis = spread[top] + vec4f(1e-4);
  for (var k = 0u; k < 8u; k++) { axis = spread * axis; axis /= max(length(axis), 1e-6); }
  var low = 1e9;
  var high = -1e9;
  for (var i = 0u; i < 16u; i++) { let t = dot(px[i] - mean, axis); low = min(low, t); high = max(high, t); }
  var best = fit(clamp(mean + axis * low, vec4f(0.), vec4f(255.)), clamp(mean + axis * high, vec4f(0.), vec4f(255.)), opaque);
  // With the steps chosen, the ends that suit them best (least squares), twice.
  for (var k = 0u; k < 2u; k++) {
    var aa = 0.; var ab = 0.; var bb = 0.;
    var ca = vec4f(0.); var cb = vec4f(0.);
    for (var i = 0u; i < 16u; i++) {
      let t = W[best.steps[i]] / 64.;
      let u = 1. - t;
      aa += u * u; ab += u * t; bb += t * t;
      ca += px[i] * u; cb += px[i] * t;
    }
    let det = aa * bb - ab * ab;
    if (abs(det) < 1e-4) { break; }
    let next = fit(clamp((ca * bb - cb * ab) / det, vec4f(0.), vec4f(255.)), clamp((cb * aa - ca * ab) / det, vec4f(0.), vec4f(255.)), opaque);
    if (next.error >= best.error) { break; }
    best = next;
  }
  // The first step is written with three bits, so it has to be in the lower half.
  if (best.steps[0] > 7u) {
    let a = best.a;
    best.a = best.b;
    best.b = a;
    for (var i = 0u; i < 16u; i++) { best.steps[i] = 15u - best.steps[i]; }
  }
  put(64u, 7u);
  for (var c = 0u; c < 4u; c++) { put(best.a.bits[c], 7u); put(best.b.bits[c], 7u); }
  put(best.a.p, 1u);
  put(best.b.p, 1u);
  put(best.steps[0], 3u);
  for (var i = 1u; i < 16u; i++) { put(best.steps[i], 4u); }
  blocks[job.offset + id.y * wide + id.x] = word;
  if (job.offset == 0u) { atomicAdd(&lost, u32(min(best.error, 8000.))); }
}`

export interface Level {
  readonly data: Uint8Array
  readonly width: number
  readonly height: number
}

let compiled: { device: GPUDevice; pipeline: Promise<GPUComputePipeline> } | null = null

export interface Packed {
  readonly levels: Level[]
  /** Mean squared error of the largest level, for each channel. */
  readonly error: number
}

/** All the levels of `source` as BC7 blocks. `srgb`: its colours are read as light and have to be coded again. */
export async function compress(device: GPUDevice, source: GPUTexture, srgb: boolean): Promise<Packed> {
  if (compiled?.device !== device)
    compiled = { device, pipeline: device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code: WGSL }), entryPoint: 'main' } }) }
  const pipeline = await compiled.pipeline
  const levels: { width: number; height: number; offset: number; blocks: number }[] = []
  let total = 0
  for (let i = 0; i < source.mipLevelCount; i++) {
    const [width, height] = [Math.max(1, source.width >> i), Math.max(1, source.height >> i)]
    const blocks = Math.ceil(width / 4) * Math.ceil(height / 4)
    levels.push({ width, height, offset: total, blocks })
    total += blocks
  }
  // The error goes after the blocks, on a boundary that can be bound.
  const step = 256
  const tail = Math.ceil((total * 16) / step) * step
  const size = tail + 16
  const out = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC })
  const read = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
  const jobs = device.createBuffer({ size: step * levels.length, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  levels.forEach((l, i) => device.queue.writeBuffer(jobs, i * step, new Uint32Array([l.width, l.height, l.offset, srgb ? 1 : 0])))
  try {
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    pass.setPipeline(pipeline)
    levels.forEach((l, i) => {
      pass.setBindGroup(0, device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: source.createView({ baseMipLevel: i, mipLevelCount: 1 }) },
          { binding: 1, resource: { buffer: out, size: tail } },
          { binding: 2, resource: { buffer: jobs, offset: i * step, size: 16 } },
          { binding: 3, resource: { buffer: out, offset: tail, size: 4 } },
        ],
      }))
      pass.dispatchWorkgroups(Math.ceil(l.width / 32), Math.ceil(l.height / 32))
    })
    pass.end()
    encoder.copyBufferToBuffer(out, 0, read, 0, size)
    device.queue.submit([encoder.finish()])
    await read.mapAsync(GPUMapMode.READ)
    const all = new Uint8Array(read.getMappedRange()).slice()
    const error = new DataView(all.buffer).getUint32(tail, true) / (levels[0]!.blocks * 16 * 3)
    return { error, levels: levels.map((l) => ({ width: l.width, height: l.height, data: all.subarray(l.offset * 16, (l.offset + l.blocks) * 16) })) }
  } finally {
    for (const buffer of [out, read, jobs]) buffer.destroy()
  }
}
