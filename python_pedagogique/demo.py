"""
Mini démo : lance les 3 algos quelques itérations sur une petite instance.

Usage :
  cd python_pedagogique
  python demo.py
"""

from __future__ import annotations

from probleme import creer_cours, creer_rng, evaluer
from tabou import RechercheTabou, ParamsTabou
from genetique import AlgorithmeGenetique, ParamsGA
from fourmis import ColoniesFourmis, ParamsACO


def afficher(nom: str, info: dict) -> None:
    print(
        f"  {nom:10} it={info['iteration']:3d}  "
        f"score={info['score']:6d}  H={info['hard']:3d}  S={info['soft']:3d}  | {info['note']}"
    )


def main() -> None:
    # Petite instance pour que la démo reste rapide à expliquer
    nb_classes, nb_profs, nb_salles = 3, 5, 3
    max_iter = 15
    seed = 42

    print("=" * 70)
    print("Démo pédagogique EDT — Tabou / GA / ACO")
    print(f"Instance : {nb_classes} classes, {nb_profs} profs, {nb_salles} salles")
    print("Score = Hard×1000 + Soft×10  (à minimiser)")
    print("=" * 70)

    cours_base = creer_cours(nb_classes, nb_profs, creer_rng(seed))
    print(f"Nombre de cours : {len(cours_base)}\n")

    tabou = RechercheTabou(
        cours_base, nb_classes, nb_salles, max_iter, creer_rng(seed + 1), ParamsTabou()
    )
    ga = AlgorithmeGenetique(
        cours_base, nb_classes, nb_salles, max_iter, creer_rng(seed + 2), ParamsGA()
    )
    aco = ColoniesFourmis(
        cours_base, nb_classes, nb_salles, max_iter, creer_rng(seed + 3), ParamsACO()
    )

    for _ in range(max_iter):
        t = tabou.etape()
        g = ga.etape()
        a = aco.etape()
        print(f"--- Itération {t['iteration']} ---")
        afficher("Tabou", t)
        afficher("GA", g)
        afficher("ACO", a)
        print()

    print("Meilleurs scores finaux :")
    print(f"  Tabou {evaluer(tabou.meilleure, nb_classes)}")
    print(f"  GA    {evaluer(ga.meilleure, nb_classes)}")
    print(f"  ACO   {evaluer(aco.meilleure, nb_classes)}")


if __name__ == "__main__":
    main()
