import type { ReactNode } from 'react'
import { isSpray, paintOf, TOOLS, toolName, useTools, type Tool } from '../game/combat/tools'
import { input, isTouchDevice } from '../game/input/input'
import { useFlyHud } from '../game/fly/fly'
import { coloursOf, useCast } from '../game/player/cast'
import { useBodyHud } from '../game/player/swim'
import { useVehicleHud } from '../game/vehicle/vehicleStore'

const ICONS: Readonly<Record<Exclude<Tool, 'spray1' | 'spray2'>, ReactNode>> = {
  hands: <path d="M7 15V8.5a1.8 1.8 0 0 1 3.6 0V7a1.8 1.8 0 0 1 3.6 0v.5a1.8 1.8 0 0 1 3.6 0V9a1.8 1.8 0 0 1 3.6 0v9c0 5-3 8-7.5 8S7 23 5.5 19.5L4 16.5c-.8-1.8 1.6-3 3-1.5z" />,
  gun: <path d="M2 9h20V7h2v2h3l3 4-3 2 3 11-1 2h-6l-3-9h-3c0 3-2 4-5 4h-1v-2h1c1 0 2-1 2-2h-2v-4H2z" />,
  knife: <path d="M3 5c9 0 15 4 18 11l-3 3C12 17 6 13 3 5zm16.5 15.5 3-3 6 7.5-3 3z" />,
}

export function ToolIcon({ tool }: { tool: Tool }) {
  const club = useCast((s) => coloursOf(s.id, false)!)
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
      {isSpray(tool) ? (
        <>
          <path d="M13 3h6v4h-6z" />
          <path d="M10 8h12v3H10z" opacity="0.7" />
          <rect x="9" y="11" width="14" height="18" rx="2" fill={paintOf(tool, club)[1]} stroke="currentColor" strokeWidth="1.5" />
        </>
      ) : ICONS[tool]}
    </svg>
  )
}

/** What the player holds: tap one, press its number, or go round them with Q. Phones open it from one button. */
export function ToolBar({ onPick }: { onPick?: () => void }) {
  const held = useTools((s) => s.held)
  const club = useCast((s) => coloursOf(s.id, false)!)
  const driving = useVehicleHud((s) => s.driving)
  const flying = useFlyHud((s) => s.on)
  const swimming = useBodyHud((s) => s.swimming)
  if (driving || flying || swimming) return null
  return (
    <div className="tool-bar" role="toolbar" aria-label="Qué llevás en la mano">
      {TOOLS.map((tool, i) => (
        <button key={tool} type="button" className="tool" aria-pressed={held === tool} aria-label={toolName(tool, club)} title={`${toolName(tool, club)} (${i + 1})`} onClick={(e) => {
          input.toolQueued = tool
          e.currentTarget.blur()
          onPick?.()
        }}>
          <ToolIcon tool={tool} />
          {!isTouchDevice && <small>{i + 1}</small>}
        </button>
      ))}
    </div>
  )
}
