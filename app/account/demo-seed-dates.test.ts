// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  dateFromRule,
  moveEvent,
  readTimeZone,
  ruleForDate,
  ruleForEvent,
  SeedPastDateError,
} from "./demo-seed-dates";
import type { CalendarEvent } from "../calendar/google-calendar.server";

// Tuesday 17 November 2026, 14:00 UTC.
const tuesday = Date.parse("2026-11-17T14:00:00Z");
// Sunday 22 November 2026, 15:00 UTC.
const sundayAfternoon = Date.parse("2026-11-22T15:00:00Z");
const sunday = 0;
const saturday = 6;

const brunch: CalendarEvent = {
  summary: "Brunch",
  description: "",
  start: { dateTime: "2026-11-22T10:00:00Z" },
  end: { dateTime: "2026-11-22T12:30:00Z" },
};

describe("ruleForDate and dateFromRule (due dates)", () => {
  it("counts the weekdays from today", () => {
    expect(ruleForDate("2026-11-22", tuesday)).toEqual({
      weekday: sunday,
      nth: 1,
    });
    expect(ruleForDate("2026-12-05", tuesday)).toEqual({
      weekday: saturday,
      nth: 3,
    });
  });

  it("counts today as the first", () => {
    expect(ruleForDate("2026-11-17", tuesday)).toEqual({ weekday: 2, nth: 1 });
  });

  it("refuses a day that has gone", () => {
    expect(() => ruleForDate("2026-11-16", tuesday)).toThrow(SeedPastDateError);
  });

  it("works the date out again from another day", () => {
    const rule = ruleForDate("2026-11-22", tuesday);
    expect(dateFromRule(rule, Date.parse("2026-12-03T09:00:00Z"))).toBe(
      "2026-12-06",
    );
    expect(dateFromRule(rule, sundayAfternoon)).toBe("2026-11-22");
  });
});

describe("ruleForEvent and moveEvent (appointments)", () => {
  it("refuses a start that has passed, such as 10:00 on a Sunday afternoon", () => {
    expect(() => ruleForEvent(brunch, sundayAfternoon)).toThrow(
      SeedPastDateError,
    );
  });

  it("is the first Sunday ahead when saved before the start", () => {
    expect(ruleForEvent(brunch, tuesday)).toEqual({ weekday: sunday, nth: 1 });
    expect(ruleForEvent(brunch, Date.parse("2026-11-22T08:00:00Z"))).toEqual({
      weekday: sunday,
      nth: 1,
    });
  });

  it("is the next Sunday when worked out after the start has passed", () => {
    const moved = moveEvent(
      brunch,
      { weekday: sunday, nth: 1 },
      sundayAfternoon,
    );
    expect(moved.start).toEqual({ dateTime: "2026-11-29T10:00:00Z" });
    expect(moved.end).toEqual({ dateTime: "2026-11-29T12:30:00Z" });
  });

  it("keeps the time and length, and the rest of the event", () => {
    const event = { ...brunch, description: "Bring fruit" };
    const moved = moveEvent(event, { weekday: sunday, nth: 2 }, tuesday);
    expect(moved.start).toEqual({ dateTime: "2026-11-29T10:00:00Z" });
    expect(moved.summary).toBe("Brunch");
    expect(moved.description).toBe("Bring fruit");
  });

  it("moves an end on a later day by the same number of days", () => {
    const event: CalendarEvent = {
      ...brunch,
      end: { dateTime: "2026-11-23T01:00:00Z" },
    };
    const same = moveEvent(event, { weekday: sunday, nth: 1 }, tuesday);
    expect(same.end).toEqual({ dateTime: "2026-11-23T01:00:00Z" });
    const later = moveEvent(event, { weekday: sunday, nth: 2 }, tuesday);
    expect(later.end).toEqual({ dateTime: "2026-11-30T01:00:00Z" });
  });

  it("sends wall time and zone, without the offset, when it has a zone", () => {
    const event: CalendarEvent = {
      ...brunch,
      start: {
        dateTime: "2026-11-22T10:00:00+00:00",
        timeZone: "Europe/London",
      },
      end: { dateTime: "2026-11-22T12:30:00+00:00", timeZone: "Europe/London" },
    };
    const moved = moveEvent(event, { weekday: sunday, nth: 2 }, tuesday);
    expect(moved.start).toEqual({
      dateTime: "2026-11-29T10:00:00",
      timeZone: "Europe/London",
    });
  });

  it("counts a change of clocks: a winter-saved London 10:00 Sunday has passed at 10:30 BST", () => {
    const event: CalendarEvent = {
      ...brunch,
      start: {
        dateTime: "2026-11-22T10:00:00+00:00",
        timeZone: "Europe/London",
      },
      end: { dateTime: "2026-11-22T12:30:00+00:00", timeZone: "Europe/London" },
    };
    // Sunday 4 April 2027, 10:30 BST (09:30 UTC): the 10:00 start is gone.
    const now = Date.parse("2027-04-04T09:30:00Z");
    const rule = ruleForEvent(
      {
        ...event,
        start: { ...event.start, dateTime: "2027-04-04T10:00:00+01:00" },
      },
      Date.parse("2027-04-04T08:00:00Z"),
    );
    expect(rule).toEqual({ weekday: sunday, nth: 1 });
    const moved = moveEvent(event, { weekday: sunday, nth: 1 }, now);
    expect(moved.start).toEqual({
      dateTime: "2027-04-11T10:00:00",
      timeZone: "Europe/London",
    });
  });

  it("keeps the offset when there is no zone name", () => {
    const event: CalendarEvent = {
      ...brunch,
      start: { dateTime: "2026-11-22T10:00:00+02:00" },
      end: { dateTime: "2026-11-22T11:00:00+02:00" },
    };
    expect(
      moveEvent(event, { weekday: sunday, nth: 2 }, tuesday).start,
    ).toEqual({ dateTime: "2026-11-29T10:00:00+02:00" });
  });

  it("moves an all-day event, which counts until the end of its day", () => {
    const event: CalendarEvent = {
      ...brunch,
      start: { date: "2026-11-22" },
      end: { date: "2026-11-23" },
    };
    expect(ruleForEvent(event, sundayAfternoon)).toEqual({
      weekday: sunday,
      nth: 1,
    });
    const moved = moveEvent(
      event,
      { weekday: sunday, nth: 1 },
      sundayAfternoon,
    );
    expect(moved.start).toEqual({ date: "2026-11-22" });
    expect(moved.end).toEqual({ date: "2026-11-23" });
  });
});

// AD #198 Demo Due Dates In The Visitor's Day: a whole day ends at midnight in
// the browser's time zone.
describe("whole days in the browser's time zone", () => {
  // Saturday 5 December 2026, 20:00 UTC: Sunday 09:00 in Auckland.
  const aucklandSunday = Date.parse("2026-12-05T20:00:00Z");
  // Sunday 6 December 2026, 04:00 UTC: Saturday 20:00 in Los Angeles.
  const losAngelesSaturday = Date.parse("2026-12-06T04:00:00Z");
  const auckland = "Pacific/Auckland";
  const losAngeles = "America/Los_Angeles";

  it("refuses a due date that is yesterday east of UTC, though UTC's today", () => {
    expect(() => ruleForDate("2026-12-05", aucklandSunday, auckland)).toThrow(
      SeedPastDateError,
    );
    expect(ruleForDate("2026-12-06", aucklandSunday, auckland)).toEqual({
      weekday: sunday,
      nth: 1,
    });
  });

  it("accepts a due date that is today west of UTC, though UTC's yesterday", () => {
    expect(ruleForDate("2026-12-05", losAngelesSaturday, losAngeles)).toEqual({
      weekday: saturday,
      nth: 1,
    });
    expect(() =>
      ruleForDate("2026-12-04", losAngelesSaturday, losAngeles),
    ).toThrow(SeedPastDateError);
  });

  it("never gives a date before the visitor's today east of UTC", () => {
    const rule = { weekday: saturday, nth: 1 };
    expect(dateFromRule(rule, aucklandSunday)).toBe("2026-12-05");
    expect(dateFromRule(rule, aucklandSunday, auckland)).toBe("2026-12-12");
  });

  it("keeps the visitor's today west of UTC", () => {
    const rule = { weekday: saturday, nth: 1 };
    expect(dateFromRule(rule, losAngelesSaturday)).toBe("2026-12-12");
    expect(dateFromRule(rule, losAngelesSaturday, losAngeles)).toBe(
      "2026-12-05",
    );
  });

  it("moves an all-day event by the visitor's today", () => {
    const fair: CalendarEvent = {
      summary: "Craft fair",
      description: "",
      start: { date: "2026-11-21" },
      end: { date: "2026-11-22" },
    };
    const rule = { weekday: saturday, nth: 1 };
    expect(ruleForEvent(fair, tuesday, auckland)).toEqual(rule);
    const moved = moveEvent(fair, rule, aucklandSunday, auckland);
    expect(moved.start).toEqual({ date: "2026-12-12" });
    expect(moved.end).toEqual({ date: "2026-12-13" });
  });

  it("leaves a timed start to its own instant", () => {
    expect(ruleForEvent(brunch, tuesday, auckland)).toEqual(
      ruleForEvent(brunch, tuesday),
    );
  });
});

describe("readTimeZone", () => {
  it("keeps a zone the server knows", () => {
    expect(readTimeZone("Europe/Zurich")).toBe("Europe/Zurich");
  });

  it("gives UTC for anything else", () => {
    for (const value of [undefined, "", "Not/AZone", 1, null]) {
      expect(readTimeZone(value)).toBe("UTC");
    }
  });
});
