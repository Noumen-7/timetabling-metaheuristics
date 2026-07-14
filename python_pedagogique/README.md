# Réplique pédagogique Python

Objectif : expliquer le modèle EDT et les métaheuristiques en **Python lisible**.  
Ce n’est **pas** le moteur de l’app React — les idées sont alignées, le code est volontairement simple.

| Fichier | Équivalent app | Contenu |
|---------|----------------|---------|
| `probleme.py` | `src/lib/problem.ts` | Calendrier, cours, score Hard/Soft |
| `tabou.py` | `TabuRunner` | Voisinage + liste tabou + aspiration |
| `genetique.py` | `GeneticRunner` | Population, tournoi, croisement, mutation |
| `fourmis.py` | `AntRunner` | Construction τ·η, évaporation, dépôt |
| `demo.py` | — | Mini run des 3 algos |

```bash
cd python_pedagogique
python demo.py
```

**Score** : `Hard × 1000 + Soft × 10` (à minimiser).
