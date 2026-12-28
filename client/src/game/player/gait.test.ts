import { describe, expect, it } from 'vitest'
import { gaitPhase, gaitRate, resolvedPace, sidewalkPose, walkingPhase } from './gait'

describe('locomotion and contact', () => {
  it('uses the step Rapier allowed and ignores idle separation', () => {
    expect(resolvedPace(8,0,0,.05)).toBe(0)
    expect(resolvedPace(8,0,.1,.05)).toBeCloseTo(2)
    expect(resolvedPace(0,.2,.1,.05)).toBe(0)
    expect(resolvedPace(4,0,0,0)).toBe(0)
  })
  it('matches the rig cycle to the baked crowd and compensates for size', () => {
    for (const scale of [.86,1,1.15]) {
      expect(gaitRate('Walk_Loop',1.2,scale)*.5/(4/3)).toBeCloseTo(walkingPhase(.6,scale))
    }
    expect(gaitRate('Jump_Loop',8,.91)).toBe(1)
  })
  it('preserves the support foot across a clip and upper-body change', () => {
    const jog = gaitPhase('Walk_Loop',.17,'Jog_Fwd_Loop|lo')
    expect(gaitPhase('Jog_Fwd_Loop|lo',jog,'Walk_Loop')).toBeCloseTo(.17)
    expect(gaitPhase('Idle_Loop',.9,'Walk_Loop')).toBe(0)
  })
  it('brakes and turns smoothly at either end without jumping or walking backwards', () => {
    for (const end of [10,20]) {
      const pose = (offset:number) => sidewalkPose([0,0,10,0],end+offset)
      const a=pose(-.01),b=pose(.01)
      expect(a.x).toBeCloseTo(b.x)
      expect(Math.abs(Math.sin(a.heading-b.heading))).toBeLessThan(.01)
      expect(b.travel-a.travel).toBeLessThan(.002)
      expect(b.travel).toBeGreaterThan(a.travel)
    }
  })
})
