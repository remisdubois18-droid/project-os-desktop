# Revue sceptique — cadrage P1-PARTAGE

- **Cible** : `docs/revue/cadrages/CADRAGE_P1-PARTAGE.json` (brief : `BRIEF_P1-PARTAGE.md`).
- **Méthode** : lecture seule ; relecture des citations fichier:ligne sur le dépôt (HEAD = `claude/scr-integration`, `52d7312`) ; `git grep` sur les 153 refs `origin/*` (après `git fetch`).
- Repères : **[L]** lu dans le code, **[X]** exécuté, **[H]** hypothèse, **[N]** non vérifié.

## Verdict : **a_corriger**

Le cadrage est fidèle aux décisions et son constat « existe déjà / manque » est exact. Je n'ai trouvé ni faux ni danger bloquant. Quatre points de la mission et du découpage sont à corriger avant de lancer P1a (ci-dessous).

## Lentille 1 — fidélité à RC-4, RC-16, RC-17, RC-21, RC-23

- **Conforme [L]** : tout compte crée ses projets et en est propriétaire (RC-16) ; Lecture ou Modification sur tout le projet, rien de plus fin (RC-16) ; seul le propriétaire gère la liste, le relais ne la change pas (RC-17) ; changement de propriétaire par le propriétaire ou l'administrateur, historique gardé (RC-17, lecture [C] du recadrage) ; PMO/DSI lisent tout (RC-4) ; N+1 en lecture seule (RC-23). Aucune grille plus fine que Lecture/Modification dans la mission : le rôle « Propriétaire » est un rôle système caché, pas un choix de l'écran.
- **Ajouts qui ne sont pas des décisions du propriétaire**, correctement classés « décisions requises » avec recommandation non bloquante : motif obligatoire du transfert, ancien propriétaire en Lecture par défaut, portée du N+1 (chaîne ou directs ; propriétaire ou simple partagé), qui renseigne le N+1, étendue de « Lit tout l'espace » (journal, exports, sauvegardes en lecture), propriétaire des projets existants, visibilité de la liste des accès. Recommandations raisonnables. La décision « Modification inclut clôturer, archiver, migrer » est cohérente avec RC-4 (« prenne le relais »).
- **P1 — gravité moyenne — la mission n'est pas celle qui sera lancée.** La mission du JSON (1 445 caractères) couvre tout, N+1 compris, alors que l'estimation parle de deux sessions (P1a/P1b) ; le découpage annoncé (P1a = « rôles, crochet, anyAccount, partage, transfert, essais » sans onglet) livre une API sans écran : contraire à CLAUDE.md (« une tranche exécutable… un écran seul ne clôt pas » et inversement un moteur sans parcours non plus). Correction : P1a livre aussi l'onglet Partage et la case PMO/DSI (parcours testable de bout en bout) ; P1b = N+1 (seule partie dont la sémantique n'est pas confirmée) + guide + liste des projets sans propriétaire actif.

## Lentille 2 — vérité du code et des branches

### « existe_deja » : 12 lignes relues, toutes exactes
Vérifiés [L] : `decision.ts:36-50` (intersectScope), `:52` (scopeCovers), `:205` (decide) ; `presets.ts` (responsable-projet = lectures + écritures sans administration ; observateur = lectures) ; `catalog.ts:164` (`projects.create` = `w`, cible espace), `:633`-`:647` (access.*, admin, cible espace sauf `access.assign` = `optProject('scope.projectId')` et `access.unassign` = entité) ; `service.ts:3203`/`3228`/`3250`/`3279` (insertAssignment, assign, unassign, assertManageable), `:532` (assertDelegation), `:2221` (projectReaderCount) ; `access-delegation.test.ts:122-136` (Inès limitée à Alpha : attribue sur Alpha, refusée sur Bêta/espace, `access.roles` refusée) ; `projects.ts:216-265` (create sans attribution) ; `index.tsx:12` (`projectTabs: []`) ; `types.ts:742`, `manager.ts:114` (afterItemTransition) ; `pil-boutons-droits.spec.ts:46-58` (Observateur espace + Responsable sur Travaux). Plafond « always » = 65 (`access.test.ts:112`) : exact.
Non rejoué [N] : « 370 méthodes, aucune sous la règle par défaut » (le test l'imprime seulement ; je n'ai rien exécuté).

### « manque » : confirmé
`git grep -i -E "shareProject|transferProjectOwner|projectShares|managerId|manager_id|setCreatorRole|afterProjectCreate|anyAccount"` sur **les 153 refs origin/\*** (`-- src`) : **aucun résultat**. Contrôle de la recherche : `projectReaderCount` est trouvé dans `catalog.ts` de 138 refs sur 153 (la recherche fonctionne). Pas de propriétaire, partage, transfert, N+1 ni hook de création dans aucune branche. La migration `access.0003` n'existe pas (`migrations.ts` : 0001 et 0002 seulement).

### Recouvrement uc08-G1c : bien identifié
Registre (file `core/**`) : `stu-T7-b → stu-T4 → stu-T5 → uc08-G1c` ; G1c reste inscrite. La coordination doit la retirer ou la déplacer à P1 avant d'attribuer `core/projects.ts` (le cadrage le dit : P-1).

### Problèmes

| # | Gravité | Constat | Preuve | Correction |
|---|---|---|---|---|
| 1 | moyenne | Mission/découpage incohérents (voir lentille 1) | JSON : `mission` couvre N+1 ; `estimation_heures_agent` parle de P1a/P1b sans onglet | Mission P1a corrigée plus bas |
| 2 | **moyenne (sécurité du modèle)** | Le rôle Propriétaire est décrit comme contenant « les capacités de partage » de nature administration. Si ce sont les `access.assign`/`access.unassign` génériques : le propriétaire pourrait attribuer n'importe quel rôle qu'il détient, dont Propriétaire (deuxième propriétaire sans transfert) ou retirer l'attribution du dernier propriétaire ; et `assertDelegation` bloquerait de toute façon les méthodes nouvelles s'il ne détient pas leur nature | `service.ts:3228-3272` (assign/unassign n'ont aucune garde « propriétaire ») ; `delegation.ts:73` ; JSON risques « Anti-élévation » ambigu | Propriétaire = Modification + **seulement** les trois méthodes dédiées ; celles-ci font leur propre contrôle (propriétaire du projet ou administrateur) puis écrivent via `insertAssignment` ; garde « jamais zéro propriétaire » aussi dans `unassign` et à la désactivation d'un compte ; essai : propriétaire refusé sur `access.assign` générique |
| 3 | moyenne | `anyAccount` est prévu pour `projects.create`, `methods.list`, `methods.get`, mais pas `projects.list`. Un compte sans aucune attribution (cas normal : « tout compte crée ses projets ») n'a aucune permission « de n'importe quelle portée » : `anyScope` exige `grants.length > 0` | `decision.ts` (ligne « Liste de l'espace utile à tous », `anyScope && … grants.length > 0`) ; `catalog.ts:161` (`projects.list` en `anyScope`) ; l'assistant de création appelle `methods.list`/`methods.get` (`NewProjectWizard.tsx:224,247`) | Ajouter `projects.list` à la liste `anyAccount` ; l'essai « compte sans rôle crée et ouvre son premier projet » doit passer par l'écran (e2e), pas seulement par l'API. Autres lectures de liste nécessaires au parcours [N] : à mesurer |
| 4 | moyenne | Fichiers attribués incomplets : `docs/CONTRACTS.md` (journal des contrats, COORD ; un contrat `access.ts` change) absent de la liste ; le service d'écriture interne (`authorizeServiceWrite`, `service.ts:613`, appelé aussi par `imports/service.ts:764`) est couvert par `decide` mais l'essai « projet créé par import » n'est exigé que dans les risques | `service.ts:613-650` ; registre (« `docs/CONTRACTS.md` restent à la coordination ») | Ajouter `docs/CONTRACTS.md` (passage COORD) ; essai d'import dans les preuves de P1a |
| 5 | faible | P0-INT n'est plus « à faire » : sa fiche existe, état « actif », et attribue `access/service.ts` et `session.ts` (passages P-6) | `docs/chantiers/P0-INT-droits-historique.md` | Dépendance précisée : P1a ne démarre qu'après l'intégration de P0-INT (même fichier `service.ts`) |
| 6 | faible | Option plus petite non étudiée pour la visibilité : `anyScope` existe déjà ; mais elle ne couvre pas le compte sans aucune attribution, donc `anyAccount` est justifié (le cadrage a raison) | `decision.ts` | Aucune ; à garder comme justification écrite |
| 7 | faible | Réplication : les trois rôles à identifiants fixes seraient créés par migration `access.0003` sur chaque poste ; l'effet sur l'empreinte des tables répliquées et sur les espaces déjà synchronisés n'est pas examiné | `access/index.ts:95-111` (`access_roles` répliquée), `migrations.ts` | À tester en deux postes dans P1a (déjà exigé) ; sinon créer les rôles à l'activation du mode équipe (même transaction que l'attribution administrateur, `service.ts:2551`) |

### Découpage et estimation
- 1 300 à 1 900 lignes dont 55 % d'essais, 12 à 20 h : **hypothèse plausible**, mais 4 à 8 fois une session SCR (150 à 250 lignes). Avec les corrections, P1a ≈ 900 à 1 200 lignes [H], P1b ≈ 400 à 700 [H]. Si le budget est serré : P1a seule suffit à satisfaire RC-16/RC-17 ; RC-21/RC-23 (N+1) peuvent attendre la réponse du propriétaire sur la portée.
- L'alternative N+1 « attributions dérivées matérialisées » est raisonnable (aucune modification de la décision) mais doit marquer ces lignes comme non retirables à la main ; à trancher dans P1b, pas en P1a.

## Non vérifié
- Aucun essai, test ni typecheck exécuté (lecture seule) : les refus décrits (création par compte limité, API d'administration refusées au propriétaire) restent des lectures de code.
- Le comportement de l'assistant de création de projet et des écrans pour un compte sans attribution (autres appels de liste que `projects.list`/`methods.*`).
- La réception d'un projet créé hors origine par un autre poste (`sync/service.ts:2335`, `admitPulledOp`) et le filtre du point (`sync-server/authority.ts`, `readableProjectsOf`) : aucune modification attendue, à prouver par l'essai deux postes.
- État réel des responsables IDENTITE et K (aucune branche active) : celui du registre, non recontrôlé auprès du propriétaire.
- Chiffres de commits et de lignes d'uc08 : `git diff --stat` relu (+403 sur `access/service.ts`, 10 commits), pas la qualité du code.

## Mission P1a corrigée (≤ 1 500 caractères)

> Partage simple d'un projet, sans montrer les cinq rôles (RC-4, RC-16, RC-17). (1) Rôles système à identifiants fixes, insertion idempotente, non modifiables : Lecture (lectures), Modification (préréglage Responsable de projet), Propriétaire (Modification + seulement les méthodes de partage ci-dessous, sans access.assign ni access.unassign génériques). (2) Crochet générique afterProjectCreate (calqué sur afterItemTransition, e37a0817) appelé dans la transaction de projects.create : le créateur reçoit Propriétaire. En équipe, indicateur « anyAccount » sur projects.create, projects.list, methods.list, methods.get seulement ; aucune méthode « always ». (3) access.projectShares (lecture), access.shareProject {projectId, accountId, level read|write|none}, access.transferProjectOwner {projectId, newOwnerId, formerAccess read|write|none, motif} : propriétaire ou administrateur seulement, contrôle propre à ces méthodes ; jamais zéro propriétaire (access.unassign et désactivation de compte inclus) ; historique des propriétaires au journal. (4) Onglet « Partage » du projet (Lecture ou Modification seulement) ; case « Lit tout l'espace » (PMO/DSI) dans Membres et rôles. Hors périmètre : N+1, guide. Preuves : compte sans rôle crée et ouvre son projet ; propriétaire non administrateur partage seul ; Modification ne gère pas la liste ; transfert par l'administrateur ; rejeu deux postes sans « Rejeu divergent » ; e2e du parcours ; typecheck, lint:boundaries. Pas de suite complète.

## Fichiers attribués à P1a (liste corrigée)

Inchangés par rapport au cadrage : `src/core/access/{sharing.ts,catalog.ts,decision.ts,index.ts}`, `src/core/contracts/api/access.ts`, `src/backend/modules/access/{sharing.ts,service.ts,index.ts,migrations.ts}`, `src/backend/modules/types.ts`, `src/backend/workspace/{session.ts,manager.ts}`, `src/backend/modules/core/projects.ts`, `src/backend/modules/sync/recovery-fields.ts`, `src/core/journal/action-labels.ts`, `tests/unit/migrations-frozen.test.ts`, `tests/unit/access.test.ts`, `src/renderer/features/access/{index.tsx,SharingTab.tsx,MembersPage.tsx,access.css}`, `tests/unit/partage-projet.test.ts`, `tests/integration/partage-projet.test.ts`, `tests/integration/partage-projet-deux-postes.test.ts`, `tests/e2e/partage-projet.spec.ts`, `docs/chantiers/P1-PARTAGE.md`.

**Ajouté** : `docs/CONTRACTS.md` (ligne du journal, passage COORD).
**Retiré de P1a (reporté à P1b)** : `docs/guide/13-comptes-equipe.md` ; la colonne `manager_id` (migration N+1) ; tout code N+1.
**Préalables** : P0-INT intégré ; ligne `uc08-G1c` retirée ou déplacée ; attribution de `contracts/api/access.ts` et transfert des fichiers IDENTITE tranchés par la coordination (moment A/B).

## Décisions requises (inchangées ; aucune bloquante pour P1a)
Voir le JSON. À ajouter : *les trois méthodes dédiées sont-elles les seules à pouvoir attribuer Propriétaire ?* Recommandation : oui (point 2). Non bloquant.

**Peut démarrer sans décision : oui** (P1a), une fois les préalables ci-dessus levés.
