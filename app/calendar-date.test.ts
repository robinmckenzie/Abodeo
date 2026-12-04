import { describe, expect, it } from "vitest";

import {
  addDays,
  formatCalendarDate,
  isCalendarDate,
  readCalendarDate,
} from "./calendar-date";

describe("calendar dates", () => {
  it("accepts real dates, leap days included", () => {
    expect(isCalendarDate("2026-10-16")).toBe(true);
    expect(isCalendarDate("2026-12-31")).toBe(true);
    expect(isCalendarDate("2028-02-29")).toBe(true);
    expect(isCalendarDate("2000-02-29")).toBe(true);
  });

  it("refuses impossible dates", () => {
    expect(isCalendarDate("2027-02-29")).toBe(false);
    expect(isCalendarDate("2100-02-29")).toBe(false);
    expect(isCalendarDate("2026-02-30")).toBe(false);
    expect(isCalendarDate("2026-04-31")).toBe(false);
    expect(isCalendarDate("2026-10-32")).toBe(false);
    expect(isCalendarDate("2026-10-00")).toBe(false);
    expect(isCalendarDate("2026-13-01")).toBe(false);
    expect(isCalendarDate("2026-00-01")).toBe(false);
  });

  it("refuses anything not shaped YYYY-MM-DD", () => {
    expect(isCalendarDate("2026-1-16")).toBe(false);
    expect(isCalendarDate("2026-2-3")).toBe(false);
    expect(isCalendarDate("26-10-16")).toBe(false);
    expect(isCalendarDate("2026-10-16T10:00")).toBe(false);
    expect(isCalendarDate(" 2026-10-16")).toBe(false);
    expect(isCalendarDate("")).toBe(false);
    expect(isCalendarDate(20261016)).toBe(false);
    expect(isCalendarDate(null)).toBe(false);
    expect(isCalendarDate(undefined)).toBe(false);
  });

  it("accepts years 0000 to 0099 as themselves, not as 1900 to 1999", () => {
    expect(isCalendarDate("0050-01-01")).toBe(true);
    expect(isCalendarDate("0000-01-01")).toBe(true);
    expect(isCalendarDate("0096-02-29")).toBe(true);
    expect(isCalendarDate("0050-02-29")).toBe(false);
    expect(addDays("0050-12-31", 1)).toBe("0051-01-01");
    expect(addDays("0099-12-31", 1)).toBe("0100-01-01");
  });

  it("reads a date into parts and formats it back with padding", () => {
    expect(readCalendarDate("2026-03-05")).toEqual({
      year: 2026,
      month: 2,
      day: 5,
    });
    expect(formatCalendarDate({ year: 50, month: 0, day: 1 })).toBe(
      "0050-01-01",
    );
    expect(formatCalendarDate(readCalendarDate("2026-03-05"))).toBe(
      "2026-03-05",
    );
  });

  it("moves by days across months, years and leap days", () => {
    expect(addDays("2026-11-02", 1)).toBe("2026-11-03");
    expect(addDays("2026-10-31", 1)).toBe("2026-11-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addDays("2026-10-16", 7)).toBe("2026-10-23");
  });

  it("moves by days the same in every time zone", () => {
    const original = process.env.TZ;
    try {
      for (const zone of ["Pacific/Kiritimati", "America/Los_Angeles"]) {
        process.env.TZ = zone;
        // The nights the clocks go forward in Europe and in the US.
        expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
        expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
        expect(isCalendarDate("2026-03-29")).toBe(true);
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});
