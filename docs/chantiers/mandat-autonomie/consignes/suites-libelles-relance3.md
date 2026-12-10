# Relance 3 de la tranche suites-libelles (contrôle de la relance 2, CH-366)

Consigne de la coordination, après le contrôle court de ta relance 2 (tête `307ba9f7b`). Verdict : **conforme avec réserves**. R1, m3,
m4, m6 et la note faits ; le choix de `MOTS.liensFiges` est accepté. Une correction courte.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de tes consignes. Commence par fusionner
`origin/claude/mandat-autonomie-cp` (fusion, jamais de réécriture). Rejoue `mandat-suites-libelles*`, `npm run lint:boundaries`.

## R1. Compte sans droit d'écrire les modèles (m7)

Il lit encore « Importez une nouvelle version pour les modifier. » : `MOTS.liensFiges` est ajouté sans condition
(`create-deliverable-steps.ts:91`). Ajoute-le seulement si le compte peut écrire les modèles. L'essai doit vérifier que « Importez une
nouvelle version » (majuscule comprise, ou sans tenir compte de la casse) est **absent** pour ce compte. Le compte qui a le droit ne lit
pas deux fois de suite « importez une nouvelle version » : une seule fois. Commentaire de la fonction de l'arrêt (l. 79-80) à jour.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
