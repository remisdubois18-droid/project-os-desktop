# Relance 2 de la tranche s21-options (relecture de conformité, CH-367)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `d2f25278f`). Verdict : **conforme avec
réserves**, aucun bloquant. R1, R2 et R4 faits ; R3 fait sauf C6. Les choix Q-S21-a et Q-S21-b sont tranchés par la coordination
(relance 1) : ils ne vont pas au propriétaire.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md`, `consignes/s21-options.md` et
`consignes/s21-options-relance1.md`. Commence par fusionner `origin/claude/mandat-autonomie-cp` (fusion, jamais de réécriture). Un
commit par point au moins, essais et code ensemble seulement si l'essai est rouge d'abord. Rejoue ce que chaque point touche, tout
le § 5, `npm run lint:boundaries`, tout `tests/unit/`, et les e2e `mandat-s21-options`, `changements*`, `bao12-raci`,
`bao12-registre-carte`.

**Sur l'assemblage**, la coordination a posé dans le guide 05 des phrases venues d'autres tranches (rôles du projet ; PV de mise en
production et éléments reliés) et corrigé le guide 15 (l'exemple RACI prend aussi les demandes de changement). Ne les réécris pas.

## R1. Projet non modifiable : un texte qui ne se contredit pas (A1, C6)

Sur un projet non modifiable, la phrase du haut et les cellules disent encore « Décidez », « transition « Approuver » sur sa fiche »,
« rejetez-la » (`ReportSection.tsx:331`, `:409`, `:459`, `:467`), puis « Ce projet n'est pas modifiable : aucune décision n'est offerte »
(`:442`). Dans ce cas, aucune invitation à décider ni à rejeter ; une seule phrase dit pourquoi. Essai unit-web sur les textes (pas
seulement l'absence des boutons).

## R2. Guide 05 : le vrai chemin pour voir le rôle qui approuve (A2)

Le chemin « exemple recommandé, publier, matrice » (l. 453-456) oublie : copier une méthode fournie au Studio, puis faire passer le
projet à la nouvelle version (guide 03 l. 515) ; et une limite : une matrice déjà réglée ne change pas. Pour un projet déjà créé, la
comparaison dit « ne couvre pas » tant que ces gestes ne sont pas faits : dis-le.

## R3. Note et restes (A3, remarques)

- Phrases périmées : l. 57-58 (« non retenue » déduite), l. 92-93 (« aucun texte ni comportement existant ne change » : faux depuis
  R1 de la relance 1), l. 173 (« Écart au budget ») ; l. 194 (`bao12-recommande` emploie Cinq temps, qui a un type de demande de
  changement). Dis si les mutations du § 5 ont été rejouées sur la tête.
- Commentaire de `compareOptions` à jour. Un échec de lecture annoncé deux fois (zone d'alerte et zone d'état) : une seule fois.
- L'essai « aucune lettre posée » doit prouver quelque chose (vérifie la matrice réelle après l'exemple) ou être retiré.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
