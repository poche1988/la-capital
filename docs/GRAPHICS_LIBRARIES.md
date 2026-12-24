# Graphics libraries

This page records which free libraries could give a large visual gain on our stack and what testing showed. It was evaluated in December 2026 against three 0.187, R3F 9, drei 10 and postprocessing 6.39.

The current pipeline uses:
- drei `Sky`
- `FogExp2`
- `EffectComposer` with N8AO, Bloom, SMAA, ACES tone mapping, hue/saturation and vignette
- CC0 HDRI and textures from Poly Haven

## Adopted

| Library | Licence | Use |
|---|---|---|
| [astronomy-engine](https://github.com/cosinekitty/astronomy) 2.1 | MIT | The sun's real position over Rosario (`game/sun.ts`). It is small and has no data files. |
| Web Audio API (browser) | none | Procedural engine, tyre, punch and city sound (`game/audio`). It ships no files. |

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

**three.js WebGPU renderer + TSL nodes (MIT, in `three/webgpu`)**
- What it offers: [SSGINode](https://threejs.org/docs/#SSGINode), GTAO, TRAA, SSR and bloom as node post-processing ([manual](https://threejs.org/manual/#en/webgpu-postprocessing)). This is the biggest possible jump in quality: real-time global illumination and reflections on wet asphalt and the river.
- What it would take:
  - R3F 9 can run it through an async `gl` factory ([migration guide](https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide)).
  - Every custom `ShaderMaterial` would have to be ported to TSL: facades, water, triplanar ground and blood.
  - `@react-three/postprocessing` would no longer be used.
- Recommendation: a separate milestone behind a flag, starting with the facade and water shaders.

## Next candidates

- Cascaded shadow maps (three's `CSM` addon, MIT) to get crisp shadows across the whole streamed area.
- Instanced, wind-animated trees built from our own Blender models.
