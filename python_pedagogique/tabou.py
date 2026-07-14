"""
Recherche Tabou (version pédagogique).

Dans l'app : TabuRunner (src/lib/algorithms.ts)

Idée en 3 phrases
-----------------
1. On part d'une solution, on teste des voisins (déplacer 1 cours).
2. On prend le meilleur voisin autorisé.
3. On mémorise les derniers mouvements (liste tabou) pour ne pas revenir dessus,
   sauf si le mouvement bat le record mondial (= aspiration).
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
class ParamsTabou:
    taille_tabou: int = 12  # longueur de la mémoire
    nb_candidats: int = 12  # voisins testés par itération


class RechercheTabou:
    def __init__(
        self,
        cours: list[Cours],
        nb_classes: int,
        nb_salles: int,
        max_iter: int,
        rng: Rng,
        params: ParamsTabou | None = None,
    ):
        self.nb_classes = nb_classes
        self.nb_salles = nb_salles
        self.max_iter = max_iter
        self.rng = rng
        self.params = params or ParamsTabou()

        # Solution courante (celle qu'on fait évoluer)
        self.courante = solution_aleatoire(cours, nb_salles, rng)
        # Meilleure solution jamais vue
        self.meilleure = cloner(self.courante)
        self.meilleur_score = evaluer(self.meilleure, nb_classes).score

        self.liste_tabou: list[str] = []  # clés "index-creneau-salle"
        self.iteration = 0

    def _cle(self, index_cours: int, creneau: int, salle: int) -> str:
        return f"{index_cours}-{creneau}-{salle}"

    def etape(self) -> dict:
        """
        Une itération = tester N voisins, appliquer le meilleur admissible.
        Retourne un petit résumé pour l'explication orale.
        """
        if self.iteration >= self.max_iter:
            return {"fini": True, "note": "Terminé"}

        self.iteration += 1
        n = len(self.courante)
        meilleur_voisin = None
        meilleur_score_voisin = float("inf")
        info_choix = None

        for _ in range(self.params.nb_candidats):
            voisin = cloner(self.courante)
            idx = int(self.rng() * n)
            ancien_creneau = self.courante[idx].creneau
            ancienne_salle = self.courante[idx].salle

            # 50 % : changer le créneau, sinon la salle
            if self.rng() < 0.5:
                voisin[idx].creneau = int(self.rng() * TOTAL_CRENEAUX)
                genre = "créneau"
            else:
                voisin[idx].salle = int(self.rng() * self.nb_salles)
                genre = "salle"

            cle = self._cle(idx, voisin[idx].creneau, voisin[idx].salle)
            score = evaluer(voisin, self.nb_classes).score
            aspiration = score < self.meilleur_score  # bat le record global ?
            interdit = cle in self.liste_tabou and not aspiration

            if interdit:
                continue  # on ignore ce candidat

            if score < meilleur_score_voisin:
                meilleur_score_voisin = score
                meilleur_voisin = voisin
                info_choix = {
                    "cours": idx,
                    "genre": genre,
                    "de": (ancien_creneau, ancienne_salle),
                    "vers": (voisin[idx].creneau, voisin[idx].salle),
                    "score": score,
                    "aspiration": aspiration,
                    "cle": cle,
                }

        note = "Aucun voisin admissible"
        if meilleur_voisin is not None and info_choix is not None:
            self.courante = meilleur_voisin
            self.liste_tabou.append(info_choix["cle"])
            if len(self.liste_tabou) > self.params.taille_tabou:
                self.liste_tabou.pop(0)  # FIFO : on oublie le plus vieux

            if info_choix["score"] < self.meilleur_score:
                self.meilleure = cloner(meilleur_voisin)
                self.meilleur_score = info_choix["score"]

            note = (
                f"Cours #{info_choix['cours']} → {info_choix['genre']} "
                f"(score {info_choix['score']})"
                + (" · aspiration" if info_choix["aspiration"] else "")
            )

        detail = evaluer(self.meilleure, self.nb_classes)
        return {
            "fini": self.iteration >= self.max_iter,
            "iteration": self.iteration,
            "score": detail.score,
            "hard": detail.hard,
            "soft": detail.soft,
            "note": note,
        }
