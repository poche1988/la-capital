import { Bloom, N8AO, BrightnessContrast, EffectComposer, HueSaturation, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useQualitySettings } from './quality/quality'
import { gpu } from './gpu/registry'

/**
 * Painterly, sun-baked look: gentle bloom on bright surfaces, warm saturation, a soft vignette and filmic tone mapping.
 * Skipped entirely at low quality so weak GPUs keep their frame rate.
 */
export function Effects() {
  const { effects } = useQualitySettings()
  if (gpu.kit) return <gpu.kit.Effects />
  if (effects === 'off') return null
  return (
    <EffectComposer multisampling={0}>
      {effects === 'full' ? <N8AO aoRadius={2.2} intensity={2.2} distanceFalloff={1} quality="medium" /> : <></>}
      <Bloom intensity={0.35} luminanceThreshold={0.85} luminanceSmoothing={0.3} mipmapBlur />
      <HueSaturation saturation={0.045} hue={0.02} />
      <BrightnessContrast brightness={0.02} contrast={0.025} />
      <Vignette offset={0.3} darkness={0.32} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {effects === 'full' ? <SMAA /> : <></>}
    </EffectComposer>
  )
}
