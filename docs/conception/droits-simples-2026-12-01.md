# Droits simples : Lecture, Modification, Suppression, par rubrique, avec des profils

Conception de l'étape S0 du chantier EQUIPE-DROITS (D-275 du 2026-12-01). **Aucun code** : ce document et le journal de la fiche.
UC : UC-36 (comptes, rôles et droits), UC-08 (visibilité). Tête lue : `eb198fa54` de `claude/orch-sauvegarde`.
Branche : `claude/equipe-droits-s0`. Passage : CH-295.

**Relance 1 (D-276, 2026-12-01)** : réponses du propriétaire aux trois questions appliquées ; corrections de la relecture du
moment C (cinq bloquants, dix mineurs, un point ouvert). Tête fusionnée pour la relance : `70d50a687` de `claude/orch-sauvegarde`
(aucun fichier de `src/` n'y diffère de `eb198fa54`). Les numéros de ligne cités restent ceux de cette tête.

Marques : **[D]** décision du propriétaire ; **[V]** vérifié dans le code à la tête (fichier et ligne) ou par une commande ;
**[P]** proposition de cette conception ; **[H]** hypothèse à vérifier dans la tranche ; **[O]** point ouvert.

---

## 0. L'essentiel en une page (à lire seul)

**Trois droits, et c'est tout.**

- **Lecture** : je vois tout le projet. Je ne change rien.
- **Modification** : je vois tout, et je peux créer et changer.
- **Suppression** : je peux en plus supprimer.

**La Lecture se donne sur tout le projet.** La Modification et la Suppression se donnent **rubrique par rubrique**. Il y a neuf
rubriques :

| Rubrique | Ce qu'il y a dedans |
|---|---|
| Projet et étapes | la fiche du projet, les étapes et les jalons, la météo, les sondages, les colonnes du tableau |
| Tâches | les tâches et les actions |
| Risques | les risques |
| Décisions | les décisions et les demandes de changement |
| Budget | les lignes du budget et les achats |
| Temps | les heures des autres, les affectations, le visa des heures |
| Réunions | les réunions, leurs comptes rendus, leurs enregistrements |
| Documents | les documents, les livrables, le visa d'un document |
| Autres éléments | ce que votre méthode ajoute et qui n'entre dans aucune autre rubrique (par exemple une fiche de test) |

**Un profil** est un réglage qui porte un nom. On le fait une fois, puis on le donne en un clic.

> Exemple. Marc crée le profil « Contributeur » : Modification sur Tâches et sur Risques, rien d'autre.
> Il le donne à Paul sur le projet Alpha. Paul lit tout Alpha. Il change les tâches et les risques. Il ne touche pas au budget et il
> ne supprime rien. Si demain Marc ajoute « Documents » au profil, Paul et tous ceux qui ont ce profil y gagnent ce droit.

**Profils livrés avec l'outil** (réponse 1 de D-276 : « Oui, quelques exemples »). En plus des trois profils de base (Lecture,
Modification, Suppression), l'outil livre deux profils d'exemple : « Contributeur » (Modification sur Tâches et Risques) et
« Contrôleur de budget » (Modification sur Budget). Aucun des deux ne supprime. L'administrateur les ajoute d'un geste (« Ajouter les profils d'exemple », dans « Membres et rôles », réponse de D-277), puis les
change ou les supprime comme n'importe quel profil. Un exemple supprimé ne revient jamais tout seul. Dans l'exemple ci-dessus,
une fois ce geste fait, Marc n'a plus qu'à donner « Contributeur » (détail au § 2.4).

**Ce qui ne passe pas par les rubriques.**

- Chacun saisit **ses propres heures** dès qu'il a une Modification quelque part sur le projet. Jamais avec la Lecture seule.
- Supprimer, archiver, clôturer ou rouvrir **un projet entier** : seulement le propriétaire du projet et l'administrateur.
- Gérer qui a accès au projet : le propriétaire du projet et l'administrateur, comme aujourd'hui.
- Créer ou changer un profil : l'administrateur.

**Ce qui change pour les comptes d'aujourd'hui.**

- Tom est en « Lecture » : rien ne change, sauf sept lectures autour de l'assistant qu'il perd (l'aperçu et l'historique des
  demandes et des questions, la préparation d'un remplissage, la liste des champs remplis par l'assistant, le réglage des
  données envoyées à l'IA), et la liste des personnes (réponse 28 de D-274 : lue dès une Modification ; S2a, intégration).
- Paul est en « Modification » : il reste en « Modification » et **perd la suppression** (réponse 2 de D-276 : « Il perd la
  suppression (Recommandé) »). Il change tout, il ne supprime plus et il n'archive plus (réponse 3 de D-276 : archiver demande la
  Suppression). Il perd aussi les gestes sur le projet entier (le supprimer, l'archiver, le clôturer). Marc, propriétaire d'Alpha,
  peut lui donner « Suppression » d'un clic.
- Marc est propriétaire : rien ne change sur son projet. L'administrateur : rien ne change. Sophie (N+1) ne lit jamais plus que la personne dont elle est responsable : si celle-ci est en « Lecture », Sophie ne lit plus la
  liste des personnes de ce projet (décision de la coordination pour S3a, D-267). Hors des projets (cas 20 du § 7.2, à confirmer) :
  Marc ne retire plus une personne de la liste ; chacun archive toujours ses propres modèles de tableau (ils ne sont qu'à lui).
- Les rôles « sur mesure » de l'écran « Membres et rôles » sont remplacés par des profils. Personne n'y gagne un droit. Ceux qui
  ne se transforment pas tout seuls sont montrés à l'administrateur dans une liste « à revoir ».

**Vos trois réponses du 2026-12-01 (D-276)**, mot pour mot (détail au § 7.1) :

1. L'outil livre-t-il des profils d'exemple ? « Oui, quelques exemples ».
2. Que devient un compte en « Modification » aujourd'hui ? « Il perd la suppression (Recommandé) ».
3. Archiver, c'est quel droit ? « Suppression (Recommandé) ».

Plus aucune question n'attend. Les cas tranchés au plus prudent par cette conception (§ 7.2) restent des choix de la coordination,
réversibles, à vous dire.

---

## 1. État réel à la tête

### 1.1 Ce qui existe [V]

| Sujet | Constat | Où |
|---|---|---|
| Partage simple | trois rôles système à identifiants fixes : `systeme-lecture`, `systeme-modification`, `systeme-proprietaire` | `src/core/access/sharing.ts` l. 12-16 |
| | Lecture = toutes les lectures ; Modification = lectures + toutes les écritures ; Propriétaire = Modification + les trois méthodes de la liste des accès | `sharing.ts` l. 38-42 |
| | lignes insérées par la migration `access.0003_sharing_roles` | `src/backend/modules/access/migrations.ts` l. 77 |
| Préréglages | cinq exemples copiables : Administrateur, Responsable de projet, Contributeur, Valideur, Observateur ; les trois derniers lisent tout **sauf l'assistant** | `src/core/access/presets.ts` l. 18-24 et 26-78 |
| Rôles libres | créés et changés par `RoleEditor.tsx` (`access.createRole` l. 44, `access.updateRole` l. 265) ; listés, supprimés, attribués par `MembersPage.tsx` (l. 742, 796, 872, 899) | `src/renderer/features/access/` |
| Natures | trois : lecture, écriture, administration. **Aucune nature « suppression »** | `src/core/contracts/api/access.ts` l. 24 ; `src/core/access/catalog.ts` l. 112-115 |
| Qui supprime aujourd'hui | toute Modification : `items.delete` (l. 269) et `projects.delete` (l. 239) sont des écritures, comme `projects.archive` (l. 237), `projects.close` (l. 235) | `catalog.ts` |
| Catalogue | 676 méthodes : 116 d'administration, 258 lectures (49 toujours permises), 302 écritures (46 toujours permises) ; 95 toujours permises | compté par un essai jetable (§ 8) |
| Contrat G0 | quatre niveaux (l. 239), seize lignes (l. 259-276), `AccessAssignment.grid` (l. 118), `gridShares` (l. 223), niveau `custom` de `access.shareProject` (l. 667-669) | `access.ts` |
| | `custom` répond `UNSUPPORTED` : rien n'est branché | `src/backend/modules/access/index.ts` l. 100 |
| G1a | libellés et places des capacités (`GRID_LINE_DOMAINS` l. 25, `GRID_CAPABILITY_PLACES` l. 154), compilation pure (`compileGrid`, `grid.ts` l. 80) ; rôle `systeme-personnalise` déclaré, sans ligne en base | `src/core/access/domains.ts`, `grid.ts`, `sharing.ts` l. 62 |
| Grilles en base | **aucune** : la tête s'arrête à `access.0004_manager` (l. 109). `access.0005_custom_grid` n'existe que sur `claude/equipe-droits-g1b-1` (l. 118 du même fichier, sur cette branche) | `migrations.ts` ; `git show origin/claude/equipe-droits-g1b-1:…` |
| N+1 | lecture calculée, jamais enregistrée ; toutes les lectures sauf l'assistant ; née seulement d'un accès qui lit tout le projet | `sharing.ts` l. 117 et l. 172 |
| Fichier du projet, sauvegarde complète | `projectfile.*` (21 méthodes) et `backup.exportData` : administration | `catalog.ts` l. 299 et suivantes |
| Liste des personnes | `people.list` (lecture) et `people.add` … (écritures), accordées dès qu'on les tient sur une portée quelconque | `catalog.ts` l. 1280-1284 |

### 1.2 La branche `claude/equipe-droits-g1b-1` (lue seulement) [V]

Seize commits au-dessus de `2fe530fcc`, vingt fichiers. Elle n'est pas intégrée et ne le sera pas (D-275). Ce qu'elle contient et
qui resservira (§ 4.3) : la colonne ajoutée par migration et relue par une fonction « ce qui n'est pas compris n'accorde rien » ;
les droits calculés à la lecture de l'état et jamais écrits (`gridGrants`, `decision.ts`) ; le mémo de ce calcul ; le verrou des
rôles système (`isSystemRole`, `sharing.ts`) ; la liste des personnes réduite aux noms (réponse 28) ; la règle d'import
(réponse 17) ; la réception par les autres postes (`reach.ts`) et le même calcul au point de synchronisation.

### 1.3 Qui lit aujourd'hui une partie seulement d'un projet [V]

| Lecteur d'une partie | Pourquoi il existe | Avec les droits simples |
|---|---|---|
| Rôle libre limité à un type, à un objet, ou sous une règle « @moi » | l'écran « Membres et rôles » permet de le fabriquer (`RoleEditor.tsx`) | **disparaît** : les rôles libres sont remplacés par les profils (§ 3) |
| Rôle libre fait d'une capacité isolée (« Lire un projet » seul) | même écran | disparaît de même |
| Invité à une réunion | il lit la réunion et ce qu'elle a produit, sans rôle ni attribution (`service.ts` l. 1225-1230 ; `reach.ts` l. 85-90) | **reste** : ce n'est pas un droit sur le projet (D-275, question Uma). Il ne compte jamais pour « lire tout le projet » |
| Copie reçue d'un projet (poste qui n'en détient qu'une partie) | synchronisation, R-48 | reste (hors des droits) |
| Accès personnalisé (grille) | prévu par G1b, jamais ouvert | n'existera pas |
| N+1 | **ce n'est pas un lecteur d'une partie** : il lit tous les éléments ; il ne lit pas l'historique de l'assistant | inchangé |

Conséquence : tant qu'un invité ou une copie reçue existe, les protections « lecteur d'une partie » gardent leur raison d'être (§ 4.4).

### 1.4 Les aides « lit chaque élément » [V]

- Noyau : `wholeProjectReadable` (`src/core/finance/earned-value.ts` l. 580), jugé sur `items.list` et `items.get`.
- Service : `readsEveryItem` (`src/backend/modules/access/service.ts`, appelé l. 1581, 1610, 1634).
- Écrans : `readsEachItem`, `useReadsEachItem`, `readItemCountLabel`, `wholeColumnGestures`
  (`src/renderer/features/projects/reads-each-item.ts`).

Avec les droits simples, tout compte qui a un accès au projet lit chaque élément : ces aides répondent « oui » pour lui, sans
changement de code. Elles continuent de répondre « non » pour un invité et pour une copie reçue.

---

## 2. Le modèle

### 2.1 Rubriques [P]

Neuf rubriques, tirées des seize lignes de G0 (`ACCESS_GRID_LINES`, `access.ts` l. 259-276 ; libellés `GRID_LINE_DOMAINS`,
`domains.ts` l. 25). Les places des méthodes sont celles de G1a (`GRID_CAPABILITY_PLACES`, `domains.ts` l. 154), déjà relues une à une.

| Rubrique (clé) | Lignes de G0 regroupées | Types d'éléments (trait de la méthode) | Méthodes de module en Modification |
|---|---|---|---|
| Projet et étapes (`pilotage`) | `projet`, `phases` | jalon (`milestone`) | places `projet:edit`, `phases:edit`, `phases:validate` sauf `projects.close` et `projects.reopen` (§ 2.2) |
| Tâches (`taches`) | `actions` | action (`action`) | aucune : tout passe par les éléments |
| Risques (`risques`) | `risques` | risque (`risk`) | aucune |
| Décisions (`decisions`) | `decisions`, `changements` | décision (`decision`), changement (`change`) | aucune |
| Budget (`budget`) | `budget` | ligne de budget (`cost`) | aucune (les lignes sont des éléments) |
| Temps (`temps`) | `temps` | aucun | places `temps:edit` et `temps:validate` (heures des autres, affectations, capacités, visa) |
| Réunions (`reunions`) | `reunions`, `enregistrements` | réunion (`meeting`) | places `reunions:edit`, `reunions:validate`, `enregistrements:edit` |
| Documents (`documents`) | `documents`, `livrables` | document (`document`), livrable (`deliverable`) | places `documents:edit`, `documents:validate` (visa) |
| Autres éléments (`autres`) | `autres` | tout type sans trait connu | aucune |

Règles.

1. **Un type, une rubrique** : celle de sa ligne G0 (`gridLineOfTraits`, `domains.ts` l. 52, ordre inchangé).
2. **Éléments** : les gestes sur un élément (créer, changer, changer d'état, commenter, cocher, étiqueter, ranger une carte :
   places `elements:edit` et `elements:validate`) demandent la Modification sur la rubrique du type de l'élément.
3. **Gestes sur plusieurs éléments à la fois sans type** (déplacer toutes les cartes, trier une colonne, créer une étiquette,
   exécuter une règle automatique : méthodes à cible « projet » de la place `elements:edit`) : Modification sur **toutes** les
   rubriques d'éléments (les huit sauf Temps). Raison : le geste peut toucher n'importe quel élément (D-267) ; une règle, un
   bouton ou une répétition dont une action **archive** demande, pour la créer, la changer et l'exécuter, le même droit que
   `board.archiveCards` (Suppression sur toutes les rubriques d'éléments, réponse 3 de D-276) ; essai et mutation en S2.
4. **Lignes de G0 sans case** :
   - `historique` : c'est une lecture, comprise dans la Lecture du projet.
   - `import` (imports et connecteurs) : Modification sur toutes les rubriques d'éléments (réponse 17, gardée).
   - `ia` (assistant) : § 2.6 (i).
   - `enregistrements` : dans Réunions ; les protections propres aux enregistrements (accord, partage) restent dans leur module.
   - fiche du projet : dans « Projet et étapes ».
5. **Viser** (heures, document, compte rendu, jalon, proposition) est compris dans la Modification de sa rubrique (D-275). Personne
   ne vise ses propres heures (D-274 (2), règle du service, inchangée).

Méthodes de module à cible « entité » (ordre du jour, participants, pièces jointes d'une réunion, visa d'un document) : la fiche les
compte à dix-neuf, jamais accordées par une grille. **[H]** Pour une rubrique donnée en entier, elles peuvent être accordées sur le
projet si le module n'agit que sur des éléments de sa rubrique ; à prouver méthode par méthode dans la tranche du noyau (S2), sinon
elles restent refusées et la rubrique « Réunions » serait inutilisable : c'est un **préalable** de l'ouverture.

### 2.2 Suppression [P]

Aujourd'hui, « supprimer un objet » le met à la corbeille ; il se restaure (`items.restore`). Il n'existe pas de suppression
définitive d'un élément au catalogue **[V]** (aucune méthode `purge` ou équivalente sur les éléments).

**Règle simple** : faire disparaître **une chose entière** d'une rubrique demande la Suppression sur cette rubrique. Retirer **un
détail à l'intérieur** d'une chose reste une Modification.

| Rubrique | Demande la Suppression | Reste une Modification (détail) |
|---|---|---|
| Toutes les rubriques d'éléments | `items.delete` ; `items.restore` (restaurer depuis la corbeille : même main que supprimer) ; `cardfile.remove` (un fichier joint disparaît) ; `links.delete` (§ 2.6 ii) | `checklist.remove`, `checklist.removeList`, `comment.remove` (son propre commentaire), `label.detach`, `automation.markUndone`, `assistantFill.undo` |
| Toutes : **archiver** (réponse 3 de D-276 **[D]**) | `board.archiveCards`, `board.archiveColumnCards`, `board.restoreCards`, `board.archiveTemplate`, `board.restoreTemplate` | |
| Projet et étapes | `report.remove`, `survey.remove`, `survey.removeResponse`, `board.removeColumn`, `label.remove` (retirée de toutes les cartes) | `board.updateColumn`, `rule.update`… |
| Projet et étapes : archiver (réponse 3 de D-276 **[D]**) | `analysis.archive`, `analysis.restore`, `communications.archive`, `board.archiveColumn`, `board.restoreColumn`, `rule.archive`, `rule.restore`, `automation.archiveButton`, `automation.archiveRepeat`, `automation.restoreButton`, `automation.restoreRepeat` | |
| Temps | `timesheets.erasePerson` | `timesheets.unapprove` (retirer un visa) |
| Réunions | `meetings.removeAttachment` (un fichier disparaît) | `meetings.removeAgendaPoint`, `meetings.removeParticipant`, `meetings.restoreAttachmentFile`, `recordings.abortCapture`, `recordings.recordConsent` et `recordings.recoverCapture` (complément de la coordination, 2026-12-03, S2c-2c : un refus ou un retrait d'accord termine les captures ouvertes et retire leur partiel, suite de R-31 (M3-M-1) ; l'abandon d'une capture interrompue est de même nature que `abortCapture` ; choix le moins strict côté droits, le plus protecteur des personnes, signalé au propriétaire), `recordingShares.stop`, `recordingShares.purge` (chacun arrête **son** partage et retire ses copies : jamais bloqué, c'est une protection des personnes) |
| Documents | `docReview.withdraw` (retirer un circuit de visa) ; archiver (réponse 3 de D-276) : `documents.setArchived` | importer une nouvelle version (`documents.importVersion`) : l'ancienne reste |
| Imports (sans case) | `imports.revert` (annuler un import retire ce qu'il a créé) : Suppression sur toutes les rubriques d'éléments ; archiver (réponse 3 de D-276) : `connectors.archive`, de même | `imports.mappings.delete` (un réglage) |

**Hors des projets** (relance 1, m8) — *choix de la coordination, à confirmer* (réponse 3 de D-276 : archiver = Suppression ;
cas 20 du § 7.2). Cinq méthodes font disparaître une chose qui n'appartient à aucun projet : `methods.archiveDraft` (« Archiver un
brouillon de méthode », `catalog.ts` l. 213), `boardmodel.archive` (« Archiver un modèle de tableau », l. 1137 ; **retiré du cas 20 par la coordination le 2026-12-02** : les
modèles sont propres au compte et au poste, `boardmodels/service.ts` l. 56, 79, non répliqués ; aucune garde, il reste à tout
compte ; il reste nommé dans les listes de `profiles.ts`, sans effet),
`portfolio.archiveCriterion` (« Mettre de côté ou remettre un critère de priorité », l. 550), `documents.discardTemplateDraft`
(« Abandonner un brouillon de modèle », l. 400), `people.remove` (« Retirer une personne de la liste », l. 1284). Elles demandent
la **Suppression sur toutes les rubriques sur tout l'espace**, ou l'administrateur. Aucun profil donné sur un seul projet ne les
ouvre.

**Le projet entier.** Aujourd'hui toute Modification supprime, archive, clôture, rouvre ou migre un projet **[V]**
(`catalog.ts` l. 235-240). Proposition prudente : `projects.delete`, `projects.restore`, `projects.archive`, `projects.unarchive`,
`projects.close`, `projects.reopen`, `projects.migrate`, `projects.revertMigration`, `projects.resolveLeftBehind` sont réservés au
**propriétaire du projet et à l'administrateur**. Aucun profil ne les donne. Raison : le geste touche toutes les rubriques à la fois,
y compris celles que le compte ne modifie pas.

**Cas limites.**

| Cas | Proposition | Raison |
|---|---|---|
| Restaurer depuis la corbeille | Suppression sur la rubrique | qui peut défaire une suppression est qui peut la faire ; un compte sans Suppression ne voit pas la corbeille comme un moyen de recréer |
| Archiver, et faire revenir ce qui est archivé | **Suppression** (réponse 3 de D-276 **[D]** : « Suppression (Recommandé) ») ; faire revenir : même main, comme pour la corbeille **[P]** | « Pour Paul, la tâche disparaît : c'est comme supprimer. Il la marque « terminée » à la place, ou demande à Marc. » (option choisie) |
| Annuler son dernier geste (bouton « Annuler ») | permis si le geste lui-même l'était | annuler une création n'est pas une suppression donnée à part : c'est défaire ce qu'on vient de faire **[H]** à vérifier sur le mécanisme d'annulation |
| Remplacer un fichier (nouvelle version) | Modification | l'ancienne version est gardée |
| Vider une valeur dans un champ | Modification | c'est changer |
| Mettre ses propres heures à zéro | hors rubrique (§ 2.3) | ce sont les siennes |

**Ce que voit un compte en Modification sans Suppression** : le bouton « Supprimer », comme le bouton « Archiver » (réponse 3 de D-276), est
**absent** là où l'écran lit déjà les droits (`capabilitiesFor`, étape 3a), sinon désactivé avec la phrase de refus. Par l'appel
direct, le refus est celui de l'étape 3b : libellé du catalogue, jamais un nom de méthode, par exemple « le compte « Paul » ne
peut pas : Supprimer un objet. Demandez ce droit à une personne qui gère les accès du projet. » **[P]** (mots à figer en S2).

### 2.3 Hors rubriques [P]

| Qui | Ce qu'il fait sans case | Source |
|---|---|---|
| Tout compte avec **au moins une rubrique en Modification** sur le projet | saisir ses propres heures et son reste à faire (`timesheets.set`, `timesheets.setRemaining`, constante `GRID_OWN_TIME_WRITES`, `domains.ts` l. 128) ; lire la liste des personnes, **noms seulement**, dès qu'une rubrique d'éléments est en Modification | réponses 15, 16, 28 [D] |
| Tout compte en **Lecture** | tout lire du projet sauf ce qui est dit plus bas ; ses préférences d'écran, ses réponses gardées de l'assistant, son travail non retenu, ses demandes d'absence (les 95 méthodes toujours permises, inchangées) | catalogue [V] |
| **Lecture seule** | **jamais** ses heures (réponse 16) ; jamais répondre à un sondage dans le projet (choix déjà appliqué) | [D] |
| Propriétaire du projet, administrateur | la liste des accès, le changement de propriétaire, les gestes sur le projet entier (§ 2.2) | RC-17 [D], § 2.2 [P] |
| Administrateur | les comptes, les profils, la conversion (§ 3), le fichier du projet, les sauvegardes | [V] pour l'existant, [P] pour les profils |

**Ce que la Lecture d'un projet n'ouvre pas.**

- Les enregistrements soumis à accord et leurs partages : règles de leur module, inchangées.
- Les réponses de l'assistant d'un autre compte : jamais (toujours celles du compte courant).
- L'aperçu et l'historique des demandes à l'assistant (`providers.preview`, `providers.runs`, `providers.askPreview`,
  `providers.askRuns`), la préparation d'un remplissage et la liste des champs remplis par l'assistant (`assistantFill.preview`,
  `assistantFill.marks`), le réglage des données envoyées à l'IA (`assistantSettings.dataClasses`) (`catalog.ts` l. 714-719 et
  726-734 **[V]**) : **retirés de la Lecture** (§ 7.2, cas 1). Ce sont **sept lectures perdues**, pas quatre. La Lecture devient
  exactement ce que lit aujourd'hui l'Observateur (`presets.ts` l. 18-24). Le N+1 lit un peu moins : il n'a pas les quatre
  lectures des fournisseurs gardées par l'Observateur (`providers.catalog`, `providers.list`, `providers.get`,
  `providers.localEngine` ; `sharing.ts` l. 117).
- Les taux et les heures détaillées de la liste des personnes : noms seulement (réponse 28).
- Le motif d'un refus de temps : la personne et son responsable (D-265).

**Sur tout l'espace.** Un profil donné « sur tout l'espace » vaut ce profil sur chaque projet, présent et à venir. Hors des projets :

- créer un projet : tout compte actif, comme aujourd'hui (D-31) ;
- tenir la liste des personnes (ajouter, renommer, relier à un compte ; **retirer** une personne et **fusionner** deux personnes,
  qui en efface une : § 2.2, « Hors des projets », décision de la coordination à l'intégration de S2a) : le propriétaire d'un projet, l'administrateur, et
  un compte en Modification sur **toutes** les rubriques d'au moins un projet (c'est qui la tient aujourd'hui, D-255) ; jamais se
  relier soi-même (réponse 10) ;
- méthodes en brouillon, modèles de documents, modèles de tableau, critères du portefeuille, packs : seulement un compte en
  Modification sur **toutes** les rubriques **sur tout l'espace** (l'équivalent du « Responsable de projet » d'espace
  d'aujourd'hui), et l'administrateur. Un profil partiel n'ouvre rien hors des projets. Y archiver, mettre de côté ou
  abandonner : Suppression sur toutes les rubriques sur tout l'espace (§ 2.2, « Hors des projets »).

Rien de plus qu'aujourd'hui dans aucun cas ; la preuve est l'essai « jamais plus que Modification » du § 6.

### 2.4 Profils [P]

- **Contenu** : un nom, une description, et pour chaque rubrique un choix parmi trois : Lecture (rien de plus), Modification,
  Suppression. Un profil sans aucune case est « Lecture ».
- **Forme** : un profil est un **rôle** qui porte un réglage (`AccessRole.profile`). Ses permissions enregistrées sont vides ; ses
  droits sont **calculés** à chaque lecture de l'état, jamais écrits. Raison : les rôles ont déjà un nom, une révision, un refus de
  suppression tant qu'ils sont attribués, la règle « pas d'élévation », la trace au Journal et la synchronisation. Aucune méthode
  nouvelle n'est nécessaire.
- **Les trois profils de base** sont les niveaux du partage : « Lecture » (`systeme-lecture`), « Modification »
  (`systeme-modification`, toutes les rubriques en Modification), « Suppression » (nouveau rôle système, toutes les rubriques en
  Suppression). Ils ne se changent pas et ne se suppriment pas. Au contrat (§ 5.1) : « Lecture » se donne par `level: 'read'` ;
  « Modification » par `level: 'write'`, qui veut dire « Modification **sans** Suppression » (réponse 2 de D-276) ;
  « Suppression » par `level: 'profile'` avec le rôle système « Suppression », et le compte figure alors dans `profileShares`.
- **Qui crée, change, supprime un profil** : l'administrateur (qui tient déjà « Comptes et droits »). Pas le propriétaire d'un
  projet : changer un profil change les droits sur les projets des autres. « Copier un profil » existe (`fromRole`).
- **Qui le donne** : sur un projet, son propriétaire ou l'administrateur, dans l'onglet « Partage » ; sur tout l'espace,
  l'administrateur, dans « Membres et rôles ». Sur plusieurs projets : un clic par projet (pas de sélection multiple en première
  version). Le propriétaire d'un projet n'a pas la liste des rôles (`access.roles` est une méthode d'administration, `catalog.ts`
  l. 1202 **[V]**) : la liste des profils qu'il peut donner sur **son** projet (les trois de base et les exemples compris) lui est
  servie par `access.projectShares`, dans le champ `profiles` (§ 5.1).
- **On ne donne jamais plus que ce qu'on a** : règle « pas d'élévation » existante (`delegation.ts`), appliquée aux droits calculés.
  Le propriétaire d'un projet a tout sur son projet : il y donne n'importe quel profil.
- **Changer un profil** : les droits de tous les comptes qui l'ont changent au calcul suivant, sur tous les postes après
  synchronisation. L'écran dit avant d'enregistrer : « 4 comptes sur 3 projets ont ce profil ».
- **Supprimer un profil** : refusé tant qu'un compte l'a (règle existante de `access.deleteRole`). On retire d'abord, ou on
  remplace par un autre profil. Jamais de compte laissé sans le savoir.
- **Profil illisible** (écrit par une version plus récente) : il n'accorde **rien**, pas même la Lecture (même règle que G0).
  `profile` a trois états, jamais confondus (§ 5.1) : **absent** = rôle d'avant les profils, ses `permissions` comptent ;
  **lisible** = profil, droits calculés ; **`null`** = profil enregistré mais illisible, rien n'est accordé et ses `permissions`
  enregistrées sont ignorées. Dès que la colonne `profile` est remplie, `permissions` ne compte jamais.
- **Profils d'exemple livrés** **[D]** (réponse 1 de D-276 : « Oui, quelques exemples » ; option décrite : « L'outil livre aussi
  « Contributeur » et « Contrôleur de budget », que vous pouvez changer ou supprimer. »). La recommandation de cette conception
  était « non » : elle n'a pas été retenue.
  - **Contenu** — *lecture de la coordination, réversible (D-276)* : « Contributeur » = Modification sur Tâches et Risques ;
    « Contrôleur de budget » = Modification sur Budget ; aucun des deux n'a la Suppression ; aucun nom ni règle Exempleville. Ce
    contenu n'est pas celui du préréglage « Contributeur » de `presets.ts` (l. 41-53), plus large.
  - **Nature** — *lecture de la coordination, réversible (D-276)* : ce sont des profils **ordinaires**, ni rôles système ni
    verrouillés. L'administrateur les change, les copie ou les supprime comme les autres ; supprimer reste refusé tant qu'un
    compte l'a (règle de tous les profils).
  - **Création** **[D]** (D-277, 2026-12-02 : « Un bouton les ajoute ») : **pas par une migration**. L'administrateur les ajoute
    d'un geste, « Ajouter les profils d'exemple », dans « Membres et rôles » ; ce sont des écritures répliquées ordinaires
    (`access.createRole` avec `profile`), faites une fois. L'étude S0-D6 a mesuré qu'un exemple créé par une migration revient
    après une suppression faite ailleurs dès qu'un poste ou le point est mis à jour en retard (cas (A), (B), (C)) ; le geste
    n'a aucun de ces cas. Face à un point d'avant, la création est refusée et dite (S0-D6, mesure (iii)). Les trois profils de
    base restent (rôles système, créés par la migration de S3a, § 2.5).
  - **Jamais recréés** : un exemple supprimé ne revient pas seul : rien d'autre que le geste ne le crée (D-277). Essais : supprimé,
    il ne revient ni après redémarrage (S3a) ni après réception d'un autre poste (S3b).
  - **Poste mis à jour après la suppression d'un exemple ailleurs** : sans objet depuis D-277 (aucune migration ne crée un
    exemple). Essai en S3b gardé : poste ancien, exemple supprimé ailleurs, poste mis à jour, l'exemple reste absent.
  - **Un rôle nommé « Contributeur » existe déjà** (copie du préréglage de `presets.ts`) : il n'est **ni changé ni remplacé**
    par l'exemple ; il suit la conversion du § 3 comme tout rôle d'avant. **[V]** la table n'impose pas de nom unique
    (`access_roles`, `name TEXT NOT NULL` sans `UNIQUE`, `migrations.ts` l. 27-29), mais le service refuse un second rôle du
    même nom à la création et au changement (`service.ts` l. 5180 et 5210, `CONFLICT`). Le geste « Ajouter les profils d'exemple » passe par ce refus. *Choix de la coordination* (S0-D5, au plus prudent,
    réversible) : dans ce cas l'exemple homonyme **n'est pas créé**, et le geste le dit (« « Contributeur » existe déjà : non
    ajouté ») ; les autres exemples sont ajoutés. Même
    question pour « Contrôleur de budget » si un rôle porte ce nom.

### 2.5 Plusieurs postes [P, relecture de la synchronisation demandée]

- Les rôles et les attributions voyagent déjà d'un poste à l'autre. Le profil ajoute **une colonne** au rôle (`profile`, texte).
- **Deux postes changent le même profil** : la révision du rôle (`rev`) fait refuser le second (`CONFLICT`), qui relit et recommence.
  Hors ligne : il n'y a pas de fusion : l'appel est rejoué entier, le second est refusé sur `rev` **[V]** (`service.ts` l. 5209 :
  révision différente, `CONFLICT`). Le réglage voyage donc en entier, jamais case par case.
- **Poste plus ancien** : il ne lit pas un rôle vide, il **refuse au rejeu** les appels qui portent `profile` ou
  `level: 'profile'` (schéma strict, `dispatcher.ts` l. 287) ; l'opération est notée « ratée » et n'est **jamais rejouée**, même
  après mise à jour (`sync/service.ts` l. 1385-1387 et 3120-3147). Conséquences : le profil et son attribution manquent sur ce
  poste (il refuse : sûr) ; mais si le profil **remplaçait** une Modification, le poste garde l'ancienne Modification, plus large,
  tant qu'il n'est pas réaligné. Préalable de S3 (S3b depuis la coupe du § 6) : après mise à jour, le poste se réaligne sur le point (ou refuse de synchroniser
  tant qu'il est plus ancien que le point) ; essai : poste ancien, puis mis à jour, mêmes droits que le point. Le point de
  synchronisation décide avec sa propre version. **[H]** à vérifier : qu'un poste ancien ne renvoie pas le rôle sans sa colonne.
- **Rôle « Modification » converti** (§ 3) : la migration est la même sur tous les postes (identifiants fixes, rien de tiré au
  sort), comme `access.0003`. Tant qu'un poste n'est pas à jour, il applique l'ancienne Modification, plus large : c'est la limite
  écrite du contrôle local (`access.ts` l. 14-15) ; le point, à jour, refuse ce que le profil ne donne pas.

**À relire par SD** : la colonne `profile` dans la réplication des rôles ; le comportement d'un poste ancien et son réalignement
après mise à jour (ci-dessus et § 7.3) ; la réception (`reach.ts`) : tout profil lisible donne « projet entier » ; le même calcul au point
(`sync-server/authority.ts`). *Relecture du moment A de S3a (2026-12-02)* : le point passe par le même service
(`authority.ts` n'appelle que `accessService`) ; au même code et après la migration, il calcule comme le poste ; ce qui manque
avant S3b est la preuve sur deux postes, un poste ancien et le réalignement.

### 2.6 Ce qui touche plusieurs rubriques [P]

Chaque règle est la plus étroite (D-267).

**(i) Propositions et assistants.**

- Créer une proposition (`proposals.create`), l'accepter ou la rejeter (`proposals.accept`, `proposals.reject`) : Modification sur
  la rubrique de l'élément visé. Ce que « Valider » ajoutait dans G1a (`validates`, `domains.ts` l. 27-38 : décider un jalon,
  prendre une référence, publier un compte rendu, accepter une proposition, viser) est **rangé dans Modification**, comme
  aujourd'hui dans « Partage : Modification » et comme D-275 le dit pour le visa.
- Remplir un champ avec l'assistant (`assistantFill.fill`, `assistantFill.undo`) : Modification sur la rubrique de l'élément.
- Demander des propositions à l'assistant sur le projet, lui poser une question, extraire les actions d'une transcription
  (`providers.run`, `providers.ask`, `recordings.extractActions`, `recordingShares.publishProposals`) et leurs aperçus :
  Modification sur **toutes** les rubriques d'éléments. Raison : l'assistant reçoit et peut proposer sur tout le projet (même garde
  que G1a, relance 1).

**(ii) Liens.**

- Créer ou changer un lien : Modification sur la rubrique de **chaque** bout. Supprimer un lien : Suppression sur la rubrique de
  chaque bout.
- Bout dans un autre projet : il faut lire la cible (réponse 26, gardée) ; le droit exigé du côté de l'autre projet reste celui
  d'aujourd'hui **[H]** (à relire dans le service des liens avant de le figer).
- Tant que le service des liens ne juge pas les deux bouts (tranche S5), la règle provisoire est celle de G1a : Modification sur
  toutes les rubriques d'éléments et Suppression sur toutes pour `links.delete`.

**(iii) Déplacer ou changer le type d'un élément.** Changer de parent, de colonne ou de place : Modification sur la rubrique de
l'élément (et sur celle du nouveau parent s'il est d'une autre rubrique). Changer le **type** vers une autre rubrique : Modification
sur la rubrique d'arrivée **et Suppression sur celle de départ** (l'élément quitte sa rubrique). **[H]** le catalogue n'a pas de
méthode « changer de type » à part ; à vérifier dans `items.update` en S2.

**(iv) Exports et fichier du projet.**

- Un compte en Lecture exporte ce qu'il lit, donc **tout le projet** (vues, tableau de bord, documents, journal du projet). La
  mention « export partiel » (réponse 25) n'a plus d'objet pour lui ; elle reste pour une copie reçue.
- Exporter le projet complet en fichier, le donner, le reprendre, restaurer une sauvegarde : administration, inchangé **[V]**.
- Importer : Modification sur toutes les rubriques d'éléments (réponse 17).

**(v) Plusieurs profils sur un même compte.**

- Un profil sur le projet et un autre sur tout l'espace, ou un niveau de partage et un profil : **le plus large par rubrique**.
  C'est déjà la règle du moteur (les attributions s'ajoutent) ; les règles « toutes les rubriques » se jugent sur ce maximum,
  toutes attributions confondues.
- L'onglet « Partage » montre **un seul** choix par compte et par projet (donner un profil remplace le précédent sur ce projet).
  L'aperçu des droits montre le résultat par rubrique et d'où il vient : « Tâches : Modification (profil « Contributeur » sur Alpha) ;
  Lecture (profil « Lecture » sur tout l'espace) ».
- N+1 : il lit le projet dès que son collaborateur y a un profil lisible. Il ne lit jamais plus que lui : ses lectures dérivées
  = les lectures du responsable (`MANAGER_READ_PERMISSIONS`) ∩ ce que les profils du collaborateur donnent sur ce projet ;
  plusieurs collaborateurs : l'union (décision de la coordination pour S3a, 2026-12-02). Il ne reçoit jamais de Modification par
  ce chemin.

---

## 3. Conversion de l'existant

Règle de fond : **personne ne reçoit plus qu'avant**. La comparaison se fait capacité par capacité avec le comparateur qui existe
déjà pour « pas d'élévation » et pour le N+1 (`canDelegate`, `sharing.ts` l. 153-159).

| Existant | Devient | Ce qui est perdu (jamais gagné) |
|---|---|---|
| « Partage : Lecture » | profil de base « Lecture » | sept lectures de l'assistant : `providers.preview`, `providers.runs`, `providers.askPreview`, `providers.askRuns`, `assistantFill.preview`, `assistantFill.marks`, `assistantSettings.dataClasses` (§ 2.3) |
| « Partage : Modification » | profil de base « Modification » (toutes les rubriques en Modification, **sans Suppression**) **[D]** (réponse 2 de D-276 : « Il perd la suppression (Recommandé) ») | supprimer, restaurer depuis la corbeille, archiver et faire revenir (réponse 3 de D-276) ; les gestes sur le projet entier (§ 2.2). Le propriétaire du projet peut donner « Suppression » d'un clic |
| « Partage : Propriétaire » | inchangé : tout sur son projet, liste des accès, gestes sur le projet entier | rien |
| N+1 | Lecture calculée, jamais plus que le collaborateur (décision pour S3a) | ce que le profil du collaborateur ne lit pas (par exemple la liste des personnes s'il est en Lecture) |
| Rôle « toutes les capacités » (Administrateur) | inchangé : ce n'est pas un profil | rien |
| Copie intacte d'« Observateur » | « Lecture », même portée | sept lectures de l'assistant (cas 1) et la liste des personnes (réponse 28 de D-274) |
| Copie intacte de « Responsable de projet » | comme « Partage : Modification », même portée | comme « Partage : Modification » |
| Copie intacte de « Contributeur » | proposition calculée (ci-dessous), montrée « à revoir » | selon le calcul |
| Copie intacte de « Valideur » | « Lecture », montrée « à revoir » | changer un état, décider un jalon, accepter une proposition, publier un compte rendu, clôturer, saisir ses heures |
| Rôle libre qui lit tout le projet | proposition calculée, montrée « à revoir » | tout ce que le profil proposé ne couvre pas, listé |
| Rôle libre qui ne lit qu'une partie (type, objet, « @moi », capacité isolée) | **ne se convertit pas** : tout profil lit tout le projet, ce serait élargir | montré « à revoir », sans proposition |
| Grilles (`access_assignments.grid`) | rien à convertir : la colonne n'existe pas à la tête **[V]** (§ 1.1) | |

**Proposition calculée** : le profil le plus haut, rubrique par rubrique, tel que **tout ce que le profil donne une fois calculé**
(Lecture entière, cases, ses propres heures, liste des noms, gestes ouverts par « toutes les rubriques ») est couvert par le rôle
d'origine sur la même portée ; sinon la case redescend. « Lit tout le projet » veut dire : couvre toutes les lectures de la Lecture
(même test que `roleCoversManagerRead`, `sharing.ts`), pas seulement `items.list` et `items.get`. Une rubrique couverte à moitié
reste en Lecture.

> Exemple **[V]** (lu dans `presets.ts` et `catalog.ts`). Un rôle libre qui lit tout le projet (les lectures de l'Observateur,
> `presets.ts` l. 18-24) et n'a que des capacités isolées, par exemple `items.update` (« Modifier un objet », `catalog.ts` l. 263),
> sans `timesheets.set` (« Saisir ses propres temps passés », l. 516, une capacité à part). Toute case en Modification lui
> donnerait ses propres heures (`GRID_OWN_TIME_WRITES`, `domains.ts` l. 128 ; § 2.3), qu'il n'a pas aujourd'hui : la case
> redescend, sur chaque rubrique. La proposition est « Lecture », et la liste « à revoir » dit qu'il perd « Modifier un objet ».
> À l'inverse, la copie intacte de « Contributeur » couvre ses heures (écritures du groupe `items`, `presets.ts` l. 46, dont
> `timesheets.set`) : ce test ne la fait pas redescendre.

**La liste « à revoir »** (administrateur, écran « Membres et rôles ») : une ligne par attribution d'un rôle d'avant ; le compte,
le projet ou l'espace, le rôle, la proposition (ou « aucune »), et **ce que le compte perdrait**, en mots du catalogue.
L'administrateur choisit : appliquer la proposition, donner un autre profil, ou retirer l'accès. Rien n'est appliqué à sa place.

**Deux temps.**

1. Tranche de conversion (S6) : les copies intactes d'Observateur et de Responsable de projet sont converties (les rôles système
   le sont déjà, par la migration de S3a) ; tous les autres rôles **continuent de marcher comme avant** et figurent dans la liste.
2. Tranche de retrait (S7), plus tard, après annonce : un rôle d'avant encore attribué **n'accorde plus rien** ; il reste dans la
   liste avec son ancien contenu. Raison : au plus étroit ; rien n'est supprimé, rien n'est donné.

**L'essai qui le prouvera** (S6) : un jeu de rôles réels (les cinq préréglages, intacts et modifiés ; type, objet, « @moi » ; deux
attributions sur le même projet ; portée espace) ; pour chaque compte, chaque méthode du catalogue et chaque cible (Alpha, ses
types, un élément, Bêta, l'espace) : `decide` après conversion accordé ⇒ `decide` avant conversion accordé. Le jeu contient le
rôle de l'exemple ci-dessus (lit tout, `items.update` seul). Mutations : remplacer « tout est couvert » par « au moins une
capacité » ; comparer les cases seules, sans ce que le profil donne une fois calculé (ses heures) : chacune doit faire échouer
l'essai.

---

## 4. Ce que deviennent les travaux faits

### 4.1 Contrat G0 (`src/core/contracts/api/access.ts`) [P]

| Élément | Sort |
|---|---|
| `ACCESS_GRID_LINES`, `AccessGridLineKey` | **gardés** tant que `domains.ts` range les méthodes par ligne (les rubriques regroupent ces lignes) ; renommés ou repliés en S8 |
| `ACCESS_LEVELS`, `accessLevelAtLeast`, `AccessGrid`, `accessGridSchema`, `accessGridLevel`, `parseStoredAccessGrid`, `ACCESS_GRID_FORMAT`, `ACCESS_GRID_VERSION` | gardés jusqu'à S8, puis **retirés** (plus aucun appelant hors de `grid.ts`) |
| `AccessAssignment.grid`, `ProjectSharesView.gridShares`, `ProjectGridShareEntry` | retirés en S8 (jamais remplis) |
| niveau `custom` de `access.shareProject` et son `UNSUPPORTED` | gardés jusqu'à S8, puis retirés |
| `PROJECT_REACHES` (`partial`, `guest`) | **gardé** : copies reçues et invités existent toujours |

### 4.2 G1a (`src/core/access/domains.ts`, `grid.ts`) [P]

- `GRID_LINE_DOMAINS`, `gridLineOfTraits`, `GRID_ELEMENT_LINES`, `GRID_CAPABILITY_PLACES`, `gridPlaceOf`, `outsideGridByRule`,
  `GRID_OWN_TIME_WRITES`, `GRID_AI_RECORDING_CAPABILITIES`, `gridTargetTyping` : **réemployés** par le calcul d'un profil. C'est le
  classement des 676 méthodes, relu une à une ; le refaire serait un doublon.
- `compileGrid` : **non réemployé tel quel** (il énumère les lectures, ce qui fabriquerait un lecteur d'une partie). Le calcul d'un
  profil est une fonction nouvelle (`compileProfile`, S2) qui pose la Lecture entière puis ajoute les écritures par rubrique.
  `compileGrid` et `ACCESS_LEVEL_LABELS` sont retirés en S8.
- `CUSTOM_SHARING_ROLE_ID`, `CUSTOM_SHARING_ROLE_NAME` (`sharing.ts` l. 62-63) : retirés en S8 (aucune ligne en base à la tête).
- La procédure G1a-D1 (toute méthode nouvelle reçoit sa place) est **gardée** : elle protège maintenant les rubriques.

### 4.3 Branche `claude/equipe-droits-g1b-1` (non intégrée) [P]

Réemploi **par relecture, pas par fusion** (elle part d'une base ancienne et porte la grille) :

| Morceau de G1b-1 | Réemploi |
|---|---|
| migration à identifiants fixes, colonne relue par « ce qui n'est pas compris n'accorde rien » (`107bfa5`, `fc62fbe`) | modèle de `access.0005_profiles` |
| droits calculés à la lecture de l'état, boucle sœur des lectures du N+1 (`e03b1ee`, `1e58426`) et mémo en une lecture (`cf2c961`) | modèle de `profileGrants` |
| verrou des rôles système (`6e4c4cf`, `979f13a`) | repris pour les trois profils de base |
| réponse 17 (import) et réponse 28 (noms seulement, `2752327`) | repris tels quels |
| réception et point (`d06a2d7`, `69214bf`) | simplifié : tout profil lisible = projet entier |
| ses essais (`equipe-droits-g1b-1-*.test.ts`) | modèles des essais de S3a et S3b ; non repris tels quels |

### 4.4 Protections déjà posées : gardées ou sans objet [P]

| Protection | Sort | Raison |
|---|---|---|
| 1a : historique des accès, projet fantôme | gardée | sans rapport avec la finesse des droits |
| 1b et 1b relance 1 : une liste ne rend que ce que le compte lit ; mentions ; liens réduits | **gardée** | invités et copies reçues ; rôles d'avant jusqu'à S7 |
| 1b-suite : « N éléments que vous lisez », gestes de colonne grisés, source de lien non lue | gardée | même raison ; répond « tout » pour un compte à profil, sans changement |
| 1c : N+1 seulement depuis un accès qui lit tout | gardée ; un profil lisible compte (S3a) | |
| Étape 2 : une seule aide « lit chaque élément », bruit du Journal, marque du portefeuille | gardée | même raison |
| 3a : droits annoncés à l'écran | gardée ; sert à cacher « Supprimer » | |
| 3b : mots des refus | gardée ; mots de la Suppression ajoutés (S2) | |
| 3c (`ACCESS_NOTICES`, `service.ts` l. 173) | à réécrire en S7 : plusieurs de ses phrases parlent de lecture limitée, de règle « @moi », de groupe | |
| 5, 5a, 5b : viseur sans personne liée, lien personne-compte, fusion | gardées | sans rapport |
| Réponses (24), (25), (26) et choix (a) à (h), (j), (k) | gardés tels quels ; (25) sans objet pour un compte à profil, (24) aussi (il lit les réserves) ; (26) et (a) restent vrais entre projets | les supprimer est une décision d'après S7, pas de S0 |

### 4.5 Écrans [P]

| Écran | Sort |
|---|---|
| `SharingTab.tsx` (deux choix l. 18 et 118) | S4 : Lecture, Modification, Suppression, ou un profil dans une liste ; « ancien propriétaire » inchangé |
| `MembersPage.tsx`, onglet « Rôles » (l. 742-819) | S5 : devient « Profils » (liste, créer, copier, changer, supprimer) ; S6 : liste « à revoir » |
| `RoleEditor.tsx` (`access.createRole` l. 44, `access.updateRole` l. 265) | S5 : remplacé par un éditeur de profil (neuf lignes, trois choix) ; retiré en S7 |
| `PermissionsTable.tsx` | S5 : aperçu par rubrique, avec la provenance ; le détail par capacité reste pour l'administrateur |
| Guides 13 (`docs/guide/13-comptes-equipe.md`) et 16 (`16-partage-de-projet.md`) | réécrits en S4 et S5, captures comprises |

### 4.6 Essais qui figent G0, G1a et 1c, attente par attente [P]

| Essai | Attente | Sort |
|---|---|---|
| `equipe-droits-g0-contrat.test.ts` | quatre niveaux, seize sujets, un type une ligne (l. 35-66) | gardée jusqu'à S8 ; « un type, une ligne » **gardée après** (elle porte les rubriques) |
| | schéma strict de la grille, grille enregistrée (l. 68-136) | gardée jusqu'à S8, retirée avec la grille, **dit au journal** |
| | `access.shareProject` : Lecture, Modification, retrait inchangés (l. 140-150) | **gardée** ; verte avec le contrat S1 (§ 5) |
| | types de résultat de la grille (l. 152-158) | retirée en S8 |
| | catalogue inchangé : 34 méthodes `access.*`, 95 toujours permises, aucune « sans précision », trois méthodes de partage (l. 160-168) | **gardée telle quelle** : S1 n'ajoute aucune méthode |
| `equipe-droits-g1a-compilation.test.ts` | instantané des places, une place par méthode, procédure G1a-D1 (l. 225-347) | **gardée** : c'est la base des rubriques |
| | rôle système de l'accès personnalisé (l. 349) | retirée en S8 |
| | `compileGrid` : rien d'incompris, jamais plus que le partage simple, niveaux emboîtés, familles, heures, `ia` (l. 414-736) | gardée jusqu'à S8 ; **chaque attente a sa sœur** sur `compileProfile` en S2 avant le retrait (jamais plus que Modification, rien sur Bêta, ses heures, garde de l'assistant) |
| `equipe-droits-1c-n1.test.ts` | les dix attentes | **gardées** ; l. 142 (« accès personnalisé : aucune lecture dérivée ») retirée en S8 ; une attente ajoutée en S3a : un profil lisible donne la lecture au N+1, un profil illisible non |
| `tests/unit/access.test.ts` | au plus 95 méthodes toujours permises (l. 193-196) | gardée ; aucune tranche n'en ajoute |

Aucune attente n'est affaiblie en silence : chaque retrait est nommé au journal de sa tranche.

---

## 5. Texte exact du contrat de la première tranche (S1)

Écrit par la coordination (un seul titulaire). Deux fichiers : le contrat, et trois refus dans le routage du module (sans eux,
`tsc` échoue pour `profile` dans `access.shareProject` **[V]**, et `createRole` ignorerait le réglage en silence).

Ce que S1 fait : déclarer les trois droits, les neuf rubriques, le réglage d'un profil et son schéma strict ; un rôle peut porter un
profil ; `access.shareProject` accepte « donner un profil » ; `access.createRole` et `access.updateRole` acceptent un réglage.
**Aucune méthode nouvelle, rien de branché** : tout répond `UNSUPPORTED` jusqu'à S3a.

Trois états de `AccessRole.profile` (relance 1, B3) : absent = rôle d'avant les profils ; `null` = profil **enregistré mais
illisible**, qui n'accorde **rien** et dont les `permissions` enregistrées sont **ignorées** ; lisible = profil. Dès que la colonne
`profile` est remplie, `permissions` ne compte jamais. À `access.updateRole` : `permissions` est refusé sur un rôle qui porte un
profil ; `profile` est refusé sur un rôle d'avant (refus du service, à poser en S3a : le schéma ne connaît pas le rôle visé ;
essai et mutation « lire les permissions enregistrées » au § 6).

Relance 1, B5 et m7 : `ProjectSharesView.profiles` porte les profils que le compte peut donner sur ce projet (les trois de base et
les exemples compris), servis par `access.projectShares` ; « Suppression » se donne par `level: 'profile'` avec le rôle système
et figure dans `profileShares` ; `write` veut dire « Modification sans Suppression » (réponse 2 de D-276).

### 5.1 `src/core/contracts/api/access.ts`

```diff
@@ -99,6 +99,13 @@
   permissions: AccessPermission[];
   /** Préréglage d'origine, s'il a été copié d'un préréglage (information seulement). */
   fromPreset: string | null;
+  /**
+   * Réglage d'un **profil** (S1, D-275) : présent, ce rôle est un profil et `permissions` est vide — les droits sont calculés
+   * à chaque lecture de l'état à partir de ce réglage, jamais enregistrés. Absent : rôle d'avant les profils. `null` : profil
+   * **enregistré mais illisible** ; le rôle n'accorde **rien** et ses `permissions` enregistrées sont **ignorées**. Dès que la
+   * colonne `profile` est remplie, `permissions` ne compte jamais.
+   */
+  profile?: AccessProfile | null | undefined;
   createdAt: string;
   rev: number;
 }
@@ -221,6 +228,109 @@
    * propriétaire. Absent tant que la tranche G1b n'est pas livrée (aucun accès personnalisé ne peut alors exister).
    */
   gridShares?: ProjectGridShareEntry[] | undefined;
+  /**
+   * Profils donnés sur le projet (S1, D-275) : un compte y figure **au lieu** de figurer dans `shares` ; jamais le
+   * propriétaire. Absent tant que la tranche du stockage n'est pas livrée (aucun profil ne peut alors être donné).
+   */
+  profileShares?: ProjectProfileShareEntry[] | undefined;
+  /**
+   * Profils que **ce compte** peut donner sur ce projet (les trois de base et les exemples compris), servis par
+   * `access.projectShares` : jamais plus que ce qu'il a lui-même (« pas d'élévation »). Absent tant que la tranche du
+   * stockage n'est pas livrée.
+   */
+  profiles?: { profileId: string; profileName: string; profile: AccessProfile }[] | undefined;
+}
+
+/* ------------------------------------------------- Droits simples d'un projet (S1 ; D-275) */
+/*
+ * Décision du propriétaire du 2026-12-01 (D-275) : trois droits — Lecture, Modification, Suppression. La Lecture porte sur un
+ * projet entier ; Modification et Suppression se donnent rubrique par rubrique ; dans une rubrique, Suppression comprend
+ * Modification, qui comprend Lecture. Un **profil** est un réglage nommé (un choix par rubrique) donné à des comptes ; le
+ * changer change les droits de tous ceux qui l'ont. Ce contrat ne porte que cela. La grille fine (G0, plus bas) est arrêtée :
+ * rien ne la branche ; son texte reste jusqu'à la tranche de retrait.
+ */
+
+/** Les trois droits, du plus étroit au plus large. Chacun comprend les précédents. */
+export const ACCESS_RIGHTS = ['read', 'edit', 'delete'] as const;
+export type AccessRight = (typeof ACCESS_RIGHTS)[number];
+
+/** Vrai si `right` vaut au moins `wanted` dans l'ordre Lecture < Modification < Suppression. */
+export function accessRightAtLeast(right: AccessRight, wanted: AccessRight): boolean {
+  return ACCESS_RIGHTS.indexOf(right) >= ACCESS_RIGHTS.indexOf(wanted);
+}
+
+/**
+ * Les neuf rubriques d'un projet, dans l'ordre d'affichage. Libellés, types d'éléments rattachés et méthodes couvertes :
+ * `src/core/access/` (tranche du noyau). Une rubrique se donne en entier.
+ */
+export const ACCESS_RUBRICS = ['pilotage', 'taches', 'risques', 'decisions', 'budget', 'temps', 'reunions', 'documents', 'autres'] as const;
+export type AccessRubricKey = (typeof ACCESS_RUBRICS)[number];
+
+/** Ce qu'une case d'un profil peut porter : Modification ou Suppression. Une case absente vaut Lecture. */
+export const ACCESS_PROFILE_CELL_RIGHTS = ['edit', 'delete'] as const;
+export type AccessProfileCellRight = (typeof ACCESS_PROFILE_CELL_RIGHTS)[number];
+
+export const ACCESS_PROFILE_FORMAT = 'project-os/access-profile';
+export const ACCESS_PROFILE_VERSION = 1;
+
+/** Réglage d'un profil : un droit par rubrique. Une rubrique absente reste en Lecture ; un profil sans case est « Lecture ». */
+export interface AccessProfile {
+  format: typeof ACCESS_PROFILE_FORMAT;
+  version: typeof ACCESS_PROFILE_VERSION;
+  cells: Partial<Record<AccessRubricKey, AccessProfileCellRight>>;
+}
+
+/** Droit d'une rubrique dans un profil : la case, sinon Lecture. */
+export function accessProfileRight(profile: AccessProfile, rubric: AccessRubricKey): AccessRight {
+  return profile.cells[rubric] ?? 'read';
+}
+
+/** Schéma d'écriture d'un profil, strict : autre format, autre version, propriété ou rubrique inconnue, droit hors liste — refusés. */
+export const accessProfileSchema: z.ZodType<AccessProfile> = z
+  .unknown()
+  .superRefine((raw, ctx) => {
+    const cells = raw !== null && typeof raw === 'object' ? (raw as { cells?: unknown }).cells : undefined;
+    if (cells === null || typeof cells !== 'object' || Array.isArray(cells)) return;
+    for (const rubric of Object.keys(cells)) {
+      if (!(ACCESS_RUBRICS as readonly string[]).includes(rubric)) ctx.addIssue({ code: 'custom', path: ['cells', rubric], message: `Rubrique inconnue du profil : « ${rubric} ».` });
+    }
+  })
+  .pipe(
+    z.strictObject({
+      format: z.literal(ACCESS_PROFILE_FORMAT),
+      version: z.literal(ACCESS_PROFILE_VERSION),
+      cells: z.partialRecord(z.enum(ACCESS_RUBRICS), z.enum(ACCESS_PROFILE_CELL_RIGHTS)),
+    }),
+  );
+
+/**
+ * Règle de lecture d'un profil enregistré (colonne `access_roles.profile`, texte JSON ; tranche du stockage) : tout ce que
+ * `accessProfileSchema` refuse — texte illisible, autre version, rubrique ou droit écrits par une version plus récente — rend
+ * `null`. Un profil `null` n'accorde **rien**, pas même la Lecture : jamais plus de droits pour un poste ou un point qui ne
+ * le comprend pas. Colonne vide (`NULL`) : rôle d'avant, `profile` reste **absent** ; cette fonction n'est appelée que sur
+ * une colonne remplie.
+ */
+export function parseStoredAccessProfile(value: string): AccessProfile | null {
+  let raw: unknown;
+  try {
+    raw = JSON.parse(value);
+  } catch {
+    return null;
+  }
+  const parsed = accessProfileSchema.safeParse(raw);
+  return parsed.success ? parsed.data : null;
+}
+
+/** Profil donné à un compte sur un projet, tel que la liste des accès le montre. */
+export interface ProjectProfileShareEntry {
+  accountId: string;
+  name: string;
+  /** Faux : compte désactivé (son accès est conservé mais il ne peut plus agir). */
+  active: boolean;
+  /** Rôle qui porte le profil (`AccessRole.profile`), et son nom. */
+  profileId: string;
+  profileName: string;
+  profile: AccessProfile;
 }
 
 /* ------------------------------------------------- Grille fine des droits d'un projet (G0 ; D-274 (1)) */
@@ -622,21 +732,35 @@
   }),
 
   'access.roles': noParams,
-  /** Crée un rôle vide, copié d'un préréglage (`fromPreset`) ou d'un rôle existant (`fromRole`). */
-  'access.createRole': z.strictObject({
-    name,
-    description: z.string().trim().max(2000).optional(),
-    permissions: permissions.optional(),
-    fromPreset: key.optional(),
-    fromRole: idSchema.optional(),
-  }),
-  'access.updateRole': z.strictObject({
-    id: idSchema,
-    rev: revSchema,
-    name: name.optional(),
-    description: z.string().trim().max(2000).optional(),
-    permissions: permissions.optional(),
-  }),
+  /**
+   * Crée un rôle vide, copié d'un préréglage (`fromPreset`) ou d'un rôle existant (`fromRole`). `profile` (S1, D-275) : crée un
+   * **profil** ; il ne se combine ni avec `permissions` ni avec `fromPreset` (pour copier un profil : `fromRole` seul). Tant
+   * que la tranche du stockage n'est pas livrée, `profile` répond `UNSUPPORTED`.
+   */
+  'access.createRole': z
+    .strictObject({
+      name,
+      description: z.string().trim().max(2000).optional(),
+      permissions: permissions.optional(),
+      fromPreset: key.optional(),
+      fromRole: idSchema.optional(),
+      profile: accessProfileSchema.optional(),
+    })
+    .refine((p) => p.profile === undefined || (p.permissions === undefined && p.fromPreset === undefined && p.fromRole === undefined), 'Un profil se crée avec son réglage seul, sans permissions ni copie.'),
+  /**
+   * `profile` (S1, D-275) : change le réglage d'un profil, pour tous les comptes qui l'ont ; jamais avec `permissions`.
+   * `permissions` est refusé sur un rôle qui porte un profil ; `profile` est refusé sur un rôle d'avant.
+   */
+  'access.updateRole': z
+    .strictObject({
+      id: idSchema,
+      rev: revSchema,
+      name: name.optional(),
+      description: z.string().trim().max(2000).optional(),
+      permissions: permissions.optional(),
+      profile: accessProfileSchema.optional(),
+    })
+    .refine((p) => p.profile === undefined || p.permissions === undefined, 'Un profil porte un réglage, jamais des permissions.'),
   /** Supprime un rôle qui n'est plus attribué (sinon CONFLICT : retirer d'abord les attributions). */
   'access.deleteRole': z.strictObject({ id: idSchema, rev: revSchema }),
 
@@ -662,11 +786,23 @@
    * Donne, change ou retire (`none`) l'accès d'un compte à un projet ; jamais le propriétaire. `read` : Lecture ; `write` :
    * Modification ; `custom` (G0, D-274 (1)) : accès personnalisé, avec sa grille (`grid`), qui remplace Lecture ou
    * Modification. `grid` est exigée avec `custom` et refusée avec tout autre niveau. Tant que la tranche G1b n'est pas
-   * livrée, `custom` répond `UNSUPPORTED`.
+   * livrée, `custom` répond `UNSUPPORTED`. `profile` (S1, D-275) : donne le profil `profileId` (un rôle qui porte un
+   * `profile`), qui remplace Lecture ou Modification ; `profileId` est exigé avec `profile` et refusé avec tout autre niveau.
+   * Un `profileId` qui ne nomme pas un rôle à profil lisible (rôle d'avant, profil `null`, inconnu) est refusé (essai en S3a).
+   * Tant que la tranche du stockage n'est pas livrée, `profile` répond `UNSUPPORTED`. « Suppression » se donne par
+   * `level: 'profile'` avec le rôle système « Suppression » et figure dans `profileShares` ; `write` veut dire
+   * « Modification sans Suppression » (D-276, réponse 2).
    */
   'access.shareProject': z
-    .strictObject({ projectId: idSchema, accountId: idSchema, level: z.enum(['read', 'write', 'none', 'custom']), grid: accessGridSchema.optional() })
-    .refine((p) => (p.level === 'custom') === (p.grid !== undefined), 'Un accès personnalisé demande sa grille ; Lecture, Modification et le retrait n’en portent pas.'),
+    .strictObject({
+      projectId: idSchema,
+      accountId: idSchema,
+      level: z.enum(['read', 'write', 'none', 'custom', 'profile']),
+      grid: accessGridSchema.optional(),
+      profileId: idSchema.optional(),
+    })
+    .refine((p) => (p.level === 'custom') === (p.grid !== undefined), 'Un accès personnalisé demande sa grille ; Lecture, Modification et le retrait n’en portent pas.')
+    .refine((p) => (p.level === 'profile') === (p.profileId !== undefined), 'Donner un profil demande de le nommer ; Lecture, Modification et le retrait n’en portent pas.'),
   /**
    * Change le propriétaire d'un projet (propriétaire du projet ou administrateur) : le motif est obligatoire,
    * l'ancien propriétaire garde Lecture, Modification ou rien (`formerAccess`). Un projet a toujours un propriétaire.
```

### 5.2 `src/backend/modules/access/index.ts`

```diff
@@ -81,8 +81,15 @@
     'access.createAccount': (p) => svc().createAccount(p.name, p.note),
     'access.updateAccount': (p) => svc().updateAccount(p),
     'access.roles': () => svc().roles(),
-    'access.createRole': (p) => svc().createRole(p),
-    'access.updateRole': (p) => svc().updateRole(p),
+    // S1 (D-275) : le profil est déclaré au contrat ; la tranche du stockage le construit. D'ici là, refus net, rien d'écrit.
+    'access.createRole': (p) => {
+      if (p.profile !== undefined) throw new PosError('UNSUPPORTED', 'Les profils de droits ne sont pas encore disponibles dans cette version.');
+      return svc().createRole(p);
+    },
+    'access.updateRole': (p) => {
+      if (p.profile !== undefined) throw new PosError('UNSUPPORTED', 'Les profils de droits ne sont pas encore disponibles dans cette version.');
+      return svc().updateRole(p);
+    },
     'access.deleteRole': (p) => svc().deleteRole(p.id, p.rev),
     'access.assignments': () => svc().assignments(),
     'access.assign': (p) => svc().assign(p.accountId, p.roleId, p.scope),
@@ -98,6 +105,7 @@
     'access.shareProject': (p) => {
       // G0 (D-274 (1)) : l'accès personnalisé est déclaré au contrat ; la tranche G1b le construit. D'ici là, refus net, rien d'écrit.
       if (p.level === 'custom') throw new PosError('UNSUPPORTED', 'L’accès personnalisé (grille des droits) n’est pas encore disponible dans cette version.');
+      if (p.level === 'profile') throw new PosError('UNSUPPORTED', 'Les profils de droits ne sont pas encore disponibles dans cette version.');
       return svc().shareProject({ projectId: p.projectId, accountId: p.accountId, level: p.level });
     },
     'access.transferProjectOwner': (p) => svc().transferProjectOwner(p),
```

### 5.3 Vérification sur une copie jetable hors du dépôt [V]

**Relance 1 (2026-12-01), après B3, B5 et m7.** Copie : `git archive HEAD` de la branche après fusion de `70d50a687` (aucun fichier
de `src/` ne diffère de `eb198fa54`), dans un dossier temporaire hors dépôt, `node_modules` relié. Les deux diffs ci-dessus y ont
été appliqués, puis **comparés au texte de ce document par un script : identiques**. Un seul vitest à la fois, seul (le fichier de
verrou nommé par la consigne n'existait pas).

| Commande | Résultat (sortie réelle) |
|---|---|
| `npx tsc -p tsconfig.node.json` | 0 erreur (code de sortie 0) |
| `npx tsc -p tsconfig.web.json` | 0 erreur (code de sortie 0) |
| `npx vitest run tests/unit/access.test.ts` | `Test Files 1 passed (1)`, `Tests 26 passed (26)` |
| `npx vitest run tests/unit/equipe-droits-g0-contrat.test.ts` | `Tests 15 passed (15)` (34 méthodes, 95 toujours permises : inchangé) |
| `npx vitest run tests/unit/equipe-droits-g1a-compilation.test.ts` | `Tests 36 passed (36)` |
| `npx vitest run tests/unit/equipe-droits-1c-n1.test.ts` | `Tests 10 passed (10)` |
| `npx vitest run tests/integration/equipe-droits-g0-indisponible.test.ts` | `Tests 1 passed (1)` |
| `npx vitest run tests/integration/access.test.ts` | `Tests 10 passed (10)` |
| essai jetable du contrat S1, réécrit pour la relance (cinq attentes : ordre des droits et neuf rubriques ; schéma strict ; profil enregistré illisible = `null`, et les trois états du type, B3 ; `createRole`/`updateRole` ; `shareProject` et le champ `profiles`, B5) | `Tests 5 passed (5)` |
| types de l'essai jetable (`tsconfig.node.json` ne lit pas `tests/`) : `tsc` sur un `tsconfig` jetable qui l'inclut | 0 erreur ; contre-épreuve : `profile: 'x'` sur un rôle → `TS2322: Type 'string' is not assignable to type 'AccessProfile'` |
| contre-épreuve 1 : sans la ligne `profile` de `index.ts` | `tsc` échoue : `src/backend/modules/access/index.ts(108,83): error TS2322: Type '"none" \| "profile" \| "read" \| "write"' is not assignable to type '"none" \| "read" \| "write"'.` |
| contre-épreuve 2 : sans la règle « `profile` exige `profileId` » du contrat | l'attente 5 de l'essai jetable échoue : `Tests 1 failed \| 4 passed (5)` |

Limites : B3 (refus croisés d'`access.updateRole`, permissions ignorées quand `profile` vaut `null`) est écrit en commentaire du
contrat et sera prouvé par le service en S3a ; ici seuls le type et le schéma sont prouvés. Le champ `profiles` est typé, rien ne
le remplit.

**Première passe (session S0, tête `eb198fa54`, avant la relance)** : mêmes commandes, mêmes comptes (26, 15, 36, 10, 1, 10, 5 sur
5), `tsc` 0 erreur, contre-épreuve 1 identique.

Non exécuté : `npm run verify` complet (essais e2e) ; aucune ligne de `src/` n'a été écrite dans le dépôt.

---

## 6. Découpage

Chiffrage en heures d'agent, « au moins », relectures de niveau 3 comprises. Total : **au moins 43 heures** (S3 coupée en deux à la
relance 1 : une relecture de plus **[P]**).

| Tranche | Contenu | Fichiers | Essais et mutations | Préalables | Heures |
|---|---|---|---|---|---|
| **S1** contrat | § 5 | `contracts/api/access.ts`, `access/index.ts` | essai du contrat (les cinq attentes du § 5.3) ; G0, G1a, 1c, `access.test.ts` verts sans retouche | relecture de cette conception ; les réponses de D-276 sont acquises et ne changent pas la forme de ce contrat | 2 |
| **S2** noyau pur | rubriques (libellés, lignes regroupées), liste des méthodes de Suppression, `compileProfile`, mots des refus ; cibles de module (dix-neuf méthodes) | nouveau `src/core/access/profiles.ts` ; `domains.ts` (lecture) | par `decide` : tout profil ⊆ « Partage : Modification » d'aujourd'hui, capacité par capacité, sur Alpha, ses types, Bêta, l'espace ; Lecture = Observateur exactement ; **Modification sans Suppression ne supprime rien** (chaque méthode du § 2.2) ; rubrique non donnée : refus sans nom d'élément ; ses heures seulement avec une Modification ; garde de l'assistant et de l'import. Mutations : retirer une méthode de la liste de Suppression ; donner `projects.delete` ; passer « toutes les rubriques » à « une » ; ranger une méthode « archiver » en Modification. **Règle, bouton ou répétition qui archive** (§ 2.1, règle 3) : un compte en Modification partout, sans Suppression, ne la crée pas, ne la change pas et ne l'exécute pas ; mutation : juger la règle sans regarder ses actions | S1 (réponse 3 de D-276 acquise : archiver = Suppression) | 8 |
| **S3a** stockage, calcul, service | *Ligne réécrite par la coordination le 2026-12-02 (D-277, moment A de S3a)* : coupée en S3a-1a (calcul pur), S3a-1b (migration `access.0005_profiles` : colonne, « Partage : Modification » converti **sans Suppression** (réponse 2 de D-276), « Partage : Suppression » créé, « Partage : Lecture » resserrée ; **aucun profil d'exemple créé par la migration**, D-277), S3a-2a (méthodes, exemples ajoutés d'un geste), S3a-2b (refus et gardes) ; détail et fichiers : consigne « Étape S3a » de `docs/chantiers/EQUIPE-DROITS.md` et passage CH-297 | voir la consigne | voir la consigne | S2 ; étude S0-D6 (faite) ; **S3a ne se livre pas sans S3b** (preuve sur deux postes) ; **`catalog.ts` : non touché** | 7 |
| **S3b** réception, point, deux postes | réception par les autres postes (tout profil lisible = projet entier) ; même calcul au point ; poste plus ancien et réalignement après mise à jour (§ 2.5, § 7.3) | `access/reach.ts`, `sync-server/authority.ts` | deux postes ; essai au point réel ; poste ancien, puis mis à jour : mêmes droits que le point ; un exemple supprimé ne revient pas après réception d'un autre poste, ni sur un poste mis à jour après coup ; un rôle système ne revient pas avec ses anciennes permissions après un réalignement. Mutation : au point, lire les permissions enregistrées d'un rôle système | S3a ; relecture SD (B1 et le point ouvert du réalignement) ; passage sur la synchronisation : chantier **SD** | 4 |
| **S4** onglet Partage | trois niveaux et la liste des profils ; boutons « Supprimer » absents sans le droit ; guide 16 | `SharingTab.tsx`, écrans des projets (lecture des droits), guide 16 | unité web ; e2e : Marc donne « Contributeur » à Paul, Paul ne voit pas « Supprimer », l'appel direct est refusé | S3b | 5 |
| **S5** profils et liens | écran des profils (créer, copier, changer avec le nombre de comptes touchés, supprimer) ; aperçu par rubrique ; liens jugés sur les deux bouts ; guide 13 | `MembersPage.tsx`, nouvel éditeur, `PermissionsTable.tsx`, service des liens (passage à nommer), guide 13 | unité web, e2e ; liens : Tâches seule relie deux tâches, ne relie pas une tâche à un risque | S3b ; passage sur le service des liens : chantier **GANTT-LIENS** | 7 |
| **S6** conversion | proposition calculée, liste « à revoir », application par l'administrateur | `access/service.ts`, `MembersPage.tsx` | l'essai « jamais plus » du § 3 et sa mutation | S5 | 5 |
| **S7** retrait des rôles libres | rôles d'avant sans effet ; `RoleEditor.tsx` retiré ; `access.presets` et les préréglages retirés ou gardés pour le seul Administrateur ; `ACCESS_NOTICES` réécrites (3c) | écrans, `presets.ts`, `service.ts` | un rôle d'avant n'accorde rien ; la liste le montre encore | S6 ; annonce au propriétaire ; liste vide ou acceptée | 3 |
| **S8** retrait de la grille | § 4.1, § 4.2, § 4.6 | `contracts/api/access.ts`, `domains.ts`, `grid.ts`, `sharing.ts`, essais G0 et G1a | chaque attente retirée nommée au journal ; `compileProfile` porte ses sœurs | S7 ; contrat par la coordination | 2 |

Ordre sur les fichiers partagés : `contracts/api/access.ts` — S1 puis S8, coordination seule. `access/service.ts` — S3a, puis S6, puis
S7, une tranche à la fois, après les passages déjà inscrits. `catalog.ts` — aucune tranche ne le change (aucune méthode nouvelle,
aucune nature nouvelle : la Suppression est une liste du noyau, pas une quatrième nature ; raison : une nature nouvelle changerait
le sens des rôles enregistrés sur tous les postes).

---

## 7. Questions au propriétaire et cas tranchés

### 7.1 Les trois questions : répondues par le propriétaire le 2026-12-01 (D-276) [D]

Les trois questions ont été posées par boutons ; les réponses sont copiées mot pour mot de `docs/DECISIONS.md`, ligne D-276.

**Question 1 — Profils d'exemple. Répondue.**
À l'installation, la liste des profils contient « Lecture », « Modification », « Suppression ». Marc veut que Paul modifie les
tâches et les risques d'Alpha, pas le budget. L'outil doit-il livrer en plus des profils d'exemple ?

- Réponse du propriétaire : « **Oui, quelques exemples** » (option décrite : « L'outil livre aussi « Contributeur » et
  « Contrôleur de budget », que vous pouvez changer ou supprimer. »). La recommandation était « Non, 3 de base » : non retenue.
- Appliquée au § 2.4 et à la tranche S3a (§ 6). Le contenu des deux exemples et leur nature de profils ordinaires sont une
  lecture de la coordination, réversible (D-276).

**Question 2 — Les comptes en « Modification » aujourd'hui. Répondue.**
Paul est en « Modification » sur Alpha. Aujourd'hui, il peut supprimer une tâche. Après le changement, que devient-il ?

- Réponse du propriétaire : « **Il perd la suppression (Recommandé)** » (option décrite : « Paul devient « Modification » : il
  change tout mais ne supprime plus. Marc, propriétaire d'Alpha, peut lui donner « Suppression » d'un clic. »).
- Appliquée au § 3 tel quel : « Partage : Modification » devient le profil de base « Modification », sans Suppression.

**Question 3 — Archiver. Répondue.**
Paul peut modifier les tâches d'Alpha, mais pas supprimer. Il veut archiver la tâche « Recette » : elle disparaît du tableau, mais
on peut la faire revenir. Archiver, c'est quel droit ?

- Réponse du propriétaire : « **Suppression (Recommandé)** » (option décrite : « Pour Paul, la tâche disparaît : c'est comme
  supprimer. Il la marque « terminée » à la place, ou demande à Marc. »).
- Appliquée au § 2.2 tel quel : toute méthode qui archive demande la Suppression.

### 7.2 Cas tranchés au plus prudent (D-267), à dire au propriétaire [P]

1. **Lecture sans l'assistant.** Un compte en Lecture perd **sept lectures** : l'aperçu et l'historique des demandes et des
   questions faites à l'assistant (`providers.preview`, `providers.runs`, `providers.askPreview`, `providers.askRuns`), la
   préparation d'un remplissage et la liste des champs remplis par l'assistant (`assistantFill.preview`, `assistantFill.marks`),
   le réglage des données envoyées à l'IA (`assistantSettings.dataClasses`) ; et la liste des personnes (`people.list`, lue dès une
   Modification, réponse 28 de D-274 ; constaté par S2a). La Lecture est celle de l'Observateur d'aujourd'hui, ces huit lectures près ;
   le N+1 lit quatre lectures de fournisseurs de moins (§ 2.3).
2. **Projet entier.** Supprimer, restaurer, archiver, clôturer, rouvrir, migrer un projet : propriétaire du projet et administrateur
   seulement (aujourd'hui toute Modification le peut, et le « Valideur » clôturait).
3. **Restaurer depuis la corbeille** demande la Suppression.
4. **Un fichier joint retiré** (d'une carte, d'une réunion) demande la Suppression ; retirer une case à cocher, une étiquette, un
   participant, un point d'ordre du jour, son propre commentaire reste une Modification.
5. **Arrêter son propre partage d'un enregistrement** n'est jamais bloqué par l'absence de Suppression.
6. **Profils** : créés et changés par l'administrateur seulement ; un propriétaire de projet les donne, ne les change pas.
   **C'est plus étroit que la lecture de D-275**, qui dit : un profil est « créé par qui gère les accès » (le propriétaire d'un
   projet gère les accès de son projet). Raison du resserrement : changer un profil change les droits sur les projets des autres.
   À dire au propriétaire ; réversible.
7. **Supprimer un profil encore donné** : refusé.
8. **Profil illisible** : n'accorde rien.
9. **« Autres éléments »** est une rubrique à part (pas rangée avec les Tâches).
10. **Gestes sur toutes les cartes à la fois**, import, connecteurs, assistant sur le projet : Modification sur toutes les rubriques
    d'éléments. Annuler un import : Suppression sur toutes.
11. **Liens** : le droit est exigé sur la rubrique de chaque bout ; en attendant la tranche S5, sur toutes les rubriques.
12. **Changer le type d'un élément vers une autre rubrique** : Modification à l'arrivée, Suppression au départ.
13. **Hors des projets** : un profil partiel n'ouvre rien (ni méthodes, ni modèles, ni portefeuille). Liste des personnes : noms
    seulement.
14. **Plusieurs profils** : le plus large par rubrique.
15. **Rôle d'avant qui ne lit qu'une partie d'un projet** : jamais converti seul ; montré « à revoir ».
16. **« Valideur » d'avant** : devient « Lecture », montré « à revoir » avec ce qu'il perd.
17. **Rôles d'avant jamais revus** : sans effet à la tranche de retrait, après annonce.
18. **Invitation à une réunion** : aucun droit sur le projet (D-275).
19. **Profils sur plusieurs projets** : un clic par projet en première version.
20. **Archiver ou retirer hors des projets** (relance 1, m8 ; *choix de la coordination, à confirmer*) : archiver un brouillon de
    méthode, archiver un modèle de tableau, mettre de côté un critère du portefeuille, abandonner un brouillon de modèle de
    document, retirer une personne de la liste demandent la Suppression sur toutes les rubriques sur tout l'espace, ou
    l'administrateur (§ 2.2). Ce que chacun retire aux comptes d'aujourd'hui :
    - `boardmodel.archive` : **retiré du cas 20** (coordination, 2026-12-02) : chacun archive toujours ses propres modèles de tableau,
      propres au compte et au poste ;
    - `methods.archiveDraft`, `portfolio.archiveCriterion`, `documents.discardTemplateDraft` : aujourd'hui une écriture
      ordinaire à l'échelle de l'espace (l. 213, 550, 400 **[V]**), tenue par un « Responsable de projet » d'espace ; demain ce
      compte, converti en « Modification » sans Suppression (réponse 2 de D-276), ne le peut plus ;
    - `people.remove` : aujourd'hui qui tient la liste des personnes sur une portée quelconque (l. 1284, `anyScope` **[V]** :
      par exemple le propriétaire d'un projet ou un compte en Modification sur un projet) ; demain ces comptes ajoutent et renomment encore, mais ne retirent ni ne fusionnent plus personne (`people.merge` a le droit de
      `people.remove`, S2b).

**Les cas qui retirent quelque chose aux comptes d'aujourd'hui** (relance 1, m10) : **1, 2, 3, 4, 10, 12, 15, 16, 17**, et le
cas 20 ajouté par cette relance. Une phrase simple chacun, à lire par le propriétaire :

- **Cas 1.** Tom, en Lecture, ne voit plus ce qui a été demandé à l'assistant, ni ce que l'assistant a rempli, ni le réglage
  des données envoyées à l'IA.
- **Cas 2.** Paul, en Modification, ne peut plus supprimer, archiver, clôturer ni rouvrir le projet Alpha : seuls Marc
  (propriétaire) et l'administrateur le peuvent.
- **Cas 3.** Paul ne peut plus faire revenir une tâche de la corbeille, ni une tâche archivée (il perd la suppression, votre
  réponse 2).
- **Cas 4.** Paul ne peut plus retirer un fichier joint d'une carte ou d'une réunion.
- **Cas 6.** Marc donne un profil, il n'en crée pas et n'en change pas : seul l'administrateur le fait.
- **Cas 10.** Paul ne peut plus annuler un import (cela retire ce que l'import a créé). Et un compte qui ne modifie qu'une
  partie des rubriques ne déplace plus toutes les cartes d'un coup, ne fait plus d'import et ne lance plus l'assistant sur le projet.
- **Cas 12.** Là où l'outil permet de changer une tâche en risque, Paul ne le peut plus : la tâche quitterait sa rubrique, il
  faut la Suppression.
- **Cas 15.** Un compte dont le rôle d'avant ne lit qu'une partie d'un projet garde ce rôle un temps ; si l'administrateur ne
  le revoit pas, il perd tout à la dernière étape, après annonce.
- **Cas 16.** Une fois revu, un « Valideur » d'avant ne décide plus un jalon, n'accepte plus une proposition, ne publie plus un compte rendu,
  ne clôture plus et ne saisit plus ses heures : l'outil propose « Lecture » à l'administrateur. S'il l'applique, ce compte lit
  seulement. S'il ne fait rien, ce compte garde son rôle un temps, puis perd tout (cas 17).
- **Cas 17.** Tout rôle d'avant que l'administrateur n'a pas revu ne donne plus rien à la dernière étape, après annonce.
- **Cas 20.** Chacun archive toujours ses propres modèles de tableau. Un responsable de projet d'espace n'archive plus un brouillon de méthode ; Marc ne retire plus une personne de la liste.

### 7.3 Points ouverts sans question [O]

- La réplication de la colonne `profile` et le poste ancien : relecture de la synchronisation (§ 2.5).
- **Réalignement d'un poste à jour sur un point plus ancien** : **mesuré par l'étude S0-D6** (2026-12-01, module témoin,
  `tests/integration/equipe-droits-s0d6-*`). L'hypothèse de la relance 1 (« colonnes communes, colonnes absentes perdues ») ne vaut
  pas pour une table répliquée : `common` (`sync/realign.ts` l. 921-925) ne sert qu'aux tables propres au poste et au journal ;
  les lignes de `access_roles` (répliquée, `access/index.ts` l. 129) viennent de la copie servie par le point, et la colonne est
  recréée par le rejeu des migrations du poste sur la copie préparée (`alignPreparedSchema`, l. 804-818). Aucun cas mesuré ne
  donne plus qu'aujourd'hui. Retenu pour S3a (choix de la coordination) : la migration de S3a remplit `profile` des rôles
  système et vide leurs `permissions` (e), les droits des rôles système sont lus dans le code (a), un profil est enregistré avec
  des permissions vides (b) ; ni refus de synchroniser (c) ni plancher de version (f). Détail : note d'intégration de S0-D6 dans
  `docs/chantiers/EQUIPE-DROITS.md`.
- Le sort de l'exemple de profil homonyme d'un rôle existant (§ 2.4) : non créé, dit par le geste (S0-D5, choix de la
  coordination). La marque « exemple supprimé » est sans objet depuis D-277 (exemples ajoutés par un geste, jamais par une
  migration).
- **Cas tranchés par la coordination après S2c-1** (2026-12-02, au plus prudent, réversibles) : décocher « répéter » sur une
  carte, qui met la série de côté, demande la Suppression sur la rubrique de la carte, le droit de `items.delete` sur cette carte (réponse 3 de D-276) ; rouvrir un sondage anonyme en jetant les bulletins non comptés demande le droit de
  `survey.removeResponse` ; saisir ou importer une réponse nominative en **remplaçant** la précédente demande le même droit,
  sinon c'est une Modification ; **clore un sondage reste une Modification**, même sous le seuil où aucune synthèse n'est
  gardée (fin normale du sondage ; l'effacement des bulletins bruts est la garantie d'anonymat, pas un geste de suppression) ;
  les liens de provenance posés par l'acceptation d'une proposition (`produced_by`, `decided_in`) ne demandent pas le droit
  des liens du § 2.6 (ii) : ils ne sont pas choisis par la personne.
- Les dix-neuf méthodes de module à cible « entité » : à prouver une à une en S2 (§ 2.1).
- Le droit exigé du côté de l'autre projet pour un lien entre projets (§ 2.6 ii).
- Le mécanisme « Annuler » face à la Suppression (§ 2.2).
- Ce que deviennent `access.presets` et `ACCESS_PRESETS` : retrait en S7, sauf l'Administrateur.

---

## 8. Reproduire

```bash
git fetch origin claude/orch-sauvegarde claude/equipe-droits-g1b-1
node scripts/controle/check-overlaps.mjs --statique --chantier EQUIPE-DROITS
# Copie jetable (hors dépôt) :
mkdir -p "$TMP/copie" && git archive HEAD | tar -x -C "$TMP/copie" && ln -s "$PWD/node_modules" "$TMP/copie/node_modules"
# y appliquer les deux diffs du § 5 (`patch -p1`, avec les en-têtes `--- a/…` et `+++ b/…` des deux fichiers), puis, un par un :
npx tsc -p tsconfig.node.json && npx tsc -p tsconfig.web.json
npx vitest run tests/unit/access.test.ts
npx vitest run tests/unit/equipe-droits-g0-contrat.test.ts
npx vitest run tests/unit/equipe-droits-g1a-compilation.test.ts
npx vitest run tests/unit/equipe-droits-1c-n1.test.ts
npx vitest run tests/integration/equipe-droits-g0-indisponible.test.ts
npx vitest run tests/integration/access.test.ts
```

Le compte du catalogue (676 méthodes, natures, places) vient d'un essai jetable qui lit `buildRules(API_MODULE_PARAMS)` et
`gridPlaceOf` ; il n'est pas dans le dépôt.

## 9. Limites de cette étape

- Conception seule : rien n'est construit, rien n'est prouvé sur le produit assemblé.
- Le contrat du § 5 est vérifié par `tsc` et par sept fichiers d'essais (un jetable), pas par `npm run verify` ; revérifié à la
  relance 1 après B3, B5 et m7 (§ 5.3).
- Les listes du § 2.2 viennent des noms et des libellés du catalogue ; chaque méthode est à relire dans son service en S2 (une
  méthode qui supprime sans le dire dans son nom serait manquée).
- Les règles marquées **[H]** ne sont pas vérifiées.
- Les chiffrages sont des planchers.
- Aucune décision métier n'est prise ici : les trois questions ont reçu leur réponse du propriétaire (D-276, § 7.1) ; les cas
  tranchés au plus prudent (§ 7.2) restent des choix de la coordination, réversibles, à dire au propriétaire ; le contenu des deux
  profils d'exemple est une lecture de la coordination (D-276).
