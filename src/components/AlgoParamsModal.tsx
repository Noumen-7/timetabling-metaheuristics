import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_ALGO_PARAMS,
  clampAlgoParams,
  type AlgoParams,
} from '../lib/algorithms';

type Tab = 'TS' | 'GA' | 'ACO';

export function AlgoParamsModal({
  open,
  value,
  onChange,
  onClose,
  onApplyAndRestart,
}: {
  open: boolean;
  value: AlgoParams;
  onChange: (next: AlgoParams) => void;
  onClose: () => void;
  /** Si fourni (simulation lancée) : enregistrer + relancer avec ces params */
  onApplyAndRestart?: (params: AlgoParams) => void;
}) {
  const [tab, setTab] = useState<Tab>('TS');
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  function commit(next: AlgoParams) {
    const clamped = clampAlgoParams(next);
    setDraft(clamped);
    onChange(clamped);
  }

  function patch(updater: (d: AlgoParams) => AlgoParams) {
    commit(updater(draft));
  }

  function resetDefaults() {
    commit(structuredClone(DEFAULT_ALGO_PARAMS));
  }

  function closeAndSave() {
    commit(draft);
    onClose();
  }

  function restart() {
    const clamped = clampAlgoParams(draft);
    setDraft(clamped);
    onChange(clamped);
    onClose();
    onApplyAndRestart?.(clamped);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button type="button" className="absolute inset-0 bg-slate-900/40" aria-label="Fermer" onClick={closeAndSave} />
      <div
        role="dialog"
        aria-modal
        className="relative w-full max-w-lg max-h-[min(90dvh,640px)] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
      >
        <div className="shrink-0 px-4 py-3 border-b border-slate-100 flex items-center gap-2">
          <h2 className="text-sm font-bold text-slate-900 flex-1">Paramètres des algos</h2>
          <button
            type="button"
            title="Réinitialiser les défauts"
            onClick={resetDefaults}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="size-3.5" />
            Défauts
          </button>
          <button
            type="button"
            title="Fermer"
            onClick={closeAndSave}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="shrink-0 px-4 pt-3 flex gap-1">
          {(
            [
              ['TS', 'Tabou', 'text-blue-700 border-blue-200 bg-blue-50'],
              ['GA', 'Génétique', 'text-emerald-700 border-emerald-200 bg-emerald-50'],
              ['ACO', 'Fourmis', 'text-orange-700 border-orange-200 bg-orange-50'],
            ] as const
          ).map(([k, label, active]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-bold transition ${
                tab === k ? active : 'border-transparent text-slate-500 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
          <p className="text-[11px] text-slate-500 leading-snug">
            Les changements sont enregistrés <span className="font-semibold">au fur et à mesure</span>. Pour
            voir l’effet, relance la simulation (Recalculer).
          </p>

          {tab === 'TS' && (
            <>
              <ParamSlider
                label="Taille liste tabou"
                hint="Mémoire des mouvements interdits"
                value={draft.ts.tabuSize}
                min={2}
                max={80}
                step={1}
                onChange={(v) => patch((d) => ({ ...d, ts: { ...d.ts, tabuSize: v } }))}
              />
              <ParamSlider
                label="Candidats / itération"
                hint="Voisins évalués à chaque pas (plus = plus fort)"
                value={draft.ts.candidateCount}
                min={4}
                max={80}
                step={1}
                onChange={(v) => patch((d) => ({ ...d, ts: { ...d.ts, candidateCount: v } }))}
              />
            </>
          )}

          {tab === 'GA' && (
            <>
              <ParamSlider
                label="Taille population"
                hint="Individus scorés par génération"
                value={draft.ga.popSize}
                min={4}
                max={64}
                step={1}
                onChange={(v) => patch((d) => ({ ...d, ga: { ...d.ga, popSize: v } }))}
              />
              <ParamSlider
                label="Élites"
                hint="Meilleurs conservés sans mutation"
                value={draft.ga.eliteCount}
                min={1}
                max={Math.max(1, Math.floor(draft.ga.popSize / 2))}
                step={1}
                onChange={(v) => patch((d) => ({ ...d, ga: { ...d.ga, eliteCount: v } }))}
              />
              <ParamSlider
                label="Taille tournoi"
                hint="Pression de sélection"
                value={draft.ga.tournamentSize}
                min={2}
                max={10}
                step={1}
                onChange={(v) => patch((d) => ({ ...d, ga: { ...d.ga, tournamentSize: v } }))}
              />
              <ParamSlider
                label="Mutation %"
                hint="Proba de changer créneau / salle"
                value={Math.round(draft.ga.mutation * 100)}
                min={1}
                max={50}
                step={1}
                display={`${Math.round(draft.ga.mutation * 100)} %`}
                onChange={(v) => patch((d) => ({ ...d, ga: { ...d.ga, mutation: v / 100 } }))}
              />
            </>
          )}

          {tab === 'ACO' && (
            <>
              <ParamSlider
                label="Fourmis / itération"
                hint="Solutions construites chaque tour"
                value={draft.aco.ants}
                min={2}
                max={48}
                step={1}
                onChange={(v) => patch((d) => ({ ...d, aco: { ...d.aco, ants: v } }))}
              />
              <ParamSlider
                label="Évaporation %"
                hint="Oubli des phéromones (ρ)"
                value={Math.round(draft.aco.evaporation * 100)}
                min={2}
                max={60}
                step={1}
                display={`${Math.round(draft.aco.evaporation * 100)} %`}
                onChange={(v) => patch((d) => ({ ...d, aco: { ...d.aco, evaporation: v / 100 } }))}
              />
              <ParamSlider
                label="Alpha (τ)"
                hint="Poids des phéromones"
                value={draft.aco.alpha}
                min={0.1}
                max={5}
                step={0.1}
                onChange={(v) => patch((d) => ({ ...d, aco: { ...d.aco, alpha: v } }))}
              />
              <ParamSlider
                label="Beta (η)"
                hint="Poids de l’heuristique"
                value={draft.aco.beta}
                min={0.1}
                max={5}
                step={0.1}
                onChange={(v) => patch((d) => ({ ...d, aco: { ...d.aco, beta: v } }))}
              />
            </>
          )}
        </div>

        <div className="shrink-0 px-4 py-3 border-t border-slate-100 flex gap-2">
          <button
            type="button"
            onClick={closeAndSave}
            className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Fermer
          </button>
          {onApplyAndRestart ? (
            <button
              type="button"
              onClick={restart}
              className="flex-1 rounded-xl bg-teal-700 hover:bg-teal-800 py-2.5 text-sm font-semibold text-white"
            >
              Appliquer & recalculer
            </button>
          ) : (
            <button
              type="button"
              onClick={closeAndSave}
              className="flex-1 rounded-xl bg-teal-700 hover:bg-teal-800 py-2.5 text-sm font-semibold text-white"
            >
              OK
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ParamSlider({
  label,
  hint,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <span className="text-xs font-semibold text-slate-800">{label}</span>
        <span className="text-sm font-bold tabular-nums text-teal-800">{display ?? value}</span>
      </div>
      <p className="text-[10px] text-slate-500 mb-2">{hint}</p>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-teal-700"
      />
    </label>
  );
}
