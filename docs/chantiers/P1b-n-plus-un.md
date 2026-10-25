# P1b — Responsable N+1 (lecture seule), guide du partage, projets sans propriétaire actif

- **Branche** : `claude/p1b-n-plus-un` (depuis `claude/scr-integration`)
- **UC** : UC-36, UC-08
- **État** : livré sur la branche, en attente d'intégration (voir le journal) — lancé le 2026-10-25 par ORCH (vague 14)
- **Source** : `docs/revue/cadrages/CADRAGE_P1-PARTAGE.json` et `REVUE_P1-PARTAGE.md` (P1b) ; RC-21, RC-23 ; `docs/chantiers/P1a-partage.md`
- **Estimation** [H] : 4-7 h d'agent.

## Mission

Suite de P1a (intégrée). (1) **N+1** (RC-21, RC-23) : un champ « responsable (N+1) » sur chaque compte (colonne additive, migration `access.0004` en dernier) ; le N+1 voit en **LECTURE SEULE** tous les projets de son équipe, sans rien modifier ; le relais en modification se donne projet par projet par le propriétaire (RC-16/17, inchangé). Décisions par défaut de la coordination (non bloquantes, à consigner) : portée = **toute la chaîne des subordonnés** (directs et indirects), lecture seule ; « projets de son équipe » = projets dont un subordonné est propriétaire ou a un accès ; c'est l'**administrateur** qui renseigne le N+1 (écran Membres et rôles) ; aucun cycle possible (refus si un compte devient son propre supérieur) ; N+1 = en plus de « Lit tout l'espace » (PMO/DSI), pas à la place. Choisis le plus petit mécanisme (calcul à la décision vs attributions dérivées matérialisées : décris l'option retenue et pourquoi ; si dérivées, lignes non retirables à la main) et prouve-le en deux postes. (2) **Projets sans propriétaire actif** (compte désactivé ou supprimé) : liste visible de l'administrateur, avec action de transfert existante. (3) **Guide** `docs/guide/13-comptes-equipe.md` : partage simple, propriétaire, transfert, PMO/DSI, N+1, limites. Preuves : unitaires (chaîne, cycle), intégration (N+1 lit, n'écrit pas ; retiré du N+1 = perd la lecture), deux postes, e2e du parcours, typecheck, lint:boundaries ; les essais d'accès existants restent verts.

Fichiers partagés (catalogue, `recovery-fields`, `action-labels`, `migrations-frozen`, journal du contrat) : ajouts seulement.

## Fichiers attribués (seuls modifiables)

- `src/core/access/sharing.ts`
- `src/backend/modules/access/sharing.ts`
- `src/renderer/features/access/SharingTab.tsx`
- `src/renderer/features/access/MembersPage.tsx`
- `src/renderer/features/access/access.css`
- `tests/unit/partage-projet.test.ts`
- `tests/integration/partage-projet.test.ts`
- `tests/integration/partage-projet-deux-postes.test.ts`
- `tests/e2e/partage-projet.spec.ts`
- `docs/guide/13-comptes-equipe.md`
- `src/core/access/decision.ts` (uniquement le N+1 (champ, décision de lecture seule, écran) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement le N+1 (champ, décision de lecture seule, écran) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/index.ts` (uniquement le N+1 (champ, décision de lecture seule, écran) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/contracts/api/access.ts` (uniquement le N+1 (champ, décision de lecture seule, écran) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/service.ts` (uniquement le N+1 (champ, décision de lecture seule, écran) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/index.ts` (uniquement le N+1 (champ, décision de lecture seule, écran) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/access/migrations.ts` (uniquement le N+1 (champ, décision de lecture seule, écran) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement si une méthode est ajoutée ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/journal/action-labels.ts` (uniquement les libellés ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/migrations-frozen.test.ts` (uniquement l'empreinte `access.0004` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/unit/access.test.ts` (uniquement les cas du N+1 ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/P1b-n-plus-un.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). P1a, P1a-fix, COM-1a, P3a, P4a, P8a sont intégrées dans `claude/scr-integration` ; P3b, P8b, P4B sont en cours et partagent `catalog.ts`, `recovery-fields.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : ajouts seulement, la coordination résout les conflits d'ajout.

2026-10-25 — Session P1b, commit 1 (`9d64e74`) : modèle et décision. **Option retenue : calcul à la décision** (et non attributions dérivées matérialisées). Raison : le N+1 est une conséquence de deux faits déjà répliqués (`manager_id` du compte, attributions de projet des subordonnés) ; le recalculer à chaque relecture de l'état (`derivedReads`, `AccessService.load`) ne crée aucune ligne, donc rien à marquer « non retirable », rien à rejouer (pas de risque « Rejeu divergent »), pas de recalcul à écrire pour les cas désactivation / changement de propriétaire / retrait du lien. Surface : un champ optionnel `derivedReads` dans `AccessState`, lu par `grantsFor` (décision, aperçu, filtres de liste) et `heldPermissions` (réception des postes, `projectReach`) ; aucune autre fonction de décision ne change. Étendue : exactement les permissions du rôle système Lecture (essai d'égalité des méthodes accordées), sur un projet, sans règle. Décisions de détail : (a) « projets de son équipe » = tout projet où un subordonné (direct ou indirect, actif ou non) a une attribution **limitée à ce projet** ; une attribution d'espace (PMO/DSI) ne compte pas ; (b) responsable désactivé : aucune décision accordée (sortie normale de `decide`) ; il doit être actif pour être choisi ; (c) un lien orphelin ou un cycle déjà présent dans les données ne boucle pas (parcours à ensemble de visités) ; (d) garde anti-élévation de `access.updateAccount.managerId` : l'appelant doit détenir la lecture de tout l'espace, sinon un compte limité à « Modifier un compte » se ferait N+1 de tout le monde ; (e) le propriétaire voit dans `projectShares.managerReaders` qui le lit par la hiérarchie (information, sans bouton).
2026-10-25 — Commit 2 : essais d'intégration (8 cas N+1 + liste sans propriétaire) et deux postes + point (le N+1 reçoit et lit sur son poste, n'écrit rien, perd la lecture au retrait du lien). Contrôle négatif : avec `derivedReads: []`, 8 de ces essais échouent. Commit 3 : écran Membres (colonne « Responsable (N+1) », encadré « Projets sans propriétaire actif » avec transfert) et mention dans l'onglet Partage. Commit 4 : section du guide `docs/guide/13-comptes-equipe.md` (le fichier existait déjà, section ajoutée). Commit 5 : e2e.

2026-10-25 — Relecture adversariale du diff (une seule) : un défaut corrigé — `access.ownerlessProjects` aurait montré les noms de tous les projets à un compte qui n'a que cette capacité ; la liste est désormais filtrée par « le compte liste le projet » (SEC-9), essai ajouté. Limites relevées, non corrigées : (1) deux postes hors ligne qui posent des liens croisés (X sous Y d'un côté, Y sous X de l'autre) : la seconde opération reçue est refusée par le contrôle de cycle (« reçue en échec »), le calcul reste sûr (parcours à visités) ; (2) un responsable désactivé sur un autre poste avant le rejeu du lien fait aussi refuser ce rejeu (même classe que les conflits de nom existants) ; (3) deux postes physiques non essayés, les essais sont en processus.

## Vérifications exécutées (session P1b)

- `npm run typecheck` : propre. `npm run lint:boundaries` : conformes.
- Essais ciblés (56 fichiers : `tests/integration/acces*`, `access*`, `partage-projet*`, `sec2f*`, `tests/unit/access*`, `partage-projet`, `contrat-k14`, `recovery-fields-inventory`, `migrations-frozen`) : 601 passent, 2 échouent — les 2 essais `sec2f-nom-projet-liste` déjà connus (P1a-fix, demande ouverte), qui échouent identiquement sur la base `2e559d7` (rejoué dans un worktree).
- e2e `partage-projet.spec.ts` après `node scripts/build.mjs` : 2/2.
- `node docs/guide/verifier-guide.mjs` : mêmes 13 lignes d'écart qu'avant ce chantier, aucune sur `13-comptes-equipe.md`.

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
