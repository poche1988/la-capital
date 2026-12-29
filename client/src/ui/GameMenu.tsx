import { useEffect, useRef, useState, type ReactNode } from 'react'
import { changeStation, radioFor, useRadio } from '../game/audio/radio'
import { isMuted, setMuted, unlockAudio } from '../game/audio/sfx'
import { STATIONS } from '../game/audio/stations'
import { useCombatHud } from '../game/combat/combat'
import { gpu } from '../game/gpu/registry'
import { input, isTouchDevice, tapKey } from '../game/input/input'
import { canTilt, centreWheel, setSense, SENSES, steerWithStick, steerWithTilt, useTilt, type Sense } from '../game/input/tilt'
import { closeMenu, openMenu, showFps, useMenu, type MenuTab } from '../game/menu'
import { HEROES, portrait, useCast } from '../game/player/cast'
import { MOST, SKILL_NAMES, SKILLS, useSkills } from '../game/player/skills'
import { QUALITY_LEVELS, QUALITY_PRESETS, useQualityStore, type QualityLevel } from '../game/quality/quality'
import { timeOfDay } from '../game/timeOfDay'
import { describeWeather, weather } from '../game/weather/weather'
import { Bar } from './BodyHud'
import { manual } from './manual'

const TABS: readonly (readonly [MenuTab, string])[] = [['player', 'Jugador'], ['settings', 'Ajustes'], ['manual', 'Cómo jugar']]
const QUALITY_NAMES: Readonly<Record<QualityLevel, string>> = { low: 'Baja', medium: 'Media', high: 'Alta', ultra: 'Ultra' }
const SENSE_NAMES: Readonly<Record<Sense, string>> = { soft: 'Suave', normal: 'Normal', quick: 'Rápida' }

/** The renderer is chosen at start-up, so moving to or from Ultra reloads the page with the new choice stored. */
function changeLevel(next: QualityLevel): void {
  useQualityStore.getState().setLevel(next)
  if (QUALITY_PRESETS[next].renderer === (gpu.kit ? 'webgpu' : 'webgl')) return
  // Cover the game at once; the reloaded page opens with the same screen. Two frames let the browser paint it.
  const cover = document.createElement('div')
  cover.className = 'boot'
  cover.setAttribute('role', 'status')
  cover.innerHTML = '<strong>La Capital</strong><div class="boot-bar"><i></i></div><span>Cambiando de motor gráfico…</span>'
  document.body.append(cover)
  requestAnimationFrame(() => requestAnimationFrame(() => window.location.reload()))
}

function clockText(hour: number): string {
  const total = Math.floor(hour * 60)
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

const canFullscreen = (): boolean => typeof document.documentElement.requestFullscreen === 'function'

async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) return await document.exitFullscreen()
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    // Landscape suits the game; browsers that cannot lock simply keep the current orientation.
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
    if (isTouchDevice) await orientation.lock?.('landscape').catch(() => undefined)
  } catch {
    // Fullscreen can be refused (iOS Safari, embedded views); the game still works in the page.
  }
}

/** One of a few: the whole choice is in sight and each button is big enough for a thumb. */
function Choice<T extends string>({ label, options, value, choose }: { label: string; options: readonly (readonly [T, string])[]; value: T | null; choose: (v: T) => void }) {
  return (
    <div className="menu-choice" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => choose(id)}>{name}</button>
      ))}
    </div>
  )
}

function Row({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="menu-row">
      <h2>{title}</h2>
      {children}
      {note && <p>{note}</p>}
    </section>
  )
}

function Player() {
  const { id, bare, toggleShirt, setOpen } = useCast()
  const hero = HEROES.find((h) => h.id === id)!
  const skills = useSkills((s) => s.skills)
  const record = useSkills((s) => s.record)
  const health = useCombatHud((s) => s.health)
  return (
    <div className="menu-player">
      <img src={portrait(id, bare)} alt="" width={480} height={720} draggable={false} />
      <div>
        <h2>{hero.name}</h2>
        <p>{hero.line}</p>
        <div className="menu-actions">
          <button type="button" className="menu-main" onClick={() => {
            closeMenu()
            setOpen(true)
          }}>Cambiar jugador</button>
          <button type="button" onClick={toggleShirt}>{bare ? '👕 Ponerse la camiseta' : '💪 En cuero'}</button>
        </div>
      </div>
      <div className="menu-bars">
        <Bar label="Salud" value={health / 100} color="#5fd16a" />
        {SKILLS.map((k) => <Bar key={k} label={SKILL_NAMES[k]} value={skills[k] / MOST} color="#ff8a5c" />)}
      </div>
      <dl>
        <div><dt>Saltos</dt><dd>{record.jumps}</dd></div>
        <div><dt>Mejor salto</dt><dd>{record.bestJump.toFixed(0)} m</dd></div>
        <div><dt>Mejor willy</dt><dd>{record.bestWheelie.toFixed(0)} puntos</dd></div>
        <div><dt>Acrobacia</dt><dd>{record.stunts} puntos</dd></div>
      </dl>
    </div>
  )
}

/** The wheel as the game reads it now, to try the sensitivity without leaving the menu. */
function Wheel() {
  const needle = useRef<HTMLElement>(null)
  useEffect(() => {
    let frame = 0
    const draw = (): void => {
      if (needle.current) needle.current.style.transform = `translateX(${input.wheel * 50}%)`
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])
  return <div className="menu-wheel" aria-hidden="true"><b ref={needle} /></div>
}

function Steering() {
  const { mode, sense, live, problem } = useTilt()
  return (
    <Row title="Doblar al manejar" note={problem ?? (live ? 'Probalo acá: inclinando el celu, el círculo se mueve como el volante.' : 'Inclinando el celu, los pulgares quedan libres para acelerar y frenar.')}>
      <Choice label="Doblar al manejar" options={[['stick', '🕹 Joystick'], ['tilt', '📱 Inclinar el celu']]} value={mode ?? 'stick'} choose={(m) => (m === 'tilt' ? void steerWithTilt() : steerWithStick())} />
      {live && (
        <>
          <Wheel />
          <Choice label="Sensibilidad" options={(Object.keys(SENSES) as Sense[]).map((s) => [s, SENSE_NAMES[s]] as const)} value={sense} choose={setSense} />
          <div className="menu-actions"><button type="button" onClick={centreWheel}>Centrar: así como lo tengo va derecho</button></div>
        </>
      )}
    </Row>
  )
}

function Settings() {
  const level = useQualityStore((s) => s.level)
  const station = useRadio((s) => STATIONS[s.at])
  const fps = useMenu((s) => s.fps)
  const [muted, setMutedState] = useState(isMuted)
  const [full, setFull] = useState(() => document.fullscreenElement !== null)
  useEffect(() => {
    const onChange = (): void => setFull(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  const sound = (on: boolean): void => {
    unlockAudio()
    setMuted(!on)
    setMutedState(!on)
    // The radio only looks at this while the game runs.
    radioFor(useRadio.getState().aboard)
  }
  return (
    <>
      <Row title="Calidad gráfica" note={'Si se traba, bajá un nivel. Ultra usa otro motor (WebGPU): al entrar o salir de ella, el juego se vuelve a cargar.'}>
        <Choice label="Calidad gráfica" options={QUALITY_LEVELS.map((l) => [l, QUALITY_NAMES[l]] as const)} value={level} choose={changeLevel} />
      </Row>
      <Row title="Sonido">
        <Choice label="Sonido" options={[['on', '🔊 Encendido'], ['off', '🔇 Apagado']]} value={muted ? 'off' : 'on'} choose={(v) => sound(v === 'on')} />
      </Row>
      <Row title="Radio del auto" note="Son radios de Rosario en vivo. Suenan cuando estás en un vehículo.">
        <div className="menu-station">
          <button type="button" aria-label="Radio anterior" onClick={() => changeStation(-1)}>◀</button>
          <span aria-live="polite"><strong>{station ? station.name : 'Apagada'}</strong>{station && <small>{station.dial}</small>}</span>
          <button type="button" aria-label="Radio siguiente" onClick={() => changeStation(1)}>▶</button>
        </div>
      </Row>
      {isTouchDevice && canTilt() && <Steering />}
      <Row title="Pantalla">
        <div className="menu-actions">
          {canFullscreen() && <button type="button" onClick={() => void toggleFullscreen()}>{full ? 'Salir de pantalla completa' : 'Pantalla completa'}</button>}
          <button type="button" aria-pressed={fps} onClick={() => showFps(!fps)}>{fps ? 'Ocultar los FPS' : 'Mostrar los FPS'}</button>
        </div>
      </Row>
    </>
  )
}

function Manual() {
  return (
    <>
      {manual(isTouchDevice).map((chapter) => (
        <section key={chapter.title} className="menu-chapter">
          <h2>{chapter.title}</h2>
          <dl>
            {chapter.lines.map(([what, how]) => (
              <div key={what}><dt>{what}</dt><dd>{how}</dd></div>
            ))}
          </dl>
        </section>
      ))}
    </>
  )
}

function Sheet() {
  const tab = useMenu((s) => s.tab)
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => back.current?.focus({ preventScroll: true }), [])
  const sky = weather.live ? ` · ${Math.round(weather.target.temp)} °C · ${describeWeather(weather.target.code)}` : ''
  return (
    <div className="menu" role="dialog" aria-modal="true" aria-label="Menú">
      <header>
        <nav role="tablist" aria-label="Secciones">
          {TABS.map(([id, name]) => (
            <button key={id} type="button" role="tab" aria-selected={id === tab} onClick={() => useMenu.setState({ tab: id })}>{name}</button>
          ))}
        </nav>
      </header>
      <div className="menu-body" role="tabpanel" key={tab}>
        <div>
          {tab === 'player' ? <Player /> : tab === 'settings' ? <Settings /> : <Manual />}
          <p className="menu-sky">
            Rosario · {clockText(timeOfDay.clock)}{sky} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
          </p>
        </div>
      </div>
      <footer>
        <button type="button" onClick={() => {
          closeMenu()
          tapKey('KeyM')
        }}>Mapa</button>
        <button ref={back} type="button" className="menu-main" onClick={closeMenu}>Seguir jugando</button>
      </footer>
    </div>
  )
}

/** Opens with ☰, Esc, P or Tab. While it is up the keyboard belongs to it and the game stands still. */
export function GameMenu() {
  const open = useMenu((s) => s.open)
  useEffect(() => {
    // Capture: ahead of the map and the selector, which close themselves with the same key.
    const onKey = (e: KeyboardEvent): void => {
      if (useMenu.getState().open) {
        e.stopPropagation()
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) closeMenu()
        return
      }
      if ((e.code !== 'Escape' && e.code !== 'KeyP') || e.repeat || !useCast.getState().chosen) return
      if (document.querySelector('.fullmap, .cast, .boot')) return
      openMenu()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  return open ? <Sheet /> : null
}
