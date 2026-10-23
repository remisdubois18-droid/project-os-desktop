# REP-20261023-STU-SAV-PIL-SEC — Inscription des zones STU, SAV, PIL ; réponses aux demandes de STU, SAV, PIL et SEC

- **Auteur** : coordination (`session_01DicSTsgHcvBZyier39WbgU`, branche `claude/cool-curie-c6snmd`)
- **Date** : 2026-10-23
- **Nature** : attribution de zones (moments A et B de la coordination) ; réponses aux demandes des fiches ; choix techniques
  réversibles de la coordination. Aucune décision du propriétaire n'est prise ici : ce qui en relève est listé à part.
- **Remplace** : aucune
- **Registre** : `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`, tableau des chantiers (lignes STU, SAV, PIL), lignes de
  fonctions nouvelles ou déplacées, table « Fichiers partagés entre sessions : ordre de passage », section « Inscription des zones
  STU, SAV, PIL et demandes de SEC (coordination, 2026-10-23) », entrée **CH-110**.

Repères : **[V]** vérifié par commande ; **[C]** choix de la coordination (réversible) ; **[P]** proposition ; **[O]** point ouvert ;
« accepté », « refusé », « reporté », « transmis » pour chaque demande.

## 0. Ce qui est entré dans la branche de coordination [V]

| Session | Branche, tête | Entrée | Contrôle |
|---|---|---|---|
| STU | `claude/chantier-stu-studio-methodes`, `0835508d` | fusion `--no-ff` `5a5bc87d` (fiche v3.1) | un seul fichier : `docs/chantiers/STU-studio-methodes.md` |
| SAV | `claude/chantier-sav-sauvegarde-export`, `8c6d0fa9` | fusion `--no-ff` `0bdaabbd` (fiche v2.1) | un seul fichier : `docs/chantiers/SAV-sauvegarde-export.md` |
| PIL | `claude/chantier-pil-pilotage-cr`, `0c3bee36` | fusion `--no-ff` `195e2db8` (fiche v3.1) | un seul fichier : `docs/chantiers/PIL-pilotage-comptes-rendus.md` |
| SEC | `claude/chantier-sec-fuites-modules`, `1bb0a3e9` | **copie de la fiche seule** (la branche porte le commit PAUSE `53cce43a`) et des trois lignes SEC-5 à SEC-7 de sa section de `docs/DECISIONS.md` | les rapports et essais sondes (`docs/chantiers/SEC/sondes-2026-10-23/`, `.ts.txt`) et les fichiers de la pause restent sur la branche SEC |

Aucun code n'entre : `git diff --name-only 976bcdce..HEAD` ne rend que des fichiers de `docs/`.

Contrôles exécutés le 2026-10-23 sur l'arbre de travail :

- `npm run -s lint:overlaps` (statique, fiches telles quelles) : **code 0**, « aucun chevauchement trouvé », aucun bloquant ;
  sans l'entrée CH-110, code 1 (deux `ATTRIBUTION_DOUBLE` : U et DATA contre SAV). Les constats « à examiner » restants sont des
  passages conditionnels déclarés (fichiers de COORD, R, U, G, S cités « seulement… » par STU) et des constats anciens.
- `node scripts/controle/check-overlaps.mjs --chantier <Id> --base HEAD` pour STU, SAV, PIL, SEC : **0 bloquant** chacun ; verdict
  « vérification incomplète » dû seulement aux branches `codex/*` introuvables au dépôt (QA, FORMATS, ODB-PACK, ODB, DATA, IDENTITE,
  AUDIO), comme lors des contrôles précédents.
- **Non fait** : la revue indépendante du moment A (P-2). Chaque session la fait au moment A de sa première tranche, avant tout code
  (consigne réutilisable de `docs/chantiers/controle/PROCEDURE.md`) ; une « vérification incomplète » de cette revue bloque la tranche.

Règle de lecture du plan de reprise (d) (« STU, SAV, PIL : fiche d'abord, relue, après le contrat de la grille ») [C] : la coordination
l'applique avec la règle (b) 1 du même plan (« contrat d'abord […] avant toute tranche dépendante ») : **une tranche qui dépend de la
grille attend son contrat ; les autres peuvent être lancées**. Tranches retenues pour cette raison : `stu-T2`, `SAV-8`, les notes
définitives de `PIL-B`, `SEC-3r`. Le contrat de la grille est à écrire par la coordination ; il n'est pas écrit à ce jour.

## 1. STU — Studio et méthodes complètes

**Zone inscrite** : la section « Fichiers attribués (§5) » de la fiche, telle quelle.

- En propre : `docs/chantiers/STU-studio-methodes.md`, `src/core/methods/library/**`, `src/core/studio/{milestone-editing,library,starter-items}.ts`,
  `src/renderer/features/studio/{MilestoneEditor,LibraryDialog,StarterItemsEditor}.tsx`, `tests/unit/stu-*.test.ts`,
  `tests/integration/stu-*.test.ts`, `tests/e2e/stu-*.spec.ts`.
- Passages conditionnels, une tranche à la fois (table d'ordre de passage) : fichiers du Studio de la coordination (`simulation.ts`,
  `ViewsPhasesEditor.tsx`, `MethodViewer.tsx`, `StudioPage.tsx`, `CreateDialogs.tsx`, `PackDialogs.tsx`, `labels.ts`, `studio.css`,
  `ModulesEditor.tsx`, `method-validation.ts`, `studio/packs.ts`, `action-labels.ts`), dont certains aussi dans la fiche R ; file `core/**`
  d'UC08 ; `DraftEditor.tsx` avec AP ; contrats (journal de la coordination) ; écrans de U (`NewProjectWizard.tsx`, `MigrationPanel.tsx`,
  `usePreferences.ts`) ; `LibraryPage.tsx` de G ; `docs/guide/**` ; essais partagés (cas ajoutés seulement).
- Lignes nouvelles, état `prévu` : `UC04.methodes-pretes`, `UC04.elements-depart`, `UC09.jalons-studio`, `UC12.simulation-jalons`,
  `UC13.boutons-droits`, `UC13.export-anonyme`, `UC13.brouillon-conflit`, `UC13.partage-import`, `UC14.migration-copie`.

**Réponses aux demandes**

1. **STU-1 — accepté.** Rangée n° 20 insérée dans `docs/juridique/POINTS_A_VALIDER_LICENCE.md`, texte de la fiche, avec la portée
   réelle d'un repli et la mise en forme [P] (mention courte dans le nom, complète en description). Transmise au propriétaire (§5).
2. **STU-2 — accepté.** Zone et lignes inscrites (ci-dessus). Moment B avec U pour l'écran « Méthodes » : sans objet aujourd'hui, les
   fichiers du Studio sont à la coordination (CTRL-10), pas à U ; U n'est pas relancé. La partie « Méthodes (Studio) » de la ligne
   `ERGO.ecrans-prioritaires` (U, `prévu`) ne sera pas lancée par U sans moment B ; à sa relance, la coordination la retire au profit de STU.
3. **STU-2b — tranché.** `simulation.ts`, `method-validation.ts`, `ViewsPhasesEditor.tsx`, `ModulesEditor.tsx`, `core/phases.ts` restent
   dans la zone de R (non relancé) : passages conditionnels de STU, rangée de la table ; R, relancé, demande son rang. `LibraryPage.tsx`
   (G) : passage de `stu-T2` seulement. `docs/guide/**` : file de la table. `NewProjectWizard.tsx`, `MigrationPanel.tsx`,
   `shell/menu/usePreferences.ts` (U) : passages (STU-7). **Refusé** : le transfert de `UC12.simulation`, `UC13.studio-publication-packs`
   et `UC09.phases-studio` — ces lignes couvrent des fichiers hors de la zone de STU (`sandbox.ts`, `SimulationPanel.tsx`, `pack.ts`) ;
   elles restent à la coordination et les fonctions de STU ont leurs lignes propres (un seul responsable par fonction).
4. **STU-3 — accepté [C], option A.** Bloc de module `starter` (`modules.starter`), toléré par les versions plus anciennes, plutôt que
   `formatVersion` 2. Le contrat est écrit par STU dans une tranche de contrat **`stu-C1`**, avant `stu-T3a` (avant le gel des versions
   1.0.0), relu et inscrit au journal des contrats par la coordination (identifiant `starter` réservé, garde contre un module de ce nom).
   Si l'inscription du validateur exige `src/backend/workspace/manager.ts` (zone DATA, non relancée), le passage est demandé au moment A
   de `stu-C1` et sera accordé. `toKey`, filiation, `from_key`/`to_key` (`stu-T4`) et `baseChecksum` facultatif (`stu-T5`) : même
   procédure à leur moment A, une tranche de contrat à la fois.
5. **STU-4 — reporté.** La ligne « Méthodes » relève du contrat de la grille (coordination), non écrit. L'option A recommandée par la
   fiche est notée comme entrée de ce contrat. `stu-T2` attend.
6. **STU-5 — transmis à SD** (P-9) par cette réponse : (a) avancer T7 (packs), (b) modèle de document utilisable par un projet dont la
   méthode descend de celle du modèle, (c) conflit « brouillon de méthode » au rejeu, (d) mécanisme de publication connectée
   réutilisable. La zone de SD prime : SD répond dans sa fiche et propose un rang ; rien n'est imposé à sa file.
7. **STU-6 — accepté.** Places inscrites : file `core/**` (après les tranches d'UC08 et de SD déjà lancées, puis `stu-T3a`, `stu-T4`,
   `stu-T5` dans l'ordre de leur moment A) ; file `docs/guide/**` (`stu-T1`, `stu-T3a` à leur tour ; une tranche peut être intégrée sans
   sa page, texte gardé dans la fiche).
8. **STU-7 — accepté en passages C-3** (U non relancé) : `NewProjectWizard.tsx` pour `stu-T7` (étape « Éléments de départ », mention
   « méthode prête à l'emploi »), `MigrationPanel.tsx` et `usePreferences.ts` pour `stu-T4`. Passage annoncé dans le journal de la fiche
   STU (P-6) ; U est informé à sa relance.
9. **STU-8 — accepté [C]** comme règle technique : en équipe, le point se met à jour d'abord ; un point plus ancien refuse avec un
   message clair (« mettez à jour le point d'abord »), écrit par STU dans ses tranches. Une vérification de version dans le protocole
   relève de SD (transmis, non imposé).
10. **STU-9 — tranché.** `DraftEditor.tsx` et `methods.updateDraft` : `ap-T11`, `stu-T5`, `stu-T7` dans l'ordre de leur moment A ; à
    moment A simultané, `ap-T11` d'abord (zone existante). SEC informé : alertes de simulation nouvelles visibles dans l'inspection des
    extensions (aucun changement dans la zone SEC), extension portant une méthode `pret.*` refusée par la réservation, méthode d'une
    extension non partagée en équipe (limite de REV-ST-3 d, à écrire au statut).
11. **STU-10 — accepté.** Une seule fonction « lit chaque élément vivant du projet » dans le module d'accès, écrite par `pil-PIL-V` ou par
    REGEN (UC08), la première arrivée ; `stu-T4` l'appelle par son port, sans copie.
12. **STU-11 — accepté en partie.** Q-STU-1 à Q-STU-7 reportées mot pour mot dans `docs/DECISIONS.md` (section « Studio et méthodes
    complètes (session `STU`) »), avec leurs effets (écart au plan, dérogation à R-06, précision de REV-RE-5 c). **Reporté** :
    `QUESTIONS.md` (questions posées directement par la session ; la trace de référence est `DECISIONS.md`) et la mise à jour de
    `ERGO.echelles-seuils` et du statut de `docs/ergonomie/ECHELLES.md` (ligne hors de la partie lue de la table, réparation des tables
    de la coordination en cours ; à la relance de U).
13. **STU-12 — transmis à SD** avec STU-5 : STU-5 b est une dépendance dure de `stu-T4` (non déclarée finie sans elle), STU-5 c de la
    partie équipe de `stu-T5`.

Information reçue de PIL (D-PIL-13) : le Studio n'aura pas la liste des comptes (contexte posé hors du Studio) ; aucun nom de compte
réel n'entre dans une définition de méthode.

**Peut lancer maintenant** : **`stu-T1`** (jalons au Studio), après son moment A de tranche (contrôle `check-overlaps --chantier STU`,
revue indépendante en lecture seule). Puis `stu-C1` (contrat des éléments de départ), avant `stu-T3a`.

## 2. SAV — Sauvegarde programmée et export

**Zone inscrite** : la section « Fichiers attribués » de la fiche, telle quelle : module `src/backend/modules/backup/**` **sauf**
`audit.ts` (SEC, C-3, `SEC-2c`) et `integrity.ts` (DATA ; fichier cité par la fiche DATA, absent de l'assemblage), avec
`index.ts` et `src/core/contracts/api/backup.ts` par passage avec SEC (lignes `backup.audit*` à SEC) ; `src/renderer/features/backup/**` ;
essais de la fiche ; la fiche. Lignes nouvelles `prévu` : `UC03.sauvegarde-programmee`, `UC03.export-au-choix`,
`UC03.sauvegarde-toujours-chiffree`, `UC02.dossier-synchronise`, `UC03.boutons-absents`.

**Réponses aux demandes**

1. **D-0 — accepté.** Transfert décidé selon le plan de reprise validé (c) (« `backup/**` sauf `audit.ts` ») : `features/backup/**` (U,
   CH-48) et `backup/{archive,index}.ts` (DATA) passent à SAV ; U et DATA ne sont pas relancés. Leurs fiches citent encore ces
   chemins : attribution double acceptée par l'entrée **CH-110** jusqu'à leur révision (elles retirent ces chemins à leur relance,
   l'entrée passe alors à « résolu ») ; la coordination ne modifie pas leurs fiches (P-6). Lignes déplacées : `UC03.sauvegarde`
   (découpée : `UC03.integrite-sauvegarde` reste à DATA), `UC03.flux-zip64` (de A, clos), `UC03.export-complet`, `UC03.restaurer-copie`
   (de COORD ; l'écran du Journal reste à U). L'en-tête « responsable » de `backup.ts` et `index.ts` est mis à jour par SAV à son premier
   passage sur ces fichiers. Les deux essais `tests/unit-web/backup-*.test.ts` sont dans la zone SAV (motif de la fiche ; aucune
   autre fiche ne les cite) ; `tests/e2e/resilience.spec.ts` reste où il est.
2. **D-1 — accepté en partie.** `SAV-2` (six clés du §9) est inscrite dans la file de `catalog.ts`, « à son tour » avec UC08 et AP.
   `backup.checkDirectory` en `always` : accepté (aucune donnée de l'espace). **Reporté** au contrat de la grille : ligne « Sauvegardes et
   exports », « Vérifier » (`backup.inspect`) ouvert à tous sous la grille ; d'ici là, les méthodes nouvelles restent `admin` (sûr).
3. **D-2 — accepté en passage C-3** sur `src/renderer/shell/Welcome.tsx` (U, non relancé) pour `SAV-6`, composant d'affichage fourni
   par `features/backup/`.
4. **D-3 — reporté.** Bandeau en tête d'écran (`features/types.ts`, contrat de la coordination ; `WorkspaceLayout.tsx` après
   `pil-PIL-P`) : à reprendre après `SAV-4` ; la limite [O-7] tient.
5. **D-4 — reporté.** Crochet de fermeture (`main.ts`, `modules/types.ts`, `backend-app.ts`) : contrat de la coordination, après
   `SAV-6` ; `SAV-7` attend.
6. **D-5 — accepté.** La coordination écrit les quatre libellés dans `src/core/journal/action-labels.ts` à l'intégration de `SAV-2` et
   `SAV-4` (rangée de la table).
7. **D-6 — accepté** à l'intégration (`SAV-9`) : page `02-espace-sauvegarde.md` à son tour dans la file `docs/guide/**` ; `STATUS.md` par
   la coordination.
8. **D-7 et [O-6] — acceptés.** La sauvegarde toujours chiffrée met en œuvre REV-DE-2 ; `SAV-1b` passe sur
   `tests/e2e/team-setup.spec.ts` (P, non relancé) en C-3 pour produire l'archive initiale par `hosting.createPoint` ou avec un mot de
   passe ; `hosting.createLocal` et l'état initial du point doivent continuer de passer (essais de la fiche). P et O sont informés à leur
   relance.
9. **D-8 — transmis à SEC.** Rangement des événements `backup.*` sous la ligne « Sauvegardes et exports » du Journal : dans `SEC-2c`
   (filtrage du Journal) ou `SEC-3r` (après le contrat de la grille), au choix de SEC.
10. **D-9 — reporté.** `src/backend/util/export-target.ts` reste à R (`UC25.remplacer-export`), non relancé. `SAV-1` emploie
    `streamExportFile` sans le modifier et écrit la limite (temporaire en clair possible après un arrêt brutal, dit par l'avertissement).
11. **D-10 — fait.** Ligne SAV du `docs/chantiers/README.md` : UC-03, UC-02, UC-36.
12. **Lecture [H] du plan (d) — confirmée [C]** : seuls les droits (ligne de la grille, `SAV-8`, nature définitive de `freshness` et
    `scheduleGet`) attendent le contrat de la grille.
13. **[O-5] — tranché** : `SAV-1` d'abord sur `index.ts` et `backup.ts` ; `SEC-2c`, seulement si elle touche les lignes `backup.audit*`,
    prend le rang qui suit la tranche de SAV en cours. **[O-4]** : REV-DE-3 d (homonyme à l'import) reste hors SAV, chez SEC (SEC-7,
    « Déjà présent, ignoré », répondue le 2026-10-23). **[O-1]** : export CSV du Journal en clair transmis à SEC comme proposition.
    **[O-2]** : valeurs par défaut acceptées comme choix réversibles de SAV, à montrer au propriétaire à la restitution.

**Peut lancer maintenant** : **`SAV-1`** (export au choix), après son moment A de tranche (contrôle `check-overlaps --chantier SAV`,
revue indépendante). Puis `SAV-1b` et `SAV-6`. **`SAV-2` à `SAV-5` (programmation) attendent l'accord du propriétaire sur le
chiffrage** : REV-DE-1 demande « coût à chiffrer avant de construire » ; le §7 de la fiche (≈ 6 jours de session pour SAV-2 à SAV-5,
≈ 10,5 en tout) lui est transmis (§5) — la coordination ne valide pas un coût à sa place.

## 3. PIL — Pilotage et comptes rendus

**Zone inscrite, en passages conditionnels seulement** (aucun transfert) :

- En propre : `docs/chantiers/PIL-pilotage-comptes-rendus.md`, `tests/unit-web/pil-*`, `tests/integration/pil-*`, `tests/e2e/pil-*`,
  `src/renderer/components/PersonInput.tsx` et `src/renderer/components/people-context.tsx` (nouveaux).
- Passages (table d'ordre de passage) : `pil-PIL-P` sur `FieldInput.tsx`, `WorkspaceLayout.tsx` (U), `PhasesTab.tsx` (R) ; `pil-PIL-M` sur
  `src/renderer/features/my-work/**` (IDENTITE) ; `pil-PIL-B` sur `PhasesTab.tsx`, `ClosurePanel.tsx`, `BaselinesTab.tsx`,
  `finance/WorkloadTab.tsx`, `portfolio/WorkloadPanel.tsx` (zones R et U, non relancées) ; `pil-PIL-V` dans la file
  d'`access/service.ts` ; PIL-CR-1 et PIL-CR-2 : passages décidés à leur moment A (`documents/**` de SD, `core/documents/**` et
  `TemplatesPage` de FORMATS, `meetings/**` de la zone UC08, `catalog.ts`).
- Lignes nouvelles `prévu` : `UC16.personne-comptes`, `UC15.mon-travail-me-concerne`, `UC20.boutons-pilotage-droits`,
  `UC20.voir-tout-pilotage`, `UC32.compte-rendu-fichier`.

**Ce que la session doit changer dans sa fiche avant PIL-P** : la fiche n'a ni section « Fichiers attribués » ni puce « **UC** » ; le
contrôle automatique ne voit donc pas sa zone (note « aucune section » de `lint:overlaps`). Ajouter une puce `- **UC** : UC-15, UC-16,
UC-18, UC-19, UC-20, UC-22, UC-32, UC-36` et une section `## Fichiers attribués` en puces : les chemins « en propre » ci-dessus sans
condition ; tous les autres avec le mot « seulement » (« seulement les passages de PIL-P », etc.), pour qu'ils restent conditionnels ;
puis `node scripts/controle/check-overlaps.mjs --chantier PIL --base origin/claude/cool-curie-c6snmd` : 0 bloquant attendu.

**Réponses aux demandes**

0. **D-PIL-0 — accepté [C]** pour PIL-P, PIL-M et PIL-B (lecture du plan (d) au §0) : les écrans lisent les permissions effectives,
   vocabulaire neutre ; les notes de PIL-B sont revues au contrat de la grille. Le propriétaire en est informé et peut s'y opposer (§5).
1. **D-PIL-1 — reporté** au contrat de la grille (coordination) ; la répartition proposée (Voir, Modifier, Valider ; capacités sur
   « Budget et charge ») et la règle « cible projet : `partial` ⇒ refus » sont notées comme entrées du contrat ; l'essai `pil-cible-projet`
   garde la règle d'ici là.
2. **D-PIL-2 — accepté.** PIL-V dans `access.check`, construite par PIL (pas confiée à UC08) ; rang dans la file d'`access/service.ts` :
   après `uc08-RO-2`, « à son tour » dans l'ordre des moments A avec les tranches suivantes d'UC08 (une tranche d'UC08 lancée garde son
   rang). Une seule fonction « lit chaque élément vivant du projet », exposée en port à REGEN et à STU-10 ; si REGEN arrive la première,
   PIL-V la réutilise. UC08 est informé par cette réponse.
3. **D-PIL-3 — accepté [C]** comme lecture réversible : « me concerne » = désignation de la grille + réunions dont on est participant ;
   une décision dont on est seulement décideur n'y figure pas. Confirmation facultative du propriétaire (§5).
4. **D-PIL-4 — reporté** (proposition) : référence de compte dans le champ `person` = changement de contrat partagé, hors PIL ; limite
   écrite (renommage).
5. **D-PIL-5 — reporté** (proposition) à la zone des réunions (UC08 et coordination) ; PIL-P ne touche pas `Participants.tsx`.
6. **D-PIL-6 — accepté** : pages des chapitres 5 et 9 dans la file `docs/guide/**`, à leur tour.
7. **D-PIL-7 — transfert refusé, passage accepté** : `my-work/**` reste à IDENTITE (`ERGO.mon-travail`) ; `pil-PIL-M` y passe en C-3.
8. **D-PIL-8 — accepté sur le principe** : clés de `documents.renderMinutesFile` et `meetings.exportAttachment` inscrites dans la file de
   `catalog.ts` au moment A de PIL-CR-2.
9. **D-PIL-10 — reporté** (proposition) : contrôle de `phases.assignRole` dans `core/phases.ts` (file `core/**`) ; tranche à part, non
   attribuée.
10. **D-PIL-11 — reporté** au moment A de PIL-CR-0 : la coordination écrit le contrat (genre de modèle « Compte rendu de réunion »,
    balises restreintes, `documents.renderMinutesFile`, publication sans méthode, aperçu sur une réunion) après la fiche CR-0 de PIL ; la
    migration de `document_templates` et `documents/**` sont dans la zone de SD, qui prime : accord de SD requis avant PIL-CR-1.
11. **D-PIL-12 — transmis** à UC08 (remise des pièces jointes à l'invité sur le PC : `reach.ts`, famille FIP-b) et à SD (copie entre PC,
    T5). L'écart sera ouvert dans `ECARTS.md` au moment A de PIL-CR-2 avec le responsable qu'ils auront accepté.
12. **D-PIL-13 — transmis** à STU (§1).
13. **D-PIL-14 — rattaché à EC-05** (formats des suites, conversion facultative par LibreOffice) ; pas d'écart nouveau.
14. **D-PIL-15 — reporté** au moment A de PIL-CR-2 (contrat de la coordination ; `meetings/**` dans la zone UC08).
15. **D-PIL-16 — transmis** à UC08 et STU (même fonction pour REGEN, PIL-V et `projects.migrate`).

**Peut lancer maintenant** : **`PIL-P`** (champ personne), après l'ajout de la section « Fichiers attribués » et de la puce « **UC** »,
puis son moment A de tranche (contrôle ciblé, revue indépendante). Ensuite PIL-M, PIL-B ; PIL-V à son rang de file.

## 4. SEC — Fuites restantes des modules

**Zone** : inchangée (attribution C-3 du 2026-10-20), élargie par les passages ci-dessous. Décisions SEC-5 à SEC-7 reportées dans sa
section de `docs/DECISIONS.md`. La fiche n'a toujours pas de section « Fichiers attribués » [P] : la session peut en écrire une dont
**toutes** les puces portent « seulement » (passages de SEC-2a à 2d) ; les attributions doubles avec N, R, DATA, ODB, K seraient alors
« à examiner », non bloquantes ; non exigé.

**Réponses aux demandes**

1. **D-SEC-1 — transmis à SD** (P-9) : contrôle à blanc d'`imports.recordDocuments` dans `documents.importFile` quand la provenance
   est un import, avant toute lecture de la source. La zone de SD prime : SD inscrit la tranche dans sa file ; l'essai rouge est sur la
   branche SEC (`docs/chantiers/SEC/sondes-2026-10-23/sec2b-sonde-import-dossier.ts.txt`) ; d'ici là la limite reste écrite.
2. **D-SEC-2 — accepté** : passage C-3 de `SEC-2b` sur `src/renderer/features/imports/{DocumentsImport,ImportsTab}.tsx` (H clos,
   fichiers de la coordination) : droit vérifié avant d'enchaîner, bouton absent sans le droit, plus de doublon au second clic.
3. **D-SEC-3 — accepté** : `sec-SEC-2a-cat` (portée `anyScope` de `portfolio.overview`, `workload`, `dependencies`) inscrite dans la
   file de `catalog.ts`, seulement après l'intégration de `SEC-2a`.
4. **D-SEC-4 — accepté en partie.** `src/backend/modules/backup/audit.ts` à SEC en C-3 pour `SEC-2c` (exclu de la zone SAV) ; si
   `SEC-2c` touche les gestionnaires `backup.audit*` d'`index.ts` ou leurs schémas dans `backup.ts`, elle prend son rang dans la
   rangée `backup/index.ts` de la table. **Reporté** : l'emplacement commun du décideur de lecture à blanc (port de `ModuleContext`,
   contrat de la coordination) ; d'ici là une copie locale dans `audit.ts` est tolérée comme dette déclarée dans la fiche (quatrième
   copie, à rattacher au moment C).
5. **D-SEC-5 — attribué à UC08** : fuite de `history.list` (`filterHistoryEvents`, `access/service.ts`) ; rang dans la file
   d'`access/service.ts` à son moment A (rangée de la table) ; transmis à UC08 par cette réponse.
6. **D-SEC-6 — accepté** : passage C-3 de `SEC-2d` sur `src/main/extension-host/probe.ts` (N, non relancé), même règle de plateforme
   que `src/core/extensions`.

**Peut lancer maintenant** : **`SEC-2a`** (totaux du portefeuille, `portfolio/**`), dans sa zone, après son moment A de tranche ; puis
`sec-SEC-2a-cat` sur `catalog.ts` à son tour. `SEC-3r` attend le contrat de la grille.

## 5. Ce qui attend le propriétaire (listé, non décidé ici)

- **STU** : avis juridique sur les mentions ITIL®, PRINCE2®, PMBOK® dans les noms (rangée n° 20 ; une licence PeopleCert serait un
  achat) ; recette humaine du Studio sous Windows 11 et essai à deux PC (paiement GitHub pour la recette Windows, matériel ; O-STU-5).
- **SAV** : accord sur le chiffrage de la sauvegarde programmée (§7 de la fiche SAV) avant `SAV-2` (REV-DE-1, « coût à chiffrer avant
  de construire ») ; valeurs par défaut [O-2] montrées à la restitution ; recette OneDrive sous Windows 11.
- **PIL** : information — dérogation D-PIL-0 lue par la coordination (le propriétaire peut la refuser) ; confirmation facultative de
  « me concerne » sans les décisions dont on est seulement décideur (D-PIL-3) ; choix montrés par la fiche (nom enregistré plutôt
  qu'identifiant, PDF seulement avec LibreOffice, fichier en pièce jointe).
- **SEC** : aucune question nouvelle (SEC-5 à SEC-7 répondues).

## 6. Transmis aux autres sessions (P-9)

- **SD** : STU-5 (a à d), STU-12, STU-8 (vérification de version du protocole, proposition), D-SEC-1, D-PIL-11 (accord sur
  `documents/**` avant PIL-CR-1), D-PIL-12 (copie entre PC).
- **UC08** : D-SEC-5 (`history.list`), D-PIL-2 et D-PIL-16 (fonction unique, rangs dans `access/service.ts`), D-PIL-12 (FIP-b), passages
  de STU dans la file `core/**`.
- **AP** : ordre sur `DraftEditor.tsx` (`ap-T11`, `stu-T5`, `stu-T7`).
- **SEC** : D-8 et [O-1] de SAV, STU-9.
- **U, R, G, P, N, DATA, IDENTITE** (non relancés) : passages et transferts inscrits au registre, remis à leur relance (CH-110 pour U
  et DATA).
