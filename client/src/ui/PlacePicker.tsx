import { useEffect, useId, useState } from 'react'
import { fetchStreets, usePlace } from '../game/place'
import { findPlaces, type Place, type Street } from '../world/streets'

const HOME = 'Parque Independencia'
/** Known spots, as addresses to look up. */
const SPOTS: readonly { name: string; address: string }[] = [
  { name: 'Monumento', address: 'Córdoba y Primero de Mayo' },
  { name: 'Plaza 25 de Mayo', address: 'Santa Fe y Buenos Aires' },
  { name: 'Peatonal Córdoba', address: 'Córdoba y San Martín' },
  { name: 'Centro', address: 'Santa Fe y Corrientes' },
  { name: 'Pellegrini', address: 'Pellegrini y Moreno' },
  { name: 'Bv. Oroño', address: 'Oroño y Córdoba' },
  { name: 'Pichincha', address: 'Salta y Oroño' },
  { name: 'Terminal', address: 'Santa Fe y Cafferata' },
  { name: 'Museo MACRO', address: 'Estanislao López y Oroño' },
  { name: 'Arroyito', address: 'Génova y Cordiviola' },
]

/** Start address: type a street and number or a corner, or take a known spot. */
export function PlacePicker({ onChoose }: { onChoose: (place: Place | null) => void }) {
  const place = usePlace((s) => s.place)
  const [text, setText] = useState('')
  const [streets, setStreets] = useState<readonly Street[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [found, setFound] = useState<readonly Place[]>([])
  const [active, setActive] = useState(0)
  const list = useId()

  const load = async (): Promise<readonly Street[] | null> => {
    try {
      const all = await fetchStreets()
      setStreets(all)
      setFailed(false)
      return all
    } catch {
      setFailed(true)
      return null
    }
  }

  useEffect(() => {
    if (!streets) return
    const timer = window.setTimeout(() => {
      setFound(text.trim().length > 1 ? findPlaces(streets, text) : [])
      setActive(0)
    }, 120)
    return () => window.clearTimeout(timer)
  }, [streets, text])

  const choose = (p: Place | null): void => {
    setText('')
    setFound([])
    onChoose(p)
  }
  const typed = text.trim().length > 1
  const open = typed && found.length > 0
  return (
    <section className="place" aria-label="Dónde aparecer">
      <p aria-live="polite">
        Aparecés en <b>{place?.label ?? HOME}</b>
      </p>
      <div className="place-search">
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={list}
          aria-autocomplete="list"
          aria-activedescendant={open ? `${list}-${active}` : undefined}
          aria-label="Dirección donde aparecer"
          placeholder="Buscá una dirección: Pellegrini 1500"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={80}
          value={text}
          onFocus={() => void load()}
          onChange={(e) => {
            setText(e.target.value)
            if (failed) void load()
          }}
          onKeyDown={(e) => {
            // Letters typed here are not game keys (M opens the map, for one).
            e.stopPropagation()
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              if (found.length) setActive((active + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length)
            } else if (e.key === 'Escape') setText('')
            else if (e.key === 'Enter' && streets && typed) {
              // Whatever is typed right now, even if the list has not caught up.
              const now = findPlaces(streets, text)
              const pick = now[active] ?? now[0]
              if (pick) choose(pick)
            }
          }}
        />
        {typed && (
          <ul id={list} role="listbox" aria-label="Direcciones">
            {found.map((p, i) => (
              <li key={p.label} id={`${list}-${i}`} role="option" aria-selected={i === active} onPointerEnter={() => setActive(i)} onClick={() => choose(p)}>
                {p.label}
              </li>
            ))}
            {!found.length && <li className="place-none">{failed ? 'No pudimos cargar las calles. Probá de nuevo.' : streets ? 'No encontramos esa dirección' : 'Buscando…'}</li>}
          </ul>
        )}
      </div>
      <div className="place-spots">
        <button type="button" aria-pressed={!place} onClick={() => choose(null)}>
          {HOME}
        </button>
        {SPOTS.map((s) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={place?.label === s.name}
            onClick={() =>
              void load().then((all) => {
                const at = all && findPlaces(all, s.address, 1)[0]
                if (at) choose({ ...at, label: s.name })
              })
            }
          >
            {s.name}
          </button>
        ))}
      </div>
      {failed && !typed && <p role="alert">No pudimos cargar las calles. Probá de nuevo.</p>}
    </section>
  )
}
