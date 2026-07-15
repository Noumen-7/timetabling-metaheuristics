"""
Colonies de fourmis — ACO (version pédagogique).

Dans l'app : AntRunner (+ panneau MechanismPanel « τ par cours »)

Idée en 4 phrases
-----------------
1. Chaque fourmi construit un EDT créneau par créneau (puis salle).
2. Le choix est guidé par τ (phéromone) et η (heuristique locale).
3. Les phéromones s'évaporent (on oublie un peu le passé).
4. On renforce les chemins des meilleures solutions (dépôt).

Point clé (illustration)
------------------------
τ n'est PAS une heatmap « emploi du temps global ».
C'est une mémoire *par cours* :
  pher_creneau[i][s] = « le cours i aime le créneau s »
  pher_salle[i][r]   = « le cours i aime la salle r »
Sommer tous les cours pour colorer le calendrier mélange tout et devient illisible —
d'où, dans l'app, le sélecteur d'un seul cours + la piste des 8 premiers placements.
"""

from __future__ import annotations

from dataclasses import dataclass
from probleme import (
    Cours,
    Rng,
    TOTAL_CRENEAUX,
    cloner,
    evaluer,
    solution_aleatoire,
)


@dataclass
class ParamsACO:
    nb_fourmis: int = 16
    evaporation: float = 0.15  # ρ
    alpha: float = 1.0  # poids de τ
    beta: float = 2.0  # poids de η


class ColoniesFourmis:
    def __init__(
        self,
        cours: list[Cours],
        nb_classes: int,
        nb_salles: int,
        max_iter: int,
        rng: Rng,
        params: ParamsACO | None = None,
    ):
        self.cours = cours  # modèle sans créneau/salle
        self.nb_classes = nb_classes
        self.nb_salles = nb_salles
        self.max_iter = max_iter
        self.rng = rng
        self.params = params or ParamsACO()

        n = len(cours)
        # Matrices de phéromones PAR COURS (initialisées à 1) — pas un calendrier global
        self.pher_creneau = [[1.0] * TOTAL_CRENEAUX for _ in range(n)]
        self.pher_salle = [[1.0] * nb_salles for _ in range(n)]

        self.meilleure = solution_aleatoire(cours, nb_salles, rng)
        self.meilleur_score = evaluer(self.meilleure, nb_classes).score
        self.iteration = 0

    def _tirer(self, poids: list[float]) -> int:
        """Roulette : tire un index proportionnel aux poids."""
        total = sum(poids)
        if total <= 0:
            return int(self.rng() * len(poids))
        r = self.rng() * total
        for i, w in enumerate(poids):
            r -= w
            if r <= 0:
                return i
        return len(poids) - 1

    def _construire_une_solution(self) -> list[Cours]:
        """
        Une fourmi place tous les cours un par un.
        η pénalise les créneaux déjà chargés / en conflit local.
        """
        charge_creneau = [0] * TOTAL_CRENEAUX
        charge_salle = [[0] * self.nb_salles for _ in range(TOTAL_CRENEAUX)]
        classe_occupe = [set() for _ in range(TOTAL_CRENEAUX)]
        prof_occupe = [set() for _ in range(TOTAL_CRENEAUX)]

        sol: list[Cours] = []
        a = self.params.alpha
        b = self.params.beta

        for i, base in enumerate(self.cours):
            # Poids pour chaque créneau
            poids_c = []
            for s in range(TOTAL_CRENEAUX):
                conflits = 0
                if base.classe in classe_occupe[s]:
                    conflits += 1
                if base.prof in prof_occupe[s]:
                    conflits += 1
                eta = 1.0 / (1 + charge_creneau[s] + 3 * conflits)
                tau = self.pher_creneau[i][s]
                poids_c.append((tau**a) * (eta**b))
            creneau = self._tirer(poids_c)

            # Poids pour chaque salle (sur ce créneau)
            poids_s = []
            for r in range(self.nb_salles):
                eta = 1.0 / (1 + charge_salle[creneau][r])
                tau = self.pher_salle[i][r]
                poids_s.append((tau**a) * (eta**b))
            salle = self._tirer(poids_s)

            place = Cours(
                id=base.id,
                classe=base.classe,
                prof=base.prof,
                creneau=creneau,
                salle=salle,
            )
            sol.append(place)
            charge_creneau[creneau] += 1
            charge_salle[creneau][salle] += 1
            classe_occupe[creneau].add(base.classe)
            prof_occupe[creneau].add(base.prof)

        return sol

    def _deposer(self, sol: list[Cours], quantite: float) -> None:
        for i, c in enumerate(sol):
            self.pher_creneau[i][c.creneau] += quantite
            self.pher_salle[i][c.salle] += quantite

    def etape(self) -> dict:
        """Une colonie = une itération affichée."""
        if self.iteration >= self.max_iter:
            return {"fini": True, "note": "Terminé"}

        self.iteration += 1
        construites: list[list[Cours]] = []
        scores: list[int] = []
        idx_meilleure_tour = 0

        for _ in range(self.params.nb_fourmis):
            sol = self._construire_une_solution()
            sc = evaluer(sol, self.nb_classes).score
            construites.append(sol)
            scores.append(sc)
            if sc < scores[idx_meilleure_tour]:
                idx_meilleure_tour = len(scores) - 1
            if sc < self.meilleur_score:
                self.meilleur_score = sc
                self.meilleure = cloner(sol)

        # Évaporation
        rho = self.params.evaporation
        for i in range(len(self.cours)):
            for s in range(TOTAL_CRENEAUX):
                self.pher_creneau[i][s] *= 1 - rho
            for r in range(self.nb_salles):
                self.pher_salle[i][r] *= 1 - rho

        # Dépôt : meilleure fourmi du tour + best global
        depot_tour = 800 / (scores[idx_meilleure_tour] + 1)
        depot_best = 1200 / (self.meilleur_score + 1)
        self._deposer(construites[idx_meilleure_tour], depot_tour)
        self._deposer(self.meilleure, depot_best)

        detail = evaluer(self.meilleure, self.nb_classes)
        return {
            "fini": self.iteration >= self.max_iter,
            "iteration": self.iteration,
            "score": detail.score,
            "hard": detail.hard,
            "soft": detail.soft,
            "note": (
                f"{self.params.nb_fourmis} fourmis · meilleur={self.meilleur_score} "
                f"· tour={scores[idx_meilleure_tour]}"
            ),
        }
