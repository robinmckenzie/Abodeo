// What is said when a project is deleted, and how long a deleted project has
// left in the Bin (AD #62 Delete Projects).
import type { Project } from "./projects";
import { binPeriodMs } from "./projects-api";

const hourMs = 60 * 60 * 1000;
const dayMs = 24 * hourMs;

function count(amount: number, singular: string) {
  return `${amount} ${singular}${amount === 1 ? "" : "s"}`;
}

// The cooling-off period in words, such as "2 days".
export function describeBinPeriod() {
  return binPeriodMs % dayMs === 0
    ? count(binPeriodMs / dayMs, "day")
    : count(Math.round(binPeriodMs / hourMs), "hour");
}

// The project's tasks, images and appointments as counts, such as
// "3 tasks", leaving out what it has none of. An appointment count of null
// (not known) is left out too.
function countProjectData(
  project: Pick<Project, "tasks">,
  imageCount: number,
  appointmentCount: number | null,
) {
  const taskCount = project.tasks.length;
  const counts: string[] = [];
  if (taskCount > 0) counts.push(count(taskCount, "task"));
  if (imageCount > 0) counts.push(count(imageCount, "image"));
  if (appointmentCount) counts.push(count(appointmentCount, "appointment"));
  return counts;
}

// "a", "a and b", or "a, b and c".
function joinWithAnd(items: string[]) {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

// What will be lost when the project is removed for good, as a list: its
// tasks, images and appointments, where it has any. Empty if it has none.
export function listLosses(
  project: Pick<Project, "tasks">,
  imageCount: number,
  appointmentCount: number | null,
) {
  const losses = countProjectData(project, imageCount, null);
  if (appointmentCount) {
    losses.push(
      `${count(appointmentCount, "appointment")}, deleted from Google Calendar`,
    );
  }
  return losses;
}

// What moving the project to the Bin keeps, and for how long (AD #72 Edit And
// Delete Appointments): its data stays with it until it is removed for good,
// appointments included. With an appointment count of null (not known),
// appointments are mentioned as "any".
export function describeKeptInBin(
  project: Pick<Project, "tasks">,
  imageCount: number,
  appointmentCount: number | null,
) {
  const period = describeBinPeriod();
  const kept = countProjectData(project, imageCount, appointmentCount);
  const calendarNote =
    appointmentCount === null
      ? "any appointments in Google Calendar"
      : appointmentCount === 1
        ? "the appointment in Google Calendar"
        : "the appointments in Google Calendar";
  const appointments =
    appointmentCount === 0 ? "" : `, including ${calendarNote}`;
  if (kept.length === 0) {
    return `You can restore it from the Bin for ${period}. After that it is deleted for good${appointmentCount === null ? `, with ${calendarNote}` : ""}.`;
  }
  const isOne = kept.length === 1 && kept[0].startsWith("1 ");
  return isOne
    ? `Its ${kept[0]} is kept. You can restore the project with it from the Bin for ${period}; after that both are deleted for good${appointments}.`
    : `Its ${joinWithAnd(kept)} are kept. You can restore it with them from the Bin for ${period}; after that they are deleted for good${appointments}.`;
}

export function isPastBinPeriod(deletedAt: string, nowMs: number) {
  return nowMs - Date.parse(deletedAt) >= binPeriodMs;
}

// How long a binned project can still be restored, or that it may be removed
// at any time once the cooling-off period has passed.
export function describeBinTimeLeft(deletedAt: string, nowMs: number) {
  if (isPastBinPeriod(deletedAt, nowMs)) {
    return "Past the cooling-off period, so it may be removed at any time";
  }
  const left = Date.parse(deletedAt) + binPeriodMs - nowMs;
  if (left >= dayMs) return `${count(Math.floor(left / dayMs), "day")} left`;
  if (left >= hourMs) return `${count(Math.floor(left / hourMs), "hour")} left`;
  return "Less than an hour left";
}
