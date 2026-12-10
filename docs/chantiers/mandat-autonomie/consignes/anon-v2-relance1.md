# Relance 1 de la tranche anon-v2 (moment C, CH-362)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-anon-v2` (tête `8ec0b38f6`).
Verdict : **prête avec corrections**, aucun point bloquant. Le code fait ce que demande la consigne, avec une seule boucle et les mêmes
gardes ; aucun nom ne reste en clair dans le périmètre demandé ; migration en ajout seul ; colonne jamais exposée à l'écran.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/anon-v2.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, puis tout le § 5 de ta consigne, `npm run lint:boundaries` (conforme attendu), tout `tests/unit/` et les
**52 fichiers d'essai** qui emploient `anonymizeOthers` (`grep -rl anonymizeOthers tests`).

`tests/unit/migrations-frozen.test.ts` est rouge sur l'assemblage (« complétude », `meetings.0009_minutes_speakers`) : c'est attendu, la
coordination pose l'empreinte à l'intégration. N'y touche pas.

**Extension d'attribution (CH-362)** : `src/core/backup/dossier.ts`, constante `DOSSIER_WITHHELD_COLUMNS` et son commentaire
seulement ; `src/backend/modules/backup/project-dossier.ts`, l. 357 (compte de `notCarried`) seulement si R1 l'exige ; attentes nommées
de `tests/integration/mandat-croise-s36a2-r3-avant.test.ts` et des essais du dossier S36-a qui figent cette constante ; une phrase du
guide 02 sur le dossier.

## R1. Liste des intervenants hors du dossier remis à des tiers (P2, choix de la coordination)

- **Fichier du projet** : la colonne `speakers` voyage, comme aujourd'hui. La variante `stationColumns` n'est pas viable (le
  déclencheur `meeting_minutes_no_update`, `meetings/migrations.ts:90-91`, ferait échouer `nullStationColumns`, `sync/station.ts:86`,
  et `sync/realign.ts:1164`) et rouvrirait la fuite chez le receveur.
- **Dossier S36-a** (lu par des tiers, D-308) : il recopie `meeting_minutes.speakers` (`project-dossier.ts:187`, `:535`) alors que la
  liste ne sert à rien à son lecteur. Ajoute `meeting_minutes: ['speakers']` à `DOSSIER_WITHHELD_COLUMNS` (et la seconde table qui
  porte `speakers` si elle est reprise au dossier ; dis-le). La clé `meeting_access_links` de `notCarried` ne compte que des liens
  d'accès : elle doit continuer à ne compter qu'eux (la liste des intervenants est invisible dans l'application ; son retrait n'ôte
  rien au lecteur) ; dis dans la note comment tu l'as tenu.
- Essais : un dossier d'un projet à compte rendu publié ne porte pas `speakers` (ni `dossier.json`, ni l'index) ; le compte des liens
  d'accès inchangé ; mutation « entrée retirée » : rouge.

## R2. Note

- **P2** : réécris-le selon R1 (fichier du projet gardé, variante stricte non viable et pourquoi, dossier traité).
- **Réplication** : au rejeu reçu, `publishMinutes` recopie la liste **locale** du brouillon du poste qui reçoit (`service.ts:2224`) ;
  effet nul en V1 (poste seul, D-289 ; en équipe tout reste `NULL`, `TEAM_NOTES_ONLY`). Le choix 1 (« jamais écrit ») est à compléter.
- **Reprise, point 3** : retire `JOURNAL_ADDABLE_KEYS` ; le transport (P3, hors V1) ne demanderait que le champ de contrat, sur le
  modèle de `mergedSections`.
- **Mutations** : M4 à M6 rougissent aussi `sav-anon-inventaire` (l. 602, 603-609, 523-545) ; M9 rougit aussi le cas 3 bis (l. 214).
  Corrige les décomptes ou dis leur portée.
- **Changement visible des rôles** : un titulaire écrit comme un mot courant ou un nom de service (« DSI », « Direction ») est remplacé
  partout où ce mot est écrit (« Validation DSI » → « Validation Personne N ») ; un titulaire fait d'un mot gardé (« Ma », « Le »,
  « De ») reste en clair (`columnOnlyWord`, `anonymize.ts:374-378`). Écris-le dans la note et au guide 02, près de ta phrase sur les
  rôles.
- Les noms de `sync_ops.params.absenceRecord` (tranche jalons-suites) sont relevés par ta boucle : dis-le (aucun code).
- Limites gardées : un nom corrigé avant publication reste dans la liste cachée d'une version immuable ; un prêt en cours à travers la
  mise à jour risque « changé ici » (général à toute colonne ajoutée, non essayé).

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
