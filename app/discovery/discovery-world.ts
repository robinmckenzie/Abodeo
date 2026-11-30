// PROTOTYPE, throwaway. Notices what the player has done by comparing the saved
// data, the page and the address with how they were a moment ago, so that no
// component has to say so.
import { readStoredPeople } from "../projects/people-storage";
import { loadProjects } from "../projects/project-storage";
import { unassignedId, type Project } from "../projects/projects";
import { bossTitle, type SecretEvent, type SkillEvent } from "./discovery-quests";

export type WorldEvent = SkillEvent | SecretEvent;

type World = {
  projects: Project[];
  peopleIds: string[];
  isFormOpen: boolean;
  path: string;
  presentation: string | null;
};

function readWorld(): World {
  const loaded = loadProjects();
  const people = readStoredPeople();
  return {
    projects: loaded.ok ? loaded.projects : [],
    peopleIds:
      people.state === "found" ? people.people.map(({ id }) => id) : [],
    isFormOpen: !!document.querySelector(
      ".project-window, .project-bar.is-expanded",
    ),
    path: window.location.pathname,
    presentation: localStorage.getItem("abodeo-discovery-presentation"),
  };
}

export function readBoss() {
  const loaded = loadProjects();
  return loaded.ok
    ? loaded.projects.find(({ title }) => title === bossTitle)
    : undefined;
}

const swiftTime = 5000;

// Calls back with each thing done. Returns a function that stops watching.
export function watchWorld(onEvent: (event: WorldEvent) => void) {
  let before = readWorld();
  const seenTaskIds = new Set<string>();
  let tickTimes: number[] = [];
  let lastEscape = 0;

  const compare = () => {
    const now = readWorld();
    const events = new Set<WorldEvent>();

    for (const project of before.projects) {
      for (const { id } of project.tasks) seenTaskIds.add(id);
    }
    for (const project of now.projects) {
      if (project.title === bossTitle && project.tasks.length > 0) {
        if (project.tasks.every(({ isDone }) => isDone)) events.add("boss");
      }
      const old = before.projects.find(({ id }) => id === project.id);
      if (!old) {
        if (project.title === bossTitle) continue;
        events.add("create");
        if (project.tasks.length > 1) events.add("armful");
        if (project.assignee !== unassignedId) events.add("assign");
        if (project.dueDate) events.add("due");
        if (project.notes.trim()) events.add("notes");
        continue;
      }
      compareProjects(old, project, events);
    }

    if (now.isFormOpen && !before.isFormOpen) events.add("open");
    if (!now.isFormOpen && before.isFormOpen) {
      events.add("close");
      if (Date.now() - lastEscape < 700) events.add("escape");
    }
    if (now.path === "/people" && before.path !== "/people") {
      events.add("people");
    }
    if (now.peopleIds.some((id) => !before.peopleIds.includes(id))) {
      events.add("person");
    }
    if (now.presentation !== before.presentation) events.add("switch");
    before = now;
    for (const event of events) onEvent(event);
  };

  const compareProjects = (
    old: Project,
    project: Project,
    events: Set<WorldEvent>,
  ) => {
    const oldTasks = new Map(old.tasks.map((task) => [task.id, task]));
    const added = project.tasks.filter(({ id }) => !oldTasks.has(id));
    const brandNew = added.filter(({ id }) => !seenTaskIds.has(id));
    if (brandNew.length > 0) events.add("add");
    if (brandNew.length > 1) events.add("armful");
    if (added.length > brandNew.length) events.add("undo");
    for (const task of project.tasks) {
      const was = oldTasks.get(task.id);
      if (!was) continue;
      if (task.isDone && !was.isDone) {
        events.add("tick");
        tickTimes = [...tickTimes, Date.now()].filter(
          (time) => Date.now() - time < swiftTime,
        );
        if (tickTimes.length >= 3) events.add("swift");
      }
      if (task.title !== was.title) events.add("rename");
      if (task.assignee !== was.assignee && task.assignee !== unassignedId) {
        events.add("assign");
      }
    }
    const kept = new Set(project.tasks.map(({ id }) => id));
    const oldOrder = old.tasks.map(({ id }) => id).filter((id) => kept.has(id));
    const newOrder = project.tasks
      .map(({ id }) => id)
      .filter((id) => oldTasks.has(id));
    if (oldOrder.join() !== newOrder.join()) events.add("move");
    if (
      project.assignee !== old.assignee &&
      project.assignee !== unassignedId
    ) {
      events.add("assign");
    }
    if (project.dueDate && project.dueDate !== old.dueDate) events.add("due");
    if (!project.dueDate && old.dueDate) events.add("undate");
    if (project.notes.trim() && !old.notes.trim()) events.add("notes");
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") lastEscape = Date.now();
  };
  const onClick = (event: MouseEvent) => {
    if (
      event.target instanceof Element &&
      event.target.closest(".app-layout h1 a")
    ) {
      onEvent("logo");
    }
  };

  const timer = setInterval(compare, 100);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("click", onClick, true);
  return () => {
    clearInterval(timer);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("click", onClick, true);
  };
}
