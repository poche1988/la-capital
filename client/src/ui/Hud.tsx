import { QUALITY_LEVELS, parseLevel, useQualityStore } from '../game/quality/quality'
import { useStatsStore } from '../game/stats/statsStore'
import { useVehicleHud } from '../game/vehicle/vehicleStore'

const QUALITY_NAMES = { low: 'Baja', medium: 'Media', high: 'Alta' }

export function Hud() {
  const level = useQualityStore((s) => s.level)
  const setLevel = useQualityStore((s) => s.setLevel)
  const { fps, drawCalls, triangles, chunkMs } = useStatsStore()
  const { nearCar, driving, kmh } = useVehicleHud()

  return (
    <div className="hud">
      <div className="hud-panel hud-stats">
        <div>
          {fps} FPS · {drawCalls} llamadas · {(triangles / 1000).toFixed(0)}k triángulos
        </div>
        {chunkMs !== null && <div title="Promedio de los últimos 25 sectores, sin contar la descarga">Generación · {chunkMs.toFixed(1)} ms por sector</div>}
        <label>
          Calidad{' '}
          <select value={level} onChange={(e) => setLevel(parseLevel(e.target.value))}>
            {QUALITY_LEVELS.map((l) => (
              <option key={l} value={l}>
                {QUALITY_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {(nearCar || driving) && (
        <div className="hud-panel hud-help" style={{ bottom: 70, textAlign: 'center' }}>
          {driving ? `${kmh} km/h · W/S acelerar/frenar · A/D girar · E bajar` : 'E: subir al auto'}
        </div>
      )}
      <div className="hud-panel hud-help">
        Arrastrá para mirar · WASD moverte · Shift correr · Espacio saltar · E auto · M mapa · T hora · Esc soltar el mouse
      </div>
    </div>
  )
}
