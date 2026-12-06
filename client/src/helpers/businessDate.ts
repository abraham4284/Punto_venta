export const BUSINESS_TIME_ZONE = "America/Argentina/Tucuman";

const instantDate = (value: Date | string): Date => {
  if (typeof value === "string" && !/(Z|[+-]\d{2}:\d{2})$/.test(value)) return new Date(NaN);
  return new Date(value);
};

export const formatBusinessDate = (value: Date | string): string =>
  !Number.isFinite(instantDate(value).getTime()) ? "—" :
  new Intl.DateTimeFormat("es-AR", {
    timeZone: BUSINESS_TIME_ZONE,
    hourCycle: "h23",
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(instantDate(value));

export const currentBusinessCalendar = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: BUSINESS_TIME_ZONE, year: "numeric", month: "2-digit",
  }).formatToParts(now);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
  };
};

export const currentBusinessYear = (now = new Date()): number => currentBusinessCalendar(now).year;

export const currentBusinessDate = (now = new Date()): string => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
};
export const formatBusinessDateOnly = (value: Date | string): string =>
  !Number.isFinite(instantDate(value).getTime()) ? "—" : new Intl.DateTimeFormat("es-AR", { timeZone: BUSINESS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(instantDate(value));
export const formatCivilDate = (value: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "—";
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value.split("-").reverse().join("/") : "—";
};
export const businessLocalInputToIso = (value: string): string => {
  const text = value.length === 16 ? value + ":00" : value;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(text) || formatCivilDate(text.slice(0, 10)) === "—" || Number(text.slice(11, 13)) > 23 || Number(text.slice(14, 16)) > 59 || Number(text.slice(17, 19)) > 59) throw new Error("Fecha/hora local inválida");
  const wall = Date.parse(text + "Z"), candidates = new Set<number>();
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const civil = (date: Date) => { const p = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`; };
  for (const hours of [-36, -12, 0, 12, 36]) {
    const probe = new Date(wall + hours * 3600000);
    const offset = Date.parse(civil(probe) + "Z") - probe.getTime();
    const candidate = wall - offset;
    if (civil(new Date(candidate)) === text) candidates.add(candidate);
  }
  if (candidates.size !== 1) throw new Error("Hora inexistente o ambigua");
  return new Date([...candidates][0]).toISOString();
};
// Retain invalid drafts for existing field validators instead of inventing an instant.
export const normalizeBusinessSchedule = (value: string): string => {
  if (!value) return value;
  try { return businessLocalInputToIso(value); } catch { return value; }
};
