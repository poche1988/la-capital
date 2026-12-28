import { gpu } from '../game/gpu/registry'
import { QUALITY_LEVELS, QUALITY_PRESETS, parseLevel, useQualityStore, type QualityLevel } from '../game/quality/quality'
import { useStatsStore } from '../game/stats/statsStore'
import { useVehicleHud } from '../game/vehicle/vehicleStore'
import { isTouchDevice } from '../game/input/input'
import { useCombatHud } from '../game/combat/combat'
import { isMuted, setMuted, unlockAudio } from '../game/audio/sfx'
import { useEffect, useState } from 'react'
import { timeOfDay } from '../game/timeOfDay'
import { describeWeather, weather } from '../game/weather/weather'
import { HEROES, useCast } from '../game/player/cast'
import { RadioHud } from './RadioHud'
import { ZoneName } from './ZoneName'
import { useFlyHud } from '../game/fly/fly'
import { GunHud } from './GunHud'
import { ToolBar } from './ToolBar'
import { BodyHud } from './BodyHud'
import { useBodyHud } from '../game/player/swim'
import { useSkills } from '../game/player/skills'
import { useWantedHud } from '../game/police/wanted'

const QUALITY_NAMES = { low: 'Baja', medium: 'Media', high: 'Alta', ultra: 'Ultra (WebGPU)' }

/** The renderer is chosen at start-up, so moving to or from Ultra reloads the page with the new choice stored. */
function changeLevel(setLevel: (l: QualityLevel) => void, next: QualityLevel): void {
  setLevel(next)
  if (QUALITY_PRESETS[next].renderer === (gpu.kit ? 'webgpu' : 'webgl')) return
  // Cover the game at once; the reloaded page opens with the same screen. Two frames let the browser paint it.
  const cover = document.createElement('div')
  cover.className = 'boot'
  cover.setAttribute('role', 'status')
  cover.innerHTML = '<strong>La Capital</strong><div class="boot-bar"><i></i></div><span>Cambiando de motor gráfico…</span>'
  document.body.append(cover)
  requestAnimationFrame(() => requestAnimationFrame(() => window.location.reload()))
}

function flyHint({ near, on, air, metres, kmh }: { near: boolean; on: boolean; air: boolean; metres: number; kmh: number }): string | null {
  if (air) return isTouchDevice ? `${metres} m · ${kmh} km/h · joystick: arriba gas, abajo freno, a los lados girar` : `${metres} m · ${kmh} km/h · W gas (subir) · S frenar y aterrizar suave · A/D girar · Shift bajar rápido`
  if (on) return isTouchDevice ? 'Joystick arriba: correr hasta despegar · «Dejar»: sacarte el paramotor' : 'Mantené W: correr hasta despegar · A/D girar · E sacarte el paramotor'
  return near ? (isTouchDevice ? 'Tocá «Volar» para ponerte el paramotor' : 'E: ponerte el paramotor') : null
}

function carHint(driving: boolean, kmh: number, afloat: boolean, bike: boolean): string {
  if (afloat) return isTouchDevice ? '¡El auto se hunde! Tocá «Bajar» para salir nadando' : '¡El auto se hunde! E: salir nadando'
  if (bike && driving) return isTouchDevice ? `${kmh} km/h · joystick: pedalear (al borde, más fuerte) y girar · «Freno»` : `${kmh} km/h · W pedalear · Shift más fuerte · S frenar · A/D girar · E bajar`
  if (isTouchDevice) return driving ? `${kmh} km/h · joystick: acelerar, frenar y girar · «Freno»: freno de mano · «Cámara»: vista aérea` : 'Tocá «Subir» para manejar'
  return driving ? `${kmh} km/h · W/S acelerar/frenar · A/D girar · Espacio freno de mano · R/T radio · V cámara aérea · E bajar (en marcha, tirarse) · en moto, Shift: levantar una rueda` : 'E: subir'
}

const SWIM_HINT = isTouchDevice ? 'Joystick: nadar (al borde, rápido) · Mantené 👊 para bucear' : 'WASD nadar · Shift más rápido · mantené F o clic para bucear · Espacio subir'

const CONTROLS_HINT = isTouchDevice
  ? 'Joystick: caminar (al borde, correr) · 👊 piñas y patada · 🛡 cubrirse (con ⤒, esquivar) · Elegí abajo qué llevar en la mano · Revólver: tocá FUEGO para tirar, mantenelo para apuntar · Aerosol: mantené PINTAR y arrastrá · Deslizá la pantalla para mirar · Pellizcá para acercar'
  : 'Arrastrá para mirar · WASD moverte · Shift correr · Espacio saltar o trepar · F o clic piñas y patada · X o clic derecho cubrirse (+ Espacio, esquivar) · 1 a 5 o Q: manos, revólver, cuchillo y aerosoles (clic usar, clic derecho apuntar, R recargar) · C camiseta · E subir/bajar o robar un auto, una moto o una bici · V cámara aérea al manejar · M mapa · Tab habilidades · Esc soltar el mouse'

function clockText(hour: number): string {
  const total = Math.floor(hour * 60)
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** Rosario's real time and weather; re-reads the shared state twice a minute (no per-frame React updates). */
function WeatherBadge() {
  const read = (): string => {
    const w = weather.target
    const time = clockText(timeOfDay.clock)
    return weather.live ? `Rosario · ${time} · ${Math.round(w.temp)} °C · ${describeWeather(w.code)}` : `Rosario · ${time}`
  }
  const [text, setText] = useState(read)
  useEffect(() => {
    const id = window.setInterval(() => setText(read()), 2_000)
    return () => window.clearInterval(id)
  }, [])
  return (
    <div className="hud-panel hud-weather" title="Hora y clima reales de Rosario (Open-Meteo)">
      {text}
      <a className="hud-credit" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
    </div>
  )
}

/** Wanted level: five stars under the minimap, lit ones pulse. */
function WantedStars() {
  const stars = useWantedHud((s) => s.stars)
  if (stars === 0) return null
  return (
    <div className="hud-wanted" role="status" aria-label={`Buscado: ${stars} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= stars ? 'on' : ''}>★</span>
      ))}
    </div>
  )
}

export function Hud() {
  const level = useQualityStore((s) => s.level)
  const setLevel = useQualityStore((s) => s.setLevel)
  const { fps, drawCalls, triangles, chunkMs } = useStatsStore()
  const { nearCar, driving, kmh, afloat, bike } = useVehicleHud()
  const flight = flyHint(useFlyHud())
  const swimming = useBodyHud((s) => s.swimming)
  const { health, banner } = useCombatHud()
  const [muted, setMutedState] = useState(isMuted)
  const heroId = useCast((s) => s.id)
  const hero = useCast((s) => HEROES.find((h) => h.id === s.id)!.name)
  const bare = useCast((s) => s.bare)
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
        <button type="button" className="hud-sound" onClick={() => useSkills.setState((s) => ({ open: !s.open }))} title="Habilidades (Tab)" aria-label="Habilidades">
          📊
        </button>
        {!isTouchDevice && (
          <button type="button" className="hud-sound" onClick={() => useCast.getState().toggleShirt()} aria-pressed={bare} title={(bare ? 'Ponerse la camiseta' : 'Sacarse la camiseta') + ' (C)'}>
            {bare ? '👕' : '💪'}
          </button>
        )}
      </div>
      <button type="button" className="hud-hero" onClick={() => useCast.getState().setOpen(true)}>
        <img src={`${import.meta.env.BASE_URL}people/${heroId}${bare ? '-bare' : ''}.webp`} alt="" width={36} height={36} draggable={false} />
        <span>
          <strong>{hero}</strong>
          Cambiar jugador
        </span>
      </button>
      <WeatherBadge />
      <WantedStars />
      <GunHud />
      <ToolBar />
      <RadioHud />
      <ZoneName />
      {swimming && !nearCar && (
        <div className="hud-panel hud-help" style={{ bottom: 70, textAlign: 'center' }}>
          {SWIM_HINT}
        </div>
      )}
      {flight && (
        <div className="hud-panel hud-help" style={{ bottom: 70, textAlign: 'center' }}>
          {flight}
        </div>
      )}
      {!flight && (nearCar || driving) && (
        <div className="hud-panel hud-help" style={{ bottom: 70, textAlign: 'center' }}>
          {carHint(driving, kmh, afloat, bike)}
        </div>
      )}
      <div className="hud-panel hud-help hud-tip">{CONTROLS_HINT}</div>
      <div className="hud-health" role="meter" aria-label="Salud" aria-valuemin={0} aria-valuemax={100} aria-valuenow={health}>
        <div style={{ width: `${health}%`, background: health > 50 ? '#5fd16a' : health > 25 ? '#f0b43c' : '#e5484d' }} />
      </div>
      <BodyHud />
      {banner && <div className="hud-banner">{banner}</div>}
    </div>
  )
}
