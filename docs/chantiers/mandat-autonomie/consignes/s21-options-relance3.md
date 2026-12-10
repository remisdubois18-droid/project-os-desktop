# Relance 3 de la tranche s21-options (contrôle de la relance 2, CH-367)

Consigne de la coordination, après le contrôle court de ta relance 2 (tête `5aa1f2934`). Verdict : **conforme avec réserves**. R1 fait
pour l'essentiel, R2 et R3 faits. Une correction courte.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de tes consignes. Commence par fusionner
`origin/claude/mandat-autonomie-cp` (fusion, jamais de réécriture). Rejoue `mandat-s21-options*` (unit, unit-web, e2e),
`npm run lint:boundaries`.

## R1. Projet non modifiable : plus de « l'option peut être décidée »

La rangée « Ce qui manque pour décider » affiche toujours « Rien : l'option peut être décidée. » (`ReportSection.tsx:358`, `:498`) à côté
de « aucune décision n'est offerte ». Sur un projet non modifiable : « Rien ne manque. » (ou rien), et l'essai unit-web cherche
l'absence de « peut être décidée » dans ce cas.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
