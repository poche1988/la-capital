import { useEffect, useState } from 'react'
import { dangerAt, nameAt } from '../game/realWorld/barrios'
import { playerRig } from '../game/player/rig'

const SHOWN = 4200

/** Name of the neighbourhood, for a few seconds when the player comes into another one. */
export function ZoneName() {
  const [zone, setZone] = useState<{ name: string; rough: boolean } | null>(null)
  useEffect(() => {
    let [last, candidate, hide] = ['', '', 0]
    const id = window.setInterval(() => {
      const { x, z } = playerRig.position
      const name = nameAt(x, z)
      // Twice in a row: riding along a border does not flicker.
      if (name !== last && name === candidate) {
        last = name
        setZone({ name, rough: dangerAt(x, z) > 0.8 })
        window.clearTimeout(hide)
        hide = window.setTimeout(() => setZone(null), SHOWN)
      }
      candidate = name
    }, 350)
    return () => {
      window.clearInterval(id)
      window.clearTimeout(hide)
    }
  }, [])
  if (!zone) return null
  return (
    <div className="hud-zone" role="status" key={zone.name}>
      {zone.name}
      {zone.rough && <small>Zona peligrosa: cuidado con los motochorros</small>}
    </div>
  )
}
