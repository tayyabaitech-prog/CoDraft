const TIME = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })
const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

/** Today's changes show a time, older ones a date. */
export function formatEdited(iso: string): string {
  const date = new Date(iso)
  const isToday = date.toDateString() === new Date().toDateString()
  return isToday ? `Edited today at ${TIME.format(date)}` : `Edited ${DATE.format(date)}`
}
