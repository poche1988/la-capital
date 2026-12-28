import { useEffect, useRef } from 'react'
import { HEROES, portrait, useCast } from '../game/player/cast'
import { isTouchDevice } from '../game/input/device'
import { usePlace } from '../game/place'
import { PlacePicker } from './PlacePicker'
import { warmUp } from './warmup'

/** Character selector: opens the game, while its files download behind, and shows again from the HUD to change player. */
export function HeroSelect() {
  const { id, chosen, open, bare, select, pick, setOpen, toggleShirt } = useCast()
  const place = usePlace((s) => s.place)
  const shown = !chosen || open
  const current = useRef<HTMLButtonElement>(null)
  const play = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!shown) return
    document.exitPointerLock?.()
    ;(play.current ?? current.current)?.focus({ preventScroll: true })
  }, [shown])

  useEffect(() => {
    if (chosen) return
    let stop = (): void => undefined
    // The portraits go first.
    const timer = window.setTimeout(() => (stop = warmUp(id, place)), 400)
    return () => {
      window.clearTimeout(timer)
      stop()
    }
  }, [chosen, id, place])

  useEffect(() => {
    if (!open) return
    const close = (e: KeyboardEvent): void => {
      if (e.code === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open, setOpen])

  if (!shown) return null
  return (
    <div className={'cast' + (chosen ? ' cast-over' : '')} role="dialog" aria-modal="true" aria-labelledby="cast-title">
      <header>
        <strong>La Capital</strong>
        <h1 id="cast-title">Elegí tu jugador</h1>
      </header>
      <div className="cast-cards">
        {HEROES.map((h) => (
          <button key={h.id} ref={h.id === id ? current : undefined} type="button" className="cast-card" aria-pressed={h.id === id} onClick={() => (chosen ? pick : select)(h.id)}>
            <img src={portrait(h.id, bare)} alt="" width={480} height={720} draggable={false} />
            <span className="cast-name">{h.name}</span>
            <span className="cast-line">{h.line}</span>
          </button>
        ))}
      </div>
      <PlacePicker
        onChoose={(place) => {
          usePlace.getState().choose(place)
          // Halfway through a game (at the wheel, chased...) starting over is the clean way to travel.
          if (chosen) window.location.reload()
        }}
      />
      {!chosen && (
        <button ref={play} type="button" className="cast-play" onClick={() => pick(id)}>
          Jugar
        </button>
      )}
      <footer>
        <button type="button" className="cast-shirt" aria-pressed={bare} onClick={toggleShirt}>
          {bare ? '👕 Ponerse la camiseta' : '💪 En cuero'}
        </button>
        <span>{isTouchDevice ? 'También la cambiás con el botón 👕 mientras jugás' : 'También la cambiás con la tecla C mientras jugás'}</span>
        {chosen && (
          <button type="button" className="cast-shirt" onClick={() => setOpen(false)}>
            Volver
          </button>
        )}
      </footer>
    </div>
  )
}
