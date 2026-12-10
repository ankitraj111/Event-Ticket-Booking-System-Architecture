export function formatEventDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function isFutureDate(isoString: string, nowMs: number = Date.now()): boolean {
  const ts = Date.parse(isoString);
  return !Number.isNaN(ts) && ts > nowMs;
}
