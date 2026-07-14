import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { AlertTriangle, Clock3, DoorOpen, GraduationCap, UserRound, X } from 'lucide-react';
import {
  DAY_LABELS,
  HOUR_LABELS,
  SLOTS_PER_DAY,
  analyzeConflicts,
  type Lesson,
} from '../lib/problem';

function disp(index: number): string {
  return String(index + 1).padStart(2, '0');
}

function slotLabel(slot: number): string {
  const day = Math.floor(slot / SLOTS_PER_DAY);
  const hour = slot % SLOTS_PER_DAY;
  return `${DAY_LABELS[day] ?? '?'} ${HOUR_LABELS[hour] ?? '?'}`;
}

type ConflictsModalProps = {
  open: boolean;
  onClose: () => void;
  solution: Lesson[] | null;
  nbClasses: number;
  algoName: string;
  algoColor: string;
  score: number | null;
  hard: number | null;
  soft: number | null;
};

export function ConflictsModal({
  open,
  onClose,
  solution,
  nbClasses,
  algoName,
  algoColor,
  score,
  hard,
  soft,
}: ConflictsModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const analysis = useMemo(() => {
    if (!solution) return null;
    return analyzeConflicts(solution, nbClasses);
  }, [solution, nbClasses]);

  const lessonsById = useMemo(() => {
    const map = new Map<number, Lesson>();
    if (solution) for (const l of solution) map.set(l.id, l);
    return map;
  }, [solution]);

  const groupedReasons = useMemo(() => {
    if (!analysis) return [] as { reason: string; lessonIds: number[] }[];
    const map = new Map<string, number[]>();
    for (const [id, list] of analysis.reasons) {
      for (const reason of list) {
        const ids = map.get(reason) ?? [];
        if (!ids.includes(id)) ids.push(id);
        map.set(reason, ids);
      }
    }
    return [...map.entries()]
      .map(([reason, lessonIds]) => ({ reason, lessonIds }))
      .sort((a, b) => b.lessonIds.length - a.lessonIds.length || a.reason.localeCompare(b.reason));
  }, [analysis]);

  const conflictLessons = useMemo(() => {
    if (!analysis) return [] as Lesson[];
    return [...analysis.conflictIds]
      .map((id) => lessonsById.get(id))
      .filter((l): l is Lesson => Boolean(l))
      .sort((a, b) => a.slot - b.slot || a.id - b.id);
  }, [analysis, lessonsById]);

  if (!open) return null;

  const hardTotal = hard ?? 0;
  const softTotal = soft ?? 0;
  const hasHard = hardTotal > 0;
  const hasSoft = softTotal > 0;
  const clean = !hasHard && !hasSoft;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflicts-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
        aria-label="Fermer"
        onClick={onClose}
      />

      <div className="relative w-full max-w-2xl max-h-[min(88dvh,720px)] flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_80px_-24px_rgba(15,23,42,0.45)] overflow-hidden">
        <header className="shrink-0 px-4 sm:px-5 pt-4 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div
              className="mt-0.5 size-9 rounded-xl flex items-center justify-center text-white shadow-sm"
              style={{ background: algoColor }}
            >
              <AlertTriangle className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: algoColor }}>
                {algoName}
              </p>
              <h2 id="conflicts-title" className="text-lg font-bold text-slate-900 tracking-tight">
                Analyse des conflits
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Score actuel{' '}
                <span className="font-semibold tabular-nums text-slate-800">{score ?? '—'}</span>
                {' · '}
                clic extérieur ou Échap pour fermer
              </p>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-800 transition"
              title="Fermer"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <StatChip label="Hard" value={hardTotal} tone="text-red-700 bg-red-50 border-red-100" />
            <StatChip label="Soft" value={softTotal} tone="text-amber-700 bg-amber-50 border-amber-100" />
            <StatChip
              label="Cours touchés"
              value={analysis?.conflictIds.size ?? 0}
              tone="text-slate-700 bg-slate-50 border-slate-100"
            />
            <StatChip
              label="Motifs"
              value={groupedReasons.length}
              tone="text-slate-700 bg-slate-50 border-slate-100"
            />
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {clean ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-6 text-center">
              <p className="text-sm font-semibold text-emerald-800">Aucun conflit à signaler</p>
              <p className="text-xs text-emerald-700/80 mt-1">
                Hard et Soft sont à zéro sur cette solution.
              </p>
            </div>
          ) : (
            <>
              <section>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Répartition Hard / Soft
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <BreakdownCard
                    icon={<UserRound className="size-3.5" />}
                    label="Prof double"
                    value={analysis?.hardTeacher ?? 0}
                    accent="text-red-700"
                  />
                  <BreakdownCard
                    icon={<GraduationCap className="size-3.5" />}
                    label="Classe double"
                    value={analysis?.hardClass ?? 0}
                    accent="text-red-700"
                  />
                  <BreakdownCard
                    icon={<DoorOpen className="size-3.5" />}
                    label="Salle double"
                    value={analysis?.hardRoom ?? 0}
                    accent="text-red-700"
                  />
                  <BreakdownCard
                    icon={<Clock3 className="size-3.5" />}
                    label="Trous (soft)"
                    value={analysis?.softGaps ?? 0}
                    accent="text-amber-700"
                  />
                </div>
              </section>

              {groupedReasons.length > 0 && (
                <section>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Motifs Hard
                  </h3>
                  <ul className="space-y-1.5">
                    {groupedReasons.map(({ reason, lessonIds }) => (
                      <li
                        key={reason}
                        className="rounded-xl border border-red-100 bg-red-50/50 px-3 py-2.5 flex items-start gap-2.5"
                      >
                        <span className="mt-0.5 size-5 shrink-0 rounded-md bg-red-100 text-red-700 text-[10px] font-bold flex items-center justify-center tabular-nums">
                          {lessonIds.length}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-800 leading-snug">{reason}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            Cours {lessonIds.map((id) => `#${disp(id)}`).join(', ')}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {hasSoft && groupedReasons.length === 0 && (
                <section className="rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-3">
                  <p className="text-sm font-medium text-amber-900">Pénalités Soft uniquement</p>
                  <p className="text-xs text-amber-800/80 mt-1 leading-relaxed">
                    Des trous dans l’emploi du temps d’une classe ({analysis?.softGaps ?? softTotal} créneau
                    {(analysis?.softGaps ?? softTotal) > 1 ? 'x' : ''} vide
                    {(analysis?.softGaps ?? softTotal) > 1 ? 's' : ''} entre deux cours). Aucun chevauchement Hard.
                  </p>
                </section>
              )}

              {conflictLessons.length > 0 && (
                <section>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Cours en conflit
                  </h3>
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="text-left font-semibold px-3 py-2">Cours</th>
                          <th className="text-left font-semibold px-2 py-2">Créneau</th>
                          <th className="text-left font-semibold px-2 py-2">Classe</th>
                          <th className="text-left font-semibold px-2 py-2">Prof</th>
                          <th className="text-left font-semibold px-2 py-2">Salle</th>
                        </tr>
                      </thead>
                      <tbody>
                        {conflictLessons.map((l) => (
                          <tr key={l.id} className="border-t border-slate-100 hover:bg-slate-50/80">
                            <td className="px-3 py-2 font-semibold tabular-nums text-slate-800">#{disp(l.id)}</td>
                            <td className="px-2 py-2 text-slate-600 whitespace-nowrap">{slotLabel(l.slot)}</td>
                            <td className="px-2 py-2 tabular-nums text-slate-700">C{disp(l.classId)}</td>
                            <td className="px-2 py-2 tabular-nums text-slate-700">P{disp(l.teacherId)}</td>
                            <td className="px-2 py-2 tabular-nums text-slate-700">S{disp(l.room)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function StatChip({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={`rounded-xl border px-2.5 py-2 ${tone}`}>
      <div className="text-[9px] uppercase tracking-wider font-semibold opacity-70">{label}</div>
      <div className="text-lg font-bold tabular-nums leading-none mt-0.5">{value}</div>
    </div>
  );
}

function BreakdownCard({
  icon,
  label,
  value,
  accent,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2.5">
      <div className="flex items-center gap-1.5 text-slate-500 mb-1">
        {icon}
        <span className="text-[10px] font-semibold uppercase tracking-wide">{label}</span>
      </div>
      <div className={`text-xl font-bold tabular-nums leading-none ${accent}`}>{value}</div>
    </div>
  );
}
