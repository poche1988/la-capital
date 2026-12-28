import { useCombatHud } from '../game/combat/combat'
import { MOST, SKILL_NAMES, SKILLS, useSkills } from '../game/player/skills'
import { useBodyHud } from '../game/player/swim'
import { useVehicleHud } from '../game/vehicle/vehicleStore'

function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="hud-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <span>{label}</span>
      <i>
        <b style={{ width: `${value * 100}%`, background: color }} />
      </i>
    </div>
  )
}

/** Bars that only show while they matter: breath, stamina and the condition of the car. Plus stunts and messages. */
export function BodyHud() {
  const { breath, stamina, under } = useBodyHud()
  const { driving, health } = useVehicleHud()
  const note = useCombatHud((s) => s.note)
  const open = useSkills((s) => s.open)
  return (
    <>
      {under && <div className="hud-under" />}
      <div className="hud-bars">
        {breath < 1 && <Bar label="Aire" value={breath} color={breath > 0.3 ? '#58b7e6' : '#e5484d'} />}
        {stamina < 1 && !driving && <Bar label="Resistencia" value={stamina} color={stamina > 0.22 ? '#e8c14a' : '#e5484d'} />}
        {driving && health < 1 && <Bar label="Auto" value={health} color={health > 0.55 ? '#b8c0c6' : health >= 0.25 ? '#f0913c' : '#e5484d'} />}
      </div>
      {note && <div className="hud-note" role="status">{note}</div>}
      {open && <Stats />}
    </>
  )
}

function Stats() {
  const skills = useSkills((s) => s.skills)
  const record = useSkills((s) => s.record)
  return (
    <div className="hud-panel hud-stats-card" role="dialog" aria-label="Habilidades">
      <strong>Habilidades</strong>
      {SKILLS.map((k) => (
        <Bar key={k} label={SKILL_NAMES[k]} value={skills[k] / MOST} color="#ff8a5c" />
      ))}
      <p>
        Saltos: {record.jumps} · mejor {record.bestJump.toFixed(0)} m
        <br />
        Mejor willy: {record.bestWheelie.toFixed(0)} puntos
        <br />
        Puntos de acrobacia: {record.stunts}
      </p>
      <button type="button" className="hud-sound" onClick={() => useSkills.setState({ open: false })}>Cerrar</button>
    </div>
  )
}
