# Colonies de fourmis (ACO)

Fichier : [`src/lib/algorithms.ts`](../src/lib/algorithms.ts) — classe `AntRunner`  
UI : panneau **Phéromones** · params via engrenage

---

## Instance / défauts

180 cours, 6 créneaux/jour.  
Défauts ACO : **16** fourmis, évaporation **15 %**, α=1, β=2 (réglables).

Construction ∝ τ^α · η^β · évaporation · dépôt elite tour + best global.

---

## Vue app

Heatmap créneaux (τ) · barres salles · pastilles tour / best.

---

## Phrase orale

> ACO reconstruit des EDT ; ce n’est pas une réparation locale comme Tabou.
