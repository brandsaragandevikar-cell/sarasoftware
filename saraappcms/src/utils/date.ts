import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';

dayjs.extend(utc);

/** Dates of the CMS, always in Indian time, whatever the computer is set to. The tables have their own: DataTable/dateRanges.ts. */
type When = string | number | Date | null | undefined;

const IST_MINUTES = 330; // India has no summer time

/** Indian wall time, kept in UTC mode so that the computer's own time zone never plays a part */
const india = (when: string | number | Date) => dayjs.utc(new Date(when)).add(IST_MINUTES, 'minute');

const show = (when: When, format: string) => {
  if (when === null || when === undefined || when === '') return '-';
  const time = india(when);
  return time.isValid() ? time.format(format) : '-';
};

/** 29/12/2026 */
export const showDate = (when: When) => show(when, 'DD/MM/YYYY');
/** 29/12/2026, 2:05 pm */
export const showDateTime = (when: When) => show(when, 'DD/MM/YYYY, h:mm a');
/** 29 Dec */
export const showDayMonth = (when: When) => show(when, 'D MMM');
/** 29 Dec, 2:05 pm */
export const showDayMonthTime = (when: When) => show(when, 'D MMM, h:mm a');

/** The day in India for a date box, "2026-12-29". Without a time: today. */
export const indiaDay = (when: string | number | Date = Date.now()) => india(when).format('YYYY-MM-DD');

/** The value of a date and time box, read as Indian time, for the server: "2027-01-15T10:00" -> "2027-01-15T04:30:00.000Z" */
export const indiaInputToIso = (value: string) => dayjs.utc(value).subtract(IST_MINUTES, 'minute').toISOString();
