# P1a — Partage simple d'un projet (Lecture / Modification, propriétaire, transfert, PMO/DSI)

- **Branche** : `claude/p1a-partage` (depuis `claude/scr-integration`, P0-INT intégrée)
- **UC** : UC-36 (comptes, droits), UC-08
- **État** : actif — lancé le 2026-10-25 par ORCH (vague 10)
- **Source** : `docs/revue/cadrages/CADRAGE_P1-PARTAGE.json` (cadrage) et `docs/revue/cadrages/REVUE_P1-PARTAGE.md` (contre-revue indépendante : mission corrigée ci-dessous, 7 problèmes). Décisions du propriétaire : RC-4, RC-16, RC-17 (`docs/revue/RECADRAGE_2026-10-25.md`).
- **Estimation** [H] : 900-1 200 lignes (55 % d'essais), 8-14 h d'agent. Découpe en commits successifs (rôles + crochet, API de partage, écran, e2e) pour pouvoir t'arrêter proprement.
- **Hors périmètre (P1b)** : responsable N+1 (RC-21, RC-23), colonne `manager_id`, guide, liste des projets sans propriétaire actif. Ne reprends ni `createScope` ni la grille UC08 (mise de côté, RC-2/RC-16) ; la ligne `uc08-G1c` est retirée du registre au profit de P1a.

## Mission

Partage simple d'un projet, sans montrer les cinq rôles (RC-4, RC-16, RC-17). (1) Rôles système à identifiants fixes, insertion idempotente, non modifiables : Lecture (lectures), Modification (préréglage Responsable de projet), Propriétaire (Modification + seulement les méthodes de partage ci-dessous, sans access.assign ni access.unassign génériques). (2) Crochet générique afterProjectCreate (calqué sur afterItemTransition, e37a0817) appelé dans la transaction de projects.create : le créateur reçoit Propriétaire. En équipe, indicateur « anyAccount » sur projects.create, projects.list, methods.list, methods.get seulement ; aucune méthode « always ». (3) access.projectShares (lecture), access.shareProject {projectId, accountId, level read|write|none}, access.transferProjectOwner {projectId, newOwnerId, formerAccess read|write|none, motif} : propriétaire ou administrateur seulement, contrôle propre à ces méthodes ; jamais zéro propriétaire (access.unassign et désactivation de compte inclus) ; historique des propriétaires au journal. (4) Onglet « Partage » du projet (Lecture ou Modification seulement) ; case « Lit tout l'espace » (PMO/DSI) dans Membres et rôles. Hors périmètre : N+1, guide. Preuves : compte sans rôle crée et ouvre son projet ; propriétaire non administrateur partage seul ; Modification ne gère pas la liste ; transfert par l'administrateur ; rejeu deux postes sans « Rejeu divergent » ; e2e du parcours ; typecheck, lint:boundaries. Pas de suite complète.

Décisions par défaut retenues par la coordination (non bloquantes, à consigner dans le journal) : motif obligatoire du transfert ; l'ancien propriétaire garde au choix Lecture, Modification ou rien (défaut Lecture) ; seules les trois méthodes dédiées peuvent attribuer Propriétaire ; « Modification » = tout le projet sauf la gestion de la liste des accès et le changement de propriétaire ; en mode individuel, l'onglet Partage n'est pas affiché ; projets existants d'un espace passé en équipe : propriétaire = compte administrateur (à signaler à l'écran). Lis le cadrage JSON pour les risques (réplication, `access.0003`, `recovery-fields`, import de projet).

## Fichiers attribués (seuls modifiables)

- `src/core/access/sharing.ts`
- `src/core/access/catalog.ts` (uniquement les entrées des méthodes de partage et les indicateurs anyAccount ; uniquement, passage accordé à P1a le 2026-10-25)
- `src/core/access/decision.ts`
- `src/core/access/index.ts`
- `src/core/contracts/api/access.ts` (uniquement les méthodes et essais de partage de projet ; passage accordé à P1a le 2026-10-25)
- `src/backend/modules/access/sharing.ts`
- `src/backend/modules/access/service.ts` (uniquement le partage de projet (shareProject, transferProjectOwner, projectShares), la garde « jamais zéro propriétaire » et le crochet de création ; uniquement, passage accordé à P1a le 2026-10-25)
- `src/backend/modules/access/index.ts`
- `src/backend/modules/access/migrations.ts`
- `src/backend/modules/types.ts` (uniquement le type du crochet afterProjectCreate ; uniquement, passage accordé à P1a le 2026-10-25)
- `src/backend/workspace/session.ts` (uniquement l'option du crochet afterProjectCreate ; uniquement, passage accordé à P1a le 2026-10-25)
- `src/backend/workspace/manager.ts` (uniquement la ligne du crochet afterProjectCreate ; uniquement, passage accordé à P1a le 2026-10-25)
- `src/backend/modules/core/projects.ts` (uniquement l'appel du crochet dans projects.create ; uniquement, passage accordé à P1a le 2026-10-25)
- `src/backend/modules/sync/recovery-fields.ts`
- `src/core/journal/action-labels.ts`
- `tests/unit/migrations-frozen.test.ts`
- `tests/unit/access.test.ts` (uniquement les méthodes et essais de partage de projet ; passage accordé à P1a le 2026-10-25)
- `src/renderer/features/access/index.tsx`
- `src/renderer/features/access/SharingTab.tsx`
- `src/renderer/features/access/MembersPage.tsx`
- `src/renderer/features/access/access.css`
- `tests/unit/partage-projet.test.ts`
- `tests/integration/partage-projet.test.ts`
- `tests/integration/partage-projet-deux-postes.test.ts`
- `tests/e2e/partage-projet.spec.ts`
- `docs/CONTRACTS.md` (uniquement la ligne du journal du contrat access ; uniquement, passage accordé à P1a le 2026-10-25)
- `docs/chantiers/P1a-partage.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). Passages accordés (P-6) : fichiers `src/backend/modules/access/**` et `src/renderer/features/access/**` (IDENTITE, sans session), `src/core/contracts/api/access.ts` (K), `types.ts`, `session.ts`, `manager.ts` (COORD, DATA, R), `core/projects.ts`, `recovery-fields.ts`, `action-labels.ts` (files de passage de chantiers à l'arrêt) ; `uc08-G1c` retirée. Tous ces chantiers sont à l'arrêt, sans commit non intégré sur ces fichiers.

2026-10-25 — Commit 1-2 (session P1a) : crochet `afterProjectCreate` (types/session/manager/projects), migration `access.0003` (3 rôles système à identifiants fixes, figée dans `migrations-frozen`), `anyAccount` (4 méthodes), méthodes `access.projectShares/shareProject/transferProjectOwner`, garde « jamais zéro propriétaire », rôles système non modifiables, propriétaire des projets existants au passage en équipe. Décisions de détail prises : (a) noms stockés des rôles « Partage : Lecture / Modification / Propriétaire » (un rôle libre nommé « Lecture » existe dans des espaces et dans les essais) ; (b) les trois méthodes sont de nature « administration » (ni Lecture ni Modification ne les ont) ; (c) « désactivation de compte » : la propriété est conservée, l'administrateur transfère ensuite (la liste des projets sans propriétaire actif relève de P1b) ; (d) l'adoption des projets existants est inscrite au journal de l'espace, pas à celui du projet (dernière activité inchangée).

2026-10-25 — Commit 3-4 (session P1a) : onglet « Partage » (`SharingTab.tsx`, visible en équipe seulement par `hasProjectData` du module `access`), case « Lit tout l'espace » dans Comptes (rôle système Lecture sur l'espace, via `access.assign/unassign`), rôles système marqués et non modifiables à l'écran, ligne `docs/CONTRACTS.md`, essais deux postes (`partage-projet-deux-postes`), import de projet, e2e `partage-projet.spec.ts` (vert). Reste hors P1a : voir « Demandes ».

## Demandes au coordinateur

- **Essais existants hors liste, devenus faux par la décision RC-16 (tout compte crée ses projets / liste les projets) et par les trois rôles système présents dès la migration** — à corriger par leur responsable ou à m'accorder le passage (modifications mécaniques, 6 assertions) :
  - `tests/integration/access.test.ts` : l. 77 (`access.roles` attendu = un seul rôle ; il y a maintenant 3 rôles « Partage : … » en plus), l. 140 (`projects.list` refusé à un compte sans attribution : désormais permis, résultat vide), l. 246 (`access.assignments` de longueur 1 : le compte administrateur reçoit aussi Propriétaire des 2 projets existants), l. 296 (`methods.get` refusé : désormais permis à tout compte).
  - `tests/integration/acces-copies.test.ts` l. 154 (`projects.list` refusé : désormais permis, liste vide).
  - `tests/integration/sec2f-nom-projet-liste.test.ts` (2 essais : un compte qui lit la fiche d'un projet sans « Lister les projets » le voit désormais dans la liste, `listed: true`).
  - `tests/e2e/access.spec.ts` l. 94-96, 106, 122, 130-134 (refus de « Créer un projet » à Bob : désormais permis ; l'aperçu dit « accordée » pour `projects.create`) ; `tests/e2e/uc08-lecture-limitee.spec.ts` (message « Votre compte ne peut pas lister les projets de cet espace » : `projects.list` n'est plus refusée).
  - Modifications faites par P1a dans `tests/unit/access.test.ts` (fichier attribué) : deux assertions qui prenaient `projects.create` comme exemple de méthode d'espace refusée prennent `access.createRole`.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
