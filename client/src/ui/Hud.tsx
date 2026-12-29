import { useEffect, useState } from 'react'
import { HEROES, useCast } from '../game/player/cast'
import { useStatsStore } from '../game/stats/statsStore'
import { useVehicleHud } from '../game/vehicle/vehicleStore'
import { isTouchDevice } from '../game/input/input'
import { useCombatHud } from '../game/combat/combat'
import { openMenu, useMenu } from '../game/menu'
import { useBodyHud } from '../game/player/swim'
import { useWantedHud } from '../game/police/wanted'
import { useFlyHud } from '../game/fly/fly'
import { BodyHud } from './BodyHud'
import { useCover } from './cover'
import { GunHud } from './GunHud'
import { RadioHud } from './RadioHud'
import { ToolBar } from './ToolBar'
import { ZoneName } from './ZoneName'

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

function Perf() {
  const { fps, drawCalls, triangles, chunkMs } = useStatsStore()
  const shown = useMenu((s) => s.fps)
  return (
    <div className="hud-panel hud-stats" hidden={!shown}>
      <div className="hud-perf">
        {fps} FPS · {drawCalls} llamadas · {(triangles / 1000).toFixed(0)}k triángulos
      </div>
      {chunkMs !== null && <div className="hud-perf" title="Promedio de los últimos 25 sectores, sin contar la descarga">Generación · {chunkMs.toFixed(1)} ms por sector</div>}
    </div>
  )
}

/** The one line that matters now, or nothing. How to play is in the menu. */
function Hint() {
  const { nearCar, driving, afloat } = useVehicleHud()
  const { near, on, air } = useFlyHud()
  const swimming = useBodyHud((s) => s.swimming)
  const playing = useCover((s) => s.phase === 'gone')
  // Where to find the instructions, during the first seconds of every game.
  const [welcome, setWelcome] = useState(true)
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => setWelcome(false), 7000)
    return () => window.clearTimeout(timer)
  }, [playing])
  const t = isTouchDevice
  let text: string | null = null
  // Fades after a while: a reminder, not an instruction to act on.
  let brief = false
  if (afloat) text = t ? '¡Se hunde! Tocá «Bajar»' : '¡Se hunde! E: salir nadando'
  else if (playing && welcome && !driving && !on) [text, brief] = [t ? '¿Cómo se juega? Tocá ☰' : '¿Cómo se juega? Esc: menú', true]
  else if (on && !air) text = t ? 'Joystick arriba: correr hasta despegar' : 'Mantené W: correr hasta despegar'
  else if (near && !on) text = t ? null : 'E: ponerte el paramotor'
  else if (nearCar && !driving) text = t ? null : 'E: subir'
  else if (swimming) [text, brief] = [t ? 'Mantené 👊 para bucear' : 'Mantené F para bucear · Espacio: subir', true]
  if (!text) return null
  return <div key={text} className={'hud-panel hud-help' + (brief ? ' hud-brief' : '')} role="status">{text}</div>
}

/** Speed, and height with the paramotor. */
function Speed() {
  const { driving, kmh } = useVehicleHud()
  const fly = useFlyHud()
  if (!driving && !fly.air) return null
  return (
    <div className="hud-speed">
      {fly.air && <span>{fly.metres} <small>m</small></span>}
      <span>{fly.air ? fly.kmh : kmh} <small>km/h</small></span>
    </div>
  )
}

export function Hud() {
  const { health, banner } = useCombatHud()
  const hero = useCast((s) => HEROES.find((h) => h.id === s.id)!.name)
  const menu = useMenu((s) => s.open)
  return (
    <div className={isTouchDevice ? 'hud hud-touch' : 'hud'} style={{ visibility: menu ? 'hidden' : undefined }}>
      <button type="button" className="hud-round hud-menu" onClick={(e) => {
        e.currentTarget.blur()
        openMenu()
      }} aria-label={`Menú: ${hero}, ajustes y cómo jugar`} title="Menú (Esc)">☰</button>
      <Perf />
      <WantedStars />
      <GunHud />
      {!isTouchDevice && <ToolBar />}
      <RadioHud />
      <ZoneName />
      <Hint />
      <Speed />
      <div className="hud-health" role="meter" aria-label="Salud" aria-valuemin={0} aria-valuemax={100} aria-valuenow={health}>
        <div style={{ width: `${health}%`, background: health > 50 ? '#5fd16a' : health > 25 ? '#f0b43c' : '#e5484d' }} />
      </div>
      <BodyHud />
      {banner && <div className="hud-banner">{banner}</div>}
    </div>
  )
}
