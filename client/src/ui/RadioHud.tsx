import { changeStation, useRadio } from '../game/audio/radio'
import { STATIONS } from '../game/audio/stations'
import { isTouchDevice } from '../game/input/input'

const SAYS = { off: 'Sonido silenciado', tuning: 'Sintonizando…', live: '', lost: 'Sin señal' }

/** The car radio. Its name shows for a few seconds when it changes; the rest of the time it leaves the road in sight. */
export function RadioHud() {
  const { at, signal, aboard } = useRadio()
  if (!aboard) return null
  const s = STATIONS[at]
  return (
    <>
      {isTouchDevice && (
        <button type="button" className="hud-round hud-dial" aria-label="Radio siguiente" onClick={() => changeStation(1)}>📻</button>
      )}
      <div key={`${at} ${signal}`} className="hud-panel hud-radio" role="status">
        <strong>{s ? s.name : 'Radio apagada'}</strong>
        {s && <span>{`${s.dial} · ${signal === 'live' ? s.about : SAYS[signal]}`}</span>}
      </div>
    </>
  )
}
