import { describe, expect, it } from "vitest";

import {
  describeBinPeriod,
  describeKeptInBin,
  describeBinTimeLeft,
  isPastBinPeriod,
  listLosses,
} from "./delete-project";
import { binPeriodMs } from "./projects-api";

const deletedAt = "2026-10-22T00:00:00.000Z";
const at = (offsetMs: number) => Date.parse(deletedAt) + offsetMs;

describe("listing what is lost", () => {
  const task = (n: number) => ({
    id: String(n),
    title: "T",
    isDone: false,
    assignee: "unassigned",
  });

  it("gives the counts of the tasks, images and appointments the project has", () => {
    expect(listLosses({ tasks: [1, 2, 3].map(task) }, 2, 2)).toEqual([
      "3 tasks",
      "2 images",
      "2 appointments, deleted from Google Calendar",
    ]);
    expect(listLosses({ tasks: [task(1)] }, 1, 1)).toEqual([
      "1 task",
      "1 image",
      "1 appointment, deleted from Google Calendar",
    ]);
    expect(listLosses({ tasks: [task(1)] }, 0, null)).toEqual(["1 task"]);
  });

  it("lists nothing for a project with none", () => {
    expect(listLosses({ tasks: [] }, 0, 0)).toEqual([]);
  });
});

describe("saying what the Bin keeps", () => {
  const task = (n: number) => ({
    id: String(n),
    title: "T",
    isDone: false,
    assignee: "unassigned",
  });

  it("lists what is kept, and that the appointments go from Google Calendar after the period", () => {
    expect(describeKeptInBin({ tasks: [1, 2, 3].map(task) }, 2, 1)).toBe(
      "Its 3 tasks, 2 images and 1 appointment are kept. You can restore it with them from the Bin for 2 days; after that they are deleted for good, including the appointment in Google Calendar.",
    );
    expect(describeKeptInBin({ tasks: [task(1)] }, 0, 2)).toBe(
      "Its 1 task and 2 appointments are kept. You can restore it with them from the Bin for 2 days; after that they are deleted for good, including the appointments in Google Calendar.",
    );
  });

  it("reads well for one thing kept, and says nothing of Google without appointments", () => {
    expect(describeKeptInBin({ tasks: [task(1)] }, 0, 0)).toBe(
      "Its 1 task is kept. You can restore the project with it from the Bin for 2 days; after that both are deleted for good.",
    );
    expect(describeKeptInBin({ tasks: [] }, 0, 0)).toBe(
      "You can restore it from the Bin for 2 days. After that it is deleted for good.",
    );
  });

  it("mentions any appointments when their number is not known", () => {
    expect(describeKeptInBin({ tasks: [task(1), task(2)] }, 0, null)).toBe(
      "Its 2 tasks are kept. You can restore it with them from the Bin for 2 days; after that they are deleted for good, including any appointments in Google Calendar.",
    );
    expect(describeKeptInBin({ tasks: [] }, 0, null)).toBe(
      "You can restore it from the Bin for 2 days. After that it is deleted for good, with any appointments in Google Calendar.",
    );
  });
});

describe("the cooling-off period", () => {
  it("is described in days", () => {
    expect(describeBinPeriod()).toBe("2 days");
  });

  it("gives the time left in days, then hours", () => {
    expect(describeBinTimeLeft(deletedAt, at(0))).toBe("2 days left");
    expect(describeBinTimeLeft(deletedAt, at(60_000))).toBe("1 day left");
    expect(
      describeBinTimeLeft(deletedAt, at(binPeriodMs - 5 * 3_600_000)),
    ).toBe("5 hours left");
    expect(describeBinTimeLeft(deletedAt, at(binPeriodMs - 60_000))).toBe(
      "Less than an hour left",
    );
  });

  it("says when the period has passed", () => {
    expect(isPastBinPeriod(deletedAt, at(binPeriodMs - 1))).toBe(false);
    expect(isPastBinPeriod(deletedAt, at(binPeriodMs))).toBe(true);
    expect(describeBinTimeLeft(deletedAt, at(binPeriodMs))).toMatch(
      /^Past the cooling-off period/,
    );
  });
});
