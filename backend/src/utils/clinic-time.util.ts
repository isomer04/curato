import { env } from '../config/env';

/**
 * Appointment dates and times are stored as the clinic's local wall-clock time,
 * without a zone. To compare them with "now", the clinic's zone must be known.
 *
 * CLINIC_TIMEZONE holds an IANA name such as 'America/New_York'. When it is not
 * set, "today" is the UTC date and slots earlier today are not hidden, because
 * the UTC time of day would hide the wrong ones.
 */
const timeZone: string | undefined = env.clinicTimezone || undefined;

// Built at load time, so that a misspelled zone stops the server at startup.
const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: timeZone ?? 'UTC',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const clinicNow = (now: Date): { date: string; minutes: number } => {
  const parts = Object.fromEntries(
    formatter.formatToParts(now).map(({ type, value }) => [type, value])
  );
  return {
    date: `${parts['year']}-${parts['month']}-${parts['day']}`,
    minutes: Number(parts['hour']) * 60 + Number(parts['minute']),
  };
};

/** Today's date at the clinic, 'YYYY-MM-DD'. */
export const clinicToday = (now = new Date()): string => clinicNow(now).date;

/** True when a slot has already started. Always false when CLINIC_TIMEZONE is not set. */
export const hasSlotStarted = (date: string, startMinutes: number, now = new Date()): boolean => {
  if (!timeZone) {
    return false;
  }
  const current = clinicNow(now);
  return date < current.date || (date === current.date && startMinutes <= current.minutes);
};
