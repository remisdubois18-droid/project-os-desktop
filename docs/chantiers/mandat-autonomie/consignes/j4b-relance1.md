# Relance 1 de la tranche j4b (moment C, CH-355)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-j4b` (tête `cc0970f15`).
Verdict : **prête avec corrections**, aucun point bloquant. La règle de preuve, le rôle gardé au moment du visa (D-298), la date
déclarée (D-301), la migration, la réplication et la garde EXT-A-7 sont conformes.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/j4b.md`. Commence par fusionner
`origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce que chaque
point touche, puis tout `tests/unit/`, `tests/unit-web/` et la fin du § 5 de ta consigne (le dernier commit de la branche a été fait
après tes essais).

**Extension d'attribution (CH-355)** : `src/backend/api/dispatcher.ts`, la seule constante `JOURNAL_ADDABLE_KEYS` (entrées
`docReview.giveVisa`, `docReview.inscribeVisa`, `docReview.changeVisa` : `['givenAs']`). Rien d'autre dans ce fichier.

## R1. Le relevé D-298 ne dépend plus de l'écran

**Constat.** `docreviews/service.ts:380-381` : sans `givenAs` envoyé, rien n'est gardé, et le visa se lit à jamais « rôle
d'aujourd'hui ». L'écran n'envoie rien si la lecture des rôles a échoué (`VisaPanel.tsx:69-75`, `:140`), sans le dire. La consigne
dit : « le service calcule au poste d'origine … et le range sur la ligne du relecteur ».

**À faire.** Au poste d'origine, le service range toujours le relevé qu'il calcule. Il l'ajoute aux paramètres journalisés par la
branche « même méthode » de `journalUnder` (modèle `methods.createDraft` et `projects.create`, `dispatcher.ts:42`), pour que le rejeu
reçu le retrouve tel quel et ne le recalcule jamais (`callInfo().replaySource === 'received'`). L'écran n'a plus à l'envoyer ; s'il
l'envoie, la comparaison existante reste. Essais : visa donné sans `givenAs` → relevé gardé ; rejeu reçu → même relevé, sans calcul ;
deux postes. Mutation : clé non ajoutée → rouge.

## R2. Changer un visa reçu garde sa date déclarée

**Constat.** `VisaPanelView.tsx:323` propose aujourd'hui ; `visa-model.ts` n'envoie pas une date égale à aujourd'hui ; le service
écrit `received_on = NULL` (`service.ts:453`). Chemin : visa de Luc inscrit le 21/12, daté du 19/12 ; le 22/12, Claire corrige une
faute dans la source ; le visa prend la date du 22/12, sort de l'absence, et « Documents à fournir » repasse à « À fournir ».

**À faire.** À la modification d'un visa reçu, le champ de date part de la date déclarée en place, et l'aide le dit (« date du visa
reçu : 19/12/2026 »). Changer la date reste possible. Essai unit-web et intégration (la date reste, le jalon ne change pas).

## R3. Textes visibles : plus de « relevé »

Le mot « relevé », retiré des textes visibles par la relance 1 de j4a, revient :
- `obligations.ts:357` → « le délégataire nommé quand l'absence de Marie Martin du … a été déclarée est Luc Petit » ;
- détail d'erreur `{ path: 'givenAs', message: 'Relevé périmé.' }` (`service.ts:385`, affiché par `ErrorBanner`) → « Les rôles du
  projet ont changé : rouvrez l'encart. » (ou retiré si R1 rend ce cas impossible) ;
- guides 05 (l. 110, 118) et 08 (l. 523) → « le délégataire nommé dans l'absence » ; guide 08 : « Un visa donné avant cette mise à jour
  de Project OS, sans rôle gardé, … » au lieu de « avant cette version » ; phrase proposée pour le guide 03 : même mot.
- R8 : pendant la lecture des rôles, « Enregistrer » est indisponible avec « Lecture des rôles du projet… » (`VisaPanel.tsx:138`).
- Guide 05 : une phrase sur deux absences qui se chevauchent (la première qui couvre le jour compte) ; guide 08 : une phrase sur une
  absence retirée après le visa (l'encart garde le rôle tenu ce jour-là ; le jalon ne compte plus le visa).

## R4. CH-12

- `visaDelegateRoles` (`obligations.ts:291-295`) recopie `plannedDelegateRoles` (`role-absence.ts:67-70`). Exporte de `role-absence.ts`
  une aide unique (par exemple `milestoneDelegateRoles(m, roleKey)`) et emploie-la des deux côtés. Rejoue `mandat-j4a-absence` et
  `mandat-j4b-visa-delegation`.
- `roleWord` (`core/doc-reviews/index.ts:308`) : `plural()` du noyau ; `absencePeriodText` : `shortDay` au lieu du `short` local ;
  `DocReviewService.today()` : une seule règle avec `PhaseService.today()` si un module commun la porte, sinon dis-le ; import
  `plural` inutile de `visa-model.ts:30`.

## R5. Note de livraison

- Ligne D-301 : « refusés au poste d'origine ; au point et au rejeu, valeur portée telle quelle (M4) » ; retire M7 des preuves ; même
  correction dans l'en-tête de `tests/integration/mandat-j4b-deux-postes.test.ts:8-9`.
- « 45 » → le vrai compte ; ajoute `tests/unit-web/mandat-s24a-encart.test.ts` et `tests/e2e/mandat-s24a-avis-specialises.spec.ts` à la
  liste des fichiers ; hash complets des commits.
- Limites : poste d'une version antérieure (R-ANCIEN : il refuse une opération reçue qui porte `givenAs` ou `receivedOn`) ; dossier
  exporté (S36-a) sans date déclarée ni rôle au moment du visa (`src/core/backup/dossier.ts:252-255`, hors de tes fichiers) : passage
  pour la tranche qui tient la sauvegarde, avec le texte exact.
- Anonymisation : retiens `given_as: limite(…)` et `received_on: DATE` (déjà écrits) ; pour la variante stricte, donne la valeur exacte
  (nom et forme de la constante d'`anonymize.ts`, cas d'essai) ou écris qu'aucune n'est proposée, et pourquoi.

Fin : note à jour (choix à confirmer, passages avec valeurs exactes recalculées après la fusion), branche poussée, message court :
branche, hash complet de la tête, statut.
