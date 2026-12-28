import { changeStation, useRadio } from '../game/audio/radio'
import { STATIONS } from '../game/audio/stations'
import { isTouchDevice } from '../game/input/input'

const SAYS = { off: '', tuning: 'Sintonizando…', live: 'EN VIVO', lost: 'Sin señal' }

/** The car radio: station on the air, and the buttons to change it (R and T on a keyboard). */
export function RadioHud() {
  const { at, signal, aboard } = useRadio()
  if (!aboard) return null
  const s = STATIONS[at]
  return (
    <div className="hud-panel hud-radio" role="group" aria-label="Radio del auto">
      <button type="button" onClick={() => changeStation(-1)} aria-label="Radio anterior">◀</button>
      <div>
        <strong>{s ? s.name : 'Radio apagada'}</strong>
        <span>{s ? `${s.dial} · ${signal === 'live' ? s.about : SAYS[signal] || 'Sonido silenciado'}` : isTouchDevice ? 'Tocá ▶ para prenderla' : 'R: prenderla'}</span>
      </div>
      <button type="button" onClick={() => changeStation(1)} aria-label="Radio siguiente">▶</button>
      {signal === 'live' && <i>EN VIVO</i>}
    </div>
  )
}
