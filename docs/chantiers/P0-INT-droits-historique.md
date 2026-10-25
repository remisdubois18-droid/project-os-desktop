# P0-INT — Intégrer l'existant relu : « pour modifier, il faut voir » (LIRE), historique filtré (HIST), PIL-V2

- **Branche** : `claude/p0-int-droits-historique` (depuis `claude/scr-integration`)
- **UC** : UC-36, UC-08 (visibilité), UC-14 (migration de méthode)
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 10)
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

## Demandes au coordinateur

(aucune)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
