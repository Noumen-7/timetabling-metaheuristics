import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  TriangleAlert,
  X,
  Settings,
} from 'lucide-react';
import {
  AntRunner,
  DEFAULT_ALGO_PARAMS,
  GeneticRunner,
  TabuRunner,
  clampAlgoParams,
  type AlgoParams,
  type AlgoRunner,
} from './lib/algorithms';
import { AlgoParamsModal } from './components/AlgoParamsModal';
import { ConflictsModal } from './components/ConflictsModal';
import { MechanismPanel } from './components/MechanismPanel';
import {
  DAY_LABELS,
  HARD_W,
  HOUR_LABELS,
  SLOTS_PER_DAY,
  SOFT_W,
  analyzeConflicts,
  analyzeProblemDesign,
  changedLessonIds,
  createCourses,
  createRng,
  filterLessons,
  softGapLessonIds,
  softGapSlotsForClass,
  type DesignIssue,
  type Lesson,
  type Snapshot,
  type ViewMode,
  type VizMove,
  TOTAL_SLOTS,
} from './lib/problem';

type AlgoKey = 'TS' | 'GA' | 'ACO';

type AlgoTrack = {
  meta: { name: string; short: AlgoKey; color: string };
  snaps: Snapshot[];
};

const META: Record<
  AlgoKey,
  { name: string; short: AlgoKey; color: string; softBg: string; softBorder: string; chip: string }
> = {
  TS: {
    name: 'Recherche Tabou',
    short: 'TS',
    color: '#2563eb',
    softBg: 'bg-blue-50/90',
    softBorder: 'border-blue-300',
    chip: 'bg-blue-100 text-blue-800',
  },
  GA: {
    name: 'Algorithme Génétique',
    short: 'GA',
    color: '#059669',
    softBg: 'bg-emerald-50/90',
    softBorder: 'border-emerald-300',
    chip: 'bg-emerald-100 text-emerald-800',
  },
  ACO: {
    name: 'Colonies de Fourmis',
    short: 'ACO',
    color: '#ea580c',
    softBg: 'bg-orange-50/90',
    softBorder: 'border-orange-300',
    chip: 'bg-orange-100 text-orange-800',
  },
};

const EMPTY_TRACKS: Record<AlgoKey, AlgoTrack> = {
  TS: { meta: META.TS, snaps: [] },
  GA: { meta: META.GA, snaps: [] },
  ACO: { meta: META.ACO, snaps: [] },
};

/** Affichage 1-based (01, 02…) — les indices internes restent 0-based */
function disp(index: number): string {
  return String(index + 1).padStart(2, '0');
}

type CellLesson = Lesson & {
  conflict: boolean;
  changed: boolean;
  softEdge: boolean;
  pulse: boolean;
  reasons: string[];
};

function TimetableGrid({
  solution,
  prevSolution,
  mode,
  entityId,
  nbClasses,
  compact = false,
  vizMove = null,
}: {
  solution: Lesson[];
  prevSolution: Lesson[] | null;
  mode: ViewMode;
  entityId: number;
  nbClasses: number;
  compact?: boolean;
  vizMove?: VizMove | null;
}) {
  const analysis = analyzeConflicts(solution, nbClasses);
  const changed = changedLessonIds(prevSolution, solution);
  const softEdgeIds = softGapLessonIds(solution, nbClasses);
  const filtered = filterLessons(solution, mode, entityId);
  const gapSlots =
    mode === 'class' ? softGapSlotsForClass(solution, entityId) : new Set<number>();

  const pulseId = vizMove?.lessonId ?? null;
  const showGhost = Boolean(vizMove);

  const grid: CellLesson[][][] = Array.from({ length: SLOTS_PER_DAY }, () =>
    Array.from({ length: DAY_LABELS.length }, () => [])
  );

  for (const l of filtered) {
    const day = Math.floor(l.slot / SLOTS_PER_DAY);
    const hour = l.slot % SLOTS_PER_DAY;
    if (day >= DAY_LABELS.length || hour >= SLOTS_PER_DAY) continue;
    grid[hour][day].push({
      ...l,
      conflict: analysis.conflictIds.has(l.id),
      changed: changed.has(l.id),
      softEdge: softEdgeIds.has(l.id) && !analysis.conflictIds.has(l.id),
      pulse: pulseId === l.id,
      reasons: analysis.reasons.get(l.id) ?? [],
    });
  }

  const ghostVisible =
    showGhost &&
    vizMove &&
    (() => {
      const lesson = solution.find((l) => l.id === vizMove.lessonId);
      if (!lesson) return false;
      if (mode === 'class' && lesson.classId !== entityId) return false;
      if (mode === 'teacher' && lesson.teacherId !== entityId) return false;
      if (mode === 'room' && vizMove.fromRoom !== entityId && lesson.room !== entityId) return false;
      return vizMove.fromSlot !== vizMove.toSlot || vizMove.fromRoom !== vizMove.toRoom;
    })();

  const pad = compact ? 'p-1' : 'p-2';
  const text = compact ? 'text-[10px]' : 'text-xs';

  return (
    <div className={compact ? 'h-full min-h-0 flex flex-col' : 'overflow-x-auto'}>
      <div className={compact ? 'flex-1 min-h-0 overflow-auto' : undefined}>
        <table className={`w-full border-collapse ${text} ${compact ? 'h-full table-fixed' : ''}`}>
          <thead>
            <tr>
              <th className={`${pad} text-left text-slate-400 font-medium w-14`}>Heure</th>
              {DAY_LABELS.map((d) => (
                <th key={d} className={`${pad} text-center text-slate-600 font-bold`}>
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, h) => (
              <tr key={h} className={compact ? 'h-[14%]' : undefined}>
                <td className={`${pad} text-slate-500 font-medium whitespace-nowrap border-t border-slate-100`}>
                  {HOUR_LABELS[h]}
                </td>
                {row.map((cells, d) => {
                  const slot = d * SLOTS_PER_DAY + h;
                  const hasConflict = cells.some((c) => c.conflict);
                  const hasChange = cells.some((c) => c.changed);
                  const hasSoft = cells.some((c) => c.softEdge);
                  const hasPulse = cells.some((c) => c.pulse);
                  const isGap = gapSlots.has(slot) && cells.length === 0;
                  const isGhostHere = Boolean(ghostVisible && vizMove && vizMove.fromSlot === slot);

                  const title = [
                    ...cells.flatMap((c) => [
                      `Cours #${disp(c.id)} · Prof P${disp(c.teacherId)} · Classe C${disp(c.classId)} · Salle S${disp(c.room)}`,
                      ...c.reasons,
                    ]),
                    isGap ? 'Trou soft (classe)' : '',
                    isGhostHere ? 'Ancienne place du cours déplacé' : '',
                  ]
                    .filter(Boolean)
                    .join('\n');

                  let bg = 'bg-slate-50 text-slate-300';
                  if (isGap) bg = 'viz-soft-gap-cell text-amber-800/80';
                  else if (cells.length > 0) {
                    if (hasConflict) bg = 'bg-red-100 text-red-900 ring-1 ring-inset ring-red-300';
                    else if (hasPulse) bg = 'bg-violet-100 text-violet-950 ring-2 ring-inset ring-violet-400';
                    else if (hasChange) bg = 'bg-sky-100 text-sky-900 ring-1 ring-inset ring-sky-300';
                    else if (hasSoft) bg = 'bg-amber-50 text-amber-950 ring-1 ring-inset ring-amber-300';
                    else bg = 'bg-emerald-50 text-emerald-900';
                  }

                  return (
                    <td
                      key={d}
                      title={title || undefined}
                      className={`${pad} text-center border-t border-l border-slate-100 align-middle min-w-[72px] relative ${bg}`}
                    >
                      {isGhostHere && (
                        <div className="viz-ghost rounded px-0.5 py-0.5 mb-0.5 text-[9px] font-semibold leading-tight">
                          avant
                          <div className="font-normal opacity-80">#{vizMove!.lessonId}</div>
                        </div>
                      )}
                      {cells.length === 0 && !isGhostHere ? (
                        isGap ? (
                          <span className="text-[9px] font-semibold text-amber-700/90">trou</span>
                        ) : (
                          <span className="opacity-40">—</span>
                        )
                      ) : cells.length === 0 ? null : (
                        <div className="flex flex-col gap-0.5 items-center leading-tight">
                          {cells.map((c) => (
                            <div key={c.id} className="font-semibold">
                              {mode === 'class' && (
                                <>
                                  <div>P{disp(c.teacherId)}</div>
                                  <div className="font-normal opacity-70">S{disp(c.room)}</div>
                                </>
                              )}
                              {mode === 'teacher' && (
                                <>
                                  <div>C{disp(c.classId)}</div>
                                  <div className="font-normal opacity-70">S{disp(c.room)}</div>
                                </>
                              )}
                              {mode === 'room' && (
                                <>
                                  <div>C{disp(c.classId)}</div>
                                  <div className="font-normal opacity-70">P{disp(c.teacherId)}</div>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={`shrink-0 flex flex-wrap gap-2.5 text-[10px] text-slate-500 ${compact ? 'mt-1' : 'mt-2'}`}>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-emerald-50 border border-emerald-200" /> OK
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-red-100 border border-red-300" /> Hard
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-amber-50 border border-amber-300" /> Soft / trou
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-violet-100 border border-violet-400" /> Déplacé
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded border border-dashed border-slate-400 bg-slate-100" /> Avant
        </span>
      </div>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">{label}</div>
      <div className={`text-base font-bold tabular-nums ${tone ?? 'text-slate-900'}`}>{value}</div>
    </div>
  );
}

const SHORTCUTS_TIP_KEY = 'edt-shortcuts-tip-seen';
const PARAMS_KEY = 'edt-params-v2';
const SPEED_OPTIONS = [
  { mul: 0.5 as const, label: '0.5×' },
  { mul: 1 as const, label: '1×' },
  { mul: 2 as const, label: '2×' },
];

/** Curseur vitesse UI : plus haut = plus rapide (délai ms inversé). */
const SPEED_LEVEL_MIN = 1;
const SPEED_LEVEL_MAX = 20;
/** Délais (ms) : deux fois plus rapides qu’avant (ex. 20–800 → 10–400). */
const SPEED_DELAY_MIN_MS = 10;
const SPEED_DELAY_MAX_MS = 400;
/** Plancher absolu après multiplicateur 0.5× / 2× du lecteur. */
const SPEED_DELAY_FLOOR_MS = 1;

function speedLevelToDelayMs(level: number): number {
  const clamped = Math.min(SPEED_LEVEL_MAX, Math.max(SPEED_LEVEL_MIN, level));
  const t = (clamped - SPEED_LEVEL_MIN) / (SPEED_LEVEL_MAX - SPEED_LEVEL_MIN);
  return Math.round(SPEED_DELAY_MAX_MS - t * (SPEED_DELAY_MAX_MS - SPEED_DELAY_MIN_MS));
}

function delayMsToSpeedLevel(ms: number): number {
  const clamped = Math.min(SPEED_DELAY_MAX_MS, Math.max(SPEED_DELAY_MIN_MS, ms));
  const t = (SPEED_DELAY_MAX_MS - clamped) / (SPEED_DELAY_MAX_MS - SPEED_DELAY_MIN_MS);
  return Math.round(SPEED_LEVEL_MIN + t * (SPEED_LEVEL_MAX - SPEED_LEVEL_MIN));
}

type StoredParams = {
  nbClasses?: number;
  nbTeachers?: number;
  nbRooms?: number;
  maxIter?: number;
  /** Ancien stockage : délai en ms (plus haut = plus lent). Migré vers speedLevel. */
  speedMs?: number;
  /** 1–20 : plus haut = plus rapide */
  speedLevel?: number;
  stepByStep?: boolean;
  speedMul?: 0.5 | 1 | 2;
  seed?: number;
  algoParams?: AlgoParams;
};

const INSTANCE_PRESETS = {
  light: {
    label: 'Léger',
    nbClasses: 4,
    nbTeachers: 6,
    nbRooms: 4,
    maxIter: 60,
  },
  default: {
    label: 'Défaut',
    nbClasses: 15,
    nbTeachers: 20,
    nbRooms: 8,
    maxIter: 300,
  },
  critical: {
    label: 'Critique',
    nbClasses: 18,
    nbTeachers: 12,
    nbRooms: 6,
    maxIter: 1000,
  },
} as const;

const MAX_ITER_CAP = 1000;

function loadStoredParams(): StoredParams {
  try {
    const raw = localStorage.getItem(PARAMS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoredParams;
  } catch {
    return {};
  }
}

function rankBadge(rank: number | undefined) {
  if (!rank) return null;
  const styles =
    rank === 1
      ? 'bg-teal-100 text-teal-800 border-teal-200'
      : rank === 2
        ? 'bg-slate-100 text-slate-700 border-slate-200'
        : 'bg-slate-50 text-slate-500 border-slate-200';
  return (
    <span className={`text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md border ${styles}`}>
      {rank === 1 ? '1er' : rank === 2 ? '2e' : '3e'}
    </span>
  );
}

export default function App() {
  const stored = useMemo(() => loadStoredParams(), []);
  const [nbClasses, setNbClasses] = useState(stored.nbClasses ?? 15);
  const [nbTeachers, setNbTeachers] = useState(stored.nbTeachers ?? 20);
  const [nbRooms, setNbRooms] = useState(stored.nbRooms ?? 8);
  const [maxIter, setMaxIter] = useState(() =>
    Math.min(MAX_ITER_CAP, Math.max(10, stored.maxIter ?? 120))
  );
  const [speedLevel, setSpeedLevel] = useState(() => {
    if (typeof stored.speedLevel === 'number') {
      return Math.min(SPEED_LEVEL_MAX, Math.max(SPEED_LEVEL_MIN, Math.round(stored.speedLevel)));
    }
    if (typeof stored.speedMs === 'number') return delayMsToSpeedLevel(stored.speedMs);
    return 12;
  });
  const [seed, setSeed] = useState(stored.seed ?? 42);

  const [viewMode, setViewMode] = useState<ViewMode>('class');
  const [entityId, setEntityId] = useState(0);
  const [focusAlgo, setFocusAlgo] = useState<AlgoKey | 'ALL'>('ALL');
  const [stepByStep, setStepByStep] = useState(stored.stepByStep ?? true);
  const [speedMul, setSpeedMul] = useState<0.5 | 1 | 2>(stored.speedMul ?? 1);
  const [flashKey, setFlashKey] = useState<AlgoKey | null>(null);
  const [showShortcutsTip, setShowShortcutsTip] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const [algoParamsOpen, setAlgoParamsOpen] = useState(false);
  const [algoParams, setAlgoParams] = useState<AlgoParams>(() =>
    clampAlgoParams(stored.algoParams ?? structuredClone(DEFAULT_ALGO_PARAMS))
  );
  /** Empreinte des params algo au dernier lancement (null si pas encore lancé) */
  const [launchedAlgoKey, setLaunchedAlgoKey] = useState<string | null>(null);

  const [tracks, setTracks] = useState(EMPTY_TRACKS);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [finished, setFinished] = useState(false);

  const runnersRef = useRef<{ ts: AlgoRunner; ga: AlgoRunner; aco: AlgoRunner } | null>(null);
  const timerRef = useRef<number | null>(null);
  const playingRef = useRef(false);
  const speedLevelRef = useRef(speedLevel);
  const speedMulRef = useRef(speedMul);
  /** Accumulateur 0.5× / 1× / 2× : fraction de pas à exécuter. */
  const paceRef = useRef(0);
  const cursorRef = useRef(0);
  const tracksLenRef = useRef(0);
  const finishedRef = useRef(false);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    speedLevelRef.current = speedLevel;
    speedMulRef.current = speedMul;
  }, [speedLevel, speedMul]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PARAMS_KEY,
        JSON.stringify({
          nbClasses,
          nbTeachers,
          nbRooms,
          maxIter,
          speedLevel,
          speedMs: speedLevelToDelayMs(speedLevel),
          stepByStep,
          speedMul,
          seed,
          algoParams,
        })
      );
    } catch {
      /* ignore */
    }
  }, [nbClasses, nbTeachers, nbRooms, maxIter, speedLevel, stepByStep, speedMul, seed, algoParams]);
  useEffect(() => {
    cursorRef.current = cursor;
  }, [cursor]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      /* ignore */
    }
  }

  function pausePlayback() {
    if (!playingRef.current) return;
    setPlaying(false);
    playingRef.current = false;
    stopTimer();
  }

  useEffect(() => {
    if (!ready) return;
    try {
      if (localStorage.getItem(SHORTCUTS_TIP_KEY)) return;
    } catch {
      /* ignore */
    }
    setShowShortcutsTip(true);
    const t = window.setTimeout(() => dismissShortcutsTip(), 9000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  function dismissShortcutsTip() {
    setShowShortcutsTip(false);
    try {
      localStorage.setItem(SHORTCUTS_TIP_KEY, '1');
    } catch {
      /* ignore */
    }
  }

  const design = useMemo(
    () => analyzeProblemDesign(nbClasses, nbTeachers, nbRooms),
    [nbClasses, nbTeachers, nbRooms]
  );
  const entityMax =
    viewMode === 'class' ? nbClasses - 1 : viewMode === 'teacher' ? nbTeachers - 1 : nbRooms - 1;

  useEffect(() => {
    if (entityId > entityMax) setEntityId(0);
  }, [entityId, entityMax]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => () => stopTimer(), [stopTimer]);

  /** Délai UI entre ticks (curseur Vitesse). Le 0.5×/2× agit via paceRef. */
  function playbackDelayMs(): number {
    return Math.max(SPEED_DELAY_FLOOR_MS, speedLevelToDelayMs(speedLevelRef.current));
  }

  function levelBatchSize(): number {
    const level = speedLevelRef.current;
    if (level >= 18) return 4;
    if (level >= 14) return 2;
    return 1;
  }

  /** Appliquer tout de suite un changement 0.5× / 1× / 2× (ou curseur vitesse). */
  useEffect(() => {
    if (!playingRef.current) return;
    stopTimer();
    timerRef.current = window.setTimeout(() => tick(), SPEED_DELAY_FLOOR_MS);
    // tick est volontairement lu « live » depuis le rendu courant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speedLevel, speedMul, stopTimer]);

  const maxComputed = tracks.TS.snaps.length;
  const atEndOfHistory = cursor >= maxComputed - 1 && maxComputed > 0;

  function computeOneStep(): Snapshot[] | null {
    const runners = runnersRef.current;
    if (!runners || finishedRef.current) return null;
    const ts = runners.ts.step();
    const ga = runners.ga.step();
    const aco = runners.aco.step();
    if (ts.done && ga.done && aco.done) {
      finishedRef.current = true;
      setFinished(true);
      setPlaying(false);
      playingRef.current = false;
      stopTimer();
    }
    return [ts, ga, aco];
  }

  const goNext = useCallback(() => {
    const len = tracksLenRef.current;
    const cur = cursorRef.current;

    if (cur < len - 1) {
      setCursor(cur + 1);
      return;
    }

    const steps = computeOneStep();
    if (!steps) return;
    const [ts, ga, aco] = steps;

    setTracks((prev) => {
      const next = {
        TS: { ...prev.TS, snaps: [...prev.TS.snaps, ts] },
        GA: { ...prev.GA, snaps: [...prev.GA.snaps, ga] },
        ACO: { ...prev.ACO, snaps: [...prev.ACO.snaps, aco] },
      };
      tracksLenRef.current = next.TS.snaps.length;
      return next;
    });
    setCursor(cur + 1);
  }, [stopTimer]);

  const goPrev = useCallback(() => {
    setCursor((c) => Math.max(0, c - 1));
  }, []);

  const goFirst = useCallback(() => setCursor(0), []);

  function jumpToIter(target: number) {
    const t = Math.max(0, Math.min(maxIter, Math.round(target)));
    let cur = cursorRef.current;
    let len = tracksLenRef.current;
    const addTs: Snapshot[] = [];
    const addGa: Snapshot[] = [];
    const addAco: Snapshot[] = [];

    while (cur < t) {
      if (cur < len - 1) {
        cur += 1;
        continue;
      }
      const steps = computeOneStep();
      if (!steps) break;
      addTs.push(steps[0]);
      addGa.push(steps[1]);
      addAco.push(steps[2]);
      len += 1;
      cur = len - 1;
    }

    if (addTs.length > 0) {
      setTracks((prev) => {
        const next = {
          TS: { ...prev.TS, snaps: [...prev.TS.snaps, ...addTs] },
          GA: { ...prev.GA, snaps: [...prev.GA.snaps, ...addGa] },
          ACO: { ...prev.ACO, snaps: [...prev.ACO.snaps, ...addAco] },
        };
        tracksLenRef.current = next.TS.snaps.length;
        return next;
      });
    }
    cursorRef.current = cur;
    setCursor(cur);
  }

  function goLast() {
    jumpToIter(maxIter);
  }

  function jumpForward(n: number) {
    jumpToIter(cursorRef.current + n);
  }

  function tick() {
    if (!playingRef.current) {
      timerRef.current = null;
      return;
    }
    // ×0.5 → 1 pas / 2 ticks ; ×2 → 2 pas / tick (visible même si le calcul est lent)
    paceRef.current += levelBatchSize() * speedMulRef.current;
    while (paceRef.current >= 1 - 1e-9) {
      paceRef.current -= 1;
      if (!playingRef.current) break;
      goNext();
      if (finishedRef.current && cursorRef.current >= tracksLenRef.current - 1) break;
    }
    if (
      playingRef.current &&
      (!finishedRef.current || cursorRef.current < tracksLenRef.current - 1)
    ) {
      timerRef.current = window.setTimeout(tick, playbackDelayMs());
    } else {
      timerRef.current = null;
    }
  }

  const algoParamsRef = useRef(algoParams);
  useEffect(() => {
    algoParamsRef.current = algoParams;
  }, [algoParams]);

  function algoParamsKey(p: AlgoParams): string {
    return JSON.stringify(clampAlgoParams(p));
  }

  const algoParamsDirty =
    ready && launchedAlgoKey != null && algoParamsKey(algoParams) !== launchedAlgoKey;

  const workBudget = {
    TS: algoParams.ts.candidateCount,
    GA: algoParams.ga.popSize,
    ACO: algoParams.aco.ants,
  };
  const workMin = Math.min(workBudget.TS, workBudget.GA, workBudget.ACO);
  const workMax = Math.max(workBudget.TS, workBudget.GA, workBudget.ACO);
  const workUnbalanced = workMax > workMin * 1.5;

  function applyPreset(key: keyof typeof INSTANCE_PRESETS) {
    const p = INSTANCE_PRESETS[key];
    setNbClasses(p.nbClasses);
    setNbTeachers(p.nbTeachers);
    setNbRooms(p.nbRooms);
    setMaxIter(Math.min(MAX_ITER_CAP, p.maxIter));
  }

  function paramsSeedOffset(p: AlgoParams): number {
    // Fingerprint params → trajectoires distinctes à params égaux (seed utilisateur reste la base)
    const s = algoParamsKey(p);
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
    return Math.abs(h) % 10007;
  }

  function start(mode: 'play' | 'step', paramsOverride?: AlgoParams) {
    stopTimer();

    const p = clampAlgoParams(paramsOverride ?? algoParamsRef.current);
    algoParamsRef.current = p;
    setAlgoParams(p);
    setLaunchedAlgoKey(algoParamsKey(p));
    const base = Math.max(1, Math.floor(seed)) || 42;
    const off = paramsSeedOffset(p);
    const courses = createCourses(nbClasses, nbTeachers, createRng(base + off));
    runnersRef.current = {
      ts: new TabuRunner(courses, nbClasses, nbRooms, maxIter, createRng(base + off + 1), p.ts),
      ga: new GeneticRunner(courses, nbClasses, nbRooms, maxIter, createRng(base + off + 2), p.ga),
      aco: new AntRunner(courses, nbClasses, nbRooms, maxIter, createRng(base + off + 3), p.aco),
    };

    const initTs = {
      ...runnersRef.current.ts.snapshot(`Départ · ${p.ts.candidateCount} cand. · tabou ${p.ts.tabuSize}`),
    };
    const initGa = {
      ...runnersRef.current.ga.snapshot(
        `Départ · pop ${p.ga.popSize} · élites ${p.ga.eliteCount} · mut ${Math.round(p.ga.mutation * 100)}%`
      ),
    };
    const acoRunner = runnersRef.current.aco as AntRunner;
    const initAco = {
      ...acoRunner.snapshot(
        `Départ · ${p.aco.ants} fourmis · ρ ${Math.round(p.aco.evaporation * 100)}% · α${p.aco.alpha} β${p.aco.beta}`,
        {
          narrative: 'τ uniforme au départ — avance pour voir la fourmi #1 construire les 8 premiers cours.',
          aco: acoRunner.peekAcoViz(),
        }
      ),
    };

    const nextTracks = {
      TS: { meta: META.TS, snaps: [initTs] },
      GA: { meta: META.GA, snaps: [initGa] },
      ACO: { meta: META.ACO, snaps: [initAco] },
    };
    setTracks(nextTracks);
    tracksLenRef.current = 1;
    finishedRef.current = false;
    setFinished(false);
    setCursor(0);
    cursorRef.current = 0;
    setReady(true);
    setEntityId(0);

    paceRef.current = 0;
    if (mode === 'play') {
      setPlaying(true);
      playingRef.current = true;
      timerRef.current = window.setTimeout(tick, playbackDelayMs());
    } else {
      setPlaying(false);
      playingRef.current = false;
    }
  }

  function reset() {
    stopTimer();
    runnersRef.current = null;
    paceRef.current = 0;
    setPlaying(false);
    playingRef.current = false;
    finishedRef.current = false;
    setFinished(false);
    setReady(false);
    setTracks(EMPTY_TRACKS);
    setCursor(0);
    tracksLenRef.current = 0;
    setConflictsOpen(false);
    setLaunchedAlgoKey(null);
  }

  function togglePlay() {
    if (!ready) {
      start('play');
      return;
    }
    if (finished && atEndOfHistory) return;
    setPlaying((p) => {
      const next = !p;
      playingRef.current = next;
      if (next) {
        stopTimer();
        timerRef.current = window.setTimeout(tick, playbackDelayMs());
      } else {
        stopTimer();
      }
      return next;
    });
  }

  // Keyboard
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!ready) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        playingRef.current = false;
        stopTimer();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        playingRef.current = false;
        stopTimer();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, goNext, goPrev, stopTimer]);

  const snapAt = (key: AlgoKey) => tracks[key].snaps[cursor] ?? null;
  const prevSnapAt = (key: AlgoKey) => (cursor > 0 ? tracks[key].snaps[cursor - 1] : null);

  /** Première itération (≤ curseur) où le score atteint la qualité actuelle */
  const firstReachedAt = (key: AlgoKey, targetScore: number): number => {
    const snaps = tracks[key].snaps;
    const limit = Math.min(cursor + 1, snaps.length);
    for (let i = 0; i < limit; i++) {
      if (snaps[i].score <= targetScore) return i;
    }
    return Number.POSITIVE_INFINITY;
  };

  const rankedAlgos = useMemo(() => {
    const order: AlgoKey[] = ['TS', 'GA', 'ACO'];
    return order
      .map((key) => {
        const score = snapAt(key)?.score;
        if (score == null || !Number.isFinite(score)) return null;
        return { key, score, reached: firstReachedAt(key, score) };
      })
      .filter((x): x is { key: AlgoKey; score: number; reached: number } => x != null)
      .sort((a, b) => {
        if (a.score !== b.score) return a.score - b.score;
        if (a.reached !== b.reached) return a.reached - b.reached;
        return order.indexOf(a.key) - order.indexOf(b.key);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, cursor]);

  const leader = rankedAlgos[0]?.key ?? null;

  const ranks = useMemo(() => {
    const map: Partial<Record<AlgoKey, number>> = {};
    rankedAlgos.forEach((s, i) => {
      map[s.key] = i + 1;
    });
    return map;
  }, [rankedAlgos]);

  const runStatus =
    finished && atEndOfHistory
      ? 'Terminé'
      : playing
        ? 'Calcul…'
        : maxComputed <= 1
          ? 'Prêt'
          : 'Pause';

  function setFocus(next: AlgoKey | 'ALL') {
    setConflictsOpen(false);
    setFocusAlgo(next);
  }

  function selectAlgoCard(k: AlgoKey) {
    setConflictsOpen(false);
    if (focusAlgo === k) setFocusAlgo('ALL');
    else setFocusAlgo(k);
    setFlashKey(k);
    window.setTimeout(() => setFlashKey((cur) => (cur === k ? null : cur)), 320);
  }

  function openConflicts() {
    pausePlayback();
    setConflictsOpen(true);
  }

  /** Algo dont on détaille les conflits : vue courante, sinon celui avec le plus de pénalités */
  const conflictsAlgo: AlgoKey = (() => {
    if (focusAlgo !== 'ALL') return focusAlgo;
    let worst: AlgoKey = leader ?? 'TS';
    let worstScore = -1;
    for (const k of ['TS', 'GA', 'ACO'] as AlgoKey[]) {
      const s = snapAt(k);
      const p = (s?.hard ?? 0) * 1000 + (s?.soft ?? 0);
      if (p > worstScore) {
        worstScore = p;
        worst = k;
      }
    }
    return worst;
  })();

  const conflictsSnap = snapAt(conflictsAlgo);
  const conflictsHard = conflictsSnap?.hard ?? 0;
  const conflictsSoft = conflictsSnap?.soft ?? 0;

  const chartData = useMemo(() => {
    // Points jusqu’à l’itération affichée uniquement (axe qui grandit, sans faux plat)
    const available = Math.max(
      tracks.TS.snaps.length,
      tracks.GA.snaps.length,
      tracks.ACO.snaps.length,
      1
    );
    const n = Math.max(1, Math.min(available, cursor + 1));
    return Array.from({ length: n }, (_, i) => {
      const row: Record<string, number | null> = {
        i,
        TS: tracks.TS.snaps[i]?.score ?? null,
        GA: tracks.GA.snaps[i]?.score ?? null,
        ACO: tracks.ACO.snaps[i]?.score ?? null,
      };
      for (const k of ['TS', 'GA', 'ACO'] as AlgoKey[]) {
        const s = tracks[k].snaps[i];
        row[`${k}_H`] = s != null ? s.hard * HARD_W : null;
        row[`${k}_S`] = s != null ? s.soft * SOFT_W : null;
      }
      return row;
    });
  }, [tracks, cursor]);

  const chartXMax = Math.max(cursor, 1);

  const chartYMaxAll = useMemo(() => {
    let m = 0;
    for (const k of ['TS', 'GA', 'ACO'] as AlgoKey[]) {
      const lim = Math.min(cursor, tracks[k].snaps.length - 1);
      for (let i = 0; i <= lim; i++) {
        const s = tracks[k].snaps[i];
        if (s && s.score > m) m = s.score;
      }
    }
    return Math.max(Math.ceil(m * 1.05), 10);
  }, [tracks, cursor]);

  const chartYMaxOne = useCallback(
    (key: AlgoKey) => {
      let m = 0;
      const lim = Math.min(cursor, tracks[key].snaps.length - 1);
      for (let i = 0; i <= lim; i++) {
        const s = tracks[key].snaps[i];
        if (s && s.score > m) m = s.score;
      }
      return Math.max(Math.ceil(m * 1.05), 10);
    },
    [tracks, cursor]
  );

  const currentIter = snapAt('TS')?.iteration ?? cursor;
  const progressMax = maxIter;
  const xTicks = useMemo(() => {
    const max = chartXMax;
    if (max <= 1) return [0, max];
    if (max <= 8) return Array.from({ length: max + 1 }, (_, i) => i);
    const step = Math.max(1, Math.round(max / 4));
    const ticks: number[] = [0];
    for (let v = step; v < max; v += step) ticks.push(v);
    if (ticks[ticks.length - 1] !== max) ticks.push(max);
    return ticks;
  }, [chartXMax]);

  function seekTo(target: number) {
    setPlaying(false);
    playingRef.current = false;
    stopTimer();
    const t = Math.max(0, Math.min(progressMax, Math.round(target)));
    if (t <= cursorRef.current && t < tracksLenRef.current) {
      cursorRef.current = t;
      setCursor(t);
      return;
    }
    if (t < tracksLenRef.current) {
      cursorRef.current = t;
      setCursor(t);
      return;
    }
    jumpToIter(t);
  }

  function exportCsv() {
    const rows = ['algo,iteration,score,hard,soft,note'];
    for (const k of ['TS', 'GA', 'ACO'] as AlgoKey[]) {
      for (const s of tracks[k].snaps) {
        rows.push(
          `${k},${s.iteration},${s.score},${s.hard},${s.soft},"${s.note.replace(/"/g, "'")}"`
        );
      }
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timetable-compare-seed${seed}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const startScore = (key: AlgoKey) => tracks[key].snaps[0]?.score;
  const gainPct = (key: AlgoKey) => {
    const now = snapAt(key)?.score;
    const start = startScore(key);
    if (now == null || start == null || start === 0) return null;
    return Math.max(0, ((start - now) / start) * 100);
  };

  const totalLessons = design.totalLessons;
  const capacity = design.roomCapacity;

  // ——— PAGE 1 : ACCUEIL / PARAMÈTRES ———
  if (!ready) {
    const errors = design.issues.filter((i) => i.level === 'error');
    const warns = design.issues.filter((i) => i.level === 'warn');
    const infos = design.issues.filter((i) => i.level === 'info');

    return (
      <div className="h-dvh max-h-dvh flex flex-col overflow-hidden">
        <header className="shrink-0 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 border-b border-slate-200/70 bg-white/50 backdrop-blur">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-700">Métaheuristiques</p>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
              Emploi du temps
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              title="Paramètres des algos"
              onClick={() => setAlgoParamsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Settings className="size-4" />
              <span className="hidden sm:inline">Algos</span>
            </button>
            <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-500">
              <span className="rounded-full bg-white border border-slate-200 px-2.5 py-1">Tabou</span>
              <span className="rounded-full bg-white border border-slate-200 px-2.5 py-1">Génétique</span>
              <span className="rounded-full bg-white border border-slate-200 px-2.5 py-1">Fourmis</span>
            </div>
          </div>
        </header>

        <main className="flex-1 min-h-0 flex justify-center px-3 sm:px-6 py-3 overflow-hidden">
          <div className="w-full max-w-5xl h-full min-h-0 grid lg:grid-cols-[1.05fr_0.95fr] gap-3 sm:gap-4 items-stretch content-stretch">
            <section className="rounded-2xl border border-slate-200 bg-white/90 shadow-sm p-4 sm:p-5 flex flex-col min-h-0 max-h-full overflow-hidden">
              <div className="mb-3 shrink-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">Conception du problème</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ajustez l’instance : les alertes s’actualisent tout de suite.
                </p>
                <p className="mt-1.5 text-[11px] text-slate-600 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 tabular-nums">
                  Score = Hard × {HARD_W} + Soft × {SOFT_W}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(Object.keys(INSTANCE_PRESETS) as (keyof typeof INSTANCE_PRESETS)[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyPreset(key)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {INSTANCE_PRESETS[key].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 shrink-0 content-start">
                <WelcomeControl label="Classes" value={nbClasses} min={1} max={30} onChange={setNbClasses} />
                <WelcomeControl label="Profs" value={nbTeachers} min={1} max={50} onChange={setNbTeachers} />
                <WelcomeControl label="Salles" value={nbRooms} min={1} max={40} onChange={setNbRooms} />
                <WelcomeControl
                  label="Itérations"
                  value={maxIter}
                  min={10}
                  max={MAX_ITER_CAP}
                  step={10}
                  onChange={setMaxIter}
                />
                <WelcomeControl
                  label="Vitesse"
                  value={speedLevel}
                  min={SPEED_LEVEL_MIN}
                  max={SPEED_LEVEL_MAX}
                  step={1}
                  onChange={setSpeedLevel}
                />
                <WelcomeControl label="Seed" value={seed} min={1} max={99999} step={1} onChange={setSeed} />
                <div
                  className={`rounded-xl border px-3 py-2 flex flex-col justify-center ${
                    errors.length
                      ? 'border-red-200 bg-red-50'
                      : warns.length
                        ? 'border-amber-200 bg-amber-50'
                        : 'border-emerald-200 bg-emerald-50/80'
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Charge salles</div>
                  <div
                    className={`text-sm font-bold tabular-nums ${
                      errors.length ? 'text-red-700' : warns.length ? 'text-amber-800' : 'text-emerald-700'
                    }`}
                  >
                    {totalLessons}/{capacity} · {(design.roomFill * 100).toFixed(0)}%
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                    Profs {design.totalLessons}/{design.teacherCapacity} · avg {design.avgTeacherLoad.toFixed(1)}/prof
                  </div>
                </div>
              </div>

              <div className="mt-3 flex-1 min-h-0 max-h-[min(38vh,280px)] lg:max-h-none overflow-y-auto overscroll-contain space-y-1.5 pr-1 [scrollbar-gutter:stable]">
                {design.issues.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-800">
                    <span className="font-semibold">Instance saine.</span> Classes, salles et profs sont cohérents
                    avec {TOTAL_SLOTS} créneaux.
                  </div>
                ) : (
                  design.issues.map((issue) => (
                    <DesignAlert key={`${issue.level}-${issue.category}-${issue.title}`} issue={issue} />
                  ))
                )}
              </div>

              <label className="mt-3 shrink-0 flex items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50/80 px-3 py-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={stepByStep}
                  onChange={(e) => setStepByStep(e.target.checked)}
                  className="size-4 accent-teal-700"
                />
                <span className="text-sm font-semibold text-teal-900">Voir pas à pas</span>
                <span className="text-[11px] text-teal-700/80 hidden sm:inline">— sinon lecture auto</span>
              </label>
            </section>

            <aside className="rounded-2xl border border-slate-200 bg-white/90 shadow-sm p-4 sm:p-5 flex flex-col justify-between gap-3 min-h-0 max-h-full overflow-hidden">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-1">Comparer en direct</h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Les trois métaheuristiques avancent en parallèle. Vue « Les 3 » pour scores et courbe ; un algo pour
                  aussi voir l’emploi du temps.
                </p>
                <ul className="mt-3 space-y-2 text-xs text-slate-600">
                  <li className="flex gap-2">
                    <span className="text-blue-600 font-bold shrink-0">TS</span>
                    <span>
                      <span className="font-medium text-slate-800">Tabou</span>
                      <span className="text-slate-500">
                        {' '}
                        — voisinage (~{algoParams.ts.candidateCount} cand.)
                      </span>
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-emerald-600 font-bold shrink-0">GA</span>
                    <span>
                      <span className="font-medium text-slate-800">Génétique</span>
                      <span className="text-slate-500"> — pop {algoParams.ga.popSize} · tournoi · élitisme</span>
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-orange-600 font-bold shrink-0">ACO</span>
                    <span>
                      <span className="font-medium text-slate-800">Fourmis</span>
                      <span className="text-slate-500">
                        {' '}
                        — {algoParams.aco.ants} fourmis · τ<sup>α</sup>·η<sup>β</sup>
                      </span>
                    </span>
                  </li>
                </ul>

                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-600 space-y-1">
                  <p>
                    <span className="font-semibold text-slate-800">Diagnostic :</span>{' '}
                    {errors.length ? (
                      <span className="text-red-700 font-semibold">
                        {errors.length} alerte{errors.length > 1 ? 's' : ''} sévère
                        {errors.length > 1 ? 's' : ''} (lancement possible, mauvais résultats attendus)
                      </span>
                    ) : warns.length ? (
                      <span className="text-amber-700 font-semibold">
                        {warns.length} avertissement{warns.length > 1 ? 's' : ''}
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">prêt à lancer</span>
                    )}
                    {infos.length > 0 && !errors.length && (
                      <span className="text-slate-500"> · {infos.length} info{infos.length > 1 ? 's' : ''}</span>
                    )}
                  </p>
                  <p className="text-slate-500">
                    {design.avgLessonsPerSlot.toFixed(1)} cours/créneau · {nbClasses} cl. · {nbTeachers} prof. ·{' '}
                    {nbRooms} salle{nbRooms > 1 ? 's' : ''} · seed {seed}
                  </p>
                  {workUnbalanced && (
                    <p className="text-amber-700 font-medium">
                      Budgets déséquilibrés : 1 itération ≠ même travail (TS {workBudget.TS} / GA{' '}
                      {workBudget.GA} / ACO {workBudget.ACO})
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => start(stepByStep ? 'step' : 'play')}
                className="w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm py-3 transition shadow-sm"
              >
                Lancer la simulation
              </button>
            </aside>
          </div>
        </main>

        <AlgoParamsModal
          open={algoParamsOpen}
          value={algoParams}
          onChange={setAlgoParams}
          onClose={() => setAlgoParamsOpen(false)}
        />
      </div>
    );
  }

  // ——— PAGE 2 : SIMULATION ———
  const focusedSnap = focusAlgo === 'ALL' ? null : snapAt(focusAlgo);
  const focusedPrev = focusAlgo === 'ALL' ? null : prevSnapAt(focusAlgo);
  const showStartHint = !playing && maxComputed <= 1 && !finished;

  return (
    <div className="h-dvh max-h-dvh relative flex flex-col overflow-hidden">
      {/* Barre haute */}
      <header className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-slate-200/80 bg-white/75 backdrop-blur flex flex-wrap items-center gap-3">
        <button
          type="button"
          title="Retour"
          onClick={() => reset()}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          ←
        </button>

        <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-sm font-semibold">
          {(['ALL', 'TS', 'GA', 'ACO'] as const).map((k) => {
            const active = focusAlgo === k;
            const color = k === 'ALL' ? undefined : META[k].color;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setFocus(k)}
                className={`px-3 py-1.5 rounded-lg transition ${
                  active
                    ? 'bg-white shadow text-slate-900'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                style={active && color ? { boxShadow: `inset 0 -2px 0 ${color}` } : undefined}
              >
                {k === 'ALL' ? 'Les 3' : k}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          title="Paramètres des algos"
          onClick={() => setAlgoParamsOpen(true)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-600 hover:bg-slate-50"
        >
          <Settings className="size-4" />
        </button>

        <button
          type="button"
          title={`Conflits — ${META[conflictsAlgo].name}`}
          onClick={() => openConflicts()}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
            conflictsHard > 0
              ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
              : conflictsSoft > 0
                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <TriangleAlert className="size-4" />
          <span className="hidden sm:inline">Attention</span>
          {conflictsHard + conflictsSoft > 0 && (
            <span className="tabular-nums text-[11px] font-bold rounded-md bg-white/80 px-1.5 py-0.5 border border-black/5">
              H{conflictsHard} · S{conflictsSoft}
            </span>
          )}
        </button>

        <button
          type="button"
          title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
          onClick={() => void toggleFullscreen()}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-600 hover:bg-slate-50"
        >
          {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>
      </header>

      {showStartHint && (
        <div className="shrink-0 px-4 py-1.5 bg-teal-50/90 border-b border-teal-100 text-center text-[11px] text-teal-800 font-medium">
          Appuie sur <span className="font-bold">lecture</span> pour démarrer — ou avance pas à pas avec →
          <span className="text-teal-700/80"> · Score = Hard×{HARD_W} + Soft×{SOFT_W}</span>
        </div>
      )}

      {algoParamsDirty && (
        <div className="shrink-0 px-4 py-1.5 bg-amber-50 border-b border-amber-200 text-center text-[11px] text-amber-900 font-medium flex flex-wrap items-center justify-center gap-2">
          <span>Params algos modifiés — pas encore appliqués à cette course.</span>
          <button
            type="button"
            onClick={() => start(stepByStep ? 'step' : 'play')}
            className="rounded-md bg-amber-700 text-white px-2 py-0.5 text-[10px] font-bold hover:bg-amber-800"
          >
            Recalculer
          </button>
        </div>
      )}

      {/* Contenu : padding bas pour le lecteur flottant */}
      <main className="flex-1 min-h-0 p-2 sm:p-3 pb-16 sm:pb-[4.75rem] flex flex-col gap-2 overflow-hidden">
        {focusAlgo === 'ALL' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            <div className="shrink-0 grid grid-cols-3 gap-2.5">
              {(['TS', 'GA', 'ACO'] as AlgoKey[]).map((k) => {
                const snap = snapAt(k);
                const isLead = leader === k;
                const gain = gainPct(k);
                const flashing = flashKey === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => selectAlgoCard(k)}
                    title="Cliquer pour voir l’algo · recliquer pour Les 3"
                    className={`relative text-left rounded-xl border-2 px-3 sm:px-4 py-2.5 sm:py-3 transition duration-200 overflow-hidden ${
                      META[k].softBg
                    } ${META[k].softBorder} ${
                      isLead ? 'ring-1 ring-teal-200 shadow-sm' : 'hover:brightness-[0.99]'
                    } ${flashing ? 'scale-[1.02] ring-2 ring-teal-300/70 shadow-md' : ''}`}
                  >
                    <span
                      className="absolute left-0 top-0 bottom-0 w-1.5"
                      style={{ background: META[k].color }}
                      aria-hidden
                    />
                    <div className="flex items-start justify-between gap-1.5 mb-1 pl-1">
                      <span
                        className={`text-[10px] sm:text-[11px] font-bold leading-tight px-1.5 py-0.5 rounded ${META[k].chip}`}
                      >
                        {META[k].name}
                      </span>
                      {rankBadge(ranks[k])}
                    </div>
                    <div className="text-xl sm:text-3xl font-bold tabular-nums text-slate-900 leading-none pl-1">
                      {snap?.score ?? '—'}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-2.5 text-[10px] text-slate-500 tabular-nums pl-1 min-h-[1rem]">
                      <span>
                        <span className="text-slate-400">Hard</span> {snap?.hard ?? '—'}
                      </span>
                      <span>
                        <span className="text-slate-400">Soft</span> {snap?.soft ?? '—'}
                      </span>
                      <span className={`text-emerald-700 ${gain == null ? 'invisible' : ''}`}>
                        −{gain != null ? gain.toFixed(0) : '0'}%
                      </span>
                    </div>
                    <p
                      className="mt-1.5 h-4 text-[11px] leading-4 text-slate-600 truncate pl-1"
                      title={snap?.note || undefined}
                    >
                      {snap?.note || (showStartHint ? 'En attente de lecture…' : '\u00A0')}
                    </p>
                  </button>
                );
              })}
            </div>

            <section className="flex-1 min-h-0 rounded-xl border border-slate-200 bg-white p-2 sm:p-3 flex flex-col relative">
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 mb-1">
                <h2 className="text-xs sm:text-sm font-bold text-slate-800">Convergence</h2>
                <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold">
                  {(['TS', 'GA', 'ACO'] as AlgoKey[]).map((k) => (
                    <span key={k} className="inline-flex items-center gap-1.5 text-slate-600">
                      <span className="w-2.5 h-0.5 rounded-full" style={{ background: META[k].color }} />
                      <span style={{ color: META[k].color }}>{META[k].name}</span>
                    </span>
                  ))}
                  <span className="text-slate-400 font-normal">· 0 → {chartXMax}</span>
                </div>
              </div>
              <p className="shrink-0 text-[10px] text-slate-400 mb-1 leading-snug">
                Budget / itér. : Tabou {workBudget.TS} cand. · GA pop {workBudget.GA} · ACO {workBudget.ACO}{' '}
                fourmis
                {workUnbalanced && (
                  <span className="text-amber-700 font-semibold">
                    {' '}
                    · 1 itération ≠ même travail (budgets déséquilibrés)
                  </span>
                )}
              </p>
              <div className="flex-1 min-h-[140px] relative">
                <ResponsiveContainer width="100%" height="100%" debounce={50}>
                  <LineChart data={chartData} margin={{ top: 8, right: 16, left: -2, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="i"
                      type="number"
                      domain={[0, chartXMax]}
                      ticks={xTicks}
                      tick={{ fontSize: 10 }}
                      allowDataOverflow
                    />
                    <YAxis
                      type="number"
                      domain={[0, chartYMaxAll]}
                      tick={{ fontSize: 10 }}
                      width={48}
                      allowDataOverflow
                    />
                    <Tooltip
                      formatter={(v, name) => [v ?? '—', String(name)]}
                      labelFormatter={(l) => `Itération ${l}`}
                      contentStyle={{ fontSize: 12 }}
                    />
                    <Line type="monotone" dataKey="TS" name={META.TS.name} stroke={META.TS.color} dot={chartData.length < 4 ? { r: 3 } : false} strokeWidth={2} isAnimationActive={false} connectNulls={false} />
                    <Line type="monotone" dataKey="GA" name={META.GA.name} stroke={META.GA.color} dot={chartData.length < 4 ? { r: 3 } : false} strokeWidth={2} isAnimationActive={false} connectNulls={false} />
                    <Line type="monotone" dataKey="ACO" name={META.ACO.name} stroke={META.ACO.color} dot={chartData.length < 4 ? { r: 3 } : false} strokeWidth={2} isAnimationActive={false} connectNulls={false} />
                  </LineChart>
                </ResponsiveContainer>
                {showStartHint && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <p className="rounded-full bg-white/85 border border-slate-200 px-3 py-1.5 text-[11px] text-slate-500 shadow-sm">
                      La courbe se dessinera au fil des itérations
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>
        ) : (
          (() => {
            const k = focusAlgo as AlgoKey;
            const snap = focusedSnap;
            const gain = gainPct(k);
            const yMax = chartYMaxOne(k);
            return (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5 h-full">
                <div className="shrink-0 grid grid-cols-1 md:grid-cols-[minmax(0,280px)_1fr] gap-2.5">
                  <button
                    type="button"
                    onClick={() => selectAlgoCard(k)}
                    title="Recliquer pour revenir à Les 3"
                    className={`relative text-left rounded-xl border-2 ${META[k].softBorder} ${META[k].softBg} px-3.5 py-3.5 flex flex-col justify-center transition duration-200 overflow-hidden ${
                      flashKey === k ? 'ring-2 ring-teal-300/70 scale-[1.01]' : 'hover:brightness-[0.99]'
                    }`}
                  >
                    <span
                      className="absolute left-0 top-0 bottom-0 w-1.5"
                      style={{ background: META[k].color }}
                      aria-hidden
                    />
                    <div className="flex items-center justify-between gap-2 pl-1">
                      <div className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${META[k].chip}`}>
                        {META[k].name}
                      </div>
                      {rankBadge(ranks[k])}
                    </div>
                    <div className="flex items-end gap-3 mt-1.5 pl-1 min-h-[2.75rem]">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase">Score</div>
                        <div className="text-3xl font-bold tabular-nums leading-none">{snap?.score ?? '—'}</div>
                      </div>
                      <Metric label="Hard" value={snap?.hard ?? '—'} tone="text-red-700" />
                      <Metric label="Soft" value={snap?.soft ?? '—'} tone="text-amber-700" />
                      <div
                        className={`text-[11px] font-semibold text-emerald-700 self-center w-12 tabular-nums ${
                          gain == null ? 'invisible' : ''
                        }`}
                      >
                        −{gain != null ? gain.toFixed(0) : '0'}%
                      </div>
                    </div>
                    <p
                      className="mt-2.5 h-4 text-[11px] leading-4 text-slate-600 truncate pl-1"
                      title={snap?.note || undefined}
                    >
                      {snap?.note || 'Pas encore d’étape détaillée'}
                    </p>
                  </button>
                  <div
                    className={`rounded-xl border-2 ${META[k].softBorder} bg-white p-2 h-[90px] sm:h-[110px] relative`}
                    style={{ boxShadow: `inset 0 0 0 1px ${META[k].color}22` }}
                  >
                    <div className="absolute top-1 right-2 z-10 flex gap-2 text-[8px] font-semibold text-slate-400">
                      <span className="text-red-700">H×{HARD_W}</span>
                      <span className="text-amber-600">S×{SOFT_W}</span>
                    </div>
                    <ResponsiveContainer width="100%" height="100%" debounce={50}>
                      <LineChart data={chartData} margin={{ top: 6, right: 10, left: -8, bottom: 2 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="i" type="number" domain={[0, chartXMax]} hide allowDataOverflow />
                        <YAxis type="number" domain={[0, yMax]} tick={{ fontSize: 9 }} width={36} allowDataOverflow />
                        <Tooltip contentStyle={{ fontSize: 11 }} labelFormatter={(l) => `Itération ${l}`} />
                        <Line
                          type="monotone"
                          dataKey={k}
                          name="Score"
                          stroke={META[k].color}
                          dot={chartData.length < 4 ? { r: 3 } : false}
                          strokeWidth={2}
                          isAnimationActive={false}
                          connectNulls={false}
                        />
                        <Line
                          type="monotone"
                          dataKey={`${k}_H`}
                          name="Hard"
                          stroke="#b91c1c"
                          strokeWidth={1.5}
                          strokeDasharray="4 3"
                          dot={false}
                          isAnimationActive={false}
                          connectNulls={false}
                        />
                        <Line
                          type="monotone"
                          dataKey={`${k}_S`}
                          name="Soft"
                          stroke="#d97706"
                          strokeWidth={1.5}
                          strokeDasharray="2 2"
                          dot={false}
                          isAnimationActive={false}
                          connectNulls={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(200px,0.38fr)_1fr] gap-2.5">
                  <MechanismPanel
                    algo={k}
                    viz={snap?.viz}
                    color={META[k].color}
                    acoDefaultClassId={k === 'ACO' && viewMode === 'class' ? entityId : undefined}
                  />

                  <section
                    className={`min-h-0 rounded-xl border-2 ${META[k].softBorder} bg-white p-2 sm:p-3 flex flex-col overflow-hidden`}
                  >
                    <div className="shrink-0 flex flex-wrap items-center gap-2 mb-2">
                      <h2 className="text-xs sm:text-sm font-bold text-slate-800 mr-auto flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full" style={{ background: META[k].color }} />
                        Emploi du temps
                      </h2>
                      <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                        {([
                          ['class', 'Classe'],
                          ['teacher', 'Prof'],
                          ['room', 'Salle'],
                        ] as const).map(([m, label]) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setViewMode(m)}
                            className={`px-2 py-0.5 rounded-md ${viewMode === m ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <select
                        value={entityId}
                        onChange={(e) => setEntityId(Number(e.target.value))}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                      >
                        {Array.from({ length: entityMax + 1 }, (_, i) => (
                          <option key={i} value={i}>
                            {viewMode === 'class' ? 'C' : viewMode === 'teacher' ? 'P' : 'S'}
                            {disp(i)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex-1 min-h-0 overflow-hidden">
                      {snap ? (
                        <TimetableGrid
                          solution={snap.solution}
                          prevSolution={focusedPrev?.solution ?? null}
                          mode={viewMode}
                          entityId={entityId}
                          nbClasses={nbClasses}
                          compact
                          vizMove={snap.viz?.tabu?.move ?? null}
                        />
                      ) : (
                        <div className="h-full flex items-center justify-center text-center px-4">
                          <p className="text-xs text-slate-400">
                            Aucune solution à afficher pour le moment.
                            <br />
                            Lance la lecture pour remplir l’emploi du temps.
                          </p>
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            );
          })()
        )}
      </main>

      <ConflictsModal
        open={conflictsOpen}
        onClose={() => setConflictsOpen(false)}
        solution={conflictsSnap?.solution ?? null}
        nbClasses={nbClasses}
        algoName={META[conflictsAlgo].name}
        algoColor={META[conflictsAlgo].color}
        score={conflictsSnap?.score ?? null}
        hard={conflictsSnap?.hard ?? null}
        soft={conflictsSnap?.soft ?? null}
      />

      <AlgoParamsModal
        open={algoParamsOpen}
        value={algoParams}
        onChange={setAlgoParams}
        onClose={() => setAlgoParamsOpen(false)}
        onApplyAndRestart={(params) => start(stepByStep ? 'step' : 'play', params)}
      />

      {/* Tip raccourcis (une seule fois) */}
      {showShortcutsTip && (
        <div className="absolute bottom-[3.75rem] left-1/2 -translate-x-1/2 z-40 w-[min(22rem,calc(100%-1.5rem))]">
          <div className="rounded-xl border border-teal-200/80 bg-white/95 shadow-lg backdrop-blur px-3 py-2 text-[11px] text-slate-700 flex items-start gap-2">
            <p className="flex-1 leading-snug">
              Raccourcis : <span className="font-semibold">← →</span> pas à pas ·{' '}
              <span className="font-semibold">Espace</span> lecture / pause
            </p>
            <button
              type="button"
              title="Fermer"
              onClick={dismissShortcutsTip}
              className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Lecteur flottant type média */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-2 sm:pb-2.5">
        <div className="pointer-events-auto w-full max-w-2xl rounded-full border border-white/40 bg-white/45 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.28)] backdrop-blur-md px-2.5 sm:px-3 py-1.5">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              title="Recalculer"
              onClick={() => start(stepByStep ? 'step' : 'play')}
              className="p-1 rounded-full text-slate-500/80 hover:bg-white/50 hover:text-slate-800 transition shrink-0"
            >
              <RotateCcw className="size-3.5" />
            </button>

            <button
              type="button"
              title="Début"
              onClick={() => {
                setPlaying(false);
                playingRef.current = false;
                stopTimer();
                goFirst();
              }}
              className="p-0.5 rounded-full text-slate-600/80 hover:bg-white/50 transition shrink-0"
            >
              <ChevronFirst className="size-3.5" />
            </button>
            <button
              type="button"
              title="Précédent"
              onClick={() => {
                setPlaying(false);
                playingRef.current = false;
                stopTimer();
                goPrev();
              }}
              className="p-0.5 rounded-full text-slate-600/80 hover:bg-white/50 transition shrink-0"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              title={playing ? 'Pause' : 'Lecture'}
              onClick={() => togglePlay()}
              className="size-8 rounded-full bg-teal-700/90 text-white shadow-sm hover:bg-teal-800 transition flex items-center justify-center shrink-0"
            >
              {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5 ml-0.5" />}
            </button>
            <button
              type="button"
              title="Suivant"
              onClick={() => {
                setPlaying(false);
                playingRef.current = false;
                stopTimer();
                goNext();
              }}
              className="p-0.5 rounded-full text-slate-600/80 hover:bg-white/50 transition shrink-0"
            >
              <ChevronRight className="size-4" />
            </button>
            <button
              type="button"
              title="+10"
              onClick={() => {
                setPlaying(false);
                playingRef.current = false;
                stopTimer();
                jumpForward(10);
              }}
              className="p-0.5 rounded-full text-slate-600/80 hover:bg-white/50 transition shrink-0"
            >
              <SkipForward className="size-3.5" />
            </button>
            <button
              type="button"
              title="Aller à la fin"
              onClick={() => {
                setPlaying(false);
                playingRef.current = false;
                stopTimer();
                goLast();
              }}
              className="p-0.5 rounded-full text-slate-600/80 hover:bg-white/50 transition shrink-0"
            >
              <ChevronLast className="size-3.5" />
            </button>

            <span
              className={`text-[10px] font-semibold shrink-0 min-w-[3.25rem] ${
                runStatus === 'Terminé'
                  ? 'text-teal-700'
                  : runStatus === 'Calcul…'
                    ? 'text-teal-600'
                    : 'text-slate-500'
              }`}
            >
              {runStatus}
            </span>

            <span className="text-[10px] font-semibold tabular-nums text-slate-600/90 shrink-0">
              {String(currentIter).padStart(String(progressMax).length, '0')}
            </span>
            <input
              type="range"
              min={0}
              max={progressMax}
              value={Math.min(currentIter, progressMax)}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="player-scrubber flex-1 min-w-[4rem] cursor-pointer"
              style={
                {
                  '--progress': `${progressMax > 0 ? (Math.min(currentIter, progressMax) / progressMax) * 100 : 0}%`,
                } as CSSProperties
              }
              aria-label="Progression"
            />
            <span className="text-[10px] font-semibold tabular-nums text-slate-500/80 shrink-0">
              {progressMax}
            </span>

            <div className="flex rounded-full bg-white/50 border border-white/60 p-0.5 shrink-0">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  title={`Vitesse ${opt.label}`}
                  onClick={() => setSpeedMul(opt.mul)}
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums transition ${
                    speedMul === opt.mul ? 'bg-teal-700 text-white' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              title="CSV"
              onClick={exportCsv}
              className="p-1 rounded-full text-slate-500/80 hover:bg-white/50 hover:text-slate-800 transition shrink-0"
            >
              <Download className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DesignAlert({ issue }: { issue: DesignIssue }) {
  const styles =
    issue.level === 'error'
      ? 'border-red-200 bg-red-50/90 text-red-900'
      : issue.level === 'warn'
        ? 'border-amber-200 bg-amber-50/90 text-amber-950'
        : 'border-sky-200 bg-sky-50/80 text-sky-950';
  const badge =
    issue.level === 'error'
      ? 'bg-red-100 text-red-800'
      : issue.level === 'warn'
        ? 'bg-amber-100 text-amber-900'
        : 'bg-sky-100 text-sky-800';
  const levelLabel = issue.level === 'error' ? 'Critique' : issue.level === 'warn' ? 'Attention' : 'Info';
  const catLabel =
    issue.category === 'classes'
      ? 'Classes'
      : issue.category === 'salles'
        ? 'Salles'
        : issue.category === 'profs'
          ? 'Profs'
          : 'Charge';

  return (
    <div className={`rounded-xl border px-3 py-2 ${styles}`}>
      <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
        <span className={`text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded ${badge}`}>
          {levelLabel}
        </span>
        <span className="text-[9px] font-bold uppercase tracking-wide text-slate-500">{catLabel}</span>
      </div>
      <p className="text-xs font-semibold leading-snug">{issue.title}</p>
      <p className="text-[11px] leading-snug opacity-85 mt-0.5">{issue.detail}</p>
    </div>
  );
}

function WelcomeControl({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 accent-teal-700"
        />
        <span className="min-w-[2.75rem] text-right text-sm font-bold tabular-nums text-slate-900">
          {value}
        </span>
      </div>
    </label>
  );
}
