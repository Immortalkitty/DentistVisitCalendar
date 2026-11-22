import type {IANATimeZone, ZonedISODateTime} from '../types/calendar';

export const CLINIC_TIMEZONE: IANATimeZone = 'Europe/Warsaw';

const ZONED_ISO_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function isZonedISODateTime(value: string): value is ZonedISODateTime {
  return ZONED_ISO_REGEX.test(value) && !Number.isNaN(Date.parse(value));
}

export function parseZonedISODateTime(value: string): ZonedISODateTime {
  if (!isZonedISODateTime(value)) {
    throw new Error(`Invalid timestamp (missing ISO format or timezone offset): "${value}"`);
  }
  return value;
}

export function toZonedISODateTime(date: Date): ZonedISODateTime {
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');

  const offsetMinutesTotal = -date.getTimezoneOffset();
  const sign = offsetMinutesTotal >= 0 ? '+' : '-';
  const offsetHours = pad(offsetMinutesTotal / 60);
  const offsetMinutes = pad(offsetMinutesTotal % 60);

  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${offsetHours}:${offsetMinutes}` as ZonedISODateTime;
}