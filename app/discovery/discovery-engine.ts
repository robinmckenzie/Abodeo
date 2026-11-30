// PROTOTYPE, throwaway. The player's progress: which quest is on, what is
// learned, XP, and the moments the HUD celebrates. Kept in session storage, so
// that closing the tab forgets it.
import { createProject } from "../projects/project-storage";
import {
  newProjectFields,
  serialiseProject,
  unassignedId,
  type Project,
} from "../projects/projects";
import { serialisePeople } from "../projects/people";
import { createTasks, type Task } from "../projects/tasks";
import { refreshProjects } from "../projects/use-projects";
import {
  discoveryFlag,
  discoveryKeyPrefix,
  discoveryStateKey,
  isDiscovering,
} from "./discovery-mode";
import {
  bossTasks,
  bossTitle,
  chapters,
  findChapterIndex,
  findLevel,
  findQuest,
  instinctXp,
  mistByChapter,
  quests,
  secretXp,
  secrets,
  type SecretEvent,
  type SkillEvent,
} from "./discovery-quests";
import { playSound } from "./discovery-sound";
import { readBoss, watchWorld, type WorldEvent } from "./discovery-world";

export type DiscoveryState = {
  known: string[];
  mist: number;
  xp: number;
  learned: SkillEvent[];
  instincts: SkillEvent[];
  found: SecretEvent[];
  // Null once every quest is learned.
  questId: SkillEvent | null;
  // Between a quest being learned and the next beginning.
  isPausing: boolean;
  // Whether the current quest's beacon has shown.
  hasHint: boolean;
  isEnded: boolean;
  isMuted: boolean;
  startedAt: number;
  endedAt: number | null;
};

// Something to celebrate, once.
export type Moment =
  | { kind: "learned"; quest: SkillEvent; xp: number; hasInstinct: boolean }
  | { kind: "secret"; secret: SecretEvent; xp: number }
  | { kind: "level"; level: number }
  | { kind: "chapter"; chapter: number };

const hintDelay = 14000;
const nextDelay = 1300;
const nextDelayAfterLevel = 3200;

let state: DiscoveryState | null = null;
const listeners = new Set<() => void>();
const momentListeners = new Set<(moment: Moment) => void>();
let hintTimer: ReturnType<typeof setTimeout> | undefined;
let nextTimer: ReturnType<typeof setTimeout> | undefined;
// The page is about to load again, with other practice data, which is not the
// player's doing.
let isLeaving = false;

export function readDiscovery(): DiscoveryState | null {
  if (!state && isDiscovering()) {
    try {
      state = JSON.parse(sessionStorage.getItem(discoveryStateKey) ?? "null");
    } catch {
      state = null;
    }
  }
  return state;
}

export function subscribeToDiscovery(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeToMoments(listener: (moment: Moment) => void) {
  momentListeners.add(listener);
  return () => {
    momentListeners.delete(listener);
  };
}

function emit(moment: Moment) {
  momentListeners.forEach((listener) => listener(moment));
}

function change(changes: Partial<DiscoveryState>) {
  if (!state || isLeaving) return;
  state = { ...state, ...changes };
  sessionStorage.setItem(discoveryStateKey, JSON.stringify(state));
  showOnPage();
  listeners.forEach((listener) => listener());
}

// The fog is drawn by CSS, from these.
function showOnPage() {
  if (!state) return;
  const root = document.documentElement;
  root.setAttribute("data-discovery", "");
  root.setAttribute("data-known", state.known.join(" "));
  root.setAttribute("data-quest", state.questId ?? "");
  root.style.setProperty("--mist", String(state.mist));
}

// Runs the tutorial while the app is showing. Returns a function that stops.
export function runDiscovery() {
  const current = readDiscovery();
  if (!current) return () => {};
  showOnPage();
  const next = current.questId;
  if (next && current.learned.includes(next)) beginNextQuest();
  else if (next) beginQuest(next);
  const stopWatching = watchWorld(onWorldEvent);
  return () => {
    stopWatching();
    clearTimeout(hintTimer);
    clearTimeout(nextTimer);
  };
}

function beginQuest(id: SkillEvent) {
  if (!state) return;
  const quest = findQuest(id);
  const chapter = findChapterIndex(id);
  change({
    questId: id,
    isPausing: false,
    hasHint: false,
    known: [...new Set([...state.known, ...quest.reveals])],
    mist: mistByChapter[chapter],
  });
  if (id === "boss" && !readBoss()) void createBoss();
  clearTimeout(hintTimer);
  hintTimer = setTimeout(showHint, id === "open" ? 2200 : hintDelay);
}

async function createBoss() {
  await createProject({
    ...newProjectFields,
    title: bossTitle,
    tasks: createTasks(
      bossTasks.map((title) => ({ title, isDone: false })),
    ),
  });
  refreshProjects();
}

export function showHint() {
  if (!state?.questId || state.isPausing || state.hasHint) return;
  change({ hasHint: true });
  playSound("hint");
}

function onWorldEvent(event: WorldEvent) {
  if (!state || isLeaving) return;
  if (secrets.some(({ id }) => id === event)) {
    findSecret(event as SecretEvent);
    return;
  }
  learn(event as SkillEvent);
}

// A skill in the current chapter counts if used early, but not the last.
function learn(id: SkillEvent) {
  if (!state?.questId || state.learned.includes(id)) return;
  const isCurrent = id === state.questId;
  const isInChapter =
    findChapterIndex(id) === findChapterIndex(state.questId);
  if (!isCurrent && (!isInChapter || id === "boss")) return;

  const quest = findQuest(id);
  const hasInstinct = id !== "open" && (!isCurrent || !state.hasHint);
  const xp = quest.xp + (hasInstinct ? instinctXp : 0);
  const learned = [...state.learned, id];
  const isLast = learned.length === quests.length;
  change({
    learned,
    instincts: hasInstinct ? [...state.instincts, id] : state.instincts,
    // The quest being done is left as it is if a later one was done early.
    ...(isCurrent ? { isPausing: true } : {}),
    ...(isLast ? { mist: 0 } : {}),
  });
  emit({ kind: "learned", quest: id, xp, hasInstinct });
  playSound(isLast ? "boss" : "learned");
  const isLevelUp = earn(xp);
  if (!isCurrent) return;
  clearTimeout(hintTimer);
  clearTimeout(nextTimer);
  nextTimer = setTimeout(
    beginNextQuest,
    isLevelUp ? nextDelayAfterLevel : nextDelay,
  );
}

function findSecret(id: SecretEvent) {
  if (!state || state.found.includes(id)) return;
  change({ found: [...state.found, id] });
  emit({ kind: "secret", secret: id, xp: secretXp });
  playSound("secret");
  earn(secretXp);
}

function earn(xp: number) {
  if (!state) return false;
  const before = findLevel(state.xp);
  const after = findLevel(state.xp + xp);
  change({ xp: state.xp + xp });
  if (after === before) return false;
  setTimeout(() => {
    emit({ kind: "level", level: after });
    playSound("level");
  }, 700);
  return true;
}

function beginNextQuest() {
  if (!state) return;
  const learned = state.learned;
  const previous = state.questId ? findChapterIndex(state.questId) : 0;
  const next = quests.find(({ id }) => !learned.includes(id));
  if (!next) {
    change({
      questId: null,
      isPausing: false,
      hasHint: false,
      mist: 0,
      isEnded: true,
      endedAt: state.endedAt ?? Date.now(),
    });
    return;
  }
  beginQuest(next.id);
  const chapter = findChapterIndex(next.id);
  if (chapter !== previous) {
    emit({ kind: "chapter", chapter });
    playSound("page");
  }
}

export function setMuted(isMuted: boolean) {
  change({ isMuted });
}

export function closeEnding() {
  change({ isEnded: false });
}

function makeTask(title: string, isDone = false): Task {
  return {
    id: `practice-${title.toLowerCase().replace(/\W+/g, "-")}`,
    title,
    isDone,
    assignee: unassignedId,
  };
}

// Starts at the chapter given, as if those before it had been learned. The
// practice data is written directly, as the app's own code for it may be
// using the real data until the page has loaded again.
export function startDiscovery(fromChapter = 0) {
  isLeaving = true;
  clearPractice();
  const earlier = chapters.slice(0, fromChapter).flatMap(({ quests }) => quests);
  const now = new Date().toISOString();
  const project: Project = {
    ...newProjectFields,
    id: "practice-saturday",
    title: "Saturday morning",
    tasks: [
      makeTask("Put the kettle on", fromChapter > 0),
      makeTask(
        fromChapter > 1 ? "Fix the squeaky door" : "Fix the squeaky gate",
      ),
      makeTask("Make breakfast"),
      ...(fromChapter > 1 ? [makeTask("Water the plants")] : []),
    ],
    createdAt: now,
    updatedAt: now,
  };
  localStorage.setItem(
    `${discoveryKeyPrefix}project:${project.id}`,
    serialiseProject(project),
  );
  localStorage.setItem(
    `${discoveryKeyPrefix}people`,
    serialisePeople([
      { id: "practice-priya", name: "Priya", jobTitle: "Handy with a screwdriver" },
      { id: "practice-sam", name: "Sam", jobTitle: "Makes the pancakes" },
    ]),
  );
  const first = chapters[fromChapter].quests[0];
  const fresh: DiscoveryState = {
    known: earlier.flatMap(({ reveals }) => reveals),
    mist: mistByChapter[fromChapter],
    xp: earlier.reduce((total, { xp }) => total + xp, 0),
    learned: earlier.map(({ id }) => id),
    instincts: [],
    found: [],
    questId: first.id,
    isPausing: false,
    hasHint: false,
    isEnded: false,
    isMuted: readDiscovery()?.isMuted ?? false,
    startedAt: Date.now(),
    endedAt: null,
  };
  sessionStorage.setItem(discoveryFlag, "1");
  sessionStorage.setItem(discoveryStateKey, JSON.stringify(fresh));
  window.location.assign("/dashboard");
}

export function leaveDiscovery(to = "/discover") {
  isLeaving = true;
  clearPractice();
  sessionStorage.removeItem(discoveryFlag);
  sessionStorage.removeItem(discoveryStateKey);
  window.location.assign(to);
}

function clearPractice() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(discoveryKeyPrefix)) localStorage.removeItem(key);
  }
}
