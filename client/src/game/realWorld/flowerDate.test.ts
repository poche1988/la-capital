import {expect,it} from 'vitest'
import {flowerDate} from './flowerDate'

it('changes the flower beds at Rosario midnight including New Year',()=>{
  expect(flowerDate(new Date('2026-01-01T02:59:59Z'))).toEqual(['31 DE DICIEMBRE','MIÉRCOLES','2025','ROSARIO'])
  expect(flowerDate(new Date('2026-01-01T03:00:00Z'))).toEqual(['1 DE ENERO','JUEVES','2026','ROSARIO'])
})
