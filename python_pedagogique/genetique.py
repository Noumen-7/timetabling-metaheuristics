"""
Algorithme génétique (version pédagogique).

Dans l'app : GeneticRunner

Idée en 4 phrases
-----------------
1. On maintient une population d'emplois du temps.
2. On note chacun (fitness = score, plus bas = meilleur).
3. Les bons parents font des enfants (croisement + mutation).
4. On garde les meilleurs intacts (élitisme).
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from probleme import (
    Cours,
    Rng,
    TOTAL_CRENEAUX,
    cloner,
    evaluer,
    solution_aleatoire,
)


@dataclass
class ParamsGA:
    taille_pop: int = 16
    nb_elites: int = 2
    taille_tournoi: int = 3
    mutation: float = 0.1  # proba de muter créneau / salle


class AlgorithmeGenetique:
    def __init__(
        self,
        cours: list[Cours],
        nb_classes: int,
        nb_salles: int,
        max_iter: int,
        rng: Rng,
        params: ParamsGA | None = None,
    ):
        self.nb_classes = nb_classes
        self.nb_salles = nb_salles
        self.max_iter = max_iter
        self.rng = rng
        self.params = params or ParamsGA()

        # Population initiale aléatoire
        self.population = [
            solution_aleatoire(cours, nb_salles, rng) for _ in range(self.params.taille_pop)
        ]

        scores = [evaluer(ind, nb_classes).score for ind in self.population]
        i_best = scores.index(min(scores))
        self.meilleure = cloner(self.population[i_best])
        self.meilleur_score = scores[i_best]
        self.iteration = 0

    def _tournoi(self, scores: list[int]) -> int:
        """Tire `taille_tournoi` individus, renvoie l'index du meilleur (score min)."""
        gagnant = int(self.rng() * self.params.taille_pop)
        for _ in range(1, self.params.taille_tournoi):
            rival = int(self.rng() * self.params.taille_pop)
            if scores[rival] < scores[gagnant]:
                gagnant = rival
        return gagnant

    def _croisement(self, p1: list[Cours], p2: list[Cours]) -> list[Cours]:
        """Croisement 1 point : début de p1 + fin de p2."""
        coupe = int(self.rng() * len(p1))
        enfant = []
        for i in range(len(p1)):
            source = p1 if i < coupe else p2
            enfant.append(replace(source[i]))
        return enfant

    def _muter(self, individu: list[Cours]) -> None:
        for cours in individu:
            if self.rng() < self.params.mutation:
                cours.creneau = int(self.rng() * TOTAL_CRENEAUX)
            if self.rng() < self.params.mutation:
                cours.salle = int(self.rng() * self.nb_salles)

    def etape(self) -> dict:
        """Une génération = une itération affichée dans l'app."""
        if self.iteration >= self.max_iter:
            return {"fini": True, "note": "Terminé"}

        self.iteration += 1
        scores = [evaluer(ind, self.nb_classes).score for ind in self.population]

        # Classement : index 0 = meilleur
        ordre = sorted(range(len(scores)), key=lambda i: scores[i])
        if scores[ordre[0]] < self.meilleur_score:
            self.meilleur_score = scores[ordre[0]]
            self.meilleure = cloner(self.population[ordre[0]])

        moyenne = round(sum(scores) / len(scores))

        # Nouvelle génération : d'abord les élites
        suivante: list[list[Cours]] = []
        for e in range(self.params.nb_elites):
            suivante.append(cloner(self.population[ordre[e]]))

        # Compléter par croisement + mutation
        while len(suivante) < self.params.taille_pop:
            p1 = self.population[self._tournoi(scores)]
            p2 = self.population[self._tournoi(scores)]
            enfant = self._croisement(p1, p2)
            self._muter(enfant)
            suivante.append(enfant)

        self.population = suivante
        # (Dans l'app, les enfants sont scorés au début de la génération suivante)

        detail = evaluer(self.meilleure, self.nb_classes)
        return {
            "fini": self.iteration >= self.max_iter,
            "iteration": self.iteration,
            "score": detail.score,
            "hard": detail.hard,
            "soft": detail.soft,
            "note": f"Génération {self.iteration} · elite={self.meilleur_score} · avg={moyenne}",
        }
