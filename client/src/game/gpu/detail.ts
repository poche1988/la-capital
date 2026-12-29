import { renderGroup, uniform } from 'three/tsl'

/**
 * Mip level offset of the ground and wall textures. With fewer pixels drawn than shown, the card would pick blurrier
 * textures than the rebuilt picture can hold; this asks for those of the full size.
 */
export const detail = uniform(0).setGroup(renderGroup)
