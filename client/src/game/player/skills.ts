import { create } from 'zustand'

/**
 * What the player gets better at by doing it, 0…1000 as in San Andreas. Kept in this browser and only for playing
 * alone: in multiplayer the server must own these numbers, because they decide who runs further or corners faster.
 */
export const SKILLS = ['stamina', 'lung', 'driving', 'bike'] as const
export type Skill = (typeof SKILLS)[number]
export const SKILL_NAMES: Readonly<Record<Skill, string>> = { stamina: 'Resistencia', lung: 'Pulmones', driving: 'Manejo de autos', bike: 'Manejo de motos y bicis' }
export const MOST = 1000
/** Points per second of practice: stamina running (+5 % every 300 s; swimming counts double), lungs under water (+5 % a minute). */
export const PRACTICE: Readonly<Record<Skill, number>> = { stamina: 50 / 300, lung: 50 / 60, driving: 0.4, bike: 0.55 }

export interface Feats {
  readonly jumps: number
  readonly stunts: number
  readonly bestJump: number
  readonly bestWheelie: number
}
interface Saved {
  readonly skills: Readonly<Record<Skill, number>>
  readonly record: Feats
}
const KEY = 'la-capital.skills'
const FRESH: Saved = { skills: { stamina: 0, lung: 0, driving: 0, bike: 0 }, record: { jumps: 0, stunts: 0, bestJump: 0, bestWheelie: 0 } }

const number = (v: unknown, most: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, v)) : 0)
/** Reads what was stored; anything odd counts as 0. */
export function parseSaved(text: string | null): Saved {
  try {
    const raw = JSON.parse(text ?? '{}') as { skills?: Record<string, unknown>; record?: Record<string, unknown> }
    return {
      skills: { stamina: number(raw.skills?.stamina, MOST), lung: number(raw.skills?.lung, MOST), driving: number(raw.skills?.driving, MOST), bike: number(raw.skills?.bike, MOST) },
      record: { jumps: number(raw.record?.jumps, 1e9), stunts: number(raw.record?.stunts, 1e12), bestJump: number(raw.record?.bestJump, 1e5), bestWheelie: number(raw.record?.bestWheelie, 1e5) },
    }
  } catch {
    return FRESH
  }
}

const start = ((): Saved => {
  try {
    return parseSaved(globalThis.localStorage?.getItem(KEY) ?? null)
  } catch {
    return FRESH
  }
})()

/** Whole points for the HUD; the fractions are in `exact`. */
export const useSkills = create<Saved & { open: boolean }>(() => ({ ...start, open: false }))
const exact: Record<Skill, number> = { ...start.skills }

function save(): void {
  try {
    const { skills, record } = useSkills.getState()
    globalThis.localStorage?.setItem(KEY, JSON.stringify({ skills, record }))
  } catch {
    // Private mode: progress lasts until the page closes.
  }
}

export const skill = (name: Skill): number => exact[name] / MOST

/** `seconds` of doing it, weighted. The store only changes with each whole point. */
export function practise(name: Skill, seconds: number): void {
  const before = Math.floor(exact[name])
  exact[name] = Math.min(MOST, exact[name] + seconds * PRACTICE[name])
  const now = Math.floor(exact[name])
  if (now === before) return
  useSkills.setState((s) => ({ skills: { ...s.skills, [name]: now } }))
  save()
}

export function score(points: number, jump = 0, wheelie = 0): void {
  useSkills.setState(({ record: r }) => ({
    record: { jumps: r.jumps + (jump > 0 ? 1 : 0), stunts: r.stunts + points, bestJump: Math.max(r.bestJump, jump), bestWheelie: Math.max(r.bestWheelie, wheelie) },
  }))
  save()
}

// ---- What the skills do ----
/** Seconds of running flat out, and of holding one's breath. */
export const runSeconds = (): number => 16 + 44 * skill('stamina')
export const lungSeconds = (): number => 18 + 42 * skill('lung')
/** Grip and steering at the wheel. */
export const driverGrip = (moto: boolean): number => 0.94 + 0.18 * skill(moto ? 'bike' : 'driving')
/** How much harder a hit has to be to throw an experienced rider off. */
export const holdOn = (): number => 1 + 0.6 * skill('bike')

export const body = {
  /** 0…1; empty, the player has to jog until some of it is back. */
  stamina: 1,
  spent: false,
}
/** Uses or recovers stamina and says whether the player may run now. */
export function run(wants: boolean, dt: number, effort = 1): boolean {
  if (body.spent && body.stamina > 0.22) body.spent = false
  const on = wants && !body.spent
  body.stamina = on ? Math.max(0, body.stamina - (dt * effort) / runSeconds()) : Math.min(1, body.stamina + dt / 9)
  if (body.stamina === 0) body.spent = true
  if (on) practise('stamina', dt * effort)
  return on
}
