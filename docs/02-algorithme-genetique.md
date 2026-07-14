# Algorithme génétique (GA)

Fichier : [`src/lib/algorithms.ts`](../src/lib/algorithms.ts) — classe `GeneticRunner`  
UI : panneau **Population** · params via engrenage

---

## Instance / défauts

Même EDT global (180 cours, 6 créneaux/jour).  
Défauts GA : pop **16**, **2** élites, tournoi **3**, mutation **10 %** (réglables).

Score = Hard×1000 + Soft×10.

---

## Idée

Population → évaluation → tournoi → croisement 1 point → mutation → élitisme.  
1 itération affichée = **1 génération**.

---

## Vue app

Pipeline noter › élites › crois. › mut. · histogramme (★ = élites).

---

## Phrase orale

> Le GA explore en parallèle ; si le budget pop est très différent de Tabou/ACO, une itération ≠ le même travail.
