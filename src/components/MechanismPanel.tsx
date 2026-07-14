import { Fragment } from 'react';
import { DAY_LABELS, HOUR_LABELS, SLOTS_PER_DAY, type AlgoViz } from '../lib/problem';

/** Panneau mécanisme : lecture visuelle, texte minimal */
export function MechanismPanel({
  algo,
  viz,
  color,
}: {
  algo: 'TS' | 'GA' | 'ACO';
  viz?: AlgoViz;
  color: string;
}) {
  return (
    <div className="h-full min-h-0 rounded-xl border border-slate-200 bg-white p-2.5 flex flex-col overflow-hidden">
      <div className="shrink-0 flex items-center gap-2 mb-2">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
          {algo === 'TS' ? 'Voisinage' : algo === 'GA' ? 'Population' : 'Phéromones'}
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
          <AcoVisual data={viz.aco} />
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

function AcoVisual({ data }: { data: NonNullable<AlgoViz['aco']> }) {
  return (
    <div className="flex flex-col gap-2.5 h-full min-h-0">
      <div className="flex items-center gap-1 shrink-0">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className="size-2.5 rounded-full bg-orange-500 shrink-0"
            style={{ opacity: 0.25 + (i / 10) * 0.75 }}
          />
        ))}
      </div>

      <div
        className="grid gap-0.5 flex-1 min-h-[100px]"
        style={{ gridTemplateColumns: `1.15rem repeat(${DAY_LABELS.length}, minmax(0, 1fr))` }}
      >
        <div />
        {DAY_LABELS.map((d) => (
          <div key={d} className="text-[8px] text-center text-slate-400 font-bold">
            {d[0]}
          </div>
        ))}
        {Array.from({ length: SLOTS_PER_DAY }, (_, h) => (
          <Fragment key={h}>
            <div className="text-[7px] text-slate-400 self-center leading-none">{HOUR_LABELS[h]}</div>
            {DAY_LABELS.map((_, d) => {
              const slot = d * SLOTS_PER_DAY + h;
              const heat = data.slotHeat[slot] ?? 0;
              return (
                <div
                  key={`${d}-${h}`}
                  className="rounded-sm border border-orange-100 min-h-[12px]"
                  style={{ background: `rgba(234, 88, 12, ${0.08 + heat * 0.85})` }}
                  title={`${DAY_LABELS[d]} ${HOUR_LABELS[h]}`}
                />
              );
            })}
          </Fragment>
        ))}
      </div>

      <div className="flex gap-1 items-end h-8 shrink-0">
        {data.roomHeat.map((heat, r) => (
          <div
            key={r}
            className="flex-1 rounded-sm border border-orange-100"
            style={{
              height: `${Math.max(10, heat * 100)}%`,
              background: `rgba(234, 88, 12, ${0.15 + heat * 0.8})`,
            }}
            title={`S${r + 1}`}
          />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1.5 shrink-0">
        <MiniMetric label="tour" value={data.iterBest} accent="text-orange-700" />
        <MiniMetric label="best" value={data.bestScore} accent="text-amber-800" />
      </div>

      <Legend
        items={[
          { color: 'bg-orange-200', label: 'faible' },
          { color: 'bg-orange-600', label: 'fort' },
        ]}
      />
    </div>
  );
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
    <div className="shrink-0 flex flex-wrap gap-2 text-[9px] text-slate-500">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1">
          <span className={`size-2 rounded-sm ${it.color}`} />
          {it.label}
        </span>
      ))}
    </div>
  );
}
