import { Bloom, N8AO, EffectComposer, HueSaturation, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { SMAAPreset, ToneMappingMode } from 'postprocessing'
import { useQualitySettings } from './quality/quality'
import { Grade } from './Grade'
import { gpu } from './gpu/registry'

/**
 * Contact shade, HDR bloom and filmic highlight rolloff. Medium shades a quarter of the pixels for AO.
 * Skipped entirely at low quality so weak GPUs keep their frame rate.
 */
export function Effects() {
  const { effects } = useQualitySettings()
  if (gpu.kit) return <gpu.kit.Effects />
  if (effects === 'off') return null
  return (
    <EffectComposer multisampling={0}>
      <N8AO aoRadius={1.35} intensity={1.85} distanceFalloff={.7} halfRes={effects !== 'full'}
        depthAwareUpsampling quality={effects === 'full' ? 'medium' : 'performance'} />
      <Bloom intensity={0.32} luminanceThreshold={1.15} luminanceSmoothing={0.32} mipmapBlur />
      <HueSaturation saturation={-0.025} hue={0} />
      <Grade />
      <Vignette offset={0.3} darkness={0.21} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <SMAA preset={effects === 'full' ? SMAAPreset.HIGH : SMAAPreset.LOW} />
    </EffectComposer>
  )
}
