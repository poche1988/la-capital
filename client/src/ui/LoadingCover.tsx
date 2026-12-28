import { useEffect } from 'react'
import { HEROES, portrait, useCast } from '../game/player/cast'
import { isTouchDevice } from '../game/input/device'
import { useCover } from './cover'

const FADE_MS = 600

const TIPS: readonly string[] = isTouchDevice
  ? [
      'Joystick al borde para correr, y «Subir» para llevarte cualquier auto',
      'Los colores que llevás puestos importan: cada barrio es de alguien',
      'Mantené 👊 en el agua para bucear',
      'Elegí el aerosol y dejá tu marca en la pared',
    ]
  : [
      'WASD para moverte, Shift para correr y E para subirte a cualquier auto',
      'Los colores que llevás puestos importan: cada barrio es de alguien',
      'M abre el mapa de toda la ciudad y R prende la radio',
      'Elegí el aerosol y dejá tu marca en la pared',
    ]

/**
 * Covers the game until its first complete view is on screen. Everything that moves here is a CSS animation of
 * transform or opacity: the browser keeps those going even while the page is busy building the city.
 */
export function LoadingCover() {
  const { value, label, phase } = useCover()
  const { id, bare } = useCast()

  useEffect(() => {
    if (phase !== 'fading') return
    const timer = window.setTimeout(() => useCover.setState({ phase: 'gone' }), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [phase])

  if (phase === 'gone') return null
  if (phase === 'failed')
    return (
      <main className="boot" role="alert">
        <strong>La Capital</strong>
        <span>No pudimos descargar el juego.</span>
        <button type="button" onClick={() => window.location.reload()}>Reintentar</button>
      </main>
    )
  const percent = Math.round(value * 100)
  return (
    <div className={'boot load' + (phase === 'fading' ? ' boot-out' : '')}>
      <div className="load-hero" aria-hidden="true">
        <img src={portrait(id, bare)} alt="" width={480} height={720} draggable={false} />
      </div>
      <div className="load-text">
        <strong>La Capital</strong>
        <span className="load-who">{HEROES.find((h) => h.id === id)?.name} sale a la calle</span>
        <div className="boot-bar" role="progressbar" aria-label="Carga del juego" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <i style={{ transform: `scaleX(${value})` }} />
          <b />
        </div>
        <div className="load-stage">
          <span role="status">{label}</span>
          <span aria-hidden="true">{percent}%</span>
        </div>
        <div className="load-tips" aria-hidden="true">
          {TIPS.map((tip, i) => (
            <p key={tip} style={{ animationDelay: `${i * 5}s` }}>
              {tip}
            </p>
          ))}
        </div>
      </div>
    </div>
  )
}
