import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { useGunHud } from '../game/combat/gun'
import { isSpray, toolName, useTools } from '../game/combat/tools'
import { useFlyHud } from '../game/fly/fly'
import { input, lookBy, stickFromOffset, toggleAerial } from '../game/input/input'
import { canTilt, resumeTilt, steerWithStick, steerWithTilt, useTilt } from '../game/input/tilt'
import { useMenu } from '../game/menu'
import { coloursOf, useCast } from '../game/player/cast'
import { useBodyHud } from '../game/player/swim'
import { useVehicleHud } from '../game/vehicle/vehicleStore'
import { ToolBar, ToolIcon } from './ToolBar'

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
  useEffect(() => () => {
    window.clearTimeout(press.current?.timer)
    input.aimHeld = false
  }, [])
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
      className="touch-btn touch-main touch-fire"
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
  useEffect(() => () => void (input.sprayHeld = false), [])
  const end = (id: number): void => {
    if (press.current?.id !== id) return
    press.current = null
    input.sprayHeld = false
  }
  return (
    <button
      type="button"
      className="touch-btn touch-main touch-fire touch-spray"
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

/** A button that does something for as long as it is held. The finger may slide off it without letting go. */
function Hold({ className, label, set, children }: { className: string; label: string; set: (held: boolean) => void; children: ReactNode }) {
  const finger = useRef<number | null>(null)
  const latest = useRef(set)
  useEffect(() => void (latest.current = set))
  // It can vanish under the finger: getting out of the car, or opening the menu.
  useEffect(() => () => {
    if (finger.current !== null) latest.current(false)
  }, [])
  const end = (e: ReactPointerEvent): void => {
    if (finger.current !== e.pointerId) return
    finger.current = null
    set(false)
  }
  return (
    <button
      type="button"
      className={'touch-btn ' + className}
      aria-label={label}
      onPointerDown={(e) => {
        if (finger.current !== null) return
        e.currentTarget.setPointerCapture(e.pointerId)
        finger.current = e.pointerId
        set(true)
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {children}
    </button>
  )
}

/** Floating joystick: it starts wherever the thumb lands on the left side; pushed to the edge, run or floor it. */
function Joystick() {
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const active = useRef<{ id: number; x: number; y: number } | null>(null)
  useEffect(() => () => void (input.stick.x = input.stick.z = 0), [])

  const place = (x: number, y: number, kx: number, ky: number): void => {
    if (base.current) Object.assign(base.current.style, { left: `${x - STICK_RADIUS}px`, top: `${y - STICK_RADIUS}px` })
    if (knob.current) knob.current.style.transform = `translate(${kx}px, ${ky}px)`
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
    const stick = stickFromOffset(e.clientX - zone.left - a.x, e.clientY - zone.top - a.y, STICK_RADIUS)
    input.stick.x = stick.x
    input.stick.z = stick.z
    place(a.x, a.y, stick.x * STICK_RADIUS, -stick.z * STICK_RADIUS)
  }
  const onUp = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (active.current?.id !== e.pointerId) return
    active.current = null
    input.stick.x = input.stick.z = 0
    base.current?.classList.remove('touch-stick-on')
    if (base.current) Object.assign(base.current.style, { left: '', top: '' })
    if (knob.current) knob.current.style.transform = ''
  }
  return (
    <div className="touch-stick-zone" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div ref={base} className="touch-stick">
        <div ref={knob} className="touch-knob" />
      </div>
    </div>
  )
}

const handbrake = (held: boolean): void => void (held ? input.keys.add('Space') : input.keys.delete('Space'))

/** With the phone as the wheel: brake and reverse under the left thumb, accelerator under the right one. */
function Pedals() {
  const feet = useRef({ gas: false, brake: false })
  const press = (pedal: 'gas' | 'brake') => (held: boolean): void => {
    feet.current[pedal] = held
    input.stick.z = feet.current.brake ? -1 : feet.current.gas ? 1 : 0
  }
  return (
    <>
      <div className="touch-pad touch-pad-left">
        <Hold className="touch-pedal" label="Frenar y marcha atrás" set={press('brake')}>Frenar<br />atrás</Hold>
      </div>
      <div className="touch-pad">
        <Hold className="touch-pedal touch-gas" label="Acelerar" set={press('gas')}>Acelerar</Hold>
      </div>
    </>
  )
}

/** Asked once, at the wheel for the first time: nobody finds an option they do not know about. */
function TiltOffer() {
  const mode = useTilt((s) => s.mode)
  if (mode !== null || !canTilt()) return null
  return (
    <div className="touch-offer" role="dialog" aria-label="Cómo querés doblar">
      <strong>¿Doblar inclinando el celu?</strong>
      <span>Lo movés como un volante y los pulgares aceleran y frenan.</span>
      <div>
        <button type="button" className="menu-main" onClick={() => void steerWithTilt()}>Sí, probar</button>
        <button type="button" onClick={() => steerWithStick()}>No, joystick</button>
      </div>
    </div>
  )
}

function Driving() {
  const tilted = useTilt((s) => s.live)
  return (
    <>
      {tilted ? <Pedals /> : <Joystick />}
      <Hold className={tilted ? 'touch-handbrake touch-handbrake-left' : 'touch-handbrake'} label="Freno de mano" set={handbrake}>Freno<br />de mano</Hold>
      <div className="touch-row">
        <button type="button" className="touch-pill" aria-label="Cambiar entre la cámara aérea y la de la calle" onPointerDown={toggleAerial}>Cámara</button>
        <button type="button" className="touch-pill touch-action" onPointerDown={() => (input.interactQueued = true)}>Bajar</button>
      </div>
      {canTilt() && (
        <button type="button" className="hud-round touch-wheel" aria-label={tilted ? 'Doblar con el joystick' : 'Doblar inclinando el celu'} onClick={() => (tilted ? steerWithStick() : void steerWithTilt())}>
          {tilted ? '🕹' : '📱'}
        </button>
      )}
      <TiltOffer />
    </>
  )
}

function Flying() {
  const { near, on, air } = useFlyHud()
  return (
    <>
      <Joystick />
      {air && <div className="touch-pad"><Hold className="touch-main" label="Bajar rápido" set={(held) => (input.diveHeld = held)}>Picar</Hold></div>}
      {(near || (on && !air)) && (
        <div className="touch-row">
          <button type="button" className="touch-pill touch-action" onPointerDown={() => (input.interactQueued = true)}>{on ? 'Dejar' : 'Volar'}</button>
        </div>
      )}
    </>
  )
}

function OnFoot() {
  const nearCar = useVehicleHud((s) => s.nearCar)
  const nearWing = useFlyHud((s) => s.near)
  const armed = useGunHud((s) => s.drawn)
  const held = useTools((s) => s.held)
  const swimming = useBodyHud((s) => s.swimming)
  const club = useCast((s) => coloursOf(s.id, false)!)
  const [choosing, setChoosing] = useState(false)
  const painting = isSpray(held)
  return (
    <>
      <Joystick />
      <div className="touch-pad">
        {armed ? <FireButton /> : painting ? <SprayButton /> : (
          <Hold className="touch-main touch-punch" label="Golpe; en el agua, mantené para bucear" set={(on) => {
            input.diveHeld = on
            if (on) input.punchQueued = true
          }}>{held === 'knife' ? '🔪' : '👊'}</Hold>
        )}
        <button type="button" className="touch-btn touch-jump" aria-label="Saltar o trepar" onPointerDown={() => (input.jumpQueued = true)}>⤒</button>
        {!armed && !painting && <Hold className="touch-guard" label="Cubrirse; con el salto, esquivar" set={(on) => (input.guardHeld = on)}>🛡</Hold>}
        {!swimming && (
          <button type="button" className="touch-btn touch-tool" aria-expanded={choosing} aria-label={`En la mano: ${toolName(held, club)}. Cambiar`} onClick={() => setChoosing((c) => !c)}>
            <ToolIcon tool={held} />
          </button>
        )}
      </div>
      {choosing ? <ToolBar onPick={() => setChoosing(false)} /> : (nearCar || nearWing) && (
        <div className="touch-row">
          <button type="button" className="touch-pill touch-action" onPointerDown={() => (input.interactQueued = true)}>{nearWing ? 'Volar' : 'Subir'}</button>
        </div>
      )}
    </>
  )
}

/**
 * On-screen controls for phones and tablets: moving on the left, doing on the right, and the scene itself for looking
 * around. Only what works at the moment is on screen. Writes straight into the shared input object, so nothing here
 * re-renders per frame.
 */
export function TouchControls() {
  const driving = useVehicleHud((s) => s.driving)
  const flying = useFlyHud((s) => s.on)
  const menu = useMenu((s) => s.open)
  useEffect(resumeTilt, [])
  if (menu) return null
  return <div className="touch">{driving ? <Driving /> : flying ? <Flying /> : <OnFoot />}</div>
}
