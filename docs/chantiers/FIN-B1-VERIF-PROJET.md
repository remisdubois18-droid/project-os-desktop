# FIN-B1-VERIF-PROJET — Vérifier sous Linux les fonctions de projet encore « intégré » (UC-09 rôles, UC-10 objets liés, UC-19 coût, UC-22 archivage, UC-26 éditeur)

- **Branche** : `claude/fin-b1-verif-projet`, depuis la tête `43fbdd8e` (D-214, ORCH, 2026-11-12). Dépôt : dépendances installées par `npm ci` (absentes au départ), `node scripts/build.mjs` réussi, lanceur e2e vérifié (`phase-roles`, `baselines-cost`, `documents` : 5/5 verts avant mon travail).
- **UC** : UC-09 (rôles de projet), UC-10 (condition « objets liés »), UC-19 (coût dans les références), UC-22 (archivage), UC-26 (ouvrir avec un éditeur). Couverts **seulement sur preuve** e2e (voir « Journal »).
- **Décisions** : D-214 (lot) ; D-133 (une méthode est une donnée) ; ADR-R7 (rôles = information, aucun droit) ; RC-16 / RC-17 du recadrage du 2026-10-25 (droits : Lecture ou Modification sur tout le projet, propriétaire seul gère les accès) ; D-UC… des chantiers d’origine cités ci-dessous. Aucune décision nouvelle demandée.
- **Chantiers d’origine** : UC-09 → chantier R lot R7 (`docs/chantiers/R-noyau.md`) ; UC-10 → SCR-A1 / A1b / A1c (`claude/scr-a1-condition-objets-lies`, déjà reprise dans l’assemblage : `scr-a1-linked.test.ts` présent à la tête) ; UC-19 → chantier R lot R5 ; UC-22 → T5 (coordination) ; UC-26 → chantier D (`docs/chantiers/D-documents.md`).

## Cartographie de départ ([V] lu à `43fbdd8e`)

| UC | Ce qui existe (code) | Essais qui existent | Ce qui manque pour « vérifié (Linux) » |
|---|---|---|---|
| UC-09 rôles | `phases.assignRole` (`core/phases.ts`), `ProjectRoles` (`PhasesTab.tsx:287`), badge « absent de la version de la méthode », bouton « Retirer » seulement pour un rôle absent, historique `role_assigned` | e2e `phase-roles.spec.ts` (Studio → attribution → rappel de phase → historique) ; intégration `phase-roles.test.ts` (5), `access-phase-roles.test.ts` | e2e : **retrait** par l’écran, **rôle absent de la version** (migration puis affichage), **persistance après relance** (dit explicitement non prouvée par STATUS), **droits réduits** (compte en Lecture : tableau sans saisie ; compte en Modification : attribue), deux postes (hors Linux monoposte : limite) |
| UC-10 objets liés | `linked` dans le contrat, résolveur pur, `items.transition` / `availableTransitions`, carte « Éléments liés » de `WorkflowsEditor.tsx` | intégration `conditions-linked.test.ts`, `scr-a1-linked.test.ts`, `scr-a1b-linked-sheet.test.ts` ; **aucun e2e** | e2e : transition refusée et expliquée à l’écran tant qu’un objet lié est dans l’état gardé, acceptée une fois l’objet traité, état conservé après relance |
| UC-19 coût | `baselines.capture` (budget), onglet « Références » `[data-baseline="budget"]`, `baselines.compare` | e2e `baselines-cost.spec.ts` (capture et comparaison par l’API, une seule session), intégration `baselines-cost.test.ts` | e2e : **relance de l’application** puis relecture de la référence (persistance), **changement majeur** réel (demande de changement approuvée → nouvelle référence → coût comparé) par l’écran, budget **non configuré = aucune valeur, jamais 0** |
| UC-22 archivage | `projects.archive` / `projects.unarchive`, boutons « Archiver » / « Sortir des archives » (`ClosurePanel.tsx:140-162`), filtre « Archivés » (`ProjectsPage.tsx:194`) | intégration `phases.test.ts:172-203`, e2e `phases.spec.ts` (clôture, relance, réouverture) | e2e : archiver depuis un projet clôturé, **retrouver** par le filtre « Archivés », **lire** (lecture seule : aucun « + », pas de réouverture), relance, **désarchiver**, historique |
| UC-26 éditeur | `documents.openForEdit` / bouton « Ouvrir pour modifier », détection au retour (focus) → version « Modifiée hors application », « Vérifier les fichiers modifiés » | e2e `documents.spec.ts` (parcours complet avec `shell.openPath` simulé : vert à l’état de départ) | e2e dédié : cas **d’erreur** de l’ouverture (l’éditeur renvoie un message : le produit le dit, aucune version), **contenu de la version enregistrée relu sur les octets** après relance, empreinte identique = aucune version, deux retours successifs |

**Aucune seconde implémentation** : tous les essais passent par l’API et les écrans existants ; aucune fonction nouvelle. Branches non intégrées regardées (`git fetch --all --prune`, 425 branches distantes) : `claude/scr-a1-condition-objets-lies`, `claude/collab-s1-roles`, `claude/t4-archiver` ne sont pas ancêtres de la tête mais leur contenu utile (condition `linked`, archivage de cartes/colonnes, tableaux) est déjà dans l’assemblage sous d’autres commits ; `t4-archiver*` concerne l’archivage des **cartes** du Kanban, pas du **projet** (UC-22) : sans lien.

## Fichiers attribués (D-214 ; liste FERMÉE)

- Essais neufs : `tests/e2e/fin-b1-*.spec.ts`, `tests/integration/fin-b1-*.test.ts`.
- Correctifs de défauts trouvés par ces essais : `src/backend/modules/core/**` (sauf `methods.ts`, `phases.ts`, `obligations.ts`, `project-migration.ts` du Studio : Demande), `src/renderer/features/projects/**` (sauf écrans du Studio et des attendus), module des changements majeurs.
- Cette fiche. **Pas de migration** (aucune prévue ; si un défaut l’exige : ajout à `tests/unit/migrations-frozen.test.ts`).

**Non attribués — Demande** : `documents/**` et formats (FIN-D) ; `access/**`, extensions, fournisseurs, assistants, transcription (FIN-B2) ; `sync/**`, `recordings/**` (FIN-A) ; `methods.ts`, `phases.ts`, `obligations.ts`, `project-migration.ts` (Studio : Demande).

**Jamais** : modifier une migration figée ; changer le comportement d’un projet existant ; coder une règle propre à une organisation ; toucher grille des droits, équipe complète (SD), connecteurs par familles (CF) ; réintroduire `Expression_Besoin` ; écrire « vérifié (Linux) » sans un e2e qui joue le parcours réel ; simuler autre chose que l’appel système d’ouverture (UC-26).

## Critères vérifiables

1. Un fichier `tests/e2e/fin-b1-<uc>.spec.ts` par UC (UC-09 : `roles`, UC-10 : `objets-lies`, UC-19 : `cout-references`, UC-22 : `archivage`, UC-26 : `editeur`), chacun joué sur l’application construite, avec relance de l’application quand la persistance est en jeu.
2. Pour chaque essai vert à l’écriture : une mutation du produit constatée rouge, puis annulée, notée au journal.
3. `npm run typecheck` à 0, `npm run lint:boundaries` et `npm run lint:overlaps` propres à chaque commit.
4. Fin : `npx vitest run` et `node scripts/run-e2e.mjs` complets, résultats exacts ci-dessous.

## Demandes

(aucune à ce jour)

## Journal des essais (mutations constatées)

Aucun essai neuf n'a été constaté rouge avant le code : **aucun défaut produit n'a été trouvé** (les cinq parcours passent sur le produit tel quel ; le seul rouge rencontré venait de mes propres sélecteurs, corrigés avant commit). La preuve que chaque vert n'est pas creux est donc la **mutation** : le produit est abîmé, l'essai est constaté rouge pour la bonne raison, puis la mutation est annulée (`git checkout`, produit reconstruit).

| Essai | Mutation du produit (annulée) | Rouge constaté |
|---|---|---|
| `fin-b1-archivage` (1) | `ClosurePanel.tsx` : le bouton « Archiver » n'appelle plus `projects.archive` | « Archivé » attendu, « Clôturé » reçu |
| `fin-b1-archivage` (2) | `ClosurePanel.tsx` : « Sortir des archives » montré sans contrôle du droit | bouton attendu absent (0), reçu 1 |
| `fin-b1-cout-references` | `baselines.ts` : le budget n'est plus capturé (`budget = null`) | `12 000` attendu, « non configuré » reçu |
| `fin-b1-roles` (1) | `PhasesTab.tsx` : badge « absent de la version » retiré ; puis vider le champ ne retire plus l'attribution | « absent de la version de la méthode » absent ; « Pilote : … (non attribué) » absent |
| `fin-b1-roles` (2) | `PhasesTab.tsx` : saisie proposée sans contrôle du droit d'attribuer | champ attendu absent (0), reçu 1 |
| `fin-b1-objets-lies` | `conditions.ts` : la condition `linked` est toujours satisfaite | « Terminée » attendu désactivé, reçu actif |
| `fin-b1-editeur` (a) | `shell-handlers.ts` : l'erreur du système à l'ouverture est avalée | message « Impossible d’ouvrir le fichier : … » absent |
| `fin-b1-editeur` (b) | `DocumentsTab.tsx` : l'écouteur de retour dans la fenêtre (focus) retiré | version 2 « Modifiée hors application » absente |

Écarts d'essai (mes erreurs, pas des défauts produit) : libellé « Objet de la dépense » du titre d'une ligne budgétaire ; l'onglet « Budget » (pas « Tout ») liste les lignes ; ligne de rôle éditable sans mention « non attribué » ; libellé d'historique « Rôle « X » : attribution retirée (Y) » ; décision à instruire demande « Décideur » et « Date de décision » avant « Enregistrer la décision » ; `dialog` de l'ancienne page après relance.

## Ce que chaque essai joue (réel / simulé)

- **UC-09** `fin-b1-roles.spec.ts` (2 essais) : attribuer (deux rôles), retirer (champ vidé), relancer l'application et relire, migrer vers une version sans le rôle « Sponsor » (badge, attribution gardée, saisie retirée, seul « Retirer »), historique des quatre événements ; sous droits réduits (équipe ; `access.shareProject` Lecture / Modification posé par l'API, comptes choisis par `access.selectAccount`) : Lecture lit sans attribuer (note, aucun champ, appel refusé), Modification attribue, Lecture relit. Réel : écrans, base, moteur de droits. Simulé : rien. Déclaration des rôles au Studio : `phase-roles.spec.ts` (inchangé).
- **UC-10** `fin-b1-objets-lies.spec.ts` : condition déclarée dans le Studio (carte « Éléments liés » de « Tout état → Terminée »), publiée, dépendance posée par l'onglet « Dépendances », refus expliqué avec le message de la méthode (bouton désactivé), autre transition permise, refus tenu après relance, décision prise, passage accordé. Simulé : rien.
- **UC-19** `fin-b1-cout-references.spec.ts` : ligne budgétaire créée à l'écran (12 000), référence initiale, demande de changement instruite (impact) puis approuvée, coût modifié (14 000), écart +2 000 lu, nouvelle référence liée au changement, relance, comparaison aux références n° 1 (+2 000) et n° 2 (aucun écart) ; méthode sans budget : aucun tableau de coût, jamais 0. La méthode d'exemple de pilotage est importée par l'API (fixture, budget non validé : décision humaine attendue, inchangé).
- **UC-22** `fin-b1-archivage.spec.ts` (2 essais) : clôture par l'écran, archiver, lecture seule, filtres « Actifs » / « Clôturés » / « Archivés », relance, désarchiver (retour en « Clôturés », « Rouvrir » de nouveau proposé), historique ; sous droits réduits : Lecture retrouve et lit le projet archivé sans pouvoir le sortir des archives, Modification le peut.
- **UC-26** `fin-b1-editeur.spec.ts` : document ajouté par l'écran « Ajouter un document… », ouverture (le système reçoit la copie de travail, non le fichier de la version 1), fichier réécrit sur le disque, vrai événement de focus, version 2 « Modifiée hors application » dont les octets portent l'ajout, version 1 intacte (empreinte), retour inchangé : aucune version, deuxième modification : version 3 cumulant les deux ajouts, éditeur indisponible : message du système affiché, aucune version, relance : trois versions, octets de la version 3 identiques, copie de travail identique, réouverture. **Simulé** : l'appel `shell.openPath` d'Electron (chemin noté, ou message d'erreur renvoyé) ; tout le reste est réel.

## Journal

- 2026-11-12 — Étape 0 : fiche écrite sur le code réel ; environnement préparé (`npm ci`, build, lanceur e2e). Rien à restituer encore comme « vérifié ».

## Résultats de fin (2026-11-13, tête de branche avant ce commit : `966135116`)

- `npm run typecheck` : 0 erreur. `npm run lint:boundaries` : conforme. `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- `npx vitest run` : **6 fichiers en échec, 1405 réussis, 3 ignorés** ; **19 tests en échec, 15 406 réussis, 147 ignorés, 1 échec attendu**. Les six fichiers en échec sont les échecs connus du conteneur, hors de mes fichiers : `tests/unit/formats-matrix.test.ts` (1), `tests/unit/formats-pieces.test.ts` (1), `tests/integration/formats-pieces.test.ts` (1), `tests/integration/documents-one.test.ts` (4), `tests/unit/one-wasm-component.test.ts` (10), `tests/unit/one-wasm-parity.test.ts` (2). Aucun essai de projet n'échoue.
- `node scripts/run-e2e.mjs` (complet, 40,7 min) : **567 réussis, 1 échec, 7 ignorés**. L'échec : `tests/e2e/documents-one.spec.ts:18` (« ONE réel », échec connu du conteneur). Mes sept essais neufs (`fin-b1-*`, 7 tests dans 5 fichiers) passent dans ce passage complet. Un premier passage complet a été perdu par un redémarrage du conteneur ; celui-ci est le second, complet.

## Lignes de `docs/STATUS.md` proposées (ORCH les écrit ; rien n'est écrit dans STATUS par ce lot)

- **UC-09** : « vérifié (Linux) » **y compris les rôles de projet** (FIN-B1, 2026-11-13) : e2e `fin-b1-roles.spec.ts` (attribuer, retirer, relance, rôle absent de la version après migration, historique ; droits réduits : Lecture lit sans attribuer, Modification attribue). Reste : deux attributions concurrentes sur deux postes (synchronisation, FIN-A), recette humaine Windows 11.
- **UC-10** : « vérifié (Linux) » **y compris la condition « objets liés »** (e2e `fin-b1-objets-lies.spec.ts` : Studio, dépendance, refus expliqué, relance, passage accordé). Reste : décision du propriétaire sur la règle de droits des objets liés (inchangée) ; recette Windows 11.
- **UC-19** : « vérifié (Linux) » **y compris le coût dans les références** (e2e `fin-b1-cout-references.spec.ts` : écran, relance, deux références comparées, méthode sans budget sans valeur inventée). Reste : méthode de pilotage d'exemple non validée (décision humaine) ; recette Windows 11.
- **UC-22** : « vérifié (Linux) » **y compris l'archivage du projet** (e2e `fin-b1-archivage.spec.ts` : archiver, retrouver, lire, relance, désarchiver ; droits réduits Lecture / Modification). Reste : recette Windows 11.
- **UC-26** : « vérifié (Linux) » **avec ouverture système simulée** (e2e `fin-b1-editeur.spec.ts` : copie de travail ouverte, octets réécrits, version 2 puis 3, retour inchangé sans version, éditeur indisponible, relance). Reste : ouverture réelle par Word et LibreOffice sous Windows 11 (recette humaine) ; décisions du propriétaire déjà listées (borne de 50 Mo, refus répété d'un `.one` modifié).

## Limites et Demandes

Limites : rien sous Windows, aucun vrai Word ni LibreOffice ; `shell.openPath` simulé (UC-26) ; droits essayés avec les rôles système Lecture / Modification posés par l'API (écran de partage : FIN-B2) ; méthode d'exemple de pilotage importée comme fixture (UC-19). **Demandes : aucune** (aucun fichier hors attribution touché, aucun défaut trouvé).

## Clôture (ORCH, 2026-11-13)

FIN-B1 intégré et clos par l'intégration g44 (D-215) ; correctifs de revue, réponses aux Demandes et limites : D-215.
