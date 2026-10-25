# COM-1b — Communications : réplication entre postes et bibliothèque standard complète

- **Branche** : `claude/com-1b-communications-suite` (depuis `claude/scr-integration`)
- **UC** : UC-23 à UC-25, UC-42
- **État** : à intégrer (travail terminé et poussé le 2026-10-25) — lancé le 2026-10-25 par ORCH (vague 14)
- **Source** : `docs/revue/cadrages/CADRAGE_P2-COMM.md` (D1, D2), `REVUE_P2-COMM.md`, `docs/chantiers/COM-1a-communications.md` (demande 4) ; RC-7, RC-9
- **Estimation** [H] : 3-6 h d'agent.

## Mission

Suite de COM-1a (intégrée). (1) **Réplication** : décision de coordination [C] — les communications sont des données de projet et suivent le compte entre postes (RC-7 « mes projets depuis n'importe quel PC ») : déclare la réplication de la table `communications` (portée projet, `tableScopes`, patron `meeting_agenda` / `checklists` de P3b si déjà présent), les entrées de `recovery-fields`, et prouve par un essai **deux postes** sans « Rejeu divergent » (création, modification, archivage), plus l'essai de droits (Lecture ne modifie pas). Si la réplication exige une migration, ajoute-la en dernier. (2) **Bibliothèque standard complète** : COM-1a livre 6 modèles ; ajoute les 10 autres de la liste D1 du cadrage (convocation de réunion, ordre du jour, demande d'information, lancement de projet, clôture de phase, clôture de projet, bilan mensuel, changement de planning, escalade, remerciements/fin de mission) comme **BROUILLON à valider** par le propriétaire (génériques, aucune règle Exempleville, variables `{{…}}` résolues depuis le projet, valeur absente = « à compléter ») ; liste finale dans le compte rendu. (3) Garde-fou : un standard n'est jamais modifié en place (copie dans le projet). Preuves : unitaires des rendus des 10 modèles (4 formats), intégration deux postes, e2e `communications.spec.ts` toujours vert. Rien d'autre.

Fichiers partagés (catalogue, `recovery-fields`, `migrations-frozen`, journal du contrat) : ajouts seulement, à la fin des listes.

## Fichiers attribués (seuls modifiables)

- `src/core/communications/**`
- `src/backend/modules/communications/**`
- `src/renderer/features/communications/**`
- `tests/unit/communications*.test.ts`
- `tests/integration/communications*.test.ts`
- `tests/e2e/communications*.spec.ts`
- `src/backend/modules/sync/recovery-fields.ts` (uniquement les entrées de réplication de `communications` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/migrations-frozen.test.ts` (uniquement la migration éventuelle ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement si une méthode est ajoutée ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/COM-1b-communications-suite.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). P1a, P1a-fix, COM-1a, P3a, P4a, P8a sont intégrées dans `claude/scr-integration` ; P3b, P8b, P4B sont en cours et partagent `catalog.ts`, `recovery-fields.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : ajouts seulement, la coordination résout les conflits d'ajout.

2026-10-25 — COM-1b, commit 1 : réplication de `communications` (module : `replication` + `tableScopes` projet ; `recovery-fields` : 4 entrées, sans migration) ; `tests/integration/communications-deux-postes.test.ts` (3 essais : deux postes création/copie/modification/archivage sans « Rejeu divergent », trois espaces identiques ; droits Lecture ; portée projet) — rouge sans la déclaration (mutation vérifiée).
2026-10-25 — COM-1b, commit 1 (suite) : dix modèles ajoutés à la bibliothèque (16 au total, BROUILLON à valider, aucune règle Exempleville) ; unitaires des rendus dans 4 formats, valeurs absentes ; intégration des 16 copies sans altération de la bibliothèque ; e2e `communications.spec.ts` vert.

## Demandes au coordinateur

1. **`tests/integration/sync-portees-coordination.test.ts`** (non attribué) est rouge avant et après ce chantier : il attend les seules portées de `imports` sans `import_mappings` (ajoutée par P4a). À corriger par la coordination.
2. **Guide** `docs/guide/15-communications.md` : mentionner la liste des 16 modèles et la synchronisation entre postes (fichier non attribué à COM-1b).
3. **Portée `workspace` des modèles communs** : `project_id` nullable ; une ligne à `project_id` nul serait de portée espace (remise à tous les postes). Aucun écran n'en crée aujourd'hui ; à reconsidérer si des modèles communs sont ajoutés.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
