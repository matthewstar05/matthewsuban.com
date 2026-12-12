import { Color, Vector2, Vector3, Vector4 } from 'three'

/** Uniforms shared by every custom shader. Mutate `.value`, never replace the objects. */
export const G = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uGlowLevel: { value: 0 },                    // 0 day, 0.86 sunrise, 0.95 sunset, 1.0 night (keeps lights lit in twilight)
  uStarLevel: { value: 0 },
  uSunWarmth: { value: 0 },                    // warm rose/amber dawn & dusk tint
  uBaseSunDir: { value: new Vector3(0.6, 0.53, 0.3).normalize() },
  uSunDir: { value: new Vector3(0.6, 0.53, 0.3).normalize() },
  uMoonDir: { value: new Vector3(-0.6, 0.74, -0.35).normalize() },
  uLightDir: { value: new Vector3() },        // sun by day, moon by night (blended)
  uLightColor: { value: new Color() },
  uAmbient: { value: new Color() },
  uSkyTop: { value: new Color() },
  uSkyHorizon: { value: new Color() },
  uSkyBelow: { value: new Color() },          // the sea of cloud below the horizon
  uFogColor: { value: new Color() },
  uFogNear: { value: 60 },
  uFogFar: { value: 260 },
  uWindDir: { value: new Vector2(0.86, 0.5).normalize() },
  uWind: { value: 1 },                        // overall strength
  uGust: { value: 0 },                        // 0..1 slow gust envelope
  uPointer: { value: new Vector3(1e4, 0, 1e4) }, // island-local pointer position on the ground
  uPointerStrength: { value: 0 },
  uIslandBob: { value: 0 },
  uPondLight: { value: new Vector4(0, 0, 0, 0) }, // pond centre (world xyz) and radius; radius 0 = no pond
}

export type Tier = 'low' | 'medium' | 'high'
