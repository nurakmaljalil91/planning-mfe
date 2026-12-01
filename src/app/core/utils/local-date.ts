const MS_PER_DAY = 86_400_000;

/**
 * Returns a day number for the date's local calendar date, so that subtracting two results gives the
 * number of local midnights between them regardless of DST changes.
 */
export function localDayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY;
}

/** Number of local calendar dates from `from` to `to` (negative when `to` is earlier). */
export function localDaysBetween(from: Date, to: Date): number {
  return localDayNumber(to) - localDayNumber(from);
}
