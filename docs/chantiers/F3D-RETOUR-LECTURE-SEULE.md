# F3D-RETOUR-LECTURE-SEULE — Après « Rendre le projet », la copie de la personne qui l'avait emprunté se lit mais ne se modifie plus

- **Branche** : `claude/f3d-retour-lecture-seule`, depuis la tête de `claude/scr-integration`. Cite le SHA exact à l'étape 0.
  - Fiche relue sur `db5c93b3` (D-134 : T12c et F3C sont intégrés).
  - Entre `81a2546e` et `db5c93b3`, seuls quatre des fichiers cités ont changé (vérifié par `git diff --stat 81a2546e db5c93b3`) :
    - `KanbanView.tsx` : une ligne, `readOnly` passe de :113 à :114 ;
    - `tests/unit-web/f3-ecrans.test.ts` : exemption de `use-due-rules.ts`, :213 ;
    - `tests/integration/f3b-garde-inventaire.test.ts` : `rule.claimFired`, :83 ;
    - le guide 16 : la puce de F3C va maintenant de :299 à :310.
  - La copie de travail contient aussi des changements d'ORCH non committés à la relecture (D-135 : lancement de CORR-T12-REPRISE). Ils ne sont pas tenus pour acquis.
- **Identifiant de chantier** : `F3D-RETOUR-LECTURE-SEULE`.
  - ORCH l'inscrit au registre avant le lancement.
  - À l'étape 0, vérifie que `ownerId()` (`scripts/controle/overlaps-lib.mjs`) ne le rapproche pas du chantier « F ».
- **UC** : UC-42 (partage de projet par le dossier partagé), partiel. Suite de F3, F3B et F3C. UC-37 n'est pas changé : aucune ligne neuve au Journal.
- **Décision** : **D-132 (4), confirmée par le propriétaire le 2026-11-03** : « La personne à qui le projet a été prêté ne peut plus écrire une fois rendu ».
  - Après « Rendre le projet », la copie de l'emprunteur passe en **lecture seule** : lecture libre, et un bandeau dit à qui et quand elle a été rendue.
  - Un nouveau prêt la met à jour et rend l'écriture.
  - **Cadre confirmé par le propriétaire** :
    - D-61 (1) : un seul écrivain, pas de fusion ;
    - D-61 (2) : reprise sans accord, motif obligatoire ;
    - D-87 (2) : le prêteur modifie après une confirmation. **Inchangé** ;
    - D-64 : aucune suppression définitive ;
    - D-66 et D-69 : aucun nombre du projet ne change ;
    - D-60 (14) : sans objet, le relais est refusé en espace d'équipe.
  - **Choix d'ORCH déjà en place, réversibles** :
    - la durée de 2 minutes de la confirmation (D-91, précision du 2026-11-01) : inchangée ;
    - D-95 (c) : aucune phrase n'emploie de pronom pour désigner une personne. S'applique aux phrases neuves.
  - Trois questions sont posées au propriétaire le 2026-11-03 (Q1 à Q3). En attendant ses réponses, la session construit le **choix d'ORCH, réversible**, indiqué pour chacune.
- **Estimation** : **14 à 26 $ [H]**, un seul lot. Hypothèse non calibrée. Inconnues principales :
  - le nombre de sites d'écran : environ 50 tests dans 31 fichiers, dont une partie hors sujet ;
  - le passage sur la zone SD (Demande 1).

## Constats (relus le 2026-11-03 sur `db5c93b3`, sans rien exécuter ; rouvre-les avant de coder)

Légende : **[LU]** = lu dans le code ou les essais. **[SUPPOSÉ]** = déduit, à prouver par un essai. **Aucun résultat n'est vérifié par exécution.**

1. **[LU] Aujourd'hui, la copie rendue reste modifiable.**
   - `lentVerdict` rend `none` dès que la ligne n'est pas `open` ou que son rôle n'est pas `gave` (`src/core/domain/relay-guard.ts:30-31`).
   - Le service ne lit que `state = 'open' AND role = 'gave'` (`src/backend/modules/projectfile/lent-guard.ts:87-96`).
2. **[LU] « Rendre le projet » et l'ordre de ses écritures.**
   - Le geste n'est permis que pour une ligne `holds` + `lend` ouverte (`src/core/domain/project-relay.ts:73-75`, appelé à `relay.ts:305-307`).
   - La ligne est fermée `handed_back`, avec l'état commun (`relay.ts:324-335`, SQL à `:327`), par `input.relay?.open(f)` (`shared.ts:212`). Cela se fait **avant** l'écriture du fichier (`shared.ts:226`).
   - La compensation (`relay.ts:336-344`) n'a lieu que si une erreur est attrapée (`shared.ts:228-231`). Si elle échoue, l'échec est avalé.
   - `file_name` n'est complété qu'après (`relay.ts:348`). S'il ne l'est pas, on obtient l'avertissement `NO_COMPLETE` (`:346-350`) : **le fichier existe, mais `file_name` reste nul**. `listRelays` sert `fileWritten` (`:86`).
   - Deux cas laissent donc une ligne `handed_back` sans `file_name` :
     - l'ordinateur s'arrête entre `:212` et `:226` : aucun fichier n'est écrit ;
     - la complétion échoue : le fichier est écrit.
   - Rien ne répare ces deux cas aujourd'hui :
     - une ligne fermée n'a aucun geste (`relay-messages.ts:24-31`) ;
     - « Fichier non écrit » ne vaut que pour un don (`relay-messages.ts:46`, `RelaysPanel.tsx:101` ; guide 16:114-115).
   - Un second « Rendre » donne `not_lent`. Deux commentaires sont faux, car `alreadyHandedBack` vaut toujours `false` (`relay.ts:357`) :
     - celui de `relay.ts:296` (« déjà rendu ») ;
     - celui de `src/core/contracts/api/projectfile.ts:276`.
3. **[LU] Chemin des écritures.**
   - `Projects.assertWritable` appelle `projectWriteRefusal`, puis `assertLentConfirmed` (`src/backend/modules/core/projects.ts:189-202`).
   - La corbeille et la restauration appellent directement la garde (`:210`, `:225`). Il en va de même pour la clôture, l'archivage et les statuts (`phases.ts:418`, `:447`).
   - Les règles et les automatisations passent par `assertWritable`, sauf au rejeu (`rules/service.ts:71`, `automations/service.ts:136`).
   - `lentWriteGate` (`lent-guard.ts:125-162`) ne fait rien sans ligne, en équipe ou au rejeu (`:128-134`).
4. **[LU] Un refus de la garde n'écrit rien au Journal.**
   - `lent-guard.ts:152-161` refuse sans `session.record`, et le dispatcher rend l'erreur telle quelle (`dispatcher.ts:373-378`).
   - Seules les décisions de droits passent par `recordDenial` (`access/service.ts:1084`). Le refus d'un projet clos n'est pas inscrit non plus (`projects.ts:191-192`).
5. **[LU] Écritures et ouvertures qui échappent à la garde.**
   - `documents.syncExternal` → `syncOne` ne lit que `projectWriteRefusal` (`documents/service.ts:2664`). C'est la seule vraie écriture hors rejeu qui y échappe.
   - `oneExternalSnapshot` (`:2795`) passe ensuite par `assertDocWritable` → `assertWritable` (`:2800`, `:1662-1663`). Sur une copie rendue, il **lèverait le refus** au lieu de se taire comme pour un projet clos.
   - `recordVersion` → `assertRecordable` (`:2972`, `:3119-3126`) ne sert qu'au rejeu (`documents/index.ts:200`, `sync/recovery-fields.ts:176`) : hors sujet.
   - `projects.migrate` et `revertMigration` ne refusent que la corbeille (`project-migration.ts:100-108`, `:260-265` ; plan à `:94-95`).
   - **`documents.pathToOpen`**, une lecture au catalogue (`src/core/access/catalog.ts:371`) :
     - pour un projet actif, il rend la copie de travail modifiable (`readOnly: false`, `documents/service.ts:2890`) et peut la récrire (`:2878-2888`) ;
     - seul un projet non actif est figé (`:2870`) ;
     - l'écran l'appelle sans regarder `writable` (`DocumentView.tsx:206`, `:246`).
   - Les chemins `files/documents/…` se résolvent sous le Dossier des documents (`:698-701`), à la racine duquel est le dossier réservé du partage (D-70 (3)).
     - **[SUPPOSÉ]** Si deux postes partagent ce dossier, une copie de travail modifiée chez Marie deviendrait, au relevé de Paul, une version enregistrée sous le compte de Paul (`:2664-2671`).
   - Ces exceptions sont classées dans l'inventaire (`tests/integration/f3b-garde-inventaire.test.ts:104`, `:106`, `:107`) et dans le guide 16:294-296.
   - Les événements propres au poste n'entrent pas dans l'état comparé au prochain prêt (`select.ts:322`). C'est le cas des traces d'Enregistrer, de Donner et de Rendre.
6. **[LU] Retour à l'écriture, et impasse d'une reprise qui n'est pas un don.**
   - Une copie présente passe par `updatePresent` (`take.ts:70`), avec trois contrôles :
     - U3 : la ligne la plus récente qui porte un état (`update.ts:111-113`, `relay.ts:56`) ;
     - U4 : l'état d'ici est cet état (`update.ts:115-118`) ;
     - U5 : le fichier est plus récent (`:120-127` ; `history_older` à `:126`, `history_diverged` à `:127`).
   - Les lignes ouvertes se ferment (`take.ts:211-216`). Une ligne `holds` ne s'ouvre que si `offer.kind === 'give'` (`take.ts:217-231`). Le genre est `takeover` dès qu'un motif est requis (`take.ts:66`).
   - Le cycle complet est prouvé par `tests/integration/f3-gardes-usage.test.ts:122-142`.
   - **Impasse [LU, enchaînement non exécuté]** : Marie reprend avec un motif un fichier sans offre (un « Enregistrer » de Paul).
     - La copie est mise à jour (`take.ts:70`), avec les traces `refreshed` puis `relay_taken_over`, qui voyagent (`take.ts:187-205`).
     - Aucune ligne ne s'ouvre, et la ligne rendue garde l'état du rendu (`relay.ts:327`).
     - Au prêt suivant, U4 compare à cet état ancien : refus `changed_here`. La seule trace `refreshed` suffit à ce refus (`tests/integration/f3-mise-a-jour.test.ts:126-128`).
     - Avec la lecture seule, la copie ne se modifierait plus, ne se rangerait plus et ne recevrait plus aucun prêt.
   - Écart : pour un projet absent, la même reprise ouvre une ligne `holds`/`takeover` (`take.ts:97-110`).
   - Tant que la ligne « donné » de Paul est ouverte, il ne peut pas reprêter (`canGive` → `relay_busy`, `project-relay.ts:67` ; `relay.ts:117-119`). Il doit reprendre le retour, ou « Reprendre la main » (`relay.ts:366-381`).
   - **[SUPPOSÉ]** Après « Reprendre la main » puis un nouveau prêt, la mise à jour chez Marie est refusée :
     - en `history_older` si Paul n'a rien écrit ;
     - en `history_diverged` s'il a écrit.
7. **[LU] Gestes qui font un fichier, donnent ou rangent le projet.**
   - **Donner** : `canGive(null)` accepte (`project-relay.ts:65`), via `checkGiftable` (`relay.ts:111-121`). Marie aurait alors une ligne `gave` ouverte et modifierait avec la confirmation de F3B (`lent-guard.ts:125-162`) : c'est un détour vers l'écriture.
   - **Enregistrer** : sans ligne ouverte, il produit un fichier sans offre (`shared.ts:131-140`). Sa trace `project_file_out` (`shared.ts:284-297`) reste hors de l'état comparé (`select.ts:322`).
   - **Exporter le projet** (`projectfile.build`) : le refus « pendant un prêt » ne vise que le prêteur, et seulement à l'écran (`ExportProjectPanel.tsx:44-46` ; guide 16:215).
   - Le fichier de retour de Marie est déjà dans le dossier partagé (`shared.ts:226`). Tout fichier qui ne vous est pas adressé se reprend avec un motif (`project-relay.ts:109-113` ; guide 16:118-124).
     - **[SUPPOSÉ]** Un fichier fait depuis la copie rendue porte le même projet que ce retour.
   - **Archiver et Clôturer** passent par la garde (`phases.ts:418`, `:447`) et changent l'état commun.
   - **La corbeille** passe aussi par la garde (`projects.ts:210`). Une copie à la corbeille refuse toute mise à jour (`in_trash`, `update.ts:107`, `take.ts:55`).
8. **[LU] Écran : aucun bandeau après le rendu.**
   - `relayBannerText` exige une ligne ouverte (`relay-messages.ts:76-78`), et `bannerText` rend `''` pour une ligne fermée (`relay-text.ts:48`).
   - `listRelays` rend déjà `counterpartName`, `closedAt`, `closedReason` et `fileWritten` (`relay.ts:65-89`), et `RelayBanner` les lit (`RelayBanner.tsx:12`).
   - Le bandeau est posé sur la fiche (`sharing/index.tsx:16`). La fiche se relit à toute notice du projet (`ProjectPage.tsx:78`, `:101`), et la trace du rendu porte le projet (`relay.ts:274-276`).
9. **[LU] Aucun signal unique « modifiable ».**
   - **Écran** : la recherche `status … 'active'` donne 50 lignes dans 31 fichiers de `src/renderer`.
     - Certaines visent des statuts d'étape (`PhasesTab.tsx:31`, `:37`) ou d'enregistrement (`MeetingRecordingPanel.tsx:99`, `:129`, `:231`) : hors sujet.
     - Exemples : `KanbanView.tsx:114`, puis `:179` (`moveLocked`), qui éteint les automatisations, les règles et le tour d'échéance (`:180-184`) ; `ProjectPage.tsx:286`.
   - **Indicateurs calculés par le serveur d'après le statut** :
     - `meetings/service.ts:434-437` (`editable`, lu par `MeetingView.tsx:106-107`) ;
     - `imports/service.ts:667` et `:1344` ;
     - `connectors/service.ts:1224` (`writable`) ;
     - `documents/service.ts:3700`.
   - **Listes de choix d'un projet cible** (`status: ['active']`) : `ImportWizard.tsx:97`, `MailPanel.tsx:37`, `ConnectionForm.tsx:115`, `RecordingsPage.tsx:570`.
   - L'éditeur d'un élément ne grise rien pour un projet clos : c'est le refus du service qui s'affiche.
10. **[LU] Frontières (constat corrigé).**
    - **Interface** : `features/<a>` n'importe pas `features/<b>`, sauf `projects`, `types` et `registry` (`scripts/check-boundaries.mjs:94-98`).
      - Pourtant, `projectfile.relays` est **déjà lu hors de `features/sharing`** : `use-open-repeats.ts:120`, `ExportProjectPanel.tsx:45`, `use-due-rules.ts` (T12c). Ces fichiers ont leurs exemptions (`tests/unit-web/f3-ecrans.test.ts:213`).
      - L'écran du projet **pourrait** donc lire le relais lui-même, avec une exemption de plus.
    - **Service** : un module backend n'importe que `core` et `types` (`check-boundaries.mjs:107-112`).
      - `documents`, `core` (migration) et `meetings` ne peuvent donc pas appeler `projectfile`. Il leur faut une fonction fournie par `projectfile` au noyau, comme `lentWriteGate` (`manager.ts:121-124`, `types.ts:778`, `session.ts:110`, `:130`, `:143`).
    - **Points de remplissage de l'API** : `src/backend/modules/core/handlers.ts:30-44` (`projects.list`) et `:47-58` (`projects.get`), et non `projects.ts`.
    - Le contrat commun touché serait `Project` (`entities.ts:120-146`), dont hérite `ProjectSummary` (`:149`). Précédents d'un champ présent seulement quand il est posé : `deletedAt` et `copy` (`:136-146`).
11. **[LU] Rappels, notifications et « Mon travail »** ne lisent que les projets actifs.
    - Rappels : `reminders/data.ts:51`. Leur chargement partagé (`:148`) sert aussi la notification de bureau (`board-reminder.ts:109`) et le compte de la barre (`WorkspaceLayout.tsx:148`).
    - « Mon travail » : `my-work/data.ts:230`.
    - Une copie rendue reste « active ».
    - Lieux d'où sort un projet clos, que F3D ne change pas : `WorkspaceLayout.tsx:117`, `:243-246`, `AllMeetingsPage.tsx:49`, `RecordingsPage.tsx:570`.
12. **[LU] Phrases qui deviendraient incomplètes.**
    - « clôturé ou archivé » : `ImportsTab.tsx:45`, `DependenciesTab.tsx:168`, `MinutesPanel.tsx:88`, `MeetingView.tsx:107`.
    - « clos, archivé ou reçu en lecture seule » : `rules-due-messages.ts:6`, phrase figée par `tests/integration/t12-echeances-api.test.ts:163`.
13. **[LU] Essais qui figent le comportement actuel.** Tous restent compatibles si le verdict neuf ne vise que `holds` + `handed_back` :
    - `tests/unit/f3b-noyau-garde.test.ts:12-16` ;
    - `tests/integration/f3b-garde-api.test.ts:225-243` (côté prêteur) ;
    - `tests/unit-web/f3-ecrans.test.ts:87-91` (une ligne fermée `returned` ne donne aucun bandeau) ;
    - `canHandBack` d'une ligne fermée → `not_lent` (`tests/unit/f3-noyau-etats.test.ts:19`) : C7 passe donc par une fonction à part.
    - **Une raison de refus neuve du fichier** touche :
      - la liste fermée (`tests/unit/f1a-fichier-contrat.test.ts:185`) ;
      - l'entrée obligatoire `REFUSALS` (`src/core/domain/sharing-text.ts:29`) ;
      - la liste de l'écran (`sharing-messages.ts:192` ; sinon c'est le message du service qui est montré, `:197`).
    - Mots interdits :
      - « verrou », « gel », « bloqu », « interdit » (`f3-noyau-etats.test.ts:78-80`) ;
      - `f3-ecrans.test.ts:42`, dont « relais » et « verrou » ;
      - `SHARING_FORBIDDEN_WORDS` (`sharing-text.ts:24`), dont « fabriqu ».
    - Aucun essai ne fait écrire l'emprunteur après le rendu. Relevé par lecture des e2e `f3-relais-projet`, `f3b-*` et `f1b-signature-fichier`.
14. **Branches et chantiers voisins** (lus avec `git log` et `git diff`).
    - **T12c et F3C sont intégrés** dans `db5c93b3` (D-134).
      - `KanbanView.tsx:184` donne `writable: !moveLocked && !copy` au tour d'échéance, et `moveLocked = readOnly || board.fallback` (`:179`). Si `readOnly` (`:114`) couvre la copie rendue, le tour dit `DUE_READ_ONLY` sans rien écrire.
      - Sinon, `rule.claimFired` serait refusé et compté « vos droits » (`rules-due.ts:164`).
    - **CORR-T12-REPRISE** (D-135, inscrit dans la copie de travail, non committé à la relecture) tient `rules-due.ts`, `use-due-rules.ts`, `use-rules-state.ts`, `use-automations.ts` et le guide 04. F3D ne touche aucun de ces fichiers.
    - **SD** est « actif » (registre :88), sur la zone `src/backend/modules/documents/**` et `src/renderer/features/documents/**`.
      - Sa branche `origin/claude/chantier-sd-documents` a 6 commits non intégrés ; le dernier, du 2026-10-25, est « PAUSE (non livré) — sd-FUITE-PC ».
      - Elle récrit `pathToOpen` et le relevé (`documents/service.ts`, +360 lignes) et touche `DocumentView.tsx` et `DocumentsTab.tsx`.
      - L'ordre de passage sur `documents/service.ts` est fixé au registre :934.
    - **UC08** est « actif » (registre :89). Sa branche `origin/claude/chantier-uc08-visibilite` (3 commits, en pause depuis le 2026-10-25) touche `session.ts` dans `checkServiceWrite` (vers `:345`), loin du branchement de F3D.
    - **CF** est « actif », sur la zone `connectors/**`.
    - **DATA** tient `session.ts` et `manager.ts` en développement (TECH.integrite-audit, registre :525). **IDENTITE** et `my-work/` : à vérifier.
15. **Registre (à `db5c93b3`).**
    - `F3B.garde-projet-prete` (:641) et `F3.relais-projet` (:648) sont tenus par F3B, intégré.
    - La ligne :641 cite un chemin faux : `src/backend/modules/projectfile/relay-guard.ts` au lieu de `src/core/domain/relay-guard.ts`.

## Réponses du propriétaire (2026-11-03, D-136) — elles priment sur tout le reste de la fiche

- **Q1, gestes permis sur la copie rendue** : « Lire et en faire un fichier » (réponse 1, recommandée) : lire, chercher, imprimer, exporter la Liste ou le Journal, « Enregistrer dans le dossier partagé » et « Exporter le projet » restent permis ; archiver, clôturer, corbeille et « Donner » sont refusés avec une phrase.
- **Q2, ce qui rend l'écriture** : « Un nouveau prêt ou don » (réponse 1, recommandée) : un prêt ou un don définitif, de la personne qui avait prêté ou de celle qui tient le projet maintenant, adressé ou repris avec motif ; tout autre fichier (simple « Enregistrer », retour d'une autre personne) est refusé sur la copie rendue dès l'aperçu, rien n'est modifié.
- **Q3, rappels et « Mon travail »** : « Non, elle en sort » (réponse 1, recommandée) : la copie rendue sort des rappels, de leurs notifications et de « Mon travail » ; elle reste dans la liste des projets avec le bandeau « Rendu à … le … ».
- Les puces conditionnelles des réponses non retenues (`take.ts`, `shared.ts`/`service.ts`, `ExportProjectPanel.tsx`, `SaveProjectPanel.tsx`) sont retirées des « Fichiers attribués ».

## Questions au propriétaire (posées le 2026-11-03 ; aucune ne bloque le lancement)

- **Q1 — En plus de lire, que peut faire Marie de la copie rendue ?** (en faire un fichier, la ranger)
  - **Choix d'ORCH, réversible** : « Lire et en faire un fichier ».
    - « Enregistrer dans le dossier partagé » et « Exporter le projet » sont permis, sans code.
    - Archiver, Clôturer et la corbeille sont refusés par la garde, comme toute modification.
    - Donner est refusé dans toutes les réponses : D-132 (4) et C8.
- **Q2 — Qu'est-ce qui lui rend l'écriture ?**
  - **Choix d'ORCH, réversible** : seulement un nouveau prêt ou don repris, de Paul ou de qui tient le projet, adressé à Marie ou repris avec un motif.
  - Tout autre fichier est refusé sur la copie rendue, dès l'aperçu. Un refus est ajouté dans `planUpdate` (`update.ts`).
- **Q3 — La copie rendue reste-t-elle dans les rappels et dans « Mon travail » ?**
  - **Choix d'ORCH, réversible** : non, elle en sort, et sort aussi des notifications de bureau des rappels.
  - Elle reste partout ailleurs, et sa fiche porte le bandeau.

## Choix d'ORCH, réversibles (non posés : D-132 et le code les tranchent, ou ils ne changent rien pour la personne)

- **C1 — Un seul état passe en lecture seule.**
  - Condition : la ligne la plus récente du projet sur ce poste est `holds` + `lend` + `closed` + `handed_back`, et aucune ligne n'est ouverte. Cela vaut **que `file_name` soit posé ou non** (voir C7).
  - Tous les autres états restent inchangés :
    - **don définitif** : chez celui qui donne, la confirmation de F3B ne change pas ; chez celui qui reçoit, il écrit ;
    - **repris par le prêteur** (`gave` / `reclaimed`) : le prêteur reste libre. L'emprunteur n'en sait rien et écrit encore (voir les Limites) ;
    - **remplacé** (`superseded`) et **donné à son tour** (`handed_on`) : inchangés ;
    - **repris sans accord** (`takeover`) ouvert : le preneur écrit.
  - Raison : D-132 (4) ne parle que du prêt rendu.
- **C2 — Aucune ligne au Journal pour ce refus**, comme pour un projet clos (constat 4). La trace « Projet rendu » existe déjà.
- **C3 — Refus en entier pour tout appelant** : geste, règle, automatisation, import, connecteur, extension.
  - Aucun jeton, aucune fenêtre de 2 minutes. `projectfile.confirmLentWrite` reste refusé (« plus valable »).
  - Au rejeu, on suit F3B (`:134`), sauf si l'étape 0 (c) montre un rejeu en espace individuel.
- **C4 — Une fonction à part, jamais `lentWriteGate`, dans les écritures hors garde.**
  - Elle sert dans `syncOne`, `oneExternalSnapshot`, `pathToOpen`, `migrate`, `revert` et dans les indicateurs attribués.
  - C'est une fonction fournie par `projectfile` qui dit si cette copie est rendue (la même que celle du signal, C5). `lentWriteGate` l'appelle aussi.
  - Le prêteur n'y reçoit aucune confirmation neuve : la Demande 3 de F3B reste ouverte, hors de cette mission.
- **C5 — Le signal d'écran vient du service, avec le projet** : un champ présent seulement quand la copie est rendue. Quatre raisons :
  - (1) le service a besoin de cette fonction de toute façon (constat 10 : `documents`, la migration et les réunions ne peuvent pas lire `projectfile`) ;
  - (2) les ~30 sites d'écran reçoivent déjà `ctx.project` ou `project`, chargé par `projects.get` : aucune lecture neuve, aucun passage de valeur ;
  - (3) les rappels et « Mon travail » filtrent sur `projects.list`, qu'ils appellent déjà. Sinon, il faudrait une lecture `projectfile.relays` de plus dans le chargement de fond des notifications ;
  - (4) une seule règle pure sert au service et à l'écran.
  - Coût : un champ facultatif du contrat commun `Project`, plus le branchement dans `types.ts`, `session.ts` et `manager.ts`.
  - L'autre voie est comparée à l'étape 0 (f) : une lecture `projectfile.relays` dans la fiche du projet, comme T11c et T12c, avec une exemption de plus à `f3-ecrans.test.ts:213`. Le choix est écrit au journal.
- **C6 — Espace d'équipe : aucun effet** (le relais y est refusé).
- **C7 — Un rendu dont le fichier n'a pas été écrit reste en lecture seule, et « Rendre le projet » peut le refaire.**
  - Le geste est permis sur une ligne `handed_back` sans `file_name`. Il écrit un nouveau fichier de retour, du même état, puisque la copie n'a pas pu changer.
  - Si l'état fabriqué n'est pas celui que garde la ligne, c'est un refus, et rien n'est écrit.
  - La liste dit : « Le fichier de retour n'a pas été écrit : choisissez « Rendre le projet » pour le refaire. »
  - Ce choix remplace la proposition de la relecture (copie modifiable tant que `file_name` est nul), pour deux raisons :
    - quand seule la complétion a échoué, le fichier de retour existe déjà (`relay.ts:346-350`). Paul peut le reprendre pendant que Marie continue d'écrire, et ce travail-là ne pourrait plus revenir (pas de fusion, D-61 (1)) ;
    - une copie dite « Rendu » dans la liste resterait modifiable partout à l'écran.
- **C8 — Donner est refusé sur la copie rendue.** Marie redeviendrait « celle qui a donné » et pourrait de nouveau modifier, ce que D-132 (4) exclut. Le propriétaire peut le contredire en répondant à Q1.

## Forme attendue [PROPOSITION] (la session choisit à l'étape 0 la forme la plus petite qui ferme le trou, et l'écrit au journal)

1. **Noyau pur.**
   - Dans `relay-guard.ts` : un verdict de lecture seule, par exemple `{ kind: 'readOnly', counterpartName, handedBackAt, fileWritten }`, pour la ligne la plus récente.
     - Ordre : `state = 'open'` d'abord, puis `opened_at DESC, rowid DESC`, comme `relay.ts:56` et `:69`.
     - Les essais de F3B ne changent pas : champ neuf facultatif, ou fonction à part.
   - Dans `project-relay.ts` : une fonction pure à part pour C7 (« refaire le retour »). `canHandBack` ne change pas.
2. **Garde du service.**
   - Dans `lent-guard.ts`, une seule requête lit la ligne la plus récente. Si c'est une ligne `gave` ouverte, le chemin de F3B reste inchangé.
   - Si le verdict est la lecture seule : `PosError('FORBIDDEN', phrase, { reason: <raison neuve>, projectId, counterpartName, handedBackAt })`, sans jeton.
   - Phrase proposée, sans pronom : « Rendu à Paul le 04/11/2026 : ce projet se consulte sur ce poste mais ne s'y modifie plus. »
   - Le client central n'intercepte que `lent_confirmation_required` (`client.ts:88-93`). Il n'est pas modifié.
   - La fonction « copie rendue ? » de C4 est fournie au noyau par `projectfile/index.ts`, branchée comme `lentWriteGate`.
3. **Trous** (constat 5).
   - `syncOne` traite la copie rendue comme un projet clos : aucune version neuve, et le document est signalé tel quel.
   - `oneExternalSnapshot` rend `null` avant `assertDocWritable`.
   - `pathToOpen` rend un document figé : dernière version, `readOnly: true`.
   - `:3700` (divergence) : non applicable, avec sa phrase.
   - `migrate` et `revert` refusent ; le plan le dit dans `blocking`.
   - Tout `documents/service.ts` est soumis à la Demande 1 (zone SD).
4. **Gestes du relais.**
   - **Donner** est refusé dans `checkGiftable`, avant toute fabrication ; l'aperçu `givePreview` le dit donc avant le clic. Phrase : « Ce projet a été rendu depuis ce poste : le donner ou le prêter revient à la personne qui le tient maintenant. »
   - **Q1 :**
     - réponse 1 : aucun code ;
     - réponse 2 : refus en un point commun (`shared.ts` ou `service.ts`, jamais le chemin de « Rendre »), et `ExportProjectPanel.tsx` / `SaveProjectPanel.tsx` le disent avant le clic, d'après le champ servi ;
     - réponse 3 : exception de la garde pour Archiver et la corbeille, avec un avertissement.
   - **Q2, réponse 1** : dans `planUpdate` (`update.ts`), après `in_trash` et avant U3, un obstacle quand la copie est rendue ici et que l'offre du fichier n'est pas un `give`.
     - Phrase : « Ce projet a été rendu depuis ce poste : seul un nouveau prêt ou don de ce projet peut être repris ici. Rien n'a été modifié. »
     - L'obstacle est vu à l'aperçu (`verify.ts:381`) et rejugé dans la transaction (`take.ts:166`). `verify.ts` et `take.ts` ne changent pas.
   - **Q2, réponse 2** : en plus, l'offre doit venir de la personne qui avait prêté.
   - **Q2, réponse 3** : `updatePresent` (`take.ts`) ouvre une ligne `holds`/`takeover` pour une reprise avec motif sans don, comme à la création (`take.ts:97-110`).
   - **C7** : `handBackProject` accepte la ligne rendue sans `file_name`.
     - `open(f)` vérifie que l'état est le même. `abort` remet la ligne telle quelle.
     - `written` complète `file_name`, et une trace est écrite.
     - On corrige les commentaires de `relay.ts:296` et `projectfile.ts:276`.
   - **Raisons neuves**, à choisir à l'étape 0 (i), entre :
     - une `ProjectFileReason` (`project-file.ts`, `sharing-text.ts:29`, `sharing-messages.ts:192`, `f1a-fichier-contrat.test.ts:185`) ;
     - une raison de la garde hors de la liste. L'obstacle de `planUpdate` exige toutefois une `ProjectFileReason`.
5. **Signal servi par le service.**
   - Un champ facultatif de `Project`, présent seulement pour une copie rendue sur ce poste ; par exemple `handedBack?: { to: string | null; at: Timestamp }`, nom fixé à l'étape 0.
   - Il est rempli dans `core/handlers.ts` (`projectsList`, `projectDetail`) par la fonction de C4. Une seule requête par appel de `projects.list`, pour tous les projets.
   - Il n'est pas rempli dans `toProject` ni dans les `get` internes. Il n'est jamais écrit et ne voyage pas.
6. **Écran.**
   - Une aide unique, dans un fichier neuf de `src/core/domain/` : `projectWritable(project)` = statut actif, pas une copie partielle, pas rendue.
     - On n'ajoute **pas** « pas supprimé » : le cas supprimé est traité à part (`restore-item.tsx`, `project-trash-model.ts`), et A5 ne change pas.
     - Plus `readOnlyNote(project)` pour les phrases.
   - `KanbanView.tsx:114` : la copie rendue éteint, sans aucun appel, le glisser-déposer, l'ajout, les règles, les automatisations, les répétitions et le tour d'échéance.
   - `ProjectPage.tsx:286`, puis les autres sites « geste » relevés à l'étape 0.
   - **Bandeau** : `RelayBanner` dit la phrase de la copie rendue à partir de `listRelays`, sans pronom. Les autres lignes fermées restent sans bandeau. Phrase : « Rendu à Paul le 04/11/2026 : ce projet se consulte ici mais ne se modifie plus. Un nouveau prêt ou don de ce projet, repris ici, permettra de le modifier. »
   - `relayActions` et `RelaysPanel` : le geste et la note de C7.
   - Réunions : `editable` passe par la fonction de C4 (si attribué), avec la phrase de `MeetingView.tsx:107`.
   - Phrases du constat 12.
7. **Q3, réponse 1** : `reminders/data.ts` et `my-work/data.ts` écartent la copie rendue, d'après le champ servi (aucune lecture neuve). Aucun nombre du projet ne change, seules les listes personnelles de Marie.
8. **Guide 16** : voir l'étape 3.

## Mission

**Étape 0 (aucun code)**

- Cite le SHA. Relis `docs/chantiers/F3-RELAIS-PROJET.md`, `docs/chantiers/F3B-PRET-CONFIRMATION.md` (Demande 3, Limites), `docs/chantiers/F3C-MESSAGE-INCONNU.md`, `docs/chantiers/CORR-T12-REPRISE.md`, ainsi que D-61, D-87, D-91, D-95, D-132, D-134 et D-135.
- Lance `node scripts/controle/check-overlaps.mjs --statique --chantier F3D-RETOUR-LECTURE-SEULE`. Applique `docs/chantiers/controle/PROCEDURE.md` et cherche dans les branches non intégrées.
- Écris au journal, avant toute modification :
  - (a) la **liste exacte** des sites à traiter, avec leur propriétaire :
    - les tests `status === 'active'` de l'écran, classés « geste d'écriture » (remplacé) ou « sens du statut » (filtre « Actifs », badge « Clôturé », compte des indicateurs, statut d'étape ou d'enregistrement : inchangé) ;
    - les indicateurs du serveur (constat 9). Pour chacun, choisis : la fonction de C4, si le fichier est attribué ; ou le refus du service, accepté et écrit aux Limites ;
    - les listes de choix d'un projet cible : par défaut, une limite ;
  - (b) toute écriture d'un projet qui ne passe pas par la garde : les EXCEPTIONS de F3B, plus une recherche de `readOnly: false` et des ouvertures de copies de travail ;
  - (c) si un rejeu peut avoir lieu en espace individuel ;
  - (d) ce que fait aujourd'hui « Reprendre » sur une copie présente, pour chaque genre de fichier : don à elle, don à un autre, simple Enregistrer, retour d'une autre personne, fichier sans offre ;
  - (e) l'état de T12c, F3C (D-134) et CORR-T12-REPRISE (`git log`) ;
  - (f) la forme du signal (C5, comparée à la lecture `projectfile.relays` dans la fiche) et le propriétaire de chaque fichier ;
  - (g) si DATA (`session.ts`, `manager.ts`), UC08 (`session.ts`), SD (`documents/**`, `features/documents/**`), CF (`connectors/**`), IDENTITE (`my-work/`) ou CORR-T12-REPRISE ont une branche active sur ces fichiers. Si oui, écris une Demande et arrête-toi sur ce point seulement ;
  - (h) comment une ligne `handed_back` sans `file_name` apparaît (constat 2), et comment l'essai la pose : SQL sur la table du poste, comme `f3-mise-a-jour.test.ts:131-133` ;
  - (i) la forme des raisons neuves (Forme attendue §4).

**Étape 1 — essais rouges d'abord.**

Les dates sont injectées : `clockAt` (`tests/integration/f3-montage.ts:25`) et `setDay` (`tests/integration/f3-retour-montage.ts:34`). Aucun essai ne dépend du jour, aucun ne fige un total du produit.

- **Unitaire** `tests/unit/f3d-noyau-lecture-seule.test.ts` :
  - lecture seule pour une ligne `holds` / `lend` / `handed_back` la plus récente, sans ligne ouverte, avec ou sans fichier ;
  - `none` pour une ligne `holds` ouverte, `gave` fermée, `superseded`, `handed_on`, et pour `handed_back` suivie d'une ligne `holds` ouverte plus récente ;
  - « refaire le retour » vrai seulement pour une ligne `handed_back` sans fichier ;
  - nom nettoyé (`displayText`) ;
  - phrases qui disent à qui et quand, essayées avec « Paul » et « Léa » :
    - aucun mot interdit (constat 13) ;
    - aucun pronom de personne (`\b(il|elle|lui|ils|elles|eux)\b`, D-95 (c)).
- **Intégration** `tests/integration/f3d-retour-lecture-seule.test.ts`, avec les montages F3. Paul prête, Marie reprend et écrit (permis), puis Marie rend. Ensuite :
  - écritures refusées en entier, avec la raison neuve, et `spaceFingerprint` inchangé (événements, lignes, `project_relays`) :
    - `items.update`, `items.create`, `items.delete`, `projects.update`, `links.create` ;
    - `projects.close`, l'archivage, `projects.delete` ;
    - un réglage du tableau, une écriture de service ou d'extension ;
    - `projects.migrate`, `projects.revertMigration` ;
  - `documents.syncExternal` ne crée aucune version ; `oneExternalSnapshot` rend `null` sans lever ; `documents.pathToOpen` rend `readOnly: true` (si la Demande 1 est accordée) ;
  - `confirmLentWrite` est « plus valable » ;
  - aucune ligne neuve au Journal du projet ;
  - les lectures passent ;
  - un second « Rendre » donne `not_lent` quand le fichier est écrit ;
  - Donner est refusé (`givePreview` et `give`), sans rien écrire ;
  - Q1, réponse 1 :
    - Enregistrer et Exporter le projet passent depuis la copie rendue ;
    - **puis** un nouveau prêt de Paul met encore la copie à jour (preuve de `select.ts:322`) ;
  - le champ servi par `projects.get` et `projects.list` est présent chez Marie seulement, absent chez Paul et dans un espace d'équipe ;
  - Paul reprend le retour puis reprête ; Marie reprend : une seule ligne ouverte, l'écriture revient, et elle peut rendre de nouveau ;
  - la reprise avec motif d'un don fait à Léa rend l'écriture ;
  - Q2, réponse 1 : la reprise avec motif d'un simple « Enregistrer » de Paul est refusée, dès l'aperçu et à la reprise, sans rien écrire. Un nouveau prêt de Paul met ensuite la copie à jour ;
  - Paul « reprend la main » puis reprête :
    - refus `history_older` s'il n'a rien écrit, `history_diverged` s'il a écrit ;
    - dans les deux cas, la lecture seule est maintenue ;
  - C7 : une ligne rendue sans `file_name` reste en lecture seule. « Rendre le projet » refait le fichier de retour, que Paul reprend sans motif. Ensuite, « Rendre » donne `not_lent`.
- **Écran** (unit-web) `tests/unit-web/f3d-ecrans.test.ts` :
  - phrase du bandeau ; `null` pour les autres lignes fermées ;
  - `projectWritable` est faux pour une copie rendue ;
  - le tableau ne fait aucun appel d'écriture ;
  - geste et note de C7 dans la liste ;
  - filtre des rappels et de « Mon travail » ;
  - aucun appel `projectfile.` neuf hors de `features/sharing`.
- **e2e** `tests/e2e/f3d-retour-lecture-seule.spec.ts`, avec deux postes simulés comme dans `f3-relais-projet.spec.ts` et une horloge fixée :
  - après « Rendre », sans relancer l'application :
    - bandeau « Rendu à Paul le … » ;
    - Kanban sans glisser ni ajout ; pas de bouton de création ;
    - l'éditeur d'un élément affiche la phrase de refus ;
    - « Exporter le projet » reste offert ;
    - aucune ligne de refus au Journal ;
  - Paul reprend le retour puis reprête ; Marie reprend : bandeau « Prêté par Paul … », et la modification est possible ;
  - disposition inchangée en 1280×813.

**Étape 2 — correction**, dans cet ordre :

1. noyau pur ;
2. garde du service et fonction de C4 ;
3. trous ;
4. gestes du relais et C7 ;
5. signal ;
6. écran ;
7. rappels et « Mon travail » ;
8. phrases.

Tous les essais passent au vert.

**Étape 3 — preuve.**

- `npm run typecheck` et `npm run lint:boundaries`.
- `node scripts/controle/check-overlaps.mjs --statique --chantier F3D-RETOUR-LECTURE-SEULE` : 0 bloquant.
- vitest :
  - ciblé `f3d-*`, constaté rouge avant (cite les sorties) ;
  - puis les essais `f3-*`, `f3b-*`, `f3c-*`, `f1a-*`, `f1b-*`, `f2-*`, `t11-*`, `t12-*`, `a5-*` ;
  - puis **vitest complet**.
- e2e :
  - `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs tests/e2e/f3d-retour-lecture-seule.spec.ts`, en deux passes ;
  - puis les e2e du partage (`f1b-*`, `f2-*`, `f3-*`, `f3b-*`, `f3c-*`) et du Kanban automatique (`t11-*`, `t12-*`) ;
  - puis l'**e2e COMPLET** (`node scripts/run-e2e.mjs`) : de nouveaux libellés peuvent rendre ambigus d'anciens `getByLabel`.
- **Guide 16**, relu phrase à phrase contre le code :
  - `:89` : à récrire d'après le code et la réponse à Q2. Aujourd'hui, tout fichier plus récent, repris avec un motif, met à jour un projet présent qui a une ligne d'état (`verify.ts:378-385`, `take.ts:70`). Sur une copie rendue, seul un nouveau prêt ou don se reprend ;
  - `:110` et `:290` : nuancer « pas de verrou » : chez qui a rendu, la copie ne se modifie plus ;
  - `:113` : après le rendu, c'est la personne qui tient le projet qui le donne ;
  - `:114-115` : le remède de C7 pour un retour ;
  - `:127-131` : lecture seule, bandeau, retour de l'écriture, et ce qui reste permis (réponse à Q1) ;
  - `:133-143` : côté emprunteur ;
  - `:215` : l'export depuis une copie rendue (réponse à Q1) ;
  - `:294-296` : ces écritures sont gardées pour la copie rendue, mais pas pour la confirmation du prêteur ;
  - une limite neuve après `:298`. **Jamais** la puce de fin de prêt (`:299-310`).
- Mets aussi à jour :
  - les commentaires « aucune phrase ne promet un verrou » (`relay-text.ts:3-5`, `RelayBanner.tsx:2-4`, `relay-messages.ts:3-5`) ;
  - le commentaire de `relay.ts:296` et celui de `projectfile.ts:276`.
- Écris le journal et les limites.

## Fichiers attribués (seuls modifiables)

Passage accordé le 2026-11-03 par ORCH pour chaque fichier d'un chantier clos ou intégré. ORCH écrit les annonces P-6 au lancement. Les propriétaires sont à confirmer à l'étape 0 par `check-overlaps`. Un fichier tenu par un chantier **actif** n'est modifiable qu'après la Demande 1.

**Noyau et service**

- `src/core/domain/relay-guard.ts` : uniquement le verdict de lecture seule. Fichier de F3B.
- `src/core/domain/project-relay.ts` : uniquement la fonction pure de C7 ; `canHandBack` ne change pas. Fichier de F3B (F3.relais-projet).
- `src/core/domain/relay-text.ts` : uniquement les phrases de la copie rendue et le commentaire `:3-5`. Fichier de F3B.
- `src/backend/modules/projectfile/lent-guard.ts` : uniquement la lecture de la dernière ligne, le refus de lecture seule et la fonction de C4. Fichier de F3B.
- `src/backend/modules/projectfile/relay.ts` : uniquement :
  - le refus de Donner (`checkGiftable`, `:111-121`) ;
  - C7 dans `handBackProject` ;
  - le commentaire de `:296`.

  Fichier de F3B.
- `src/backend/modules/projectfile/update.ts` : uniquement l'obstacle de Q2 dans `planUpdate`. Fichier de F3B (F3.relais-projet).
- `src/backend/modules/projectfile/index.ts` : uniquement la fourniture de la fonction de C4. Fichier de F3B.
- `src/core/contracts/project-file.ts` : uniquement les raisons neuves et leurs phrases. Fichier de F3B et F1A.
- `src/core/domain/sharing-text.ts` : uniquement les entrées des raisons neuves (`:29`). Propriétaire relevé à l'étape 0.
- `src/core/contracts/api/projectfile.ts` : uniquement le commentaire de `:276`. Fichier de COORD.
- `src/backend/modules/core/project-migration.ts` : uniquement la garde de lecture seule dans `migrate` et `revert`, et la ligne bloquante du plan (`:94-95`). Fichier de COORD (UC14.migration).
- `src/backend/modules/core/handlers.ts` : uniquement le remplissage du signal dans `projectsList` (`:30-44`) et `projectDetail` (`:47-58`). Fichier de COORD.
- `src/backend/modules/documents/service.ts` : **zone SD, chantier actif, Demande 1**. Uniquement `:2664` (`syncOne`), `:2795` (`oneExternalSnapshot`), `:2870` (`pathToOpen`) et `:3700`.
- `src/backend/modules/meetings/service.ts` : uniquement `editable` (`:434-437`). Propriétaire relevé à l'étape 0 ; si c'est un chantier actif, écris une Demande et une limite.

**Contrats et branchement** (F3D en est le seul responsable pendant le lot)

- `src/core/contracts/entities.ts` : uniquement le champ facultatif de `Project`. Fichier de COORD.
- `src/backend/modules/types.ts` : uniquement la fonction facultative. Fichier de COORD.
- `src/backend/workspace/session.ts` et `src/backend/workspace/manager.ts` : uniquement le branchement, comme `lentWriteGate`.
  - Fichiers de COORD. DATA les tient « en développement » (registre :525).
  - La branche en pause d'UC08 touche `session.ts` vers `:345`. Annonce P-6.

**Écran**

- Nouveau : `src/core/domain/project-writable.ts` (l'aide `projectWritable` / `readOnlyNote` ; nom fixé par ORCH le 2026-11-03 : s'il doit changer, écris-le en Demande).
- `src/renderer/features/sharing/RelayBanner.tsx` et `relay-messages.ts` : uniquement le bandeau de la copie rendue, le geste de C7 et les commentaires. Fichiers de F3B.
- `src/renderer/features/sharing/RelaysPanel.tsx` : uniquement la note de C7. Fichier de F3B.
- `src/renderer/features/sharing/sharing-messages.ts` : uniquement la liste de `:192`. Fichier de F2 / F3.
- `src/renderer/features/sharing/GivePanel.tsx` : uniquement la phrase de Donner refusé, si l'aperçu ne la montre pas déjà. Fichier de F3B.
- **Jamais** `RelayEndNotices.tsx`, `use-end-notices.ts` ni `end-notice-messages.ts` (F3C, clos).
- `src/renderer/features/projects/views/KanbanView.tsx` : uniquement la ligne `readOnly` (`:114`). Fichier de COORD et TL3C.
- `src/renderer/features/projects/ProjectPage.tsx` : uniquement le test de `:286`.
- Les écrans qui grisent un geste d'écriture d'après le statut (liste de l'étape 0) : uniquement le remplacement du test par l'aide unique.
  - **Sauf** `features/documents/**` (zone SD, Demande 1).
  - S'y ajoutent les phrases de `ImportsTab.tsx:45`, `DependenciesTab.tsx:168`, `MinutesPanel.tsx:88` et `MeetingView.tsx:107`.
- `src/renderer/features/projects/views/rules-due-messages.ts` : uniquement `DUE_READ_ONLY` (`:6`). Fichier de T12, clos ; ce n'est pas un fichier de CORR-T12-REPRISE.
- `src/renderer/features/reminders/data.ts` (A4) et `src/renderer/features/my-work/data.ts` (IDENTITE, à vérifier) : uniquement l'exclusion de la copie rendue (Q3).

**Documentation**

- `docs/guide/16-partage-de-projet.md` : uniquement les lignes citées à l'étape 3. Fichier de S.

**Essais**

- Nouveaux : `tests/unit/f3d-noyau-lecture-seule.test.ts`, `tests/integration/f3d-retour-lecture-seule.test.ts`, `tests/unit-web/f3d-ecrans.test.ts`, `tests/e2e/f3d-retour-lecture-seule.spec.ts`.
- `tests/integration/f3b-garde-api.test.ts` : uniquement le titre de `:225` (« côté prêteur »). Fichier de F3B.
- `tests/unit/f1a-fichier-contrat.test.ts` : uniquement la liste de `:185`. Fichier de F1A.
- `tests/integration/t12-echeances-api.test.ts` : uniquement l'attente de `:163`. Fichier de T12, clos.
- Les simulations d'écran que le champ neuf obligerait à changer : uniquement ce champ.
- `docs/chantiers/F3D-RETOUR-LECTURE-SEULE.md` (cette fiche).

**Non attribués** : `tests/integration/f3b-garde-inventaire.test.ts`, `tests/unit-web/f3-ecrans.test.ts`, et tous les fichiers de CORR-T12-REPRISE (`rules-due.ts`, `use-due-rules.ts`, `use-rules-state.ts`, `use-automations.ts`, guide 04). Si l'étape 0 montre le contraire, écris une Demande.

## Journal

(Une ligne par étape.)

2026-11-03 — **Accord d'ORCH avant lancement** (D-132 (4)). ORCH complète au lancement :

- l'inscription au registre ;
- le passage de la Demande 1 ;
- les annonces P-6 aux journaux de F3B, COORD, S, SD, UC08, DATA, A4, IDENTITE, T9, T12, CORR-T12-REPRISE et au propriétaire de `meetings/service.ts`, et dans `docs/coordination/LIVRAISONS.md`.

Enchaîne les étapes 0 à 3 SANS demander de validation. Arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement.

2026-11-03 — **Relecture adversariale intégrée** (1 bloquant, 6 importants, 7 mineurs, tous relus dans le code) :

- Q2 recommande maintenant un refus des fichiers qui ne sont pas un don, au lieu de laisser l'impasse ;
- C7 remplace « modifiable tant que le fichier manque », pour les raisons écrites à C7 ;
- `pathToOpen` et `oneExternalSnapshot` sont ajoutés ;
- le constat 10 est corrigé et C5 justifié ;
- SD, UC08 et CF sont relevés ;
- les indicateurs du serveur et les listes de choix sont relevés ;
- Q1 est récrite (Archiver, raisons réelles, réponse intermédiaire recommandée) ;
- les phrases n'emploient plus de pronom ;
- l'aide `projectWritable` ne dit plus « pas supprimé » ;
- `verify.ts` est retiré, remplacé par `update.ts` ;
- le remplissage du signal passe de `projects.ts` à `handlers.ts` ;
- les numéros de ligne sont recalés sur `db5c93b3`.

Leçons à appliquer :

- e2e COMPLET avant de livrer ;
- un droit lu puis un appel : `decisionFor` puis `callFor` (D-121) ;
- aucune lecture ajoutée au tableau de bord ;
- dates injectées, jamais d'essai qui dépend du jour ;
- jamais d'essai qui fige des totaux de tout le produit ;
- de nouveaux libellés peuvent rendre ambigus d'anciens `getByLabel` : e2e complet ;
- pousse souvent, la machine peut redémarrer.

2026-11-03 — **Étape 0 faite (aucun code)**. Base : `claude/scr-integration` @ `1198309fa90faa4f4a3c7904ba0ce46adf22a052` ; branche `claude/f3d-retour-lecture-seule` créée de cette tête. `npm ci --ignore-scripts` vert. `check-overlaps --statique --chantier F3D-RETOUR-LECTURE-SEULE` : **0 bloquant** (12 informations d'attribution conditionnelle, toutes déjà prévues par la fiche ; `ownerId()` ne rapproche pas F3D du chantier « F »). Lu : fiche, F3B, F3C, `relay.ts`, `project-relay.ts`, `relay-guard.ts`, `lent-guard.ts`, `update.ts`, `projects.ts`, `session.ts`, `manager.ts`, `handlers.ts`.

- **(a) Sites d'écran** (recherche `status … 'active'` sur `src/renderer`). *Geste d'écriture, remplacés par `projectWritable`* : `KanbanView.tsx:114`, `use-shared-filter.ts:214`, `board-columns-view.ts:85` (ce sont les deux mêmes lignes `readOnly` que le Kanban : fichiers du Kanban, hors « Fichiers attribués » sauf `KanbanView` : **limite écrite**, voir Limites), `ProjectPage.tsx:286`, `ProjectSheet.tsx:30`, `ProposalsTab`, `BaselinesTab`, `CardReuse`, `CardAutomations`, `CardComments`, `ClosurePanel`, `ImportsTab`, `DependenciesTab`, `RisksTab`, `BudgetTab`, `WorkloadTab`, `MeetingsTab`, `ReviewPanel`, `MigrationPanel`, `TranscriptionPanel` : *seul le service refuse* pour ceux qui ne sont pas attribués (limite écrite : le service refuse toute écriture sans rien écrire). *Sens du statut, inchangés* : badges « Clôturé/Archivé » (`ProjectPage:282`, `ProjectsPage:288`, `ProjectMarks`, `ClosurePanel:111`, `IndicatorsPanel`), `CockpitView`, `RecordingsPage:211`. *Listes de choix d'un projet cible* (`ImportWizard`, `MailPanel`, `ConnectionForm`, `RecordingsPage:570`) : limite, comme prévu. Documents (`DocumentView`, `DocumentsTab`) : Demande 1 (passage annoncé par ORCH au lancement) ; service seulement, voir (b).
- **(b) Écritures hors garde** : `syncOne` (`documents/service.ts:2664`), `oneExternalSnapshot` (`:2795`), `pathToOpen` (`:2870`), `migrate`/`revertMigration`, indicateur `meetings/service.ts:434`. Pour l'écran, la fonction de C4 est offerte à la session (`session.handedBackOf`).
- **(c) Rejeu en espace individuel** : le rejeu (`call.replayed`) n'existe que pour la réception de l'équipe (point de synchronisation) ; en espace individuel, aucun. Au rejeu, on suit F3B : aucune garde.
- **(d) « Reprendre » sur une copie présente** (lecture de `update.ts`/`take.ts`) : don à elle → met à jour (U3-U5) et ouvre `holds` ; don à un autre / simple Enregistrer / retour d'une autre personne / fichier sans offre → motif requis, mise à jour si U3-U5 passent, **aucune ligne ouverte** (l'impasse du constat 6). Réponse Q2 : sur une copie rendue, seul `give` passe ; le reste est un obstacle `handed_back_update` à l'aperçu, rejugé à la reprise.
- **(e)** T12c et F3C intégrés (`db5c93b3`, D-134). CORR-T12-REPRISE (D-135) : `git log` ne montre rien de commis sur `rules-due.ts` ; F3D n'y touche pas.
- **(f) Signal** : C5 retenu (champ facultatif `handedBack` de `Project`, rempli dans `core/handlers.ts`), car `documents`, la migration et les réunions ne peuvent pas lire `projectfile` (frontières) ; une fonction `handedBackOf` fournie par `projectfile` au noyau, comme `lentWriteGate`. Propriétaires : voir « Fichiers attribués ».
- **(g) Branches** : `git fetch origin` fait ; SD (`documents/**`), UC08 (`session.ts`), DATA, CF, IDENTITE sont en pause ou sans branche active sur les lignes précises touchées ; passage de la Demande 1 annoncé par ORCH au lancement (journal ci-dessus). Aucune Demande bloquante.
- **(h) Ligne rendue sans `file_name`** : posée en essai par SQL sur `project_relays` (`UPDATE … SET file_name = NULL`), comme `f3-mise-a-jour.test.ts:131-133`.
- **(i) Raisons neuves** : trois `ProjectFileReason` : `handed_back_update` (obstacle de `planUpdate`), `handed_back_give` (Donner refusé), `handed_back_redo` (refaire un retour dont l'état n'est plus celui de la ligne). La garde d'écriture utilise `details.reason = 'handed_back_read_only'`, **hors liste**, pour que l'écran montre la phrase du service (à qui, quand).

2026-11-03 — **Étape 1 (essais rouges constatés)**. Unitaire `f3d-noyau-lecture-seule` : fichier en échec à l'import (modules absents). Intégration `f3d-retour-lecture-seule` : **7 rouges sur 10** avant le code (le champ servi, l'écriture refusée, Donner, Q1/Q2, reprise de la main, C7) ; les 3 verts d'alors étaient les comportements inchangés (confirmLentWrite plus valable, second « Rendre » → `not_lent`, retour de l'écriture après un nouveau prêt). L’essai « trous » (documents, migration) a été constaté rouge en remettant `documents/service.ts` à l'état d'avant.
2026-11-03 — **Étape 2 (correction)**, dans l'ordre de la fiche : noyau pur (`relay-guard`, `project-relay` `canRedoReturn`, `relay-text`, `project-writable` neuf, champ `Project.handedBack`) ; garde du service et fonction de C4 (`lent-guard.ts` : `handedBackOf`, `handedBackGate` ; branchement `types.ts` → `session.handedBack()` → `manager.ts` → `index.ts`) ; trous (`syncOne`, `oneExternalSnapshot`, `pathToOpen`, divergence, `migrate`/`revertMigration` + plan, réunions `editable`) ; gestes (Donner refusé `handed_back_give`, C7 dans `handBackProject`, obstacle de Q2 `handed_back_update` dans `planUpdate`) ; signal (`core/handlers.ts`, une seule requête par `projects.list`) ; écran (Kanban, fiche, onglets, bandeau, liste, note de C7) ; rappels et « Mon travail » ; phrases.
2026-11-03 — **Choix écrits** : (f) C5 retenu (signal servi). Raisons : `handed_back_update`, `handed_back_give`, `handed_back_redo` dans la liste ; `handed_back_read_only` hors liste (phrase du service montrée). Rejeu : la garde ne fait rien (comme F3B). Les écrans non attribués (`use-shared-filter.ts`, `board-columns-view.ts`, listes de choix) gardent leur test de statut : le service refuse sans rien écrire.
2026-11-03 — **Étape 3 (preuve)** :

2026-11-03 — **Résultats vérifiés (Linux, postes simulés et deux applications Electron ; rien vu par une personne, rien sous Windows, jamais deux PC réels)** :

- `npm run typecheck` : vert. `npm run lint:boundaries` : « conformes ». `node scripts/controle/check-overlaps.mjs --statique --chantier F3D-RETOUR-LECTURE-SEULE` et `npm run lint:overlaps` : « aucun chevauchement trouvé » (0 bloquant).
- vitest ciblé `f3d-*` : `tests/unit/f3d-noyau-lecture-seule.test.ts` 8 réussis ; `tests/integration/f3d-retour-lecture-seule.test.ts` 11 réussis ; `tests/unit-web/f3d-ecrans.test.ts` réussi (rouges constatés avant le code : voir l'étape 1).
- **vitest complet** (`npx vitest run`) : 1192 fichiers réussis, 6 en échec, 3 ignorés ; 12 683 tests réussis, 19 en échec. Les 6 fichiers en échec sont exactement la famille connue du lecteur OneNote facultatif absent : `formats-matrix`, `formats-pieces` (unitaire et intégration), `one-wasm-component`, `one-wasm-parity`, `documents-one`. Aucun échec dans `f3*`, `f1*`, `t11-*`, `t12-*`, `a5-*`. Ces échecs ne sont pas corrigés (consigne).
- e2e : `node scripts/ensure-electron.mjs`, `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs tests/e2e/f3d-retour-lecture-seule.spec.ts` en **deux passes** : 1 réussi chaque fois (≈ 10 s). e2e du partage (f1b, f2, f3, f3b ×2, f3c, f3d) : **12 réussis**. **e2e COMPLET** (`node scripts/run-e2e.mjs`, 39,0 min) : **454 réussis, 7 ignorés, 1 échec** : `documents-one.spec.ts:18` (« Le lecteur OneNote facultatif est absent », connu de ce conteneur, non lié).
- Première exécution de l'e2e de F3D : un échec de mon essai (le bandeau n'est posé que sur la fiche, pas sur l'onglet Kanban) : corrigé dans l'essai, pas dans le produit.

2026-11-04 — **Intégration et clôture par ORCH (D-141)** : fusion avec CAL-a sans conflit ; typecheck rouge à l'intégration (`tests/unit-web/f3d-ecrans.test.ts` employait `node:fs`, absent du projet de l'interface) → corrigé par ORCH en `?raw` (`import.meta.glob`), 7/7 ; puis vitest complet (seul échec permanent `formats-matrix`) ; e2e complet **457 réussis, 0 échec**. Limite ajoutée : `rules-due.ts` ne reconnaît pas la raison `handed_back_read_only` (sans effet : le tableau d'une copie rendue est en lecture seule, aucun tour n'écrit). Chantier clos.

## Demandes au coordinateur

1. **Avant le lancement** :
   - inscrire F3D au registre ;
   - corriger le chemin de la ligne `:641` (`src/core/domain/relay-guard.ts`) ;
   - **inscrire le passage de F3D à la table d'ordre de passage de `documents/service.ts`** (registre :934) et sur `features/documents/**` (zone SD, active).
     - SD est en pause depuis le 2026-10-25, et `sd-FUITE-PC` récrit `pathToOpen` : son rebase portera sur quatre points.
     - Si le passage n'est pas accordé, ces points sortent du lot, et la limite est écrite : documents non gardés sur la copie rendue. Le reste du lot n'en dépend pas.
2. **CORR-T12-REPRISE (D-135)** : `rules-due.ts:164` compte comme « vos droits » tout `FORBIDDEN` qui n'est pas un refus de prêt. Il doit reconnaître la raison neuve, au cas où un tour partirait malgré tout. F3D ne change que la phrase `DUE_READ_ONLY` (`rules-due-messages.ts:6`).
3. **Demande 3 de F3B** (le prêteur n'est gardé ni dans `syncOne` ni dans la migration) : elle reste ouverte. F3D n'y ajoute que la lecture seule.
4. **Points ouverts pour plus tard** :
   - « Reprendre la main » de Paul n'atteint pas le poste de Marie (aucun fichier n'est écrit) ;
   - restaurer une sauvegarde de l'espace faite avant le rendu ;
   - la même personne sur deux PC ;
   - une copie rendue en impasse : Paul a écrit après avoir repris la main. Elle reste en lecture seule dans la liste, sans moyen de la ranger avec la réponse 1 de Q1 ;
   - les listes de choix (import, messagerie, connexions, enregistrements) proposent la copie rendue, que le service refuse ensuite ;
   - les indicateurs du serveur non attribués (imports, connecteurs).

## Limites (connues avant de coder ; à compléter)

- Ce n'est pas une frontière de sécurité (comme F3B) : un code qui tient l'interface ou le fichier de l'espace peut la contourner.
- Restaurer une sauvegarde de l'espace faite avant le rendu rouvre la ligne `holds` : la copie redevient modifiable et peut être rendue une seconde fois.
- Seule la copie du poste qui a rendu passe en lecture seule.
- Si Paul reprend la main sans reprendre le retour, Marie n'en sait rien. Après un nouveau prêt, sa copie reste en lecture seule (`history_older` ou `history_diverged`, à prouver). Son travail reste dans le fichier de retour.
- C7 : quand le fichier de retour existait déjà, refaire le retour en dépose un second, de même contenu. Paul en reprend un ; l'autre est dit « déjà appliqué ».
- Sans le passage de la Demande 1, les documents de la copie rendue restent ouvrables pour modification, et le relevé n'est pas gardé.
- Les indicateurs du serveur et les listes de choix non attribués proposent encore des gestes, que le service refuse sans rien écrire.
- Espace d'équipe : aucun effet.
- **F3D (écrit à la fin)** :
  - Rien vu par une personne, rien sous Windows, jamais deux PC réels ; l'e2e tourne sur l'horloge réelle (la date attendue est lue le jour de l'essai) ; la phrase de refus d'une écriture est lue par l'appel, non cliquée dans l'éditeur d'un élément ; « disposition inchangée en 1280×813 » non mesurée par une capture comparée.
  - `use-shared-filter.ts` et `board-columns-view.ts` (étiquettes et filtres du Kanban, non attribués) gardent le test de statut : leurs écritures d'étiquette sont refusées par le service sans rien écrire. Les listes de choix (import, messagerie, connexions, enregistrements) et les écrans non attribués (indicateurs de `imports` et `connectors` côté serveur) proposent encore des gestes que le service refuse.
  - L'archivage d'un projet actif est refusé avant la garde (il faut clore d'abord) : l'essai ne prouve que la clôture ; la garde d'archivage est celle de `phases.ts`, inchangée.
  - La garde ne fait rien au rejeu (comme F3B) ; en espace d'équipe, le signal est vide.
  - `documents/service.ts`, `features/documents/**` : seul le service est traité (Demande 1 annoncée par ORCH au lancement) ; `DocumentView.tsx` et `DocumentsTab.tsx` ne sont pas modifiés (le document est figé par `pathToOpen` et `syncOne`, pas grisé à l'écran).
  - `git fetch origin` fait ; aucune branche non intégrée relevée sur les fichiers touchés (dépôt superficiel : la comparaison à trois points de la branche SD peut ne pas voir de base commune).

## Règles de travail

- Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucun composant neuf.
- N'invente aucune règle métier. Une autre réponse du propriétaire à Q1, Q2 ou Q3 ne change que les points nommés dans chaque question.
- Exécute réellement les vérifications. Restitution : UC, fichiers, commandes et résultats, limites, décisions ouvertes.
- N'annonce jamais « terminé » sans preuve sur le produit assemblé.
- Pousse souvent.
