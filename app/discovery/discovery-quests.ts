// PROTOTYPE, throwaway. What there is to learn: chapters of quests, secrets and
// levels, and where each quest's beacon points.
export type SkillEvent =
  | "open"
  | "tick"
  | "close"
  | "add"
  | "rename"
  | "move"
  | "assign"
  | "people"
  | "person"
  | "create"
  | "due"
  | "boss";

export type SecretEvent =
  | "escape"
  | "armful"
  | "undo"
  | "swift"
  | "notes"
  | "switch"
  | "undate"
  | "logo";

// The first target found on the page is pointed at.
export type BeaconSide = "left" | "right" | "above" | "below";

// Without a side, the beacon chooses one.
export type BeaconTarget = {
  find: () => Element | null;
  how: string;
  side?: BeaconSide;
};

export type Quest = {
  id: SkillEvent;
  skill: string;
  // What to do, not how.
  lead: string;
  // What the Journal says once it is learned.
  learnt: string;
  xp: number;
  reveals: string[];
  targets: BeaconTarget[];
};

export type Chapter = {
  title: string;
  quests: Quest[];
};

export const bossTitle = "Guests at noon";
export const bossTasks = [
  "Lay the table",
  "Chill the lemonade",
  "Open the front door",
];

function isVisible(element: Element) {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
}

function findVisible(selector: string) {
  return [...document.querySelectorAll(selector)].find(isVisible) ?? null;
}

const openForm = ":is(.project-window, .project-bar.is-expanded)";

function at(
  selector: string,
  how: string,
  side?: BeaconSide,
): BeaconTarget {
  return { find: () => findVisible(selector), how, side };
}

// The task whose title holds the given text, or else the first.
function atTask(
  text: string,
  part: string,
  how: string,
  side?: BeaconSide,
): BeaconTarget {
  return {
    find: () => {
      const tasks = [...document.querySelectorAll(`${openForm} .task`)].filter(isVisible);
      const task =
        tasks.find((task) =>
          (task.textContent ?? "").toLowerCase().includes(text),
        ) ?? tasks[0];
      return task?.querySelector(part) ?? null;
    },
    how,
    side,
  };
}

function atProject(how: string): BeaconTarget {
  return at(".screen-panel button[data-project-id]", how);
}

const atDashboard = at(
  '.app-menu a[href="/dashboard"]',
  "Go back to your projects",
  "right",
);
const closeSelector = `${openForm} :is(.project-form-close, .project-bar-collapse)`;

function atClose(how = "Close this first"): BeaconTarget {
  return at(closeSelector, how);
}

function findTitleField() {
  return document.querySelector<HTMLInputElement>(
    `${openForm} input[name="title"]`,
  );
}

function isBossOpen() {
  return findTitleField()?.value === bossTitle;
}

export const chapters: Chapter[] = [
  {
    title: "Finding your feet",
    quests: [
      {
        id: "open",
        skill: "Looking closer",
        lead: "There is something in the mist. Take a closer look.",
        learnt: "Click a project to open it.",
        xp: 10,
        reveals: [],
        targets: [atProject("Click it")],
      },
      {
        id: "tick",
        skill: "Getting it done",
        lead: "The kettle has just boiled. Say so.",
        learnt: "Tick a task once it is done.",
        xp: 10,
        reveals: [],
        targets: [
          atTask("kettle", ".checkbox", "Tick the box"),
          atProject("Open this again"),
        ],
      },
      {
        id: "close",
        skill: "Stepping back",
        lead: "That will do for now. Find your way back out.",
        learnt: "Close a project with the cross. Everything is already saved.",
        xp: 10,
        reveals: [],
        targets: [
          atClose("This is the way out. Everything is already saved."),
          atProject("Open this again"),
        ],
      },
    ],
  },
  {
    title: "Handy work",
    quests: [
      {
        id: "add",
        skill: "Adding",
        lead: "The plants look thirsty, but watering them is not on the list.",
        learnt: "Type a task under the list and press Enter.",
        xp: 20,
        reveals: ["add", "keys"],
        targets: [
          at(
            `${openForm} .task-section .task-entry`,
            "Type a new task here, then press Enter",
          ),
          atProject("Open this first"),
        ],
      },
      {
        id: "rename",
        skill: "Putting it right",
        lead: "A gate that squeaks? It is the door that squeaks. Put it right.",
        learnt: "Click a task's words to change them, then press Enter.",
        xp: 20,
        reveals: ["notes"],
        targets: [
          at(
            `${openForm} .task-title-input`,
            "Change the words, then press Enter",
          ),
          atTask("gate", ".task-title", "Click the words themselves"),
          atProject("Open this first"),
        ],
      },
      {
        id: "move",
        skill: "First things first",
        lead: "Breakfast really ought to come first.",
        learnt: "Drag a task by its dots, or move it with the arrows.",
        xp: 20,
        reveals: ["move"],
        targets: [
          atTask(
            "breakfast",
            ".task-drag",
            "Drag it up by its dots, or use the arrows at the other end",
          ),
          atProject("Open this first"),
        ],
      },
    ],
  },
  {
    title: "Good company",
    quests: [
      {
        id: "assign",
        skill: "Sharing the load",
        lead: "You are not alone here. Priya is good with squeaks.",
        learnt: "Give a task, or a whole project, to someone.",
        xp: 20,
        reveals: ["people"],
        targets: [
          at(`${openForm} .task-assignee-list`, "Choose Priya"),
          atTask("squeak", ".task-assignee", "See who could do this one", "below"),
          atProject("Open this first"),
        ],
      },
      {
        id: "people",
        skill: "Meeting the household",
        lead: "Where do Priya and Sam come from? There must be more to this place.",
        learnt: "The People screen is where everyone lives.",
        xp: 20,
        reveals: ["menu"],
        targets: [
          atClose(),
          at(
            '.app-menu a[href="/people"]',
            "There is another room through here",
            "right",
          ),
        ],
      },
      {
        id: "person",
        skill: "Making room",
        lead: "Room for one more. Who helps around your home?",
        learnt: "Add someone by name on the People screen.",
        xp: 20,
        reveals: [],
        targets: [
          at(
            ".people-quick-add :is(input, textarea)",
            "Type a name, then press Enter",
          ),
          atClose(),
          at('.app-menu a[href="/people"]', "Back to the household", "right"),
        ],
      },
    ],
  },
  {
    title: "A place of your own",
    quests: [
      {
        id: "create",
        skill: "Starting something",
        lead: "Enough of other people's chores. What would you like to do here?",
        learnt: "Add project starts something new.",
        xp: 30,
        reveals: ["create"],
        targets: [
          {
            find: () => {
              const submit = findVisible(`${openForm} [type="submit"]`);
              if (!submit) return null;
              return findTitleField()?.value.trim() ? null : findTitleField();
            },
            how: "Give it a name",
            side: "below",
          },
          at(`${openForm} [type="submit"]`, "Now make it real", "above"),
          atClose(),
          at(".add-project", "Start something new"),
          atDashboard,
        ],
      },
      {
        id: "due",
        skill: "Choosing a day",
        lead: "Someday is not a day. Decide when something should be done.",
        learnt: "Pick a due date on the project's calendar.",
        xp: 20,
        reveals: ["calendar"],
        targets: [
          at(`${openForm} .due-date-days`, "Pick a day, any day"),
          atProject("Open a project first"),
          atDashboard,
        ],
      },
      {
        id: "boss",
        skill: "Seeing it through",
        lead: "Guests at noon! Finish all three jobs.",
        learnt: "Finish every task, and the project is done.",
        xp: 50,
        reveals: [],
        targets: [
          {
            find: () =>
              isBossOpen()
                ? findVisible(`${openForm} .task:not(.is-done) .checkbox`)
                : null,
            how: "Done? Tick it off",
          },
          atClose("Your guests are in another project"),
          {
            find: () =>
              [
                ...document.querySelectorAll(
                  ".screen-panel button[data-project-id]",
                ),
              ].find((bar) => bar.textContent?.includes(bossTitle)) ?? null,
            how: "They are nearly here!",
          },
          atDashboard,
        ],
      },
    ],
  },
];

export const quests = chapters.flatMap(({ quests }) => quests);

export function findQuest(id: SkillEvent) {
  return quests.find((quest) => quest.id === id)!;
}

export function findChapterIndex(id: SkillEvent) {
  return chapters.findIndex(({ quests }) =>
    quests.some((quest) => quest.id === id),
  );
}

export const secretXp = 15;
export const instinctXp = 5;

export const secrets: {
  id: SecretEvent;
  name: string;
  clue: string;
  found: string;
}[] = [
  {
    id: "escape",
    name: "Quick exit",
    clue: "There is a faster way out than the cross.",
    found: "Esc closes a project.",
  },
  {
    id: "armful",
    name: "Armful",
    clue: "Why carry one thing at a time?",
    found: "Several lines make several tasks. Shift+Enter starts a line.",
  },
  {
    id: "undo",
    name: "Second thoughts",
    clue: "Not everything thrown away is gone.",
    found: "A deleted task can be undone.",
  },
  {
    id: "swift",
    name: "Whirlwind",
    clue: "Three in a row, and quickly.",
    found: "Three tasks finished within five seconds.",
  },
  {
    id: "notes",
    name: "In so many words",
    clue: "There is room for a few words.",
    found: "A project has notes.",
  },
  {
    id: "switch",
    name: "Another door",
    clue: "One letter changes how doors open.",
    found: "E switches between a window and opening in place.",
  },
  {
    id: "undate",
    name: "Letting go",
    clue: "A day chosen can be let go.",
    found: "Clear takes a due date away.",
  },
  {
    id: "logo",
    name: "Front door",
    clue: "Try the front door.",
    found: "The logo always takes you home.",
  },
];

export const levels = [
  { xp: 0, name: "An empty plot" },
  { xp: 30, name: "Four walls" },
  { xp: 90, name: "A roof overhead" },
  { xp: 150, name: "A garden" },
  { xp: 250, name: "Home" },
  { xp: 350, name: "The villa" },
];

// The level's place in the list, from 0.
export function findLevel(xp: number) {
  return levels.filter((level) => xp >= level.xp).length - 1;
}

// How thick the mist is in each chapter, and once all is learned.
export const mistByChapter = [1, 0.72, 0.45, 0.22, 0];
