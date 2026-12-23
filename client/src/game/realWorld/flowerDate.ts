const local = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
})

export function flowerDate(date: Date): string[] {
  const parts = local.formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)!.value.toUpperCase()
  return [value('day') + ' DE ' + value('month'), value('weekday'), value('year'), 'ROSARIO']
}
