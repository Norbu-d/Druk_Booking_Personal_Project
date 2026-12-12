/** Venue-local dates and times (Intl based, DST safe). Shared by the admin web and the mobile app; schedules are entered and shown in the venue time zone. */

/** Milliseconds the zone is ahead of UTC at that instant. */
function zoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instantMs));
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - Math.floor(instantMs / 1000) * 1000;
}

/** 'YYYY-MM-DD' + 'HH:MM' in the zone -> ISO instant (UTC). */
export function zonedToIso(date: string, time: string, timeZone: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let utc = wall - zoneOffsetMs(wall, timeZone);
  utc = wall - zoneOffsetMs(utc, timeZone); // second pass settles DST edges
  return new Date(utc).toISOString();
}

/** The calendar day after 'YYYY-MM-DD'. */
export function nextDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** [start, end) of a venue-local day as ISO instants. */
export function zonedDayRange(date: string, timeZone: string): { from: string; to: string } {
  return { from: zonedToIso(date, '00:00', timeZone), to: zonedToIso(nextDay(date), '00:00', timeZone) };
}

/** Today in the zone, 'YYYY-MM-DD'. */
export function zonedToday(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** 'HH:MM' of an instant in the zone. */
export function zonedTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
}

/** 'YYYY-MM' -> [first day 00:00, first day of next month 00:00) in the zone, as ISO instants. */
export function zonedMonthRange(month: string, timeZone: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { from: zonedToIso(`${month}-01`, '00:00', timeZone), to: zonedToIso(`${next}-01`, '00:00', timeZone) };
}

/** The month before today's in the zone, 'YYYY-MM'. */
export function previousMonth(timeZone: string, now = new Date()): string {
  const [y, m] = zonedToday(timeZone, now).split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** 'YYYY-MM' of the last n months in the zone, oldest first, ending with the current month. */
export function lastMonths(timeZone: string, n: number, now = new Date()): string[] {
  const [y, m] = zonedToday(timeZone, now).split('-').map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

/** Film length for people: 135 -> '2 h 15 min', 90 -> '1 h 30 min', 45 -> '45 min'. */
export function formatRuntime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** 'HH:MM' plus a duration, rounded up to the next 5 minutes, on a 24 h clock (wraps past midnight). */
export function endAfter(time: string, minutes: number): string {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const total = Math.ceil((h * 60 + m + minutes) / 5) * 5;
  const wrapped = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}
