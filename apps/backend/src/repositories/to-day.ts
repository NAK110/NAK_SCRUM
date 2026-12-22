// * The YYYY-MM-DD form of a date-only column, which Prisma reads as midnight UTC.
export const toDay = (date: Date) => date.toISOString().slice(0, 10);
