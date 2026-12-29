# Graphics libraries

This page records which free libraries could give a large visual gain on our stack and what testing showed. It was evaluated in December 2026 against three 0.187, R3F 9, drei 10 and postprocessing 6.39.

The Low, Medium and High presets use WebGL:
- drei `Sky`
- `FogExp2`
- `EffectComposer` with N8AO, Bloom, SMAA, ACES tone mapping, hue/saturation and vignette
- CC0 HDRI and textures from Poly Haven

The **Ultra** preset uses WebGPU (see below).

## Adopted

| Library | Licence | Use |
|---|---|---|
| [astronomy-engine](https://github.com/cosinekitty/astronomy) 2.1 | MIT | The sun's real position over Rosario (`game/sun.ts`). It is small and has no data files. |
| Web Audio API (browser) | none | Mixing, placing and engine synthesis (`game/audio`, see AUDIO.md). |
| three.js WebGPU renderer + TSL nodes (`three/webgpu`, `three/tsl`, addons) | MIT | The Ultra preset (`game/gpu`). |

## Evaluated, not adopted yet

**[@takram/three-atmosphere](https://www.npmjs.com/package/@takram/three-atmosphere) 0.19 (MIT, [three-geospatial](https://github.com/takram-design-engineering/three-geospatial))**
- What it offers: a physically based sky, aerial perspective and sun/sky light (Bruneton precomputed scattering), with R3F components and a postprocessing effect. Its sibling `@takram/three-clouds` adds volumetric clouds.
- It installs and type-checks against our versions.
- It was not adopted:
  - Generating the textures at runtime gave a black sky in our test.
  - The precomputed textures are about 10 MB, which is too heavy for phones.
  - It works in physical units, so our hand-tuned golden-hour lights looked very dark beside it.
- Worth revisiting once lighting moves to physical units. Use the precomputed textures, served from gh-pages, and keep them for the high preset only.

**[realism-effects](https://github.com/0beqz/realism-effects) (MIT)**
- What it offers: SSGI, SSR, TRAA and motion blur for `postprocessing`.
- Not adopted: it is unmaintained, and users on the three.js forum report breakage with recent three and R3F versions in 2026.

## The Ultra preset (WebGPU)

Ultra appears under **Calidad** only in browsers with WebGPU (desktop Chrome and Edge, Safari 26). Picking it reloads the page. `main.tsx` then requests an adapter and loads the `game/gpu` chunk (about 190 KB gzipped) before the game. If either step fails, the game drops back to High on WebGL.

What it adds over High:
- **Screen-space global illumination** ([SSGINode](https://threejs.org/docs/#SSGINode)): contact occlusion everywhere, plus a light colour bounce.
- **Screen-space reflections** ([SSRNode](https://threejs.org/docs/#SSRNode)) on the river and lagoons, on window glass, and on asphalt. The asphalt reads as a wet street at night, so shop windows, lamp light and tail lights reflect in it.
- **Temporal anti-aliasing and upscaling** (our variant of TAAUNode, `gpu/upscale.ts`), which also cleans up the GI noise.
- **A node sky** (`SkyMesh`) with drifting clouds and the same golden-hour grade as the WebGL sky.

How it is built:
- R3F 9 creates the renderer through an async `gl` factory ([migration guide](https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide)).
- `gpu/pipeline.ts` takes the frame from R3F and renders it through a `RenderPipeline` ([manual](https://threejs.org/manual/#en/webgpu-postprocessing)).
- The `onBeforeCompile` shaders have TSL twins in `gpu/ultra.ts`: facades, triplanar ground, water, walkers, branch dithering, relief (`gpu/reliefNodes.ts`) and sky. Each factory asks `gpu.kit` first.

Lessons from getting it to work:
- **G-buffer size.** WebGPU caps colour attachments at 32 bytes per pixel. A separate reflectivity target made the pipeline fail, so the SSR strength and roughness ride in the alpha of the normal and albedo targets.
- **Transparent surfaces.** WebGPU does not blend extra MRT targets unless told to. Lamp light pools and decals wiped the albedo and normals, which made GI paint orange discs and black squares. Those targets now blend like the material, and transparent materials write them with zero alpha.
- **SSR output.** The pass returns colour already weighted by the reflectivity, and its alpha is the hit distance. It is added, not alpha-blended.
- **GI bounce.** SSGI counts sky pixels as light, which washed out the dusk. Only 10% of the colour bounce is added.
- **Disposing memoised resources.** React's StrictMode (development only) unmounts and remounts while keeping memoised values. WebGL recompiled the disposed materials silently; WebGPU dropped them, and the walkers vanished. `useDisposeOnUnmount` waits a tick before disposing.
- **One material for all walker rigs.** In WebGPU every material is its own pipeline, so the rigs share one material and read the shirt colour from `userData`.

- **Culling the screen quad.** The relief changes `Frustum.intersectsObject`; applied to the full-screen quad of the pipeline it culled the whole picture. Quads are left out.

Known limits:
- The first time a material appears, its pipeline compiles and the frame hitches (for example, when the first traffic car comes into view).
- There is no measurement on a real gaming GPU yet. Treat headless numbers as functional checks, not performance.
- The crowd's blob shadows and the blood stains are not in the G-buffer, so they get no GI or reflections.

`?fx=gi,ssr,taa,bloom` chooses the Ultra stages. `?fx=view-albedo`, `view-normal`, `view-ao` and `view-gi` show a single buffer for debugging.

## Next candidates

- Cascaded shadow maps (three's `CSM` addon, MIT) to get crisp shadows across the whole streamed area.
- Instanced, wind-animated trees built from our own Blender models.
