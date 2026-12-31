/**
 * 'YYYY-MM-DD' in the user's own time zone.
 *
 * Don't use toISOString() for a calendar day. It converts to UTC first, so in
 * the Americas "today" turns into tomorrow every evening.
 */
export function toLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
