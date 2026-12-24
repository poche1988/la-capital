/** Upper speed (m/s) of each gear of the compact car; the RPM falls back at every shift. */
export const GEARS = [7, 12, 17, 22, 30] as const
const IDLE_RPM = 850
const RED_LINE = 6200

/** Gear (1-based) and RPM for a road speed in m/s. */
export function gearAndRpm(speed: number): { gear: number; rpm: number } {
  const s = Math.abs(speed)
  let low = 0
  for (let i = 0; i < GEARS.length; i++) {
    const high = GEARS[i]!
    if (s <= high || i === GEARS.length - 1) {
      const t = Math.min(1, Math.max(0, (s - low) / (high - low)))
      // First gear starts from idle; higher gears start where the previous shift dropped the revs.
      const from = i === 0 ? IDLE_RPM : 2600
      return { gear: i + 1, rpm: from + (RED_LINE - from) * t }
    }
    low = high
  }
  return { gear: GEARS.length, rpm: RED_LINE }
}

/**
 * Oscillator settings for the engine: a four-cylinder fires twice per revolution, so the fundamental is rpm / 30 Hz.
 * Throttle opens the filter and adds volume.
 */
export function engineNote(speed: number, throttle: number): { hz: number; cutoff: number; gain: number } {
  const { rpm } = gearAndRpm(speed)
  const load = Math.min(1, Math.max(0, throttle))
  return {
    hz: rpm / 30,
    cutoff: 260 + rpm * 0.12 + load * 900,
    gain: 0.05 + load * 0.06 + (rpm / RED_LINE) * 0.03,
  }
}
