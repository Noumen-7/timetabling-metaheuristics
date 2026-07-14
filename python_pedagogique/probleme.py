"""
Modèle du problème d'emploi du temps (version pédagogique).

Dans l'app TypeScript : src/lib/problem.ts
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Callable
import random

# ——— Constante du calendrier ———
JOURS = 5
CRENEAUX_PAR_JOUR = 6  # 08h…11h, 13h…14h
TOTAL_CRENEAUX = JOURS * CRENEAUX_PAR_JOUR  # 30
COURS_PAR_CLASSE = 12  # 15 classes × 12 = 180 cours (défaut app)

HARD_W = 1000  # poids d'un conflit hard
SOFT_W = 10  # poids d'un « trou » soft

JOUR_LABELS = ["Lun", "Mar", "Mer", "Jeu", "Ven"]
HEURE_LABELS = ["08h", "09h", "10h", "11h", "13h", "14h"]


@dataclass
class Cours:
    """Un cours à placer : classe + prof fixés, créneau + salle à choisir."""

    id: int
    classe: int
    prof: int
    creneau: int = 0  # 0 .. TOTAL_CRENEAUX-1
    salle: int = 0


@dataclass
class ScoreDetail:
    score: int  # Hard * HARD_W + Soft * SOFT_W  (à minimiser)
    hard: int
    soft: int


Rng = Callable[[], float]  # renvoie un float dans [0, 1)


def creer_rng(seed: int) -> Rng:
    """Générateur pseudo-aléatoire (comme createRng côté TS)."""
    r = random.Random(seed)

    def _next() -> float:
        return r.random()

    return _next


def creer_cours(nb_classes: int, nb_profs: int, rng: Rng) -> list[Cours]:
    """Génère la liste des cours (sans créneau/salle encore)."""
    cours: list[Cours] = []
    i = 0
    for c in range(nb_classes):
        for _ in range(COURS_PAR_CLASSE):
            cours.append(
                Cours(
                    id=i,
                    classe=c,
                    prof=int(rng() * nb_profs),
                )
            )
            i += 1
    return cours


def solution_aleatoire(cours: list[Cours], nb_salles: int, rng: Rng) -> list[Cours]:
    """Place chaque cours sur un créneau et une salle au hasard."""
    return [
        replace(
            c,
            creneau=int(rng() * TOTAL_CRENEAUX),
            salle=int(rng() * nb_salles),
        )
        for c in cours
    ]


def cloner(sol: list[Cours]) -> list[Cours]:
    return [replace(c) for c in sol]


def evaluer(solution: list[Cours], nb_classes: int) -> ScoreDetail:
    """
    Calcule le score d'un emploi du temps.

    Hard = conflits au même créneau :
      - même professeur deux fois
      - même classe deux fois
      - même salle deux fois

    Soft = trous dans la journée d'une classe
      (heures libres entre deux cours du même jour).

    score = hard * 1000 + soft * 10   ← à MINIMISER
    """
    hard = 0
    soft = 0

    # —— Hard : pour chaque créneau ——
    for slot in range(TOTAL_CRENEAUX):
        dans_ce_creneau = [c for c in solution if c.creneau == slot]
        profs_vus: set[int] = set()
        classes_vues: set[int] = set()
        salles_vues: set[int] = set()
        for c in dans_ce_creneau:
            if c.prof in profs_vus:
                hard += 1
            profs_vus.add(c.prof)
            if c.classe in classes_vues:
                hard += 1
            classes_vues.add(c.classe)
            if c.salle in salles_vues:
                hard += 1
            salles_vues.add(c.salle)

    # —— Soft : trous par classe / jour ——
    for classe in range(nb_classes):
        de_la_classe = [c for c in solution if c.classe == classe]
        for jour in range(JOURS):
            heures = sorted(
                c.creneau % CRENEAUX_PAR_JOUR
                for c in de_la_classe
                if c.creneau // CRENEAUX_PAR_JOUR == jour
            )
            for i in range(len(heures) - 1):
                trou = heures[i + 1] - heures[i] - 1
                if trou > 0:
                    soft += trou

    return ScoreDetail(score=hard * HARD_W + soft * SOFT_W, hard=hard, soft=soft)
