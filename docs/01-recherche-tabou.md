# Recherche Tabou (TS)

Fichier : [`src/lib/algorithms.ts`](../src/lib/algorithms.ts) — classe `TabuRunner`  
UI : panneau **Voisinage** ([`MechanismPanel.tsx`](../src/components/MechanismPanel.tsx)) · params via engrenage

---

## Instance par défaut

- 15 classes × **12** cours = **180** cours · 20 profs · 8 salles  
- **6** créneaux/jour × 5 jours = **30** créneaux  
- Score = Hard×**1000** + Soft×**10**  
- Paramètres algos configurables (défauts : tabou 12, **12 candidats**/itération)

---

## Idée

Recherche locale + **liste tabou** + **aspiration** (accepte un move tabou s’il bat le record global).

Un voisin = un cours change de créneau **ou** de salle.

---

## Vue app

Compteurs testés → ok → tabou · barres candidats · ghost « avant » / case violette « déplacé ».

Cartes comparaison : **noms complets** (Recherche Tabou, …).  
**Classement :** à score égal, qui a atteint ce score le **premier**.

Limites UI courantes : itérations **10–1000**, salles jusqu’à **40**. Le lancement n’est plus bloqué par les alertes de conception (résultats très mauvais possibles).

---

## Phrase orale

> Tabou explore un voisinage de candidats ; la liste évite de boucler ; l’aspiration autorise un record même tabou.
