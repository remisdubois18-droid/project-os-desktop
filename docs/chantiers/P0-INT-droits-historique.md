# P0-INT — Intégrer l'existant relu : « pour modifier, il faut voir » (LIRE), historique filtré (HIST), PIL-V2

- **Branche** : `claude/p0-int-droits-historique` (depuis `claude/scr-integration`)
- **UC** : UC-36, UC-08 (visibilité), UC-14 (migration de méthode)
- **État** : livré localement — poussé le 2026-10-25, en attente d'intégration par ORCH (vague 10)
- **Source** : `docs/revue/cadrages/CADRAGE_P0-INT.json` (cadrage détaillé, preuves fichier:ligne, risques) ; `docs/revue/PLAN_V1_RECADREE_2026-10-25.md` point 0.
- **Lecture de la coordination [C]** : le message du propriétaire du 2026-10-25 (« lance tout ») vaut go pour ce point 0 : intégration d'un travail déjà relu, aucune règle métier nouvelle.
- **Estimation** [H] : 60-150 lignes écrites + 1 068 lignes fusionnées, 1,5-2,5 h.

## Mission

1. `git fetch --all --prune`. Lis le cadrage `docs/revue/cadrages/CADRAGE_P0-INT.json` en entier.
2. `git merge --no-ff 559da466` (= `origin/claude/chantier-uc08-visibilite` jusqu'à cette référence : FF, LIRE, LIRE-f, HIST, HIST-f + fiche §9). **JAMAIS le sommet de la branche** (`abc36fbd` LST non relue ; `d705ade1` patch G0 de la grille mise de côté par RC-2 et RC-16). Attendu : 0 conflit, 9 fichiers, +1 068/-20 (arbre `6b742549`). Écart = arrêt et demande.
3. Preuves : `npm run typecheck`, `npm run lint:boundaries`, `node scripts/controle/check-overlaps.mjs --statique` ; vitest ciblé (`acces-*`, `access-*`, `sec-*`, `history*`, `pil-*`, `stu-migration-copie`, `meetings*`, `scr-*`, `proposals*`, `portfolio*`, unit `access*`) : aucun échec nouveau (7 échecs OneNote connus hors cible) ; e2e (`node scripts/build.mjs` d'abord) : access, permissions, history-amont, meetings, uc08-lecture-limitee, uc08-copie-regle, copie-partielle, pil-voir-tout, stu-migration-copie, scr-seance-compte-rendu. **Un échec de `scr-*` ou `meetings*` causé par LIRE ne se contourne pas** : corriger le test seul si c'est un test en retard (annoncer P-6 dans le journal), sinon arrêt et demande. Rejoue en priorité `acces-canaux-reunion` (modifié par SCR-F1), `access-recordings`, `scr-a2b-hook` : les écritures de réunion (crochet après transition, saisie rapide, export) passent désormais par la règle « pour modifier il faut voir ».
4. Dernière étape, **commit séparé** (PIL-V2, ~25 lignes) : `projects.migrate` et `projects.revertMigration` dans `FULL_VIEW_WRITES` (`src/backend/modules/access/service.ts:402`), cas rouge puis vert dans `tests/integration/stu-migration-copie.test.ts`.
5. Limites à écrire dans le journal (décisions de la coordination) : LST non intégrée ; deux sens de « voir » (invitation) non unifiés ; règles du Journal recopiées dans `access/service.ts` (HIST) et `backup/audit.ts` (SEC-2c) à modifier ensemble.
6. Rends les lignes proposées pour le registre, `docs/STATUS.md` et `docs/CONTRACTS.md` (dans ton compte rendu et la fiche ; **tu n'édites pas le registre**). Aucun contrat, fichier de grille ni registre modifié.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/access/service.ts` (uniquement les fonctions de LIRE et de HIST apportées par la fusion, et la liste `FULL_VIEW_WRITES` pour PIL-V2)
- `src/backend/workspace/session.ts` (uniquement la ligne `target: null` de `authorizeServiceWrite`, passage C-39)
- `tests/integration/acces-lire-pour-modifier.test.ts`
- `tests/integration/acces-historique-lecture.test.ts`
- `tests/integration/acces-regeneration.test.ts`
- `tests/integration/acces-acceptation-proposition.test.ts`
- `tests/integration/acces-fuites-preparation-divergences.test.ts`
- `tests/integration/access-review-m2r1.test.ts` (uniquement l'adaptation V5 apportée par la fusion)
- `tests/integration/stu-migration-copie.test.ts` (uniquement pour l'étape PIL-V2)
- `docs/conception/propositions-2026-10-17/uc08-visibilite.md` (fusion seule, aucune édition à la main)
- `docs/chantiers/P0-INT-droits-historique.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). Passages accordés (P-6) sur `src/backend/workspace/session.ts` (DATA, R, COORD), `src/backend/modules/access/service.ts` (IDENTITE, UC08, PIL pour PIL-V2) et les essais d'accès (K, COORD, STU, SD) : tous ces chantiers sont à l'arrêt, sans commit non intégré sur ces fichiers.
2026-10-25 — Étape 1-2 : `git fetch --all --prune`, cadrage lu. `git merge --no-ff 559da466` (42c2be23) : 0 conflit, 9 fichiers, +1 068/-20 comme attendu. Écart noté : l'arbre est `294d20c3` et non `6b742549` ; `origin/claude/scr-integration` a avancé depuis le cadrage (écart de `docs/` seulement) et `git merge-tree --write-tree origin/claude/scr-integration 559da466` redonne bien `294d20c3`. Aucun écart de code : pas d'arrêt.
2026-10-25 — Étape 3, preuves sur l'arbre fusionné : `npm ci` puis `npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme ; `check-overlaps.mjs --statique` « aucun chevauchement trouvé » (un ATTRIBUTION_DOUBLE PIL/P0-INT sur `access/service.ts` est listé en note de ligne : attribution conditionnelle partagée, à lever par ORCH au registre). Vitest ciblé (`acces-*`, `access-*`, `sec-*`, `history*`, `pil-*`, `stu-migration-copie`, `meetings*`, `scr-*`, `proposals*`, `portfolio*`, unit `access*`) : 95 fichiers passés, 1 ignoré ; 677 essais passés, 6 ignorés, 0 échec (dont `acces-canaux-reunion`, `access-recordings`, `scr-a2b-hook`). Les 7 échecs OneNote connus n'apparaissent pas (hors cible). Aucun échec de `scr-*` ou `meetings*` : aucune adaptation P-6 nécessaire. e2e après `node scripts/build.mjs` : `access`, `permissions`, `history-amont`, `meetings`, `uc08-lecture-limitee`, `uc08-copie-regle`, `copie-partielle`, `pil-voir-tout`, `stu-migration-copie`, `scr-seance-compte-rendu` : 15 passés, 1 ignoré (`imports-access`, ignoré d'office), 0 échec.
2026-10-25 — Étape 4, PIL-V2 (80aa0327, commit séparé) : `projects.migrate` et `projects.revertMigration` ajoutées à `FULL_VIEW_WRITES`. Cas ajouté dans `stu-migration-copie.test.ts` : rouge avant le changement (migration acceptée pour un lecteur partiel), rouge aussi avec seule l'entrée d'annulation retirée, vert ensuite (8/8). Rejoué : typecheck, lint:boundaries, e2e `stu-migration-copie` et `pil-voir-tout` (3/3).
2026-10-25 — Relecture de mon propre diff : 2 lignes de code, une table partagée par `check` et par l'aperçu (`myPermissions`), donc le refus et le bouton grisé restent d'accord. Rien de plus.

## Limites connues (décisions de la coordination, mission point 5)

- LST (`abc36fbd`, une liste ne rend que ce que le compte lit) **non intégrée** : non relue, laissée sur la branche UC08. La note de reprise et le patch G0 (`d705ade1`) ne sont pas pris.
- Deux sens de « voir » non unifiés : l'invitation compte pour PIL-V et REGEN, pas pour LIRE ni HIST (choix H2, D-PIL-2) ; mis de côté par RC-2 et RC-16.
- Les règles du Journal sont recopiées dans `access/service.ts` (HIST) et `backup/audit.ts` (SEC-2c, `NEUTRAL_DENIAL_MESSAGE`) : à modifier ensemble ; l'essai `acces-historique-lecture` compare déjà les deux.
- `links.create`/`links.delete` restent « modifier sans voir » (cible = le projet) ; `baselines.capture` avec `changeId` dit le type et l'état d'une demande non lue.
- Observé pendant PIL-V2 [V] : un refus tracé (événement `access_denial` rattaché au projet) compte comme « modification depuis la migration » (`project-migration.ts:230`) et rend l'annulation automatique impossible. Comportement antérieur, non modifié ; à décider (compter ou non les refus tracés).
- Guide (`docs/guide/**`) non mis à jour : point 7 du plan.

## Lignes proposées (je n'édite ni le registre, ni STATUS, ni CONTRACTS)

**Registre** : (a) fonction `uc08-LIRE` « en équipe, écrire ou administrer un élément exige de le lire » : intégrée, P0-INT, 74dfbb7e + 6b25b800 via 559da466, relue rev-lh2 ; (b) fonction `uc08-HIST` « history.list et GET /v1/history ne rendent que ce que le compte lit ; règles du Journal dont SEC-5 » : intégrée, P0-INT, c4b7c6d1 + 5346048c, relue rev-hist3 ; (c) `pil-PIL-V2` : transférée de PIL à P0-INT, livrée 80aa0327 ; (d) partage accepté : `access/service.ts` (UC08) et `backup/audit.ts` (SEC), règles du Journal à modifier ensemble ; (e) `uc08-LST` : non intégrée, à décider après le point 1 du plan ; (f) lever l'ATTRIBUTION_DOUBLE PIL/P0-INT sur `access/service.ts` et annoter CORR-DATA / CORR-IDENTITE (passage accordé à P0-INT).

**docs/STATUS.md** : UC-08 : « pour modifier, il faut voir » (LIRE) et historique filtré par élément lisible (HIST) intégrés ; LST non intégrée. UC-36 : mêmes deux fonctions ; deux sens de « voir » non unifiés. UC-14 : changer ou annuler la méthode exige de voir tout le projet (PIL-V2) ; retirer l'ancienne limite ; ajouter la limite « un refus tracé rend l'annulation automatique impossible ».

**docs/CONTRACTS.md** (journal des contrats, aucun contrat modifié ici) : `FORBIDDEN.details.readRequired` pour le refus de LIRE ; `FORBIDDEN.details.target` vaut toujours `null` pour un refus d'écriture de service (passage C-39) ; `history.list` sans projet réservé à l'administrateur (SEC-5) ; motifs de refus d'autres comptes neutres.

## Demandes au coordinateur

(aucune bloquante) — voir les lignes proposées ci-dessus pour le registre.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
