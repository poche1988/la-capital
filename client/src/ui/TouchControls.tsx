import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { input, lookBy, stickFromOffset, tapKey, toggleAerial } from '../game/input/input'
import { useGunHud } from '../game/combat/gun'
import { isSpray, useTools } from '../game/combat/tools'
import { useCast } from '../game/player/cast'
import { useFlyHud } from '../game/fly/fly'
import { useVehicleHud } from '../game/vehicle/vehicleStore'

const STICK_RADIUS = 56
/** Holding the fire button longer than this aims; a shorter tap shoots whoever is in front. */
const TAP_MS = 190
const AIM_SENSITIVITY = 0.0042

/**
 * Fire button. Tap: turns to the person in front and shoots. Hold: aims over the shoulder; dragging the same thumb
 * moves the sights (with a light pull towards people) and letting go fires.
 */
function FireButton() {
  const press = useRef<{ id: number; x: number; y: number; timer: number } | null>(null)
  const self = useRef<HTMLButtonElement>(null)
  const end = (fire: boolean): void => {
    const p = press.current
    if (!p) return
    window.clearTimeout(p.timer)
    press.current = null
    if (fire) input.fireQueued = input.aimHeld ? 'aimed' : 'auto'
    input.aimHeld = false
    self.current?.classList.remove('aiming')
  }
  return (
    <button
      ref={self}
      type="button"
      className="touch-btn touch-fire"
      aria-label="Disparar: tocá para tirar, mantené para apuntar"
      onPointerDown={(e) => {
        if (press.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const timer = window.setTimeout(() => {
          input.aimHeld = input.aimAssist = true
          self.current?.classList.add('aiming')
        }, TAP_MS)
        press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, timer }
      }}
      onPointerMove={(e) => {
        const p = press.current
        if (!p || p.id !== e.pointerId) return
        if (input.aimHeld) lookBy(e.clientX - p.x, e.clientY - p.y, AIM_SENSITIVITY)
        p.x = e.clientX
        p.y = e.clientY
      }}
      onPointerUp={(e) => press.current?.id === e.pointerId && end(true)}
      onPointerCancel={(e) => press.current?.id === e.pointerId && end(false)}
    >
      FUEGO
    </button>
  )
}

/** Paints for as long as it is held; dragging the same thumb moves the line. */
function SprayButton() {
  const press = useRef<{ id: number; x: number; y: number } | null>(null)
  const end = (id: number): void => {
    if (press.current?.id !== id) return
    press.current = null
    input.sprayHeld = false
  }
  return (
    <button
      type="button"
      className="touch-btn touch-fire touch-spray"
      aria-label="Pintar: mantené y arrastrá"
      onPointerDown={(e) => {
        if (press.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        press.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        input.sprayHeld = true
      }}
      onPointerMove={(e) => {
        const p = press.current
        if (!p || p.id !== e.pointerId) return
        lookBy(e.clientX - p.x, e.clientY - p.y, AIM_SENSITIVITY)
        p.x = e.clientX
        p.y = e.clientY
      }}
      onPointerUp={(e) => end(e.pointerId)}
      onPointerCancel={(e) => end(e.pointerId)}
    >
      PINTAR
    </button>
  )
}

function canFullscreen(): boolean {
  return typeof document !== 'undefined' && typeof document.documentElement.requestFullscreen === 'function'
}

async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
      return
    }
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    // Landscape suits the game; browsers that cannot lock simply keep the current orientation.
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
    await orientation.lock?.('landscape').catch(() => undefined)
  } catch {
    // Fullscreen can be refused (iOS Safari, embedded views); the game still works in the page.
  }
}

/**
 * On-screen controls for phones and tablets: a floating joystick on the left (push to the edge to run,
 * or to accelerate fully in the car), action buttons on the right, and the scene itself for looking around.
 * Writes straight into the shared input object, so nothing here re-renders per frame.
 */
export function TouchControls() {
  const { nearCar, driving } = useVehicleHud()
  const flight = useFlyHud()
  const armed = useGunHud((s) => s.drawn)
  const painting = useTools((s) => isSpray(s.held))
  const knife = useTools((s) => s.held === 'knife')
  const bare = useCast((s) => s.bare)
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const active = useRef<{ id: number; x: number; y: number } | null>(null)

  const place = (x: number, y: number, kx: number, ky: number): void => {
    if (base.current) Object.assign(base.current.style, { left: `${x - STICK_RADIUS}px`, top: `${y - STICK_RADIUS}px` })
    if (knob.current) knob.current.style.transform = `translate(${kx}px, ${ky}px)`
  }
  const release = (): void => {
    active.current = null
    input.stick.x = input.stick.z = 0
    base.current?.classList.remove('touch-stick-on')
    if (base.current) Object.assign(base.current.style, { left: '', top: '' })
    if (knob.current) knob.current.style.transform = ''
  }

  const onDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (active.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const zone = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - zone.left
    const y = e.clientY - zone.top
    active.current = { id: e.pointerId, x, y }
    base.current?.classList.add('touch-stick-on')
    place(x, y, 0, 0)
  }
  const onMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const a = active.current
    if (!a || a.id !== e.pointerId) return
    const zone = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - zone.left - a.x
    const dy = e.clientY - zone.top - a.y
    const stick = stickFromOffset(dx, dy, STICK_RADIUS)
    input.stick.x = stick.x
    input.stick.z = stick.z
    place(a.x, a.y, stick.x * STICK_RADIUS, -stick.z * STICK_RADIUS)
  }
  const onUp = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (active.current?.id === e.pointerId) release()
  }

  return (
    <div className="touch">
      <div className="touch-stick-zone" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div ref={base} className="touch-stick">
          <div ref={knob} className="touch-knob" />
        </div>
      </div>

      <div className={driving || flight.on ? 'touch-buttons' : 'touch-buttons touch-over-tools'}>
        {(flight.near || (flight.on && !flight.air)) && (
          <button type="button" className="touch-btn touch-action" onPointerDown={() => (input.interactQueued = true)}>
            {flight.on ? 'Dejar' : 'Volar'}
          </button>
        )}
        {flight.air && (
          <button
            type="button"
            className="touch-btn touch-handbrake"
            aria-label="Bajar rápido"
            onPointerDown={() => (input.diveHeld = true)}
            onPointerUp={() => (input.diveHeld = false)}
            onPointerCancel={() => (input.diveHeld = false)}
            onPointerLeave={() => (input.diveHeld = false)}
          >
            Picar
          </button>
        )}
        {!flight.near && !flight.on && (nearCar || driving) && (
          <button type="button" className="touch-btn touch-action" onPointerDown={() => (input.interactQueued = true)}>
            {driving ? 'Bajar' : 'Subir'}
          </button>
        )}
        {driving && (
          <button type="button" className="touch-btn touch-camera" aria-label="Cambiar entre la cámara aérea y la de la calle" onPointerDown={toggleAerial}>
            Cámara
          </button>
        )}
        {driving && (
          <button
            type="button"
            className="touch-btn touch-handbrake"
            aria-label="Freno de mano"
            onPointerDown={() => input.keys.add('Space')}
            onPointerUp={() => input.keys.delete('Space')}
            onPointerCancel={() => input.keys.delete('Space')}
            onPointerLeave={() => input.keys.delete('Space')}
          >
            Freno
          </button>
        )}
        {!driving && !flight.on && (
          <div className="touch-pair">
            <div className="touch-column touch-left">
              {!armed && !painting && (
                <button
                  type="button"
                  className="touch-btn touch-gun"
                  aria-label="Cubrirse; con el salto, esquivar"
                  onPointerDown={() => (input.guardHeld = true)}
                  onPointerUp={() => (input.guardHeld = false)}
                  onPointerCancel={() => (input.guardHeld = false)}
                  onPointerLeave={() => (input.guardHeld = false)}
                >
                  🛡
                </button>
              )}
              <button type="button" className="touch-btn touch-jump" aria-label="Saltar o trepar" onPointerDown={() => (input.jumpQueued = true)}>
                ⤒
              </button>
            </div>
            <div className="touch-column">
              {armed ? (
                <FireButton />
              ) : painting ? (
                <SprayButton />
              ) : (
                <button
                  type="button"
                  className="touch-btn touch-punch"
                  aria-label="Golpe; en el agua, mantené para bucear"
                  onPointerDown={() => (input.punchQueued = input.diveHeld = true)}
                  onPointerUp={() => (input.diveHeld = false)}
                  onPointerCancel={() => (input.diveHeld = false)}
                  onPointerLeave={() => (input.diveHeld = false)}
                >
                  {knife ? '🔪' : '👊'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="touch-top">
        <button type="button" className="touch-small" aria-pressed={bare} aria-label={bare ? 'Ponerse la camiseta' : 'Sacarse la camiseta'} onClick={() => useCast.getState().toggleShirt()}>{bare ? '👕' : '💪'}</button>
        <button type="button" className="touch-small" onClick={() => tapKey('KeyM')}>Mapa</button>
        {canFullscreen() && (
          <button type="button" className="touch-small" aria-label="Pantalla completa" onClick={() => void toggleFullscreen()}>⛶</button>
        )}
      </div>
    </div>
  )
}
