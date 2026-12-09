# Relance 2 de la tranche r3-avant (CH-358)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `96d0287a7`) : **conforme avec réserves**, aucun
défaut bloquant. R0 à R4 sont faits ; une copie de composant reste.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/r3-avant.md` (extensions de la
relance 1 inchangées). Ne fusionne rien. Un commit au moins. Rejoue tes essais unit-web, l'e2e `mandat-r3-avant-seance` et
`npm run lint:boundaries`.

**Extension d'attribution (CH-358)** : `src/renderer/components/ready-line.tsx` et `src/renderer/components/ready-line.css`
(nouveaux).

## R1. Une seule ligne « prêt / à faire » (CH-12)

`ReadyLine` est recopié à l'identique (`BeforeSession.tsx:256-263` et `recordings/MeetingPreparationChecks.tsx:33-40`), et l'encart du
module « recordings » emploie la classe `before-session-list`, déclarée dans la feuille du module « meetings ». Déplace `ReadyLine` et
les règles de sa liste dans le composant partagé (`src/renderer/components/ready-line.tsx`, feuille nouvelle `ready-line.css`, garde
UI-SOMBRE : variables seulement), employé des deux côtés ; retire la copie et la règle devenue inutile de `before-session.css` si elle
n'y sert plus. Rendu inchangé (essais unit-web existants verts sans changer leurs attentes).

## R2. Guide 09

L. 69 : le presse-papiers est vidé « après quelques secondes » ; le délai réel est de 60 s (`shell.copySecret`). Écris « au bout d'une
minute ».

Fin : note à jour (hash complets), branche poussée, message court : branche, hash complet de la tête, statut.
