import { useEffect, useRef } from 'react'
import { HEROES, useCast, type HeroId } from '../game/player/cast'
import { preloadCast } from '../game/player/humans'
import { isTouchDevice } from '../game/input/input'
import { usePlace } from '../game/place'
import { PlacePicker } from './PlacePicker'

const portrait = (id: HeroId, bare: boolean): string => `${import.meta.env.BASE_URL}people/${id}${bare ? '-bare' : ''}.webp`

/** Character selector: covers the start while the city loads behind it, and opens again from the HUD. */
export function HeroSelect() {
  const { id, chosen, open, bare, pick, setOpen, toggleShirt } = useCast()
  const shown = !chosen || open
  const first = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!shown) return
    document.exitPointerLock?.()
    first.current?.focus()
    // The likely choice downloads first, the others right after.
    preloadCast(id)
    const timer = window.setTimeout(() => HEROES.forEach((h) => preloadCast(h.id)), 1500)
    return () => window.clearTimeout(timer)
  }, [shown, id])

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
          <button key={h.id} ref={h.id === id ? first : undefined} type="button" className="cast-card" aria-current={h.id === id} onClick={() => pick(h.id)}>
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
