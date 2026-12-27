import { MeshDepthMaterial } from 'three'

/** Shadows of what carries its own level (buildings, bridges), at that level. */
export const levelDepth = new MeshDepthMaterial()
levelDepth.defines = { RELIEF_LEVEL: '' }
