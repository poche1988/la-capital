import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { input, stickFromOffset, tapKey } from '../game/input/input'
import { useVehicleHud } from '../game/vehicle/vehicleStore'

const STICK_RADIUS = 56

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

      <div className="touch-buttons">
        {(nearCar || driving) && (
          <button type="button" className="touch-btn touch-action" onPointerDown={() => (input.interactQueued = true)}>
            {driving ? 'Bajar' : 'Subir'}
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
        {!driving && (
          <div className="touch-pair">
            <button type="button" className="touch-btn touch-jump" aria-label="Saltar" onPointerDown={() => (input.jumpQueued = true)}>
              ⤒
            </button>
            <button type="button" className="touch-btn touch-punch" aria-label="Piña" onPointerDown={() => (input.punchQueued = true)}>
              👊
            </button>
          </div>
        )}
      </div>

      <div className="touch-top">
        <button type="button" className="touch-small" onClick={() => tapKey('KeyM')}>Mapa</button>
        {canFullscreen() && (
          <button type="button" className="touch-small" aria-label="Pantalla completa" onClick={() => void toggleFullscreen()}>⛶</button>
        )}
      </div>
    </div>
  )
}
