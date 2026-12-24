const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Parses a strict YYYY-MM-DD string into a UTC midnight Date, or returns null if invalid.
 * Rejects impossible calendar dates like 2027-02-30.
 */
export function parseStrictDate(value: string): Date | null {
  if (!DATE_REGEX.test(value)) {
    return null;
  }

  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const date = new Date(Date.UTC(year, month - 1, day));

  // Verify UTC components match input (catches rollovers like Feb 30 -> Mar 2)
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

/**
 * Validates checkIn and checkOut dates and returns the number of nights.
 * Throws an Error with a user-friendly message if any check fails.
 */
export function validateStayDates(checkIn: string, checkOut: string): number {
  const checkInDate = parseStrictDate(checkIn);
  if (!checkInDate) {
    throw new Error("Invalid checkIn date. Expected YYYY-MM-DD format.");
  }

  const checkOutDate = parseStrictDate(checkOut);
  if (!checkOutDate) {
    throw new Error("Invalid checkOut date. Expected YYYY-MM-DD format.");
  }

  if (checkOutDate.getTime() <= checkInDate.getTime()) {
    throw new Error("checkOut date must be after checkIn date.");
  }

  return Math.round((checkOutDate.getTime() - checkInDate.getTime()) / MS_PER_DAY);
}
