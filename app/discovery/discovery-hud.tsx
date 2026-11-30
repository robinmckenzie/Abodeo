// PROTOTYPE, throwaway. Everything the tutorial draws over the app: the mist,
// the dock, the beacon, the celebrations, the Journal and the ending.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

import { isTextField } from "../keyboard";
import {
  closeEnding,
  leaveDiscovery,
  readDiscovery,
  runDiscovery,
  setMuted,
  showHint,
  startDiscovery,
  subscribeToDiscovery,
  subscribeToMoments,
  type DiscoveryState,
  type Moment,
} from "./discovery-engine";
import { DiscoveryHouse } from "./discovery-house";
import {
  type BeaconSide,
  chapters,
  findChapterIndex,
  findLevel,
  findQuest,
  levels,
  quests,
  secretXp,
  secrets,
} from "./discovery-quests";
import { playSound } from "./discovery-sound";
import { readBoss } from "./discovery-world";

export function DiscoveryHud() {
  const state = useSyncExternalStore(
    subscribeToDiscovery,
    readDiscovery,
    () => null,
  );
  return state ? (
    <>
      <Mist />
      <Hud state={state} />
    </>
  ) : null;
}

export function Mist() {
  return (
    <div className="discovery-mist" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}

// The HUD is in the page, or in the topmost open dialog, as nothing outside
// a modal dialog can be clicked.
function useHudContainer() {
  const [container] = useState(() => {
    const element = document.createElement("div");
    element.className = "discovery-hud";
    return element;
  });
  useEffect(() => {
    const place = () => {
      const dialogs = document.querySelectorAll("dialog:modal");
      const parent = dialogs[dialogs.length - 1] ?? document.body;
      if (container.parentNode === parent) return;
      // The dock makes the window shorter, and focus on its form then scrolls
      // Close out of sight.
      if (parent !== document.body) parent.scrollTop = 0;
      const mover = parent as Element & {
        moveBefore?: (node: Node, before: Node | null) => void;
      };
      if (container.isConnected && mover.moveBefore) {
        try {
          mover.moveBefore(container, null);
          return;
        } catch {
          // Moved the ordinary way instead.
        }
      }
      parent.appendChild(container);
    };
    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributeFilter: ["open"],
    });
    return () => {
      observer.disconnect();
      container.remove();
    };
  }, [container]);
  return container;
}

type Toast = {
  key: number;
  moment: Extract<Moment, { kind: "learned" | "secret" }>;
};
let toastCount = 0;

function Hud({ state }: { state: DiscoveryState }) {
  const container = useHudContainer();
  const [isJournalOpen, setIsJournalOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [banner, setBanner] = useState<
    { kind: "level"; level: number } | { kind: "chapter"; chapter: number } | null
  >(null);
  const medalRef = useRef<HTMLDivElement>(null);
  const floatsRef = useRef<HTMLDivElement>(null);
  const bannerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => runDiscovery(), []);
  const whereRef = useLastInput();

  const celebrate = useCallback(
    (moment: Moment) => {
      if (moment.kind === "level") {
        clearTimeout(bannerTimer.current);
        setBanner(moment);
        bannerTimer.current = setTimeout(() => setBanner(null), 2600);
        return;
      }
      if (moment.kind === "chapter") {
        clearTimeout(bannerTimer.current);
        setBanner(moment);
        bannerTimer.current = setTimeout(() => setBanner(null), 2400);
        return;
      }
      const key = ++toastCount;
      setToasts((toasts) => [...toasts, { key, moment }].slice(-3));
      setTimeout(
        () => setToasts((toasts) => toasts.filter((toast) => toast.key !== key)),
        moment.kind === "secret" ? 5000 : 3600,
      );
      if (floatsRef.current && medalRef.current) {
        floatXp(
          floatsRef.current,
          medalRef.current,
          whereRef.current(),
          moment.xp,
          moment.kind === "secret",
        );
      }
    },
    [whereRef],
  );
  useEffect(() => subscribeToMoments(celebrate), [celebrate]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (isTextField(event.target)) return;
      if (event.key.toLowerCase() === "j") setIsJournalOpen((isOpen) => !isOpen);
      if (event.key === "Escape" && isJournalOpen) {
        // Kept from the project, which would close too.
        event.preventDefault();
        event.stopPropagation();
        setIsJournalOpen(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [isJournalOpen]);

  return createPortal(
    <>
      <Beacon state={state} isHidden={isJournalOpen || state.isEnded} />
      <div className="discovery-toasts" role="status">
        {toasts.map(({ key, moment }) => (
          <ToastCard key={key} moment={moment} />
        ))}
      </div>
      {banner && <Banner banner={banner} />}
      <Dock
        state={state}
        medalRef={medalRef}
        onJournal={() => {
          playSound("page");
          setIsJournalOpen((isOpen) => !isOpen);
        }}
      />
      {isJournalOpen && (
        <Journal state={state} onClose={() => setIsJournalOpen(false)} />
      )}
      {state.isEnded && !banner && <Ending state={state} />}
      <div ref={floatsRef} className="discovery-floats" aria-hidden="true" />
    </>,
    container,
  );
}

// Where the player last acted: the pointer, or the field a key went to.
function useLastInput() {
  const ref = useRef<() => { x: number; y: number }>(() => ({
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  }));
  useEffect(() => {
    const onPointer = ({ clientX: x, clientY: y }: MouseEvent) => {
      ref.current = () => ({ x, y });
    };
    const onKey = (event: KeyboardEvent) => {
      if (!(event.target instanceof Element)) return;
      const box = event.target.getBoundingClientRect();
      const x = box.left + Math.min(box.width / 2, 160);
      const y = box.top + box.height / 2;
      if (box.height > 0 && box.height < window.innerHeight / 2) {
        ref.current = () => ({ x, y });
      }
    };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("drop", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("drop", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);
  return ref;
}

// "+10 XP" pops up where the player acted, then flies into the house. Web
// Animations, as CSS ones start again when the HUD moves in or out of a dialog.
function floatXp(
  parent: HTMLElement,
  medal: HTMLElement,
  from: { x: number; y: number },
  xp: number,
  isSecret: boolean,
) {
  const colours = isSecret
    ? ["#f6c445", "#ffe9a8", "#e59f1c"]
    : ["#7cb034", "#74b6ec", "#f6c445", "#b7dd7f"];
  for (let i = 0; i < 14; i++) {
    const dot = document.createElement("i");
    dot.style.background = colours[i % colours.length];
    parent.append(dot);
    const angle = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
    const reach = 34 + Math.random() * 44;
    dot
      .animate(
        [
          { transform: `translate(${from.x}px, ${from.y}px) scale(1)` },
          {
            transform: `translate(${from.x + Math.cos(angle) * reach}px, ${from.y + Math.sin(angle) * reach}px) scale(0.9)`,
            opacity: 1,
            offset: 0.45,
          },
          {
            transform: `translate(${from.x + Math.cos(angle) * reach * 1.15}px, ${from.y + Math.sin(angle) * reach * 1.15 + 34}px) scale(0.2)`,
            opacity: 0,
          },
        ],
        { duration: 800 + Math.random() * 300, easing: "ease-out" },
      )
      .finished.finally(() => dot.remove());
  }

  const label = document.createElement("b");
  label.textContent = `+${xp} XP`;
  if (isSecret) label.className = "is-secret";
  parent.append(label);
  const box = medal.getBoundingClientRect();
  const to = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const place = (x: number, y: number, scale: number) =>
    `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;
  label
    .animate(
      [
        { transform: place(from.x, from.y - 10, 0.4), opacity: 0 },
        { transform: place(from.x, from.y - 46, 1.15), opacity: 1, offset: 0.14 },
        { transform: place(from.x, from.y - 52, 1), opacity: 1, offset: 0.5, easing: "ease-in" },
        { transform: place(to.x, to.y, 0.35), opacity: 0.6 },
      ],
      { duration: 1400, easing: "ease-out" },
    )
    .finished.finally(() => {
      label.remove();
      medal.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.13)" },
          { transform: "scale(0.97)" },
          { transform: "scale(1)" },
        ],
        { duration: 420, easing: "ease-out" },
      );
    });
}

function ToastCard({ moment }: { moment: Toast["moment"] }) {
  if (moment.kind === "secret") {
    const secret = secrets.find(({ id }) => id === moment.secret)!;
    return (
      <div className="discovery-toast is-secret">
        <StarIcon />
        <div>
          <small>Secret found</small>
          <strong>{secret.name}</strong>
          <span>{secret.found}</span>
        </div>
      </div>
    );
  }
  return (
    <div className="discovery-toast">
      <TickIcon />
      <div>
        <small>Skill learned</small>
        <strong>{findQuest(moment.quest).skill}</strong>
        {moment.hasInstinct && <span>+5 Instinct: you worked it out</span>}
      </div>
    </div>
  );
}

function Banner({
  banner,
}: {
  banner: { kind: "level"; level: number } | { kind: "chapter"; chapter: number };
}) {
  return banner.kind === "level" ? (
    <div className="discovery-banner is-level" role="status">
      <div className="discovery-banner-rays" aria-hidden="true" />
      <DiscoveryHouse level={banner.level} />
      <p>
        <small>Level {banner.level + 1}</small>
        {levels[banner.level].name}
      </p>
    </div>
  ) : (
    <div className="discovery-banner is-chapter" role="status">
      <p>
        <small>Chapter {banner.chapter + 1}</small>
        {chapters[banner.chapter].title}
      </p>
    </div>
  );
}

function Dock({
  state,
  medalRef,
  onJournal,
}: {
  state: DiscoveryState;
  medalRef: React.Ref<HTMLDivElement>;
  onJournal: () => void;
}) {
  const level = findLevel(state.xp);
  const floor = levels[level].xp;
  const ceiling = levels[level + 1]?.xp;
  const progress = ceiling ? (state.xp - floor) / (ceiling - floor) : 1;
  const quest = state.questId ? findQuest(state.questId) : null;
  const chapter = quest ? findChapterIndex(quest.id) : 0;
  // Read at each change of the projects, which the boss's tasks are part of.
  const pips = useBossPips(quest?.id === "boss");
  const unfound = secrets.length - state.found.length;

  return (
    <aside className="discovery-dock" aria-label="Discovery">
      <div className="discovery-medal" ref={medalRef}>
        <DiscoveryHouse level={level} />
        <span className="discovery-level">{level + 1}</span>
      </div>
      <div className="discovery-dock-body">
        <div className="discovery-bar-row">
          <span className="discovery-level-name">{levels[level].name}</span>
          <div className="discovery-xp-bar">
            <i style={{ width: `${progress * 100}%` }} />
          </div>
          <span className="discovery-xp">
            {ceiling ? `${state.xp} / ${ceiling} XP` : `${state.xp} XP`}
          </span>
        </div>
        {quest ? (
          <div
            className={state.isPausing ? "discovery-quest is-done" : "discovery-quest"}
            key={quest.id}
          >
            <small>
              {state.isPausing ? (
                <>
                  <TickIcon /> Done
                </>
              ) : (
                <>
                  {chapters[chapter].title}
                  <span className="discovery-pips" aria-hidden="true">
                    {chapters[chapter].quests.map(({ id }) => (
                      <i
                        key={id}
                        className={
                          state.learned.includes(id)
                            ? "is-learned"
                            : id === quest.id
                              ? "is-current"
                              : undefined
                        }
                      />
                    ))}
                  </span>
                </>
              )}
            </small>
            <p>{state.isPausing ? quest.learnt : quest.lead}</p>
            {pips && !state.isPausing && (
              <span className="discovery-boss">
                {pips.map((isDone, index) => (
                  <i key={index} className={isDone ? "is-done" : undefined} />
                ))}
              </span>
            )}
          </div>
        ) : (
          <div className="discovery-quest">
            <small>The mist has gone</small>
            <p>
              {unfound > 0
                ? `${unfound} ${unfound === 1 ? "secret is" : "secrets are"} still hidden. The Journal has clues.`
                : "You have found everything there is."}
            </p>
          </div>
        )}
      </div>
      <div className="discovery-dock-buttons">
        {quest && !state.isPausing && (
          <button
            type="button"
            className="discovery-show-me"
            disabled={state.hasHint}
            onClick={showHint}
          >
            Show me
          </button>
        )}
        <button
          type="button"
          className="discovery-round"
          onClick={onJournal}
          title="Journal (J)"
          aria-label="Journal"
        >
          <BookIcon />
        </button>
        <button
          type="button"
          className="discovery-round"
          onClick={() => setMuted(!state.isMuted)}
          title={state.isMuted ? "Sound on" : "Sound off"}
          aria-label={state.isMuted ? "Sound on" : "Sound off"}
        >
          <SoundIcon isMuted={state.isMuted} />
        </button>
      </div>
    </aside>
  );
}

function useBossPips(isBoss: boolean) {
  const [pips, setPips] = useState<boolean[] | null>(null);
  useEffect(() => {
    if (!isBoss) return;
    const timer = setInterval(() => {
      const next = readBoss()?.tasks.map(({ isDone }) => isDone) ?? null;
      setPips((pips) => (pips?.join() === next?.join() ? pips : next));
    }, 150);
    return () => {
      clearInterval(timer);
      setPips(null);
    };
  }, [isBoss]);
  return pips;
}

// A pulsing ring on what the current quest needs next, and a few words.
function Beacon({
  state,
  isHidden,
}: {
  state: DiscoveryState;
  isHidden: boolean;
}) {
  const ringRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const isShown =
    state.hasHint && !state.isPausing && state.questId !== null && !isHidden;
  const questId = state.questId;

  useEffect(() => {
    if (!isShown || !questId) return;
    const quest = findQuest(questId);
    let frame = 0;
    let lastTarget: Element | null = null;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const ring = ringRef.current;
      const tip = tipRef.current;
      if (!ring || !tip) return;
      let target: Element | null = null;
      let how = "";
      let chosenSide: BeaconSide | undefined;
      for (const candidate of quest.targets) {
        target = candidate.find();
        if (target) {
          how = candidate.how;
          chosenSide = candidate.side;
          break;
        }
      }
      ring.hidden = tip.hidden = !target;
      if (!target) return;
      if (target !== lastTarget) {
        lastTarget = target;
        target.scrollIntoView({ block: "nearest" });
      }
      const box = target.getBoundingClientRect();
      const room = 6;
      ring.style.transform = `translate(${box.left - room}px, ${box.top - room}px)`;
      ring.style.width = `${box.width + room * 2}px`;
      ring.style.height = `${box.height + room * 2}px`;
      if (tip.textContent !== how) tip.textContent = how;
      const width = tip.offsetWidth;
      const height = tip.offsetHeight;
      // Beside what is in a form, so as not to cover what is around it.
      const isInForm = !!target.closest(".project-form");
      const side =
        chosenSide ??
        (isInForm && box.left - width - 24 > 8
          ? "left"
          : isInForm && box.right + width + 24 < window.innerWidth - 8
            ? "right"
            : box.top - height - 22 > 8
              ? "above"
              : "below");
      const middle = box.left + Math.min(box.width, 720) / 2;
      const isBeside = side === "left" || side === "right";
      const x = isBeside
        ? side === "left"
          ? box.left - width - 22
          : box.right + 22
        : Math.max(
            12,
            Math.min(
              window.innerWidth - width - 12,
              // Starting level with a small target in a list, so as to cover
              // less of the row it is in.
              chosenSide === "below" && box.width < 200
                ? box.left - 6
                : middle - width / 2,
            ),
          );
      const y = isBeside
        ? box.top + box.height / 2 - height / 2
        : side === "above"
          ? box.top - height - 20
          : box.bottom + 20;
      tip.dataset.side = side;
      tip.style.transform = `translate(${x}px, ${y}px)`;
      if (isBeside) {
        tip.style.removeProperty("--arrow");
        return;
      }
      tip.style.setProperty(
        "--arrow",
        `${Math.max(14, Math.min(width - 14, middle - x))}px`,
      );
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [isShown, questId]);

  if (!isShown) return null;
  return (
    <>
      <div ref={ringRef} className="discovery-ring" hidden />
      <div ref={tipRef} className="discovery-tip" role="status" hidden />
    </>
  );
}

function Journal({
  state,
  onClose,
}: {
  state: DiscoveryState;
  onClose: () => void;
}) {
  const level = findLevel(state.xp);
  return (
    <section className="discovery-journal" aria-label="Journal">
      <header>
        <h2>Journal</h2>
        <p>
          {state.learned.length} of {quests.length} skills,{" "}
          {state.found.length} of {secrets.length} secrets
        </p>
        <button type="button" onClick={onClose} aria-label="Close journal">
          ×
        </button>
      </header>
      <div className="discovery-journal-pages">
        <div>
          {chapters.map((chapter, index) => {
            const isReached = chapter.quests.some(
              ({ id }) => state.learned.includes(id) || id === state.questId,
            );
            return (
              <section key={chapter.title}>
                <h3>{isReached ? chapter.title : `Chapter ${index + 1}`}</h3>
                <ul>
                  {chapter.quests.map((quest) => {
                    const isLearned = state.learned.includes(quest.id);
                    return (
                      <li
                        key={quest.id}
                        className={isLearned ? "is-learned" : undefined}
                      >
                        <span className="discovery-mark">
                          {isLearned && <TickIcon />}
                        </span>
                        <div>
                          <strong>
                            {isLearned
                              ? quest.skill
                              : quest.id === state.questId
                                ? "Learning now"
                                : "???"}
                          </strong>
                          <span>
                            {isLearned
                              ? quest.learnt
                              : quest.id === state.questId
                                ? quest.lead
                                : "Still in the mist"}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        <div>
          <section>
            <h3>Secrets, {secretXp} XP each</h3>
            <ul>
              {secrets.map((secret) => {
                const isFound = state.found.includes(secret.id);
                return (
                  <li
                    key={secret.id}
                    className={isFound ? "is-learned is-secret" : undefined}
                  >
                    <span className="discovery-mark">
                      {isFound && <StarIcon />}
                    </span>
                    <div>
                      <strong>{isFound ? secret.name : "???"}</strong>
                      <span>{isFound ? secret.found : secret.clue}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <h3>Your house</h3>
            <ol className="discovery-levels">
              {levels.map(({ name, xp }, index) => (
                <li key={name} className={index <= level ? "is-reached" : undefined}>
                  <DiscoveryHouse level={index} />
                  <span>{index <= level ? name : `${xp} XP`}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
      <footer>
        <span>Prototype controls. Start from:</span>
        {chapters.map((chapter, index) => (
          <button
            key={chapter.title}
            type="button"
            onClick={() => startDiscovery(index)}
          >
            {index + 1}. {chapter.title}
          </button>
        ))}
        <button type="button" onClick={() => leaveDiscovery()}>
          Leave
        </button>
      </footer>
    </section>
  );
}

function Ending({ state }: { state: DiscoveryState }) {
  const level = findLevel(state.xp);
  const minutes = Math.max(
    1,
    Math.round(((state.endedAt ?? state.startedAt) - state.startedAt) / 60000),
  );
  return (
    <div className="discovery-ending-backdrop">
      <section className="discovery-ending" aria-label="The end">
        <DiscoveryHouse level={level} />
        <small>The mist has gone</small>
        <h2>Welcome home</h2>
        <p>
          You can find your way around Abodeo now, and nobody had to tell you
          how.
        </p>
        <dl>
          <div>
            <dt>Skills</dt>
            <dd>
              {state.learned.length}
              <i>/{quests.length}</i>
            </dd>
          </div>
          <div>
            <dt>Instinct</dt>
            <dd>{state.instincts.length}</dd>
          </div>
          <div>
            <dt>Secrets</dt>
            <dd>
              {state.found.length}
              <i>/{secrets.length}</i>
            </dd>
          </div>
          <div>
            <dt>XP</dt>
            <dd>{state.xp}</dd>
          </div>
          <div>
            <dt>{minutes === 1 ? "Minute" : "Minutes"}</dt>
            <dd>{minutes}</dd>
          </div>
        </dl>
        {level < levels.length - 1 && (
          <p className="discovery-ending-more">
            {levels[level + 1].xp - state.xp} XP to go for{" "}
            {levels[level + 1].name.toLowerCase()}. The rest is in the secrets.
          </p>
        )}
        <div className="discovery-ending-buttons">
          <button type="button" className="button-main" onClick={closeEnding}>
            Keep exploring
          </button>
          <button
            type="button"
            className="button-secondary"
            onClick={() => startDiscovery()}
          >
            Start again
          </button>
          <button
            type="button"
            className="button-secondary"
            onClick={() => leaveDiscovery()}
          >
            Leave
          </button>
        </div>
      </section>
    </div>
  );
}

function TickIcon() {
  return (
    <svg className="discovery-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M4 10.5 8.2 15 16 5.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg className="discovery-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m10 1.8 2.4 5.4 5.9.6-4.4 3.9 1.3 5.8L10 14.5l-5.2 3 1.3-5.8L1.7 7.8l5.9-.6z" fill="currentColor" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg className="discovery-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 5.2C8.2 3.9 5.6 3.4 2.5 3.6v11.6c3.1-.2 5.7.3 7.5 1.6 1.8-1.3 4.4-1.8 7.5-1.6V3.6c-3.1-.2-5.7.3-7.5 1.6Zm0 0v11.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function SoundIcon({ isMuted }: { isMuted: boolean }) {
  return (
    <svg className="discovery-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3 7.6v4.8h3l4.2 3.4V4.2L6 7.6z" fill="currentColor" />
      <path
        d={isMuted ? "m13 8 4 4m0-4-4 4" : "M12.8 7.2a4 4 0 0 1 0 5.6m2-7.6a7 7 0 0 1 0 9.6"}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
