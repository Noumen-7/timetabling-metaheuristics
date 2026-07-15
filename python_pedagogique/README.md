# Réplique pédagogique Python

Objectif : expliquer le modèle EDT et les métaheuristiques en **Python lisible**.  
Ce n’est **pas** le moteur de l’app React — les idées sont alignées, le code est volontairement simple.

| Fichier | Équivalent app | Contenu |
|---------|----------------|---------|
| `probleme.py` | `src/lib/problem.ts` | Calendrier, cours, score Hard/Soft |
| `tabou.py` | `TabuRunner` | Voisinage + liste tabou + aspiration |
| `genetique.py` | `GeneticRunner` | Population, tournoi, croisement, mutation |
| `fourmis.py` | `AntRunner` | Construction τ·η **par cours**, évaporation, dépôt |
| `demo.py` | — | Mini run des 3 algos |

```bash
cd python_pedagogique
python demo.py
```

**Score** : `Hard × 1000 + Soft × 10` (à minimiser).

### ACO — point important pour l’oral

Les matrices `pher_creneau[i][s]` et `pher_salle[i][r]` sont indexées par **cours `i`**, pas par un EDT global.  
Dans l’UI React, on illustre donc **un cours à la fois** (+ démo des 8 premiers placements de la fourmi #1).
