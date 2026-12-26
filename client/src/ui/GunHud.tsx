import { useEffect, useRef } from 'react'
import { ROUNDS, useGunHud } from '../game/combat/gun'
import { isTouchDevice } from '../game/input/input'

/** Crosshair, hit marker and the six chambers. */
export function GunHud() {
  const { drawn, aiming, rounds, reloading, hit } = useGunHud()
  const marker = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (hit > 0) marker.current?.animate([{ opacity: 1, transform: 'translate(-50%, -50%) scale(1.3)' }, { opacity: 0, transform: 'translate(-50%, -50%) scale(1)' }], { duration: 260 })
  }, [hit])
  if (!drawn) return null
  return (
    <>
      <div className={'gun-sight' + (aiming ? ' on' : '')} aria-hidden="true" />
      <div ref={marker} className="gun-hit" aria-hidden="true">✕</div>
      <div className="gun-rounds" role="status" aria-label={reloading ? 'Recargando' : `${rounds} de ${ROUNDS} balas`}>
        {Array.from({ length: ROUNDS }, (_, i) => (
          <i key={i} className={!reloading && i < rounds ? 'full' : ''} />
        ))}
        <span>{reloading ? 'Recargando…' : rounds === 0 ? (isTouchDevice ? 'Tocá para recargar' : 'R: recargar') : ''}</span>
      </div>
    </>
  )
}
