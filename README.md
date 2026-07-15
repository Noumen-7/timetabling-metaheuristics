# Emploi du temps — Live

Comparaison **en direct** de 3 métaheuristiques (**Recherche Tabou**, **Algorithme génétique**, **Colonies de fourmis**).

## Lancer

```bash
npm install
npm run dev
```

Ouvrir l’URL Vite affichée → configurer l’instance → **Lancer la simulation**.

## Utilisation

- Les 3 algos avancent **en parallèle**, itération par itération
- Lecteur : pause / seek / **0.5× · 1× · 2×** (débit de pas) · export CSV
- Curseur **Vitesse** (1–20) : plus haut = plus rapide
- **Itérations** : jusqu’à **1000** · presets Léger / Défaut / Critique
- Score = **Hard × 1000 + Soft × 10** (à minimiser) — on peut lancer même une instance « critique »
- Onglet **Fourmis** : phéromones **par cours** + démo des 8 premiers placements de la fourmi #1

## Docs & Python

| Dossier / fichier | Rôle |
|-------------------|------|
| [`docs/`](docs/) | Fiches orales Tabou / GA / ACO |
| [`python_pedagogique/`](python_pedagogique/) | Réplique lisible (pas le runtime UI) |

```bash
cd python_pedagogique
python demo.py
```
