# P8c — Sauvegarde programmée : messages de rotation à l'écran (O-8, O-11)

- **Branche** : `claude/p8c-sauvegarde-messages-rotation` (depuis `claude/scr-integration`, tête `641afe23`)
- **UC** : UC-03
- **État** : livré à la relecture (2026-10-25) — messages O-8 et O-11 affichés, essai du droit perdu ajouté ; pas de pull request
- **Source** : `docs/chantiers/P8b-sauvegarde-branchement.md` (points ouverts), `docs/chantiers/SAV-sauvegarde-export.md` § 10 (O-8, O-9, O-11), `docs/DECISIONS.md` D-30
- **Estimation** [H] : 2-3 h d'agent.

## Mission

Le propriétaire a tranché le 2026-10-25 (D-30) : **O-8 « Garder + message »** — les sauvegardes gelées après une incohérence de dates restent gelées pour toujours, jamais effacées, et l'écran dit « N anciennes sauvegardes ne seront pas effacées automatiquement : vous pouvez les supprimer vous-même », **sans bouton « reprendre » et sans version 2 de l'état** ; **O-11 « Ne pas y toucher »** — les sauvegardes sorties de la liste de 200 ne sont jamais effacées par le logiciel ; l'écran le dit au passage de « tout garder » à « garder N » quand la liste a atteint 200. Le comportement de la rotation est déjà en place (`pruneRotation` dans `schedule.ts` : `frozen`, `dropped`) ; P8b n'a pas affiché ces deux messages parce que le résultat de la rotation n'est pas gardé dans l'état du poste.

À faire : afficher ces deux messages dans la carte « Sauvegarde programmée » (`BackupPage.tsx`) avec les nombres exacts, **sans nouvelle version du fichier d'état** (décision O-8) : calculer le nombre de sauvegardes gelées et sorties de la liste à la lecture du réglage (`backup.scheduleGet`), par un passage de la rotation **à blanc** (aucune suppression, aucune écriture), ou à défaut par le résultat du dernier passage s'il est déjà gardé quelque part. Ajout facultatif seulement à `ScheduleView` (champs `frozenCount`, `listFullCount` ou équivalents, absents = zéro). Un seul essai d'intégration par message (dossier avec entrées gelées → nombre exact ; liste de 200 atteinte → message) et un essai e2e de l'affichage si le parcours existant de `sauvegarde-programmee.spec.ts` le permet. Ajouter aussi l'essai manquant du droit perdu (`not-allowed` : compte programmateur qui perd le droit de sauvegarder → passage refusé, trace une fois par heure) signalé par P8b. Si le calcul à blanc exige une nouvelle version du fichier d'état, ARRÊTE-TOI, écris la question dans « Demandes au coordinateur » et ne devine pas.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/backup/schedule.ts` (uniquement le passage à blanc de la rotation et son résultat ; passage accordé le 2026-10-25 par ORCH, P-6 ; P8b clos)
- `src/backend/modules/backup/index.ts` (uniquement le gestionnaire `backup.scheduleGet` ; passage accordé le 2026-10-25 par ORCH, P-6 ; P8b clos)
- `src/core/contracts/api/backup.ts` (uniquement le type `ScheduleView` : ajout facultatif ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/renderer/features/backup/BackupPage.tsx` (uniquement la carte « Sauvegarde programmée » ; passage accordé le 2026-10-25 par ORCH, P-6 ; P8b clos)
- `src/renderer/features/backup/backup.css` (uniquement les styles des deux messages ; passage accordé le 2026-10-25 par ORCH, P-6 ; P8b clos)
- `tests/integration/backup-schedule-run*.test.ts` (uniquement la sauvegarde programmée ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/e2e/sauvegarde-programmee.spec.ts` (uniquement la sauvegarde programmée ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/P8c-sauvegarde-messages-rotation.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). P8b est intégrée dans `claude/scr-integration` ; F7a (catalogue des droits `backup.schedule*`) tourne en parallèle sur `catalog.ts` et `tests/unit/access.test.ts`, aucun fichier commun.

2026-10-25 — Lecture de la fiche, de P8b, de SAV § 10 et de D-30 ; le calcul à blanc est possible sans toucher au fichier d'état (la liste `files` y est déjà gardée) : pas d'arrêt.
2026-10-25 — `previewRotation` (schedule.ts) + champs `frozenCount` / `listFullCount` de `ScheduleView` + messages dans la carte (BackupPage.tsx, backup.css).
2026-10-25 — Essais d'intégration (gelées, liste de 200, droit perdu) ; e2e étendu ; typecheck, frontières, `tests/integration/backup*` (209) et `tests/unit-web/backup*` verts, e2e `sauvegarde-programmee` vert.
2026-10-25 — Journal des contrats (CONTRACTS.md) ; poussé sur la branche.

## Demandes au coordinateur

- `docs/DECISIONS.md` D-30 (colonne « Où ») et `docs/chantiers/P8b-sauvegarde-branchement.md` (points ouverts : messages O-8/O-11 et droit `not-allowed`) disent encore « point ouvert » : à mettre à jour (fichiers non attribués à P8c).
- Limite à connaître : le nombre « sorties de la liste de 200 » n'est pas gardé (pas de version 2 de l'état) ; l'écran dit donc « la liste suivie est de 200 », pas combien en sont déjà sorties.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : le typecheck du dépôt, le lint, les essais ciblés que tu ajoutes ou touches (`tests/integration/backup*.test.ts`, `tests/unit-web/backup*`), et l'e2e `sauvegarde-programmee.spec.ts` après `node scripts/build.mjs`.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau. Messages d'écran en français clair. Aucune dépendance nouvelle. Ne change pas le comportement de la rotation (D-30), seulement ce qui est montré.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
