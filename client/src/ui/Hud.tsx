import { gpu } from '../game/gpu/registry'
import { QUALITY_LEVELS, QUALITY_PRESETS, parseLevel, useQualityStore, type QualityLevel } from '../game/quality/quality'
import { useStatsStore } from '../game/stats/statsStore'
import { useVehicleHud } from '../game/vehicle/vehicleStore'
import { isTouchDevice } from '../game/input/input'
import { useCombatHud } from '../game/combat/combat'
import { isMuted, setMuted, unlockAudio } from '../game/audio/sfx'
import { useState } from 'react'

const QUALITY_NAMES = { low: 'Baja', medium: 'Media', high: 'Alta', ultra: 'Ultra (WebGPU)' }

/** The renderer is chosen at start-up, so moving to or from Ultra reloads the page with the new choice stored. */
function changeLevel(setLevel: (l: QualityLevel) => void, next: QualityLevel): void {
  setLevel(next)
  if (QUALITY_PRESETS[next].renderer !== (gpu.kit ? 'webgpu' : 'webgl')) window.location.reload()
}

function carHint(driving: boolean, kmh: number): string {
  if (isTouchDevice) return driving ? `${kmh} km/h · joystick: acelerar, frenar y girar` : 'Tocá «Subir» para manejar'
  return driving ? `${kmh} km/h · W/S acelerar/frenar · A/D girar · E bajar` : 'E: subir al auto'
}

const CONTROLS_HINT = isTouchDevice
  ? 'Joystick: caminar (al borde, correr) · 👊 piña · Deslizá la pantalla para mirar · Pellizcá para acercar'
  : 'Arrastrá para mirar · WASD moverte · Shift correr · Espacio saltar · F o clic piña · E auto · M mapa · T hora · Esc soltar el mouse'

export function Hud() {
  const level = useQualityStore((s) => s.level)
  const setLevel = useQualityStore((s) => s.setLevel)
  const { fps, drawCalls, triangles, chunkMs } = useStatsStore()
  const { nearCar, driving, kmh } = useVehicleHud()
  const { health, banner } = useCombatHud()
  const [muted, setMutedState] = useState(isMuted)
  const toggleSound = (): void => {
    unlockAudio()
    const next = !isMuted()
    setMuted(next)
    setMutedState(next)
  }

  return (
    <div className={isTouchDevice ? 'hud hud-touch' : 'hud'}>
      <div className="hud-panel hud-stats">
        <div className="hud-perf">
          {fps} FPS · {drawCalls} llamadas · {(triangles / 1000).toFixed(0)}k triángulos
        </div>
        {chunkMs !== null && <div className="hud-perf" title="Promedio de los últimos 25 sectores, sin contar la descarga">Generación · {chunkMs.toFixed(1)} ms por sector</div>}
        <label>
          Calidad{' '}
          <select value={level} onChange={(e) => changeLevel(setLevel, parseLevel(e.target.value))}>
            {QUALITY_LEVELS.map((l) => (
              <option key={l} value={l}>
                {QUALITY_NAMES[l]}
              </option>
            ))}
          </select>
        </label>{' '}
        <button type="button" className="hud-sound" onClick={toggleSound} aria-pressed={!muted} title={muted ? 'Activar sonido' : 'Silenciar'}>
          {muted ? '🔇' : '🔊'}
        </button>
      </div>
      {(nearCar || driving) && (
        <div className="hud-panel hud-help" style={{ bottom: 70, textAlign: 'center' }}>
          {carHint(driving, kmh)}
        </div>
      )}
      <div className="hud-panel hud-help hud-tip">{CONTROLS_HINT}</div>
      <div className="hud-health" role="meter" aria-label="Salud" aria-valuemin={0} aria-valuemax={100} aria-valuenow={health}>
        <div style={{ width: `${health}%`, background: health > 50 ? '#5fd16a' : health > 25 ? '#f0b43c' : '#e5484d' }} />
      </div>
      {banner && <div className="hud-banner">{banner}</div>}
    </div>
  )
}
