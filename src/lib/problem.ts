export const DAYS = 5;
export const SLOTS_PER_DAY = 6;
export const TOTAL_SLOTS = DAYS * SLOTS_PER_DAY;
/** 15 classes × 12 = 180 cours individuels (instance par défaut) */
export const LESSONS_PER_CLASS = 12;

/** Pondération du score affiché : score = Hard×HARD_W + Soft×SOFT_W */
export const HARD_W = 1000;
export const SOFT_W = 10;

export const DAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'];
export const HOUR_LABELS = ['08h', '09h', '10h', '11h', '13h', '14h'];

export type Lesson = {
  id: number;
  classId: number;
  teacherId: number;
  slot: number;
  room: number;
};

export type EvalDetail = {
  score: number;
  hard: number;
  soft: number;
};

export type Snapshot = {
  iteration: number;
  score: number;
  hard: number;
  soft: number;
  solution: Lesson[];
  done: boolean;
  note: string;
  /** Données pour le panneau d’immersion (mécanisme live) */
  viz?: AlgoViz;
};

export type TabuCandidateViz = {
  idx: number;
  kind: 'créneau' | 'salle';
  score: number;
  tabu: boolean;
  aspiration: boolean;
  chosen: boolean;
};

export type VizMove = {
  lessonId: number;
  fromSlot: number;
  fromRoom: number;
  toSlot: number;
  toRoom: number;
  kind: 'créneau' | 'salle';
};

export type AlgoViz = {
  narrative: string;
  tabu?: {
    candidates: TabuCandidateViz[];
    move: VizMove | null;
  };
  ga?: {
    scores: number[];
    eliteCount: number;
    bestScore: number;
    avgScore: number;
  };
  aco?: {
    iterBest: number;
    bestScore: number;
    depositIter: number;
    evaporationPct: number;
    /** Métadonnées cours (ordre = index dans les tableaux ci-dessous) */
    courses: { id: number; classId: number; teacherId: number }[];
    /** Cours suggéré au chargement (suit la fourmi démo) */
    focusCourseIdx: number;
    /** τ normalisé 0..1 par cours × créneau / salle (après dépôt) */
    courseSlotTau: number[][];
    courseRoomTau: number[][];
    /** Placement dans la meilleure solution globale */
    bestSlot: number[];
    bestRoom: number[];
    /** Premiers pas de construction de la fourmi #1 (démo) */
    antTrail: AcoAntStep[];
  };
};

/** Un pas de construction ACO pour un cours donné */
export type AcoAntStep = {
  courseIdx: number;
  slotTau: number[];
  slotEta: number[];
  slotWeight: number[];
  chosenSlot: number;
  roomTau: number[];
  roomEta: number[];
  roomWeight: number[];
  chosenRoom: number;
};

export type Rng = () => number;

export function createRng(seed: number): Rng {
  let s = seed >>> 0 || 1;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function cloneLessons(lessons: Lesson[]): Lesson[] {
  return lessons.map((l) => ({ ...l }));
}

export function createCourses(nbClasses: number, nbTeachers: number, rng: Rng): Omit<Lesson, 'slot' | 'room'>[] {
  const courses: Omit<Lesson, 'slot' | 'room'>[] = [];
  let id = 0;
  for (let c = 0; c < nbClasses; c++) {
    for (let i = 0; i < LESSONS_PER_CLASS; i++) {
      courses.push({
        id: id++,
        classId: c,
        teacherId: Math.floor(rng() * nbTeachers),
      });
    }
  }
  return courses;
}

export function randomSolution(
  courses: Omit<Lesson, 'slot' | 'room'>[],
  nbRooms: number,
  rng: Rng
): Lesson[] {
  return courses.map((c) => ({
    ...c,
    slot: Math.floor(rng() * TOTAL_SLOTS),
    room: Math.floor(rng() * nbRooms),
  }));
}

export function evaluate(solution: Lesson[], nbClasses: number, hardW = HARD_W, softW = SOFT_W): EvalDetail {
  let hard = 0;
  let soft = 0;

  // Une passe : grouper par créneau (évite solution.filter × TOTAL_SLOTS)
  const bySlot: Lesson[][] = Array.from({ length: TOTAL_SLOTS }, () => []);
  const slotsByClass: number[][] = Array.from({ length: nbClasses }, () => []);
  for (const l of solution) {
    bySlot[l.slot].push(l);
    if (l.classId >= 0 && l.classId < nbClasses) slotsByClass[l.classId].push(l.slot);
  }

  for (let slot = 0; slot < TOTAL_SLOTS; slot++) {
    const inSlot = bySlot[slot];
    if (inSlot.length < 2) continue;
    const teachers = new Set<number>();
    const classes = new Set<number>();
    const rooms = new Set<number>();
    for (const l of inSlot) {
      if (teachers.has(l.teacherId)) hard += 1;
      else teachers.add(l.teacherId);
      if (classes.has(l.classId)) hard += 1;
      else classes.add(l.classId);
      if (rooms.has(l.room)) hard += 1;
      else rooms.add(l.room);
    }
  }

  for (let c = 0; c < nbClasses; c++) {
    const slots = slotsByClass[c];
    if (slots.length < 2) continue;
    // Grouper par jour via tri des heures
    const byDay: number[][] = Array.from({ length: DAYS }, () => []);
    for (const slot of slots) {
      byDay[Math.floor(slot / SLOTS_PER_DAY)].push(slot % SLOTS_PER_DAY);
    }
    for (let day = 0; day < DAYS; day++) {
      const hours = byDay[day];
      if (hours.length < 2) continue;
      hours.sort((a, b) => a - b);
      for (let i = 0; i < hours.length - 1; i++) {
        const gap = hours[i + 1] - hours[i] - 1;
        if (gap > 0) soft += gap;
      }
    }
  }

  return { score: hard * hardW + soft * softW, hard, soft };
}

export type ConflictInfo = {
  conflictIds: Set<number>;
  reasons: Map<number, string[]>;
  hardTeacher: number;
  hardClass: number;
  hardRoom: number;
  softGaps: number;
};

export function analyzeConflicts(solution: Lesson[], nbClasses: number): ConflictInfo {
  const conflictIds = new Set<number>();
  const reasons = new Map<number, string[]>();
  let hardTeacher = 0;
  let hardClass = 0;
  let hardRoom = 0;
  let softGaps = 0;

  const push = (id: number, reason: string) => {
    conflictIds.add(id);
    const list = reasons.get(id) ?? [];
    if (!list.includes(reason)) list.push(reason);
    reasons.set(id, list);
  };

  for (let slot = 0; slot < TOTAL_SLOTS; slot++) {
    const day = DAY_LABELS[Math.floor(slot / SLOTS_PER_DAY)];
    const hour = HOUR_LABELS[slot % SLOTS_PER_DAY];
    const label = `${day} ${hour}`;
    const inSlot = solution.filter((l) => l.slot === slot);

    const byTeacher = new Map<number, Lesson[]>();
    const byClass = new Map<number, Lesson[]>();
    const byRoom = new Map<number, Lesson[]>();
    for (const l of inSlot) {
      byTeacher.set(l.teacherId, [...(byTeacher.get(l.teacherId) ?? []), l]);
      byClass.set(l.classId, [...(byClass.get(l.classId) ?? []), l]);
      byRoom.set(l.room, [...(byRoom.get(l.room) ?? []), l]);
    }

    for (const [tid, list] of byTeacher) {
      if (list.length > 1) {
        hardTeacher += list.length - 1;
        list.forEach((l) => push(l.id, `Prof P${String(tid + 1).padStart(2, '0')} en double · ${label}`));
      }
    }
    for (const [cid, list] of byClass) {
      if (list.length > 1) {
        hardClass += list.length - 1;
        list.forEach((l) => push(l.id, `Classe C${String(cid + 1).padStart(2, '0')} en double · ${label}`));
      }
    }
    for (const [rid, list] of byRoom) {
      if (list.length > 1) {
        hardRoom += list.length - 1;
        list.forEach((l) => push(l.id, `Salle S${String(rid + 1).padStart(2, '0')} en double · ${label}`));
      }
    }
  }

  for (let c = 0; c < nbClasses; c++) {
    const ofClass = solution.filter((l) => l.classId === c);
    for (let day = 0; day < DAYS; day++) {
      const hours = ofClass
        .filter((l) => Math.floor(l.slot / SLOTS_PER_DAY) === day)
        .map((l) => l.slot % SLOTS_PER_DAY)
        .sort((a, b) => a - b);
      for (let i = 0; i < hours.length - 1; i++) {
        const gap = hours[i + 1] - hours[i] - 1;
        if (gap > 0) softGaps += gap;
      }
    }
  }

  return { conflictIds, reasons, hardTeacher, hardClass, hardRoom, softGaps };
}

export function changedLessonIds(prev: Lesson[] | null, next: Lesson[]): Set<number> {
  const changed = new Set<number>();
  if (!prev) return changed;
  const map = new Map(prev.map((l) => [l.id, l]));
  for (const l of next) {
    const p = map.get(l.id);
    if (!p || p.slot !== l.slot || p.room !== l.room) changed.add(l.id);
  }
  return changed;
}

/** Créneaux vides qui sont des « trous » soft pour une classe (entre deux cours du même jour) */
export function softGapSlotsForClass(solution: Lesson[], classId: number): Set<number> {
  const gaps = new Set<number>();
  const ofClass = solution.filter((l) => l.classId === classId);
  for (let day = 0; day < DAYS; day++) {
    const hours = ofClass
      .filter((l) => Math.floor(l.slot / SLOTS_PER_DAY) === day)
      .map((l) => l.slot % SLOTS_PER_DAY)
      .sort((a, b) => a - b);
    for (let i = 0; i < hours.length - 1; i++) {
      for (let h = hours[i] + 1; h < hours[i + 1]; h++) {
        gaps.add(day * SLOTS_PER_DAY + h);
      }
    }
  }
  return gaps;
}

/** Cours bordant un trou soft (pour mise en évidence ambre) */
export function softGapLessonIds(solution: Lesson[], nbClasses: number): Set<number> {
  const ids = new Set<number>();
  for (let c = 0; c < nbClasses; c++) {
    const ofClass = solution.filter((l) => l.classId === c);
    for (let day = 0; day < DAYS; day++) {
      const dayLessons = ofClass
        .filter((l) => Math.floor(l.slot / SLOTS_PER_DAY) === day)
        .sort((a, b) => (a.slot % SLOTS_PER_DAY) - (b.slot % SLOTS_PER_DAY));
      for (let i = 0; i < dayLessons.length - 1; i++) {
        const ha = dayLessons[i].slot % SLOTS_PER_DAY;
        const hb = dayLessons[i + 1].slot % SLOTS_PER_DAY;
        if (hb - ha > 1) {
          ids.add(dayLessons[i].id);
          ids.add(dayLessons[i + 1].id);
        }
      }
    }
  }
  return ids;
}

export type ViewMode = 'class' | 'teacher' | 'room';

export function filterLessons(solution: Lesson[], mode: ViewMode, id: number): Lesson[] {
  if (mode === 'class') return solution.filter((l) => l.classId === id);
  if (mode === 'teacher') return solution.filter((l) => l.teacherId === id);
  return solution.filter((l) => l.room === id);
}

/** Diagnostic de conception de l’instance (avant résolution) */
export type DesignIssue = {
  level: 'error' | 'warn' | 'info';
  category: 'classes' | 'salles' | 'profs' | 'charge';
  title: string;
  detail: string;
};

export type DesignReport = {
  issues: DesignIssue[];
  canLaunch: boolean;
  totalLessons: number;
  roomCapacity: number;
  teacherCapacity: number;
  avgLessonsPerSlot: number;
  avgTeacherLoad: number;
  roomFill: number;
  teacherFill: number;
};

/**
 * Bornes et alertes basées sur le modèle :
 * - un créneau = 1 cours max par classe / prof / salle
 * - capacité salles = nbRooms × TOTAL_SLOTS
 * - capacité profs = nbTeachers × TOTAL_SLOTS
 * - chaque classe demande LESSONS_PER_CLASS cours
 */
export function analyzeProblemDesign(
  nbClasses: number,
  nbTeachers: number,
  nbRooms: number
): DesignReport {
  const totalLessons = nbClasses * LESSONS_PER_CLASS;
  const roomCapacity = nbRooms * TOTAL_SLOTS;
  const teacherCapacity = nbTeachers * TOTAL_SLOTS;
  const avgLessonsPerSlot = totalLessons / TOTAL_SLOTS;
  const avgTeacherLoad = totalLessons / Math.max(1, nbTeachers);
  const roomFill = roomCapacity > 0 ? totalLessons / roomCapacity : Infinity;
  const teacherFill = teacherCapacity > 0 ? totalLessons / teacherCapacity : Infinity;
  const issues: DesignIssue[] = [];

  // ——— Classes ———
  if (LESSONS_PER_CLASS > TOTAL_SLOTS) {
    issues.push({
      level: 'error',
      category: 'classes',
      title: 'Trop de cours par classe',
      detail: `Chaque classe a ${LESSONS_PER_CLASS} cours pour seulement ${TOTAL_SLOTS} créneaux : une classe ne peut pas avoir deux cours au même moment.`,
    });
  } else if (LESSONS_PER_CLASS > TOTAL_SLOTS * 0.7) {
    issues.push({
      level: 'warn',
      category: 'classes',
      title: 'Emploi du temps de classe très chargé',
      detail: `${LESSONS_PER_CLASS}/${TOTAL_SLOTS} créneaux utilisés par classe : peu de marge pour éviter les trous (pénalité soft).`,
    });
  }

  if (nbClasses >= 6 && nbRooms <= 2) {
    issues.push({
      level: 'warn',
      category: 'classes',
      title: 'Beaucoup de classes, peu de salles',
      detail: `${nbClasses} classes pour ${nbRooms} salle${nbRooms > 1 ? 's' : ''} : les cours doivent être fortement échelonnés, les conflits salle seront fréquents au départ.`,
    });
  }

  // ——— Salles ———
  if (nbRooms < 1) {
    issues.push({
      level: 'error',
      category: 'salles',
      title: 'Aucune salle',
      detail: 'Il faut au moins une salle pour placer les cours.',
    });
  } else if (totalLessons > roomCapacity) {
    issues.push({
      level: 'error',
      category: 'salles',
      title: 'Capacité salles insuffisante',
      detail: `${totalLessons} cours à placer, mais seulement ${roomCapacity} créneaux·salle (${nbRooms} × ${TOTAL_SLOTS}). Impossible sans chevauchement de salles.`,
    });
  } else if (roomFill >= 0.9) {
    issues.push({
      level: 'warn',
      category: 'salles',
      title: 'Salles saturées',
      detail: `Taux de remplissage ${(roomFill * 100).toFixed(0)}% (${totalLessons}/${roomCapacity}). Instance très tendue : Hard salle difficiles à éliminer.`,
    });
  } else if (roomFill >= 0.75) {
    issues.push({
      level: 'warn',
      category: 'salles',
      title: 'Charge salles élevée',
      detail: `Remplissage ${(roomFill * 100).toFixed(0)}% (${totalLessons}/${roomCapacity}). Prévoir davantage d’itérations ou plus de salles.`,
    });
  }

  if (nbRooms < nbClasses && totalLessons <= roomCapacity) {
    issues.push({
      level: 'info',
      category: 'salles',
      title: 'Moins de salles que de classes',
      detail: `${nbRooms} salle${nbRooms > 1 ? 's' : ''} pour ${nbClasses} classes : toutes les classes ne peuvent pas avoir cours en même temps (normal, mais plus de pression sur l’horaire).`,
    });
  }

  // Moyenne de cours par créneau vs salles disponibles
  if (avgLessonsPerSlot > nbRooms + 1e-9 && totalLessons <= roomCapacity) {
    // Ne devrait pas arriver si room capacity tient, sauf flottants
  } else if (avgLessonsPerSlot > nbRooms * 0.85 && totalLessons <= roomCapacity) {
    issues.push({
      level: 'info',
      category: 'salles',
      title: 'Pic moyen proche de la capacité',
      detail: `~${avgLessonsPerSlot.toFixed(1)} cours/créneau pour ${nbRooms} salle${nbRooms > 1 ? 's' : ''} : le planning doit rester bien équilibré.`,
    });
  }

  // ——— Profs ———
  if (nbTeachers < 1) {
    issues.push({
      level: 'error',
      category: 'profs',
      title: 'Aucun professeur',
      detail: 'Il faut au moins un enseignant.',
    });
  } else if (totalLessons > teacherCapacity) {
    issues.push({
      level: 'error',
      category: 'profs',
      title: 'Capacité professeurs insuffisante',
      detail: `${totalLessons} cours pour ${teacherCapacity} créneaux·prof max (${nbTeachers} × ${TOTAL_SLOTS}). Au moins un prof devra être doublé.`,
    });
  } else if (avgTeacherLoad > TOTAL_SLOTS * 0.85) {
    issues.push({
      level: 'warn',
      category: 'profs',
      title: 'Charge professeurs critique',
      detail: `~${avgTeacherLoad.toFixed(1)} cours/prof (max ${TOTAL_SLOTS}). Peu de marge : conflits prof très probables.`,
    });
  } else if (avgTeacherLoad > TOTAL_SLOTS * 0.65) {
    issues.push({
      level: 'warn',
      category: 'profs',
      title: 'Charge professeurs élevée',
      detail: `~${avgTeacherLoad.toFixed(1)} cours par professeur sur ${TOTAL_SLOTS} créneaux. Instance exigeante pour les métaheuristiques.`,
    });
  }

  if (nbTeachers < nbClasses) {
    issues.push({
      level: 'info',
      category: 'profs',
      title: 'Profs partagés entre classes',
      detail: `${nbTeachers} prof${nbTeachers > 1 ? 's' : ''} pour ${nbClasses} classes : les enseignants interviennent dans plusieurs classes (risque de collision d’emploi du temps).`,
    });
  }

  if (nbTeachers === 1 && nbClasses > 2) {
    issues.push({
      level: 'warn',
      category: 'profs',
      title: 'Un seul professeur',
      detail: `Un unique prof pour ${totalLessons} cours et ${nbClasses} classes : goulot d’étranglement majeur.`,
    });
  }

  // ——— Charge globale ———
  if (totalLessons === 0) {
    issues.push({
      level: 'error',
      category: 'charge',
      title: 'Aucun cours',
      detail: 'Augmentez le nombre de classes pour générer des cours.',
    });
  } else if (
    roomFill >= 0.7 &&
    teacherFill >= 0.7 &&
    !issues.some((i) => i.level === 'error')
  ) {
    issues.push({
      level: 'warn',
      category: 'charge',
      title: 'Instance dense (salles et profs)',
      detail: `Remplissage salles ${(roomFill * 100).toFixed(0)}% · profs ${(teacherFill * 100).toFixed(0)}%. Attendez-vous à des scores Hard élevés au départ.`,
    });
  }

  // Déduplique titres proches : garde le niveau le plus sévère déjà ordonné
  const canLaunch = !issues.some((i) => i.level === 'error');

  const order = { error: 0, warn: 1, info: 2 } as const;
  issues.sort((a, b) => order[a.level] - order[b.level] || a.category.localeCompare(b.category));

  return {
    issues,
    canLaunch,
    totalLessons,
    roomCapacity,
    teacherCapacity,
    avgLessonsPerSlot,
    avgTeacherLoad,
    roomFill: Number.isFinite(roomFill) ? roomFill : 1,
    teacherFill: Number.isFinite(teacherFill) ? teacherFill : 1,
  };
}
