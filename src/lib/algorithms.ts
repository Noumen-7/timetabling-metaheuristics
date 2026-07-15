import {
  type AlgoViz,
  type Lesson,
  type Rng,
  type Snapshot,
  type AcoAntStep,
  type TabuCandidateViz,
  type VizMove,
  TOTAL_SLOTS,
  cloneLessons,
  evaluate,
  randomSolution,
} from './problem';

/** Ancien budget de référence (valeurs par défaut historiques) */
export const STEP_EVAL_BUDGET = 16;

export type TabuParams = {
  tabuSize: number;
  candidateCount: number;
};

export type GeneticParams = {
  popSize: number;
  eliteCount: number;
  tournamentSize: number;
  /** Proba de mutation par gène (0–1) */
  mutation: number;
};

export type AntParams = {
  ants: number;
  evaporation: number;
  alpha: number;
  beta: number;
};

export type AlgoParams = {
  ts: TabuParams;
  ga: GeneticParams;
  aco: AntParams;
};

export const DEFAULT_ALGO_PARAMS: AlgoParams = {
  ts: {
    tabuSize: 12,
    candidateCount: 12,
  },
  ga: {
    popSize: 16,
    eliteCount: 2,
    tournamentSize: 3,
    mutation: 0.1,
  },
  aco: {
    ants: 16,
    evaporation: 0.15,
    alpha: 1,
    beta: 2,
  },
};

export function clampAlgoParams(p: AlgoParams): AlgoParams {
  const pop = Math.max(4, Math.min(64, Math.round(p.ga.popSize)));
  const elite = Math.max(1, Math.min(Math.floor(pop / 2), Math.round(p.ga.eliteCount)));
  return {
    ts: {
      tabuSize: Math.max(2, Math.min(80, Math.round(p.ts.tabuSize))),
      candidateCount: Math.max(4, Math.min(80, Math.round(p.ts.candidateCount))),
    },
    ga: {
      popSize: pop,
      eliteCount: elite,
      tournamentSize: Math.max(2, Math.min(10, Math.round(p.ga.tournamentSize))),
      mutation: Math.max(0.01, Math.min(0.5, p.ga.mutation)),
    },
    aco: {
      ants: Math.max(2, Math.min(48, Math.round(p.aco.ants))),
      evaporation: Math.max(0.02, Math.min(0.6, p.aco.evaporation)),
      alpha: Math.max(0.1, Math.min(5, p.aco.alpha)),
      beta: Math.max(0.1, Math.min(5, p.aco.beta)),
    },
  };
}

export interface AlgoRunner {
  readonly name: string;
  readonly short: 'TS' | 'GA' | 'ACO';
  readonly color: string;
  snapshot(note?: string, viz?: AlgoViz): Snapshot;
  step(): Snapshot;
}

function normalizeHeat(values: number[]): number[] {
  const max = Math.max(...values, 1e-9);
  return values.map((v) => v / max);
}

const ACO_TRAIL_STEPS = 8;

/** Recherche Tabou : meilleur voisin non-tabou (+ aspiration) */
export class TabuRunner implements AlgoRunner {
  readonly name = 'Recherche Tabou';
  readonly short = 'TS' as const;
  readonly color = '#2563eb';

  private current: Lesson[];
  private best: Lesson[];
  private bestScore: number;
  private iteration = 0;
  private tabu: string[] = [];
  private readonly tabuSize: number;
  private readonly candidateCount: number;
  private done = false;

  constructor(
    courses: Omit<Lesson, 'slot' | 'room'>[],
    private nbClasses: number,
    private nbRooms: number,
    private maxIter: number,
    private rng: Rng,
    params: TabuParams = DEFAULT_ALGO_PARAMS.ts
  ) {
    this.tabuSize = params.tabuSize;
    this.candidateCount = params.candidateCount;
    this.current = randomSolution(courses, nbRooms, rng);
    this.best = cloneLessons(this.current);
    this.bestScore = evaluate(this.best, nbClasses).score;
  }

  snapshot(note = 'Départ', viz?: AlgoViz): Snapshot {
    const ev = evaluate(this.best, this.nbClasses);
    return {
      iteration: this.iteration,
      score: ev.score,
      hard: ev.hard,
      soft: ev.soft,
      solution: cloneLessons(this.best),
      done: this.done,
      note,
      viz,
    };
  }

  step(): Snapshot {
    if (this.done || this.iteration >= this.maxIter) {
      this.done = true;
      return this.snapshot('Terminé');
    }

    this.iteration += 1;

    type Candidate = {
      solution: Lesson[];
      score: number;
      key: string;
      idx: number;
      kind: 'créneau' | 'salle';
      aspiration: boolean;
      tabu: boolean;
      fromSlot: number;
      fromRoom: number;
    };

    const candidates: Candidate[] = [];
    let bestCand: Candidate | null = null;
    const n = this.current.length;

    for (let c = 0; c < this.candidateCount; c++) {
      const neighbor = cloneLessons(this.current);
      const idx = Math.floor(this.rng() * n);
      const fromSlot = this.current[idx].slot;
      const fromRoom = this.current[idx].room;
      const moveSlot = this.rng() < 0.5;
      if (moveSlot) neighbor[idx].slot = Math.floor(this.rng() * TOTAL_SLOTS);
      else neighbor[idx].room = Math.floor(this.rng() * this.nbRooms);

      const key = `${idx}-${neighbor[idx].slot}-${neighbor[idx].room}`;
      const score = evaluate(neighbor, this.nbClasses).score;
      const aspiration = score < this.bestScore;
      const isTabu = this.tabu.includes(key);
      const forbidden = isTabu && !aspiration;

      const cand: Candidate = {
        solution: neighbor,
        score,
        key,
        idx,
        kind: moveSlot ? 'créneau' : 'salle',
        aspiration,
        tabu: isTabu,
        fromSlot,
        fromRoom,
      };
      candidates.push(cand);
      if (forbidden) continue;

      if (!bestCand || score < bestCand.score) bestCand = cand;
    }

    let note: string;
    let narrative: string;
    let move: VizMove | null = null;
    const chosenKey = bestCand?.key ?? null;

    if (!bestCand) {
      note = 'Aucun voisin admissible (voisinage tabou)';
      narrative = 'Tous les candidats sont tabou — aucun déplacement ce tour.';
    } else {
      this.current = bestCand.solution;
      this.tabu.push(bestCand.key);
      if (this.tabu.length > this.tabuSize) this.tabu.shift();

      note = `Meilleur voisin · cours #${bestCand.idx} · ${bestCand.kind} · ${this.candidateCount} cand.`;
      if (bestCand.aspiration) note += ' · aspiration';
      if (bestCand.score < this.bestScore) {
        this.best = cloneLessons(bestCand.solution);
        this.bestScore = bestCand.score;
        note += ' · nouveau meilleur';
      }

      const lesson = bestCand.solution[bestCand.idx];
      move = {
        lessonId: lesson.id,
        fromSlot: bestCand.fromSlot,
        fromRoom: bestCand.fromRoom,
        toSlot: lesson.slot,
        toRoom: lesson.room,
        kind: bestCand.kind,
      };

      const refused = candidates.filter((c) => c.tabu && !c.aspiration).length;
      narrative = `Tabou explore ${candidates.length} voisins → refuse ${refused} tabou → accepte cours #${bestCand.idx} (${bestCand.kind})${bestCand.aspiration ? ' · aspiration' : ''}.`;
    }

    const candViz: TabuCandidateViz[] = candidates.map((c) => ({
      idx: c.idx,
      kind: c.kind,
      score: c.score,
      tabu: c.tabu,
      aspiration: c.aspiration,
      chosen: c.key === chosenKey,
    }));

    const viz: AlgoViz = {
      narrative,
      tabu: { candidates: candViz, move },
    };

    if (this.iteration >= this.maxIter) this.done = true;
    const evBest = evaluate(this.best, this.nbClasses);
    return {
      iteration: this.iteration,
      score: evBest.score,
      hard: evBest.hard,
      soft: evBest.soft,
      solution: cloneLessons(this.current),
      done: this.done,
      note,
      viz,
    };
  }
}

/** Algorithme génétique : tournoi + élitisme, une génération = une itération */
export class GeneticRunner implements AlgoRunner {
  readonly name = 'Algorithme Génétique';
  readonly short = 'GA' as const;
  readonly color = '#059669';

  private population: Lesson[][];
  private best: Lesson[];
  private bestScore: number;
  private iteration = 0;
  private done = false;
  private readonly popSize: number;
  private readonly eliteCount: number;
  private readonly tournamentSize: number;
  private readonly mutation: number;

  constructor(
    courses: Omit<Lesson, 'slot' | 'room'>[],
    private nbClasses: number,
    private nbRooms: number,
    private maxIter: number,
    private rng: Rng,
    params: GeneticParams = DEFAULT_ALGO_PARAMS.ga
  ) {
    this.popSize = params.popSize;
    this.eliteCount = Math.min(params.eliteCount, Math.max(1, Math.floor(params.popSize / 2)));
    this.tournamentSize = params.tournamentSize;
    this.mutation = params.mutation;
    this.population = Array.from({ length: this.popSize }, () =>
      randomSolution(courses, nbRooms, rng)
    );
    const scored = this.population.map((ind) => evaluate(ind, nbClasses).score);
    const bestIdx = scored.indexOf(Math.min(...scored));
    this.best = cloneLessons(this.population[bestIdx]);
    this.bestScore = scored[bestIdx];
  }

  snapshot(note = 'Départ', viz?: AlgoViz): Snapshot {
    const ev = evaluate(this.best, this.nbClasses);
    return {
      iteration: this.iteration,
      score: ev.score,
      hard: ev.hard,
      soft: ev.soft,
      solution: cloneLessons(this.best),
      done: this.done,
      note,
      viz,
    };
  }

  private tournament(scores: number[]): number {
    let winner = Math.floor(this.rng() * this.popSize);
    for (let t = 1; t < this.tournamentSize; t++) {
      const challenger = Math.floor(this.rng() * this.popSize);
      if (scores[challenger] < scores[winner]) winner = challenger;
    }
    return winner;
  }

  step(): Snapshot {
    if (this.done || this.iteration >= this.maxIter) {
      this.done = true;
      return this.snapshot('Terminé');
    }

    this.iteration += 1;
    const scores = this.population.map((ind) => evaluate(ind, this.nbClasses).score);
    const ranked = scores
      .map((score, index) => ({ score, index }))
      .sort((a, b) => a.score - b.score);

    if (ranked[0].score < this.bestScore) {
      this.bestScore = ranked[0].score;
      this.best = cloneLessons(this.population[ranked[0].index]);
    }

    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const next: Lesson[][] = [];
    for (let e = 0; e < this.eliteCount; e++) {
      next.push(cloneLessons(this.population[ranked[e].index]));
    }

    while (next.length < this.popSize) {
      const p1 = this.population[this.tournament(scores)];
      const p2 = this.population[this.tournament(scores)];
      const cut = Math.floor(this.rng() * p1.length);
      const child = p1.map((lesson, i) => ({ ...(i < cut ? lesson : p2[i]) }));
      for (const lesson of child) {
        if (this.rng() < this.mutation) lesson.slot = Math.floor(this.rng() * TOTAL_SLOTS);
        if (this.rng() < this.mutation) lesson.room = Math.floor(this.rng() * this.nbRooms);
      }
      next.push(child);
    }
    this.population = next;

    const viz: AlgoViz = {
      narrative: `GA · génération ${this.iteration} : pop ${this.popSize}, ${this.eliteCount} élites, tournoi→croisement→mutation · elite=${this.bestScore} · avg=${avg}.`,
      ga: {
        scores: [...scores].sort((a, b) => a - b),
        eliteCount: this.eliteCount,
        bestScore: this.bestScore,
        avgScore: avg,
      },
    };

    if (this.iteration >= this.maxIter) this.done = true;
    return this.snapshot(
      `Génération ${this.iteration} · pop ${this.popSize} · elite=${this.bestScore} · avg=${avg}`,
      viz
    );
  }
}

/** Colonies de fourmis : construction probabiliste τ^α · η^β */
export class AntRunner implements AlgoRunner {
  readonly name = 'Colonies de Fourmis';
  readonly short = 'ACO' as const;
  readonly color = '#ea580c';

  private pherSlot: number[][];
  private pherRoom: number[][];
  private best: Lesson[];
  private bestScore = Infinity;
  private iteration = 0;
  private done = false;
  private readonly ants: number;
  private readonly evaporation: number;
  private readonly alpha: number;
  private readonly beta: number;

  constructor(
    private courses: Omit<Lesson, 'slot' | 'room'>[],
    private nbClasses: number,
    private nbRooms: number,
    private maxIter: number,
    private rng: Rng,
    params: AntParams = DEFAULT_ALGO_PARAMS.aco
  ) {
    this.ants = params.ants;
    this.evaporation = params.evaporation;
    this.alpha = params.alpha;
    this.beta = params.beta;
    const n = courses.length;
    this.pherSlot = Array.from({ length: n }, () => Array(TOTAL_SLOTS).fill(1));
    this.pherRoom = Array.from({ length: n }, () => Array(nbRooms).fill(1));
    this.best = randomSolution(courses, nbRooms, rng);
    this.bestScore = evaluate(this.best, nbClasses).score;
  }

  snapshot(note = 'Départ', viz?: AlgoViz): Snapshot {
    const ev = evaluate(this.best, this.nbClasses);
    return {
      iteration: this.iteration,
      score: ev.score,
      hard: ev.hard,
      soft: ev.soft,
      solution: cloneLessons(this.best),
      done: this.done,
      note,
      viz,
    };
  }

  private pick(weights: number[]): number {
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum <= 0) return Math.floor(this.rng() * weights.length);
    let r = this.rng() * sum;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) return i;
    }
    return weights.length - 1;
  }

  private buildSolution(recordTrail = false): { sol: Lesson[]; steps: AcoAntStep[] } {
    const slotLoad = new Array(TOTAL_SLOTS).fill(0);
    const roomLoad = Array.from({ length: TOTAL_SLOTS }, () => new Array(this.nbRooms).fill(0));
    const classAt = Array.from({ length: TOTAL_SLOTS }, () => new Set<number>());
    const teacherAt = Array.from({ length: TOTAL_SLOTS }, () => new Set<number>());

    const sol: Lesson[] = [];
    const steps: AcoAntStep[] = [];

    for (let i = 0; i < this.courses.length; i++) {
      const course = this.courses[i];
      const rawSlotTau = this.pherSlot[i];
      const slotEtas = new Array(TOTAL_SLOTS);
      const slotWeights = new Array(TOTAL_SLOTS);

      for (let s = 0; s < TOTAL_SLOTS; s++) {
        let conflicts = 0;
        if (classAt[s].has(course.classId)) conflicts += 1;
        if (teacherAt[s].has(course.teacherId)) conflicts += 1;
        const eta = 1 / (1 + slotLoad[s] + conflicts * 3);
        slotEtas[s] = eta;
        slotWeights[s] = Math.pow(rawSlotTau[s], this.alpha) * Math.pow(eta, this.beta);
      }
      const slot = this.pick(slotWeights);

      const rawRoomTau = this.pherRoom[i];
      const roomEtas = new Array(this.nbRooms);
      const roomWeights = new Array(this.nbRooms);
      for (let r = 0; r < this.nbRooms; r++) {
        const eta = 1 / (1 + roomLoad[slot][r]);
        roomEtas[r] = eta;
        roomWeights[r] = Math.pow(rawRoomTau[r], this.alpha) * Math.pow(eta, this.beta);
      }
      const room = this.pick(roomWeights);

      if (recordTrail && steps.length < ACO_TRAIL_STEPS) {
        steps.push({
          courseIdx: i,
          slotTau: normalizeHeat(rawSlotTau.slice()),
          slotEta: normalizeHeat(slotEtas),
          slotWeight: normalizeHeat(slotWeights),
          chosenSlot: slot,
          roomTau: normalizeHeat(rawRoomTau.slice()),
          roomEta: normalizeHeat(roomEtas),
          roomWeight: normalizeHeat(roomWeights),
          chosenRoom: room,
        });
      }

      sol.push({ ...course, slot, room });
      slotLoad[slot] += 1;
      roomLoad[slot][room] += 1;
      classAt[slot].add(course.classId);
      teacherAt[slot].add(course.teacherId);
    }

    return { sol, steps };
  }

  private buildAcoViz(antTrail: AcoAntStep[], iterBest: number, depositIter: number): AlgoViz['aco'] {
    const bestById = new Map(this.best.map((l) => [l.id, l]));
    const courseSlotTau = this.courses.map((_, i) => normalizeHeat([...this.pherSlot[i]]));
    const courseRoomTau = this.courses.map((_, i) => normalizeHeat([...this.pherRoom[i]]));

    return {
      iterBest,
      bestScore: this.bestScore,
      depositIter,
      evaporationPct: Math.round(this.evaporation * 100),
      courses: this.courses.map((c) => ({
        id: c.id,
        classId: c.classId,
        teacherId: c.teacherId,
      })),
      focusCourseIdx: antTrail[0]?.courseIdx ?? 0,
      courseSlotTau,
      courseRoomTau,
      bestSlot: this.courses.map((c) => bestById.get(c.id)?.slot ?? 0),
      bestRoom: this.courses.map((c) => bestById.get(c.id)?.room ?? 0),
      antTrail: antTrail.slice(0, ACO_TRAIL_STEPS),
    };
  }

  /** Viz initiale (avant la 1re itération) */
  peekAcoViz(): AlgoViz['aco'] {
    return this.buildAcoViz([], this.bestScore, 0);
  }

  step(): Snapshot {
    if (this.done || this.iteration >= this.maxIter) {
      this.done = true;
      return this.snapshot('Terminé');
    }

    this.iteration += 1;
    const built: Lesson[][] = [];
    const scores: number[] = [];
    let iterBestIdx = 0;
    let demoTrail: AcoAntStep[] = [];

    for (let a = 0; a < this.ants; a++) {
      const { sol, steps } = this.buildSolution(a === 0);
      const score = evaluate(sol, this.nbClasses).score;
      built.push(sol);
      scores.push(score);
      if (a === 0) demoTrail = steps;
      if (score < scores[iterBestIdx]) iterBestIdx = a;
      if (score < this.bestScore) {
        this.bestScore = score;
        this.best = cloneLessons(sol);
      }
    }

    for (let i = 0; i < this.courses.length; i++) {
      for (let s = 0; s < TOTAL_SLOTS; s++) this.pherSlot[i][s] *= 1 - this.evaporation;
      for (let r = 0; r < this.nbRooms; r++) this.pherRoom[i][r] *= 1 - this.evaporation;
    }

    const depositIter = 800 / (scores[iterBestIdx] + 1);
    const depositBest = 1200 / (this.bestScore + 1);
    const reinforce = (sol: Lesson[], deposit: number) => {
      for (let i = 0; i < this.courses.length; i++) {
        this.pherSlot[i][sol[i].slot] += deposit;
        this.pherRoom[i][sol[i].room] += deposit;
      }
    };
    reinforce(built[iterBestIdx], depositIter);
    reinforce(this.best, depositBest);

    const acoViz = this.buildAcoViz(demoTrail, scores[iterBestIdx], depositIter);
    const viz: AlgoViz = {
      narrative: `Fourmi #1 a placé ${demoTrail.length} cours · dépôt +${depositIter.toFixed(1)} τ · évap. ${acoViz.evaporationPct}% · score it. ${scores[iterBestIdx]}.`,
      aco: acoViz,
    };

    if (this.iteration >= this.maxIter) this.done = true;
    return this.snapshot(
      `${this.ants} fourmis · dépôt τ · global=${this.bestScore} · it=${scores[iterBestIdx]}`,
      viz
    );
  }
}
