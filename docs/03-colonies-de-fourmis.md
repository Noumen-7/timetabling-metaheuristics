# Colonies de fourmis (ACO)

Fichier : [`src/lib/algorithms.ts`](../src/lib/algorithms.ts) — classe `AntRunner`  
UI : panneau **τ par cours** ([`MechanismPanel.tsx`](../src/components/MechanismPanel.tsx)) · params via engrenage

---

## Instance / défauts

180 cours, 6 créneaux/jour × 5 jours.  
Défauts ACO : **16** fourmis, évaporation **15 %**, α=1, β=2 (réglables).

Construction ∝ τ^α · η^β · évaporation · dépôt meilleure itération + best global.

**Important :** les phéromones sont **par cours** (`τ[cours][créneau]` et `τ[cours][salle]`), pas une heatmap globale d’emploi du temps.

---

## Idée

1. Chaque fourmi place les cours **un par un** (créneau puis salle).  
2. Le tirage suit τ (mémoire) × η (faisabilité locale : conflits / charge).  
3. Les τ s’évaporent (ρ).  
4. On renforce les créneaux/salles des meilleures solutions.

---

## Vue app (illustration A + un peu de B)

- **Cours illustré** : grille τ **d’un seul cours** (pas la somme des 180).  
- **★** = placement dans le meilleur EDT global · **✓** = choix de la fourmi démo.  
- **Top créneaux** : barres τ · η · poids (quand le cours est dans la piste).  
- **Fourmi #1** : démo des **8 premiers** cours placés (mode *Suivre*).  
- Hors piste : seule la **mémoire τ après dépôt** est affichée (η absente).

---

## Phrase orale

> Les phéromones ne disent pas « le lundi est bon pour tout le monde », mais « pour **ce** cours, le lundi a déjà bien marché ». On visualise donc un cours à la fois.
