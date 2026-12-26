import { Effect } from 'postprocessing'
import { Uniform } from 'three'

/**
 * Brightness and contrast that never leave a channel below zero. The stock effects do for saturated colours (the
 * yellow centre line has almost no blue), and the next colour space conversion then turns the pixel into a black NaN.
 */
class GradeEffect extends Effect {
  constructor(brightness: number, contrast: number) {
    super('GradeEffect', /* glsl */ `
      uniform float brightness;
      uniform float contrast;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = sRGBTransferOETF(vec4(max(inputColor.rgb, 0.0), 1.0)).rgb;
        c = max((c + brightness - 0.5) / (1.0 - contrast) + 0.5, 0.0);
        outputColor = vec4(sRGBTransferEOTF(vec4(c, 1.0)).rgb, inputColor.a);
      }`, { uniforms: new Map([['brightness', new Uniform(brightness)], ['contrast', new Uniform(contrast)]]) })
  }
}

const grade = new GradeEffect(0.012, 0.07)

export const Grade = () => <primitive object={grade} dispose={null} />
