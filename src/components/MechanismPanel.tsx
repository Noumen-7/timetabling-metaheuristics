import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  DAY_LABELS,
  HOUR_LABELS,
  LESSONS_PER_CLASS,
  SLOTS_PER_DAY,
  type AlgoViz,
} from '../lib/problem';

/** Panneau mécanisme : lecture visuelle, texte minimal */
export function MechanismPanel({
  algo,
  viz,
  color,
  acoDefaultClassId,
}: {
  algo: 'TS' | 'GA' | 'ACO';
  viz?: AlgoViz;
  color: string;
  /** Classe affichée dans l’EDT (vue Fourmis) → pré-sélection du 1er cours */
  acoDefaultClassId?: number;
}) {
  return (
    <div className="h-full min-h-0 rounded-xl border border-slate-200 bg-white p-2.5 flex flex-col overflow-hidden">
      <div className="shrink-0 flex items-center gap-2 mb-2">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
          {algo === 'TS' ? 'Voisinage' : algo === 'GA' ? 'Population' : 'τ par cours'}
        </h3>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {!viz ? (
          <div className="h-full flex items-center justify-center">
            <div className="flex gap-1.5 opacity-30">
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} className="w-2.5 h-2.5 rounded-full bg-slate-400" />
              ))}
            </div>
          </div>
        ) : algo === 'TS' && viz.tabu ? (
          <TabuVisual data={viz.tabu} />
        ) : algo === 'GA' && viz.ga ? (
          <GaVisual data={viz.ga} color={color} />
        ) : algo === 'ACO' && viz.aco ? (
          <AcoVisual data={viz.aco} defaultClassId={acoDefaultClassId} narrative={viz.narrative} />
        ) : null}
      </div>
    </div>
  );
}

function TabuVisual({ data }: { data: NonNullable<AlgoViz['tabu']> }) {
  const maxScore = Math.max(...data.candidates.map((c) => c.score), 1);
  const chosen = data.candidates.find((c) => c.chosen);
  const refused = data.candidates.filter((c) => c.tabu && !c.aspiration).length;
  const ok = data.candidates.length - refused;

  return (
    <div className="flex flex-col gap-2.5 h-full min-h-0">
      <div className="flex items-center justify-between gap-1 shrink-0">
        <StatChip label="testés" value={data.candidates.length} tone="bg-slate-100 text-slate-700" />
        <Arrow />
        <StatChip label="ok" value={ok} tone="bg-emerald-100 text-emerald-800" />
        <Arrow />
        <StatChip label="tabou" value={refused} tone="bg-slate-200 text-slate-500" />
      </div>

      <div className="flex-1 min-h-0 space-y-1 overflow-y-auto">
        {data.candidates.map((c, i) => {
          const w = Math.max(6, (1 - c.score / maxScore) * 100);
          const blocked = c.tabu && !c.aspiration;
          return (
            <div key={`${c.idx}-${i}`} className="flex items-center gap-1.5">
              <span
                className={`size-2 rounded-full shrink-0 ${
                  c.chosen ? 'bg-amber-400 ring-2 ring-amber-200' : blocked ? 'bg-slate-300' : 'bg-blue-500'
                }`}
              />
              <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    c.chosen ? 'bg-amber-400' : blocked ? 'bg-slate-300' : 'bg-blue-400'
                  }`}
                  style={{ width: `${w}%` }}
                />
              </div>
              <span
                className={`text-[8px] font-bold w-4 text-center shrink-0 rounded ${
                  c.kind === 'créneau'
                    ? 'bg-sky-100 text-sky-700'
                    : 'bg-violet-100 text-violet-700'
                }`}
                title={c.kind}
              >
                {c.kind === 'créneau' ? 'C' : 'S'}
              </span>
            </div>
          );
        })}
      </div>

      {data.move && chosen && (
        <div className="shrink-0 rounded-lg border border-amber-200 bg-amber-50/80 px-2 py-2 flex items-center gap-2">
          <span className="rounded bg-white border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-amber-950">
            #{chosen.idx}
          </span>
          <span className="text-amber-400 text-xs font-bold">→</span>
          <span
            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
              chosen.kind === 'créneau'
                ? 'bg-sky-100 text-sky-800'
                : 'bg-violet-100 text-violet-800'
            }`}
          >
            {chosen.kind === 'créneau' ? 'C' : 'S'}
          </span>
          <div className="flex-1 flex items-center gap-1 justify-end text-[9px] tabular-nums font-semibold">
            <span className="rounded border border-dashed border-slate-300 text-slate-500 px-1.5 py-0.5">
              {slotLabel(data.move.fromSlot)}
            </span>
            <span className="text-slate-300">→</span>
            <span className="rounded bg-violet-600 text-white px-1.5 py-0.5">
              {slotLabel(data.move.toSlot)}
            </span>
          </div>
        </div>
      )}

      <Legend
        items={[
          { color: 'bg-blue-400', label: 'ok' },
          { color: 'bg-slate-300', label: 'tabou' },
          { color: 'bg-amber-400', label: 'choix' },
        ]}
      />
    </div>
  );
}

function GaVisual({ data, color }: { data: NonNullable<AlgoViz['ga']>; color: string }) {
  const worst = Math.max(...data.scores, 1);

  return (
    <div className="flex flex-col gap-2.5 h-full min-h-0">
      <div className="flex items-stretch gap-1 shrink-0 text-[9px] font-bold">
        <PipeStep bg="bg-emerald-100 text-emerald-900" label="noter" />
        <span className="self-center text-slate-300">›</span>
        <PipeStep bg="bg-amber-100 text-amber-900" label="élites" />
        <span className="self-center text-slate-300">›</span>
        <PipeStep bg="bg-teal-100 text-teal-900" label="crois." />
        <span className="self-center text-slate-300">›</span>
        <PipeStep bg="bg-sky-100 text-sky-900" label="mut." />
      </div>

      <div className="flex-1 min-h-[72px] flex items-end gap-0.5 px-0.5">
        {data.scores.map((s, i) => {
          const h = Math.max(8, ((worst - s) / worst) * 100 + 8);
          const elite = i < data.eliteCount;
          return (
            <div
              key={i}
              className="flex-1 min-w-0 rounded-t relative"
              style={{
                height: `${h}%`,
                background: elite ? '#fbbf24' : color,
                opacity: elite ? 1 : 0.55,
              }}
              title={String(s)}
            >
              {elite && (
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[8px] font-black text-amber-500">
                  ★
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-1.5 shrink-0">
        <MiniMetric label="best" value={data.scores[0] ?? 0} accent="text-emerald-700" />
        <MiniMetric label="avg" value={data.avgScore} accent="text-slate-600" />
        <MiniMetric label="record" value={data.bestScore} accent="text-amber-700" />
      </div>

      <Legend
        items={[
          { color: 'bg-amber-400', label: 'élite' },
          { color: 'bg-emerald-500/70', label: 'pop' },
        ]}
      />
    </div>
  );
}

function AcoVisual({
  data,
  defaultClassId,
  narrative,
}: {
  data: NonNullable<AlgoViz['aco']>;
  defaultClassId?: number;
  narrative: string;
}) {
  const courseCount = data.courses.length;
  const trailLen = data.antTrail.length;

  /** Index initial lié à la classe EDT — sans écraser le choix manuel / follow */
  const classSeedIdx = useMemo(() => {
    if (defaultClassId == null) return Math.min(data.focusCourseIdx, Math.max(0, courseCount - 1));
    const idx = data.courses.findIndex((c) => c.classId === defaultClassId);
    return idx >= 0 ? idx : 0;
  }, [defaultClassId, data.courses, data.focusCourseIdx, courseCount]);

  const [courseIdx, setCourseIdx] = useState(classSeedIdx);
  const [trailStep, setTrailStep] = useState(0);
  const [followTrail, setFollowTrail] = useState(true);
  /** true = utilisateur a choisi un cours → ne pas resynchroniser via la classe EDT */
  const [pinned, setPinned] = useState(false);
  const hadTrailRef = useRef(false);

  // Sync classe EDT seulement si pas en suivi fourmi et pas de choix manuel
  useEffect(() => {
    if (followTrail || pinned) return;
    setCourseIdx(classSeedIdx);
  }, [classSeedIdx, followTrail, pinned]);

  // Clamp si l’instance change (moins de cours)
  useEffect(() => {
    setCourseIdx((i) => Math.min(i, Math.max(0, courseCount - 1)));
    setTrailStep((s) => (trailLen === 0 ? 0 : Math.min(s, trailLen - 1)));
  }, [courseCount, trailLen]);

  // Ne relancer l’anim qu’à l’apparition de la piste (pas à chaque itération)
  useEffect(() => {
    if (trailLen > 0 && !hadTrailRef.current) {
      setTrailStep(0);
    }
    hadTrailRef.current = trailLen > 0;
  }, [trailLen]);

  // Animation autonome — ne dépend PAS de l’identité de antTrail (évite reset permanent)
  useEffect(() => {
    if (!followTrail || trailLen < 2) return;
    const timer = window.setInterval(() => {
      setTrailStep((s) => (s + 1) % trailLen);
    }, 900);
    return () => window.clearInterval(timer);
  }, [followTrail, trailLen]);

  // Suivre le pas de démo → cours illustré
  useEffect(() => {
    if (!followTrail || trailLen === 0) return;
    const step = data.antTrail[Math.min(trailStep, trailLen - 1)];
    if (step) setCourseIdx(step.courseIdx);
  }, [followTrail, trailStep, trailLen, data.antTrail]);

  const safeIdx = Math.min(courseIdx, Math.max(0, courseCount - 1));
  const course = data.courses[safeIdx];
  const memorySlotTau = data.courseSlotTau[safeIdx] ?? [];
  const memoryRoomTau = data.courseRoomTau[safeIdx] ?? [];
  const bestSlot = data.bestSlot[safeIdx] ?? 0;
  const bestRoom = data.bestRoom[safeIdx] ?? 0;

  const activeTrail =
    trailLen > 0 ? data.antTrail[Math.min(trailStep, trailLen - 1)] : undefined;
  const trailForCourse =
    activeTrail?.courseIdx === safeIdx
      ? activeTrail
      : data.antTrail.find((s) => s.courseIdx === safeIdx);
  const showAntChoice = trailForCourse != null && trailForCourse.courseIdx === safeIdx;

  // Grille : pendant le pas fourmi, montrer τ au moment du choix ; sinon mémoire après dépôt
  const slotHeat = showAntChoice && trailForCourse ? trailForCourse.slotTau : memorySlotTau;
  const roomHeat = showAntChoice && trailForCourse ? trailForCourse.roomTau : memoryRoomTau;

  const topSlots = useMemo(() => {
    const source = showAntChoice && trailForCourse
      ? trailForCourse.slotTau.map((tau, slot) => ({
          slot,
          tau,
          eta: trailForCourse.slotEta[slot] ?? 0,
          weight: trailForCourse.slotWeight[slot] ?? 0,
        }))
      : memorySlotTau.map((tau, slot) => ({ slot, tau, eta: 0, weight: tau }));

    return [...source].sort((a, b) => b.weight - a.weight || b.tau - a.tau).slice(0, 3);
  }, [showAntChoice, trailForCourse, memorySlotTau]);

  const roomBars = useMemo(() => {
    const all = roomHeat.map((heat, room) => ({ heat, room }));
    if (all.length <= 10) return all;
    const keep = new Set<number>([bestRoom]);
    if (trailForCourse) keep.add(trailForCourse.chosenRoom);
    const ranked = [...all].sort((a, b) => b.heat - a.heat);
    for (const r of ranked) {
      keep.add(r.room);
      if (keep.size >= 10) break;
    }
    return all.filter((r) => keep.has(r.room));
  }, [roomHeat, bestRoom, trailForCourse]);

  const lessonInClass =
    course != null
      ? data.courses.filter((c) => c.classId === course.classId).findIndex((c) => c.id === course.id) + 1
      : 1;

  const selectCourses = useMemo(() => {
    const all = data.courses.map((c, i) => ({ c, i }));
    if (defaultClassId == null || followTrail) return all;
    const filtered = all.filter(({ c }) => c.classId === defaultClassId);
    if (filtered.some(({ i }) => i === safeIdx)) return filtered;
    // garder le cours courant même s’il n’est pas de la classe EDT
    const current = all.find(({ i }) => i === safeIdx);
    return current ? [current, ...filtered] : filtered.length ? filtered : all;
  }, [data.courses, defaultClassId, followTrail, safeIdx]);

  function pickCourse(idx: number) {
    setPinned(true);
    setFollowTrail(false);
    setCourseIdx(idx);
  }

  return (
    <div className="flex flex-col gap-2 h-full min-h-0">
      <p className="shrink-0 text-[10px] leading-snug text-slate-600">
        Carte phéromone <span className="font-semibold">d’un seul cours</span>. Orange = τ · bleu = η ·
        violet = poids de tirage.
      </p>

      {trailLen > 0 && (
        <div className="shrink-0 rounded-lg border border-orange-200 bg-orange-50/70 px-2 py-1.5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[9px] font-bold uppercase tracking-wide text-orange-800">
              Fourmi #1 · pas {Math.min(trailStep, trailLen - 1) + 1}/{trailLen}
            </span>
            <label className="flex items-center gap-1 text-[9px] text-orange-900 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={followTrail}
                onChange={(e) => {
                  const on = e.target.checked;
                  setFollowTrail(on);
                  if (on) setPinned(false);
                }}
                className="size-3 accent-orange-600"
              />
              Suivre
            </label>
          </div>
          <div className="flex items-center gap-1">
            {data.antTrail.map((step, i) => {
              const c = data.courses[step.courseIdx];
              const active = i === Math.min(trailStep, trailLen - 1);
              return (
                <button
                  key={`trail-${i}-c${step.courseIdx}`}
                  type="button"
                  title={`Cours #${c?.id ?? step.courseIdx} · ${slotLabelFull(step.chosenSlot)}`}
                  onClick={() => {
                    setFollowTrail(false);
                    setPinned(true);
                    setTrailStep(i);
                    setCourseIdx(step.courseIdx);
                  }}
                  className={`flex-1 min-w-0 rounded-md border px-0.5 py-1 text-center transition ${
                    active
                      ? 'border-orange-500 bg-white ring-1 ring-orange-300'
                      : 'border-orange-200/80 bg-white/60 hover:bg-white'
                  }`}
                >
                  <div className="text-[8px] font-bold text-orange-900 tabular-nums">#{c?.id ?? '?'}</div>
                  <div className="text-[7px] text-orange-700 truncate">{slotLabel(step.chosenSlot)}</div>
                </button>
              );
            })}
          </div>
          {activeTrail && (
            <p className="mt-1 text-[9px] text-orange-900 leading-snug">
              Place #{data.courses[activeTrail.courseIdx]?.id ?? '?'} →{' '}
              <span className="font-bold">{slotLabelFull(activeTrail.chosenSlot)}</span>
              {' · '}S{activeTrail.chosenRoom + 1}
            </p>
          )}
        </div>
      )}

      <div className="shrink-0 flex flex-col gap-1">
        <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500">
          Cours illustré
        </label>
        <select
          value={safeIdx}
          onChange={(e) => pickCourse(Number(e.target.value))}
          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-800"
        >
          {(selectCourses.length > 0 ? selectCourses : data.courses.map((c, i) => ({ c, i }))).map(
            ({ c, i }) => (
              <option key={c.id} value={i}>
                C{String(c.classId + 1).padStart(2, '0')} · #{c.id} · leçon{' '}
                {data.courses.filter((x) => x.classId === c.classId).findIndex((x) => x.id === c.id) + 1} · P
                {String(c.teacherId + 1).padStart(2, '0')}
              </option>
            )
          )}
        </select>
        {defaultClassId != null && !followTrail && pinned && (
          <button
            type="button"
            className="self-start text-[9px] font-semibold text-teal-700 hover:underline"
            onClick={() => {
              setPinned(false);
              setCourseIdx(classSeedIdx);
            }}
          >
            Revenir à la classe affichée
          </button>
        )}
      </div>

      {course && (
        <p className="shrink-0 text-[9px] text-slate-500 leading-snug">
          C{String(course.classId + 1).padStart(2, '0')} · leçon {lessonInClass}/{LESSONS_PER_CLASS} · P
          {String(course.teacherId + 1).padStart(2, '0')}
          {showAntChoice
            ? ' · vue au moment du choix (τ · η)'
            : ' · mémoire τ après dépôt (η absente hors démo)'}
        </p>
      )}

      <div className="shrink-0">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-[9px] font-bold uppercase tracking-wide text-slate-500">
            {showAntChoice ? 'Tirage' : 'Mémoire τ'} · #{course?.id ?? '—'}
          </span>
          <HeatScale />
        </div>
        <div
          className="grid gap-0.5 min-h-[96px]"
          style={{ gridTemplateColumns: `1.5rem repeat(${DAY_LABELS.length}, minmax(0, 1fr))` }}
        >
          <div />
          {DAY_LABELS.map((d) => (
            <div key={d} className="text-[8px] text-center text-slate-500 font-bold">
              {d}
            </div>
          ))}
          {Array.from({ length: SLOTS_PER_DAY }, (_, h) => (
            <Fragment key={h}>
              <div className="text-[7px] text-slate-500 self-center leading-none font-semibold">
                {HOUR_LABELS[h]}
              </div>
              {DAY_LABELS.map((day, d) => {
                const slot = d * SLOTS_PER_DAY + h;
                const heat = slotHeat[slot] ?? 0;
                const isBest = slot === bestSlot;
                const isChoice = showAntChoice && trailForCourse?.chosenSlot === slot;
                return (
                  <div
                    key={`${d}-${h}`}
                    className={`relative rounded-sm border min-h-[13px] ${
                      isChoice
                        ? 'border-violet-600 ring-2 ring-violet-300'
                        : isBest
                          ? 'border-teal-600 ring-1 ring-teal-300'
                          : 'border-orange-100/80'
                    }`}
                    style={{ background: `rgba(234, 88, 12, ${0.05 + heat * 0.88})` }}
                    title={`${day} ${HOUR_LABELS[h]} · ${Math.round(heat * 100)}%`}
                  >
                    {isBest && !isChoice && (
                      <span className="absolute -top-1 -right-0.5 text-[8px] leading-none">★</span>
                    )}
                    {isChoice && (
                      <span className="absolute inset-0 flex items-center justify-center text-[7px] font-black text-violet-800">
                        ✓
                      </span>
                    )}
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
        <Legend
          items={[
            { color: 'bg-orange-400', label: 'intensité' },
            { color: 'bg-teal-500', label: '★ meilleur' },
            { color: 'bg-violet-500', label: '✓ choix' },
          ]}
        />
      </div>

      {topSlots.length > 0 && (
        <div className="shrink-0 space-y-1">
          <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">
            Top créneaux {showAntChoice ? '(τ · η · poids)' : '(τ mémoire)'}
          </div>
          {topSlots.map(({ slot, tau, eta, weight }) => (
            <div key={slot} className="rounded-md border border-slate-100 bg-slate-50 px-1.5 py-1">
              <div className="text-[9px] font-semibold text-slate-700 mb-0.5 flex items-center gap-1">
                {slotLabelFull(slot)}
                {slot === bestSlot && <span className="text-teal-600">★</span>}
                {showAntChoice && trailForCourse?.chosenSlot === slot && (
                  <span className="text-violet-600">✓</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                <WeightBar label="τ" value={tau} color="bg-orange-500" />
                {showAntChoice ? (
                  <>
                    <WeightBar label="η" value={eta} color="bg-sky-500" />
                    <WeightBar label="×" value={weight} color="bg-violet-500" />
                  </>
                ) : (
                  <>
                    <WeightBar label="η" value={0} color="bg-slate-200" muted />
                    <WeightBar label="×" value={tau} color="bg-orange-300" />
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="shrink-0">
        <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500 mb-1">
          Salles · #{course?.id ?? '—'}
          {roomHeat.length > roomBars.length ? ` (top ${roomBars.length})` : ''}
        </div>
        <div className="flex gap-1 items-end h-10">
          {roomBars.map(({ heat, room: r }) => {
            const isBest = r === bestRoom;
            const isChoice = showAntChoice && trailForCourse?.chosenRoom === r;
            return (
              <div key={r} className="flex-1 min-w-0 flex flex-col items-center gap-0.5 h-full justify-end">
                <div
                  className={`w-full rounded-sm border ${
                    isChoice ? 'border-violet-500' : isBest ? 'border-teal-500' : 'border-orange-200'
                  }`}
                  style={{
                    height: `${Math.max(12, heat * 100)}%`,
                    background: `rgba(234, 88, 12, ${0.2 + heat * 0.75})`,
                  }}
                  title={`S${r + 1} · ${Math.round(heat * 100)}%`}
                />
                <span className="text-[8px] font-bold text-slate-500 tabular-nums leading-none">
                  S{r + 1}
                  {isBest ? '★' : ''}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 shrink-0">
        <MiniMetric label="meilleure it." value={data.iterBest} accent="text-orange-700" />
        <MiniMetric label="meilleur global" value={data.bestScore} accent="text-amber-800" />
      </div>

      {data.depositIter > 0 && (
        <p className="shrink-0 text-[9px] text-orange-800 bg-orange-50 border border-orange-100 rounded-md px-2 py-1 leading-snug">
          Dépôt +{data.depositIter.toFixed(1)} τ · évaporation {data.evaporationPct} %
        </p>
      )}

      <p className="shrink-0 text-[9px] text-slate-500 leading-snug italic">{narrative}</p>
    </div>
  );
}

function WeightBar({
  label,
  value,
  color,
  muted,
}: {
  label: string;
  value: number;
  color: string;
  muted?: boolean;
}) {
  return (
    <div>
      <div className="flex justify-between text-[7px] text-slate-400 mb-0.5">
        <span>{label}</span>
        <span className="tabular-nums">{Math.round(value * 100)}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
        <div
          className={`h-full rounded-full ${color} ${muted ? 'opacity-30' : ''}`}
          style={{ width: `${Math.max(4, value * 100)}%` }}
        />
      </div>
    </div>
  );
}

function HeatScale() {
  return (
    <div className="flex items-center gap-1 text-[8px] text-slate-400 font-semibold">
      <span>peu τ</span>
      <div className="flex h-2 w-12 rounded-sm overflow-hidden border border-orange-100">
        {Array.from({ length: 5 }, (_, i) => (
          <span
            key={i}
            className="flex-1"
            style={{ background: `rgba(234, 88, 12, ${0.1 + (i / 4) * 0.85})` }}
          />
        ))}
      </div>
      <span>beaucoup</span>
    </div>
  );
}

function slotLabelFull(slot: number) {
  const day = DAY_LABELS[Math.floor(slot / SLOTS_PER_DAY)] ?? '?';
  const hour = HOUR_LABELS[slot % SLOTS_PER_DAY] ?? '?';
  return `${day} ${hour}`;
}

function slotLabel(slot: number) {
  const day = DAY_LABELS[Math.floor(slot / SLOTS_PER_DAY)] ?? '?';
  const hour = HOUR_LABELS[slot % SLOTS_PER_DAY] ?? '?';
  return `${day[0]}${hour.replace('h', '')}`;
}

function Arrow() {
  return <span className="text-slate-300 text-[10px] shrink-0">→</span>;
}

function StatChip({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={`rounded-lg px-1.5 py-1 text-center min-w-0 flex-1 ${tone}`}>
      <div className="text-sm font-bold tabular-nums leading-none">{value}</div>
      <div className="text-[8px] uppercase tracking-wide opacity-70 mt-0.5">{label}</div>
    </div>
  );
}

function PipeStep({ bg, label }: { bg: string; label: string }) {
  return <div className={`flex-1 rounded-md px-1 py-1.5 text-center ${bg}`}>{label}</div>;
}

function MiniMetric({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 px-1.5 py-1 text-center">
      <div className="text-[8px] uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`text-xs font-bold tabular-nums ${accent}`}>{value}</div>
    </div>
  );
}

function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <div className="shrink-0 flex flex-wrap gap-2 text-[9px] text-slate-500 mt-1">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1">
          <span className={`size-2 rounded-sm ${it.color}`} />
          {it.label}
        </span>
      ))}
    </div>
  );
}
