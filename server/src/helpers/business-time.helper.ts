// DATETIME instants are UTC. Calendar strings remain civil dates in this IANA zone.
export const BUSINESS_TIME_ZONE = "America/Argentina/Tucuman";
const formatters = new Map<string, Intl.DateTimeFormat>();
function calendarParts(now: Date, timeZone: string): Record<string, string> {
  if (!Number.isFinite(now.getTime())) throw new Error("El instante no es válido");
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    formatters.set(timeZone, formatter);
  }
  return Object.fromEntries(formatter.formatToParts(now).map(function part(p) { return [p.type, p.value]; }));
}
export function parseBusinessLocalDate(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("La fecha debe tener formato YYYY-MM-DD");
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || Number(value.slice(0, 4)) < 1000) throw new Error("La fecha calendario no es válida");
  return value;
}
export function nextBusinessDate(value: string): string {
  const date = parseBusinessLocalDate(value);
  if (!date) throw new Error("La fecha es obligatoria");
  const calendar = new Date(date + "T00:00:00Z");
  calendar.setUTCDate(calendar.getUTCDate() + 1);
  const next = calendar.toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) throw new Error("La fecha excede el rango permitido");
  return next;
}
function wallClock(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,3})?$/.test(value)) throw new Error("La fecha/hora no es válida (precisión máxima: milisegundos)");
  parseBusinessLocalDate(value.slice(0, 10));
  if (Number(value.slice(11, 13)) > 23 || Number(value.slice(14, 16)) > 59 || Number(value.slice(17, 19)) > 59) throw new Error("La hora no es válida");
  return Date.parse(value.replace(" ", "T") + "Z");
}
export function sqlUtcToDate(value: string): Date { return new Date(wallClock(value)); }
export function sqlUtc(now: Date, precision: 0 | 3 = 0): string {
  if (!Number.isFinite(now.getTime())) throw new Error("El instante no es válido");
  const iso = now.toISOString();
  if (!/^\d{4}-/.test(iso) || now.getUTCFullYear() < 1000) throw new Error("El instante excede DATETIME");
  return iso.slice(0, precision === 3 ? 23 : 19).replace("T", " ");
}
export function currentBusinessDate(now: Date, timeZone = BUSINESS_TIME_ZONE): string {
  const p = calendarParts(now, timeZone); return `${p.year}-${p.month}-${p.day}`;
}
// Explicit policy for helper-level DST zones: reject nonexistent AND ambiguous local times.
// Production's current business calendar is Tucuman; no tenant timezone setting is introduced.
export function businessDateTimeToDate(value: string, timeZone = BUSINESS_TIME_ZONE): Date {
  const wall = wallClock(value);
  const second = Math.floor(wall / 1000) * 1000;
  const candidates = new Set<number>();
  for (const hours of [-36, -12, 0, 12, 36]) {
    const probe = new Date(second + hours * 3600000);
    const p = calendarParts(probe, timeZone);
    const represented = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
    const offset = represented - probe.getTime();
    const candidate = wall - offset;
    const actual = calendarParts(new Date(candidate), timeZone);
    if (`${actual.year}-${actual.month}-${actual.day} ${actual.hour}:${actual.minute}:${actual.second}` === value.slice(0, 19).replace("T", " ")) candidates.add(candidate);
  }
  if (candidates.size !== 1) throw new Error("La hora local no existe o es ambigua en la zona indicada");
  return new Date([...candidates][0]);
}
export function businessDateRange(start: unknown, end: unknown, timeZone = BUSINESS_TIME_ZONE) {
  const from = parseBusinessLocalDate(start), through = parseBusinessLocalDate(end);
  if (from && through && from > through) throw new Error("La fecha desde no puede ser posterior a la fecha hasta");
  return { startDate: from ? sqlUtc(businessDateTimeToDate(from + " 00:00:00", timeZone)) : null,
    endDate: through ? sqlUtc(businessDateTimeToDate(nextBusinessDate(through) + " 00:00:00", timeZone)) : null };
}
export function businessPeriods(now: Date, timeZone = BUSINESS_TIME_ZONE) {
  const date = currentBusinessDate(now, timeZone), month = date.slice(0, 7) + "-01";
  const next = new Date(month + "T00:00:00Z"); next.setUTCMonth(next.getUTCMonth() + 1);
  return { todayStart: sqlUtc(businessDateTimeToDate(date + " 00:00:00", timeZone)),
    tomorrowStart: sqlUtc(businessDateTimeToDate(nextBusinessDate(date) + " 00:00:00", timeZone)),
    monthStart: sqlUtc(businessDateTimeToDate(month + " 00:00:00", timeZone)),
    nextMonthStart: sqlUtc(businessDateTimeToDate(next.toISOString().slice(0, 10) + " 00:00:00", timeZone)), currentYear: Number(date.slice(0, 4)) };
}
export function businessMonths(year: number, timeZone = BUSINESS_TIME_ZONE) {
  if (!Number.isInteger(year) || year < 1000 || year > 9998) throw new Error("El año no es válido");
  return Array.from({ length: 12 }, function month(_, i) {
    const start = `${year}-${String(i + 1).padStart(2, "0")}-01`;
    const end = i === 11 ? `${year + 1}-01-01` : `${year}-${String(i + 2).padStart(2, "0")}-01`;
    return { monthNumber: i + 1, startAt: sqlUtc(businessDateTimeToDate(start + " 00:00:00", timeZone)), endAt: sqlUtc(businessDateTimeToDate(end + " 00:00:00", timeZone)) };
  });
}
export function businessYears(first: Date | null, last: Date | null, currentYear: number) {
  const from = first ? Number(currentBusinessDate(first).slice(0, 4)) : currentYear;
  const through = last ? Number(currentBusinessDate(last).slice(0, 4)) : currentYear;
  const years = new Set([currentYear]);
  for (let year = from; year <= through; year++) years.add(year);
  return [...years].map(function window(year) { return { yearNumber: year, startAt: sqlUtc(businessDateTimeToDate(`${year}-01-01 00:00:00`)), endAt: sqlUtc(businessDateTimeToDate(`${year + 1}-01-01 00:00:00`)) }; });
}
// Zoned ISO is an instant; legacy datetime-local scheduling is explicitly a business wall clock.
export function scheduledInstant(value: unknown): Date {
  if (value instanceof Date) { if (!Number.isFinite(value.getTime())) throw new Error("Instante inválido"); return value; }
  if (typeof value !== "string") throw new Error("Instante inválido");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) {
    const civil = value.match(/^(.+?)(Z|[+-]\d{2}:\d{2})$/)![1];
    wallClock(civil.length === 16 ? civil + ":00" : civil);
    const instant = new Date(value); if (!Number.isFinite(instant.getTime())) throw new Error("Instante inválido"); return instant;
  }
  return businessDateTimeToDate(value.length === 16 ? value + ":00" : value);
}

export function operationNow(): Date { return new Date(); }
export function businessFilterInstant(value: unknown, end = false): Date | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const bounds = businessDateRange(end ? null : value, end ? value : null);
    return sqlUtcToDate((end ? bounds.endDate : bounds.startDate)!);
  }
  const instant = scheduledInstant(value);
  return end ? new Date(instant.getTime() + 1) : instant;
}

// Authentication refresh days are elapsed 24-hour durations, not business civil days.
export function expiresAfterDays(now: Date, days: number): Date {
  if (!Number.isFinite(now.getTime()) || !Number.isInteger(days) || days < 0) throw new Error("Duración inválida");
  const result = new Date(now.getTime() + days * 86400000);
  if (!Number.isFinite(result.getTime())) throw new Error("Expiración inválida");
  return result;
}
