# Grille fine des droits — conception recalée et contrat G0 (EQUIPE-DROITS, étape G-0)

- **Date** : 2026-11-27. **Tête de départ** : `claude/orch-sauvegarde`, `15fd9b9be`. **Branche** : `claude/equipe-droits-g0`.
- **Fiche** : `docs/chantiers/EQUIPE-DROITS.md`, « Étape G-0 ». **Base** : `docs/conception/propositions-2026-10-17/uc08-visibilite.md`
  (v19.3, octobre), § 2.2, 2.4, 3.8, 3.11, 3.12.
- **Aucun code dans le dépôt** : ce document porte le texte du contrat, vérifié sur une copie jetable hors du dépôt (§ 2.5).
- **UC** : UC-36 (comptes, rôles, droits), UC-08 (visibilité selon les droits). Aucun UC n'est clos par cette étape : c'est une
  conception. Rien ici n'est « terminé » au sens de `CLAUDE.md`.

Légende : **[D]** décision citée ; **[V]** constat vérifié dans l'arbre (fichier:ligne à `15fd9b9be`, ou sortie de commande) ;
**[H]** hypothèse ; **[P]** proposition de cette étape ; **[O]** point ouvert ; **[C]** choix de la coordination, repris de la fiche.

## 0. L'essentiel en une page

1. **Ce qui fait foi** [P, motivé au § 2.1] : la décision du propriétaire du 2026-11-27, D-274 (1), mot pour mot — « Aucun / Voir /
   Modifier / Valider, sujet par sujet ». Le contrat de la v19.3 (trois niveaux, plus deux cases à part « valider » et « le
   concerne », neuf modèles, grille portée par un rôle) n'a jamais été intégré [V § 1.3] et il est plus ancien que le recadrage du
   2026-10-25 (RC-2, RC-16) : il sert de base de construction, pas de règle.
2. **La forme proposée** [P] : la grille est un **troisième choix du partage d'un projet**, « Personnalisé », à côté de Lecture et de
   Modification. Marc, propriétaire d'Alpha, règle pour Paul un niveau par sujet (seize sujets, § 3.1), dans l'onglet « Partage »,
   par la méthode qui existe déjà (`access.shareProject`) et sous le contrôle qui existe déjà (propriétaire du projet ou
   administrateur, RC-17). Aucune méthode nouvelle, aucune ligne nouvelle au catalogue, aucune méthode « toujours permise » de plus.
3. **Ce que la grille ne change pas** [P] : Lecture, Modification, Propriétaire, le N+1, « lit tout » du PMO, les cinq préréglages et
   l'écran « Rôles » restent tels quels. Un compte qui n'a pas d'accès personnalisé décide exactement comme aujourd'hui.
4. **Pourquoi c'est sûr** [P, à prouver tranche par tranche] : une case se **compile** en permissions qu'un administrateur pourrait
   déjà écrire à la main aujourd'hui (capacité, portée « type du projet » ou « projet », sans règle). La grille ne crée donc aucune
   sorte de compte nouvelle : toutes les corrections de fuites déjà faites (LIRE, HIST, BLANC, PIL-V, D-268) s'appliquent telles
   quelles, et LST (étape 1b) reste un préalable.
5. **Contrat G0** [V § 2.5] : texte exact au § 2.3 ; sur la copie jetable, `tsc` (serveur et écran) : 0 erreur ;
   `tests/unit/access.test.ts` (plafond 95) : vert, non modifié ; huit mutations, huit tuées ; suite complète : voir § 2.5.
6. **Chiffrage refait** [H § 4.3] : au moins 36 h d’agent pour la grille (G0 à G4b), au moins 46 h avec les droits annoncés à l'écran
   (T2a, T2b) ; LST (étape 1b), préalable déjà prévu, au moins 16 h (règle R-52 pour environ 1 600 lignes ; corrigé au moment C).
7. **Quatre questions au propriétaire** (§ 5.1) : « Valider » comprend-il « Modifier » ; faut-il « seulement ce qui le concerne » ;
   faut-il des profils tout faits ; la fiche du projet est-elle toujours visible. Les cas rares sont tranchés au plus prudent et dits
   (§ 5.2).

## 1. Recalage de la conception sur la tête

### 1.1 Décisions qui s'appliquent (lecture seule)

| Décision | Ce qu'elle dit | Effet sur la grille |
|---|---|---|
| D-274 (1) [D] (`docs/DECISIONS.md` l. 282) | « Construire la grille fine » ; option décrite : « Aucun / Voir / Modifier / Valider, sujet par sujet. Gros chantier : au moins 32 à 49 heures de travail d'agent. » | quatre niveaux, un par sujet ; rien sur « le concerne », rien sur des modèles |
| D-274 (2) [D] | personne ne vise ses propres temps | « Valider » sur les temps ne vaut jamais pour ses propres heures (règle déjà dans le service, BAO-4) |
| D-274, lecture de la coordination [C] (même ligne) | seules les règles métier ou de droits nouvelles sont posées au propriétaire ; les cas rares sont tranchés au plus prudent et signalés | § 5 |
| D-267 [D] (l. 275-276) | une fuite se corrige tout de suite, par le choix prudent, sans changer aucun rôle ni aucun droit | la grille ne retire aucune correction ; ce qu'elle ne sait pas montrer sans fuite, elle ne l'accorde pas |
| RC-2, RC-16 [D] (`docs/revue/RECADRAGE_2026-10-25.md` l. 15, 76) | « Chaque personne ayant un compte peux créer ces propres projet et peux décider qui a accès et gérer les droits de sont projet » | c'est le propriétaire du projet qui règle la grille de son projet |
| RC-17 [D] (même fichier, l. 84) | « le propriétaire seul », changement de propriétaire prévu | même contrôle « propriétaire ou administrateur » pour la grille |
| RC-4, RC-21, RC-23 [D] (l. 17, 121, 128) | PMO ou DSI lisent tout ; N+1 en lecture seule sur les projets de son équipe | inchangés ; cohabitation au § 3.5 |
| RC-6 [D] (l. 19) | « les utilisateurs ou acteur n'auront pas accès on restreint le périmètre » | les comptes sont des chefs de projet, le PMO, la DSI : le modèle « Intervenant » d'octobre perd son premier usage |
| D-31 [D] (`DECISIONS.md` l. 39) | tout compte actif crée un projet et en devient propriétaire | la tranche G1c (« créateur responsable ») n'a plus d'objet |
| UC08-SIMPLIFIER [D] (l. 470) | « je bouche toutes les fuites » reste valable | LST avant tout branchement |
| Q-UC08-COUT [D] (l. 610) | grille « Aucun / Voir / Modifier / "seulement ce qui le concerne", 9 modèles », 32 à 49 h | base du chiffrage seulement (fiche, l. 41) ; son contenu est remplacé par D-274 (1) |
| REV-DR-8 [D] (l. 533) | « Pour modifier, il faut voir », partout | chaque niveau comprend le précédent |
| REV-PI-1, REV-RE-1 [D] (l. 563, 553) | « Valider » : jalon, clôture, réouverture ; accepter une proposition | contenu du niveau « Valider » (§ 3.2) |

### 1.2 Ce qui existe déjà à la tête [V]

| N° | Constat | Preuve |
|---|---|---|
| 1 | **Partage simple** : trois rôles système à identifiants fixes, Lecture, Modification, Propriétaire | `src/core/access/sharing.ts` l. 10-14, 36-40 ; lignes insérées par la migration `access.0003_sharing_roles`, `src/backend/modules/access/migrations.ts` l. 77-107 |
| 2 | `access.shareProject` donne, change ou retire Lecture ou Modification ; jamais le propriétaire | contrat `src/core/contracts/api/access.ts` l. 522-523 ; service `src/backend/modules/access/service.ts` l. 5294-5307 |
| 3 | Contrôle « propriétaire du projet ou administrateur », en plus du catalogue | `assertSharingCaller`, `service.ts` l. 5195-5210 ; catalogue : trois méthodes d'administration à cible projet, `src/core/access/catalog.ts` l. 1199-1201 |
| 4 | Le créateur d'un projet en devient propriétaire ; créer un projet est permis à tout compte actif | `afterProjectCreate`, `src/backend/modules/access/index.ts` l. 158 ; `grantCreatorOwnership`, `service.ts` l. 5245-5250 ; `anyAccount`, `catalog.ts` l. 226 |
| 5 | **N+1** : lecture dérivée, calculée à la décision, jamais enregistrée ; elle naît de **toute** attribution limitée à un projet, quel que soit le rôle | `derivedReads`, `sharing.ts` l. 124-137 (l. 127 : seule la portée est regardée) ; `decision.ts` l. 184-200 ; colonne `manager_id`, migration `access.0004_manager`, `migrations.ts` l. 109-116 |
| 6 | **PMO « lit tout »** : rôle système Lecture attribué sur tout l'espace | `src/renderer/features/access/MembersPage.tsx` l. 552 |
| 7 | **Cinq préréglages**, aide seulement, copiés dans un rôle libre ; le Valideur saisit ses temps (D-261) | `src/core/access/presets.ts` l. 26-78 (l. 67-69) ; essai `tests/unit/access.test.ts` l. 364-365 |
| 8 | L'écran « Membres et rôles » garde un onglet « Rôles » avec l'éditeur de permissions (capacité, portée, règle) | `MembersPage.tsx` l. 722-799, 987 ; l'onglet « Partage » d'un projet ne montre que Lecture et Modification : `SharingTab.tsx` l. 2-3, 76 |
| 9 | **LIRE** (« pour modifier, il faut voir ») intégrée | `service.ts` l. 1153-1196 ; refus `readRequiredMessage`, l. 188-190 |
| 10 | **HIST** intégrée (l'historique suit la lecture de l'élément) | `filterHistoryEvents`, `service.ts` l. 2809 ; port du Journal, `src/core/access/history-module-rule.ts` |
| 11 | **BLANC** et **PIL-V** intégrées : décider un jalon, clôturer, prendre une référence exigent de voir tout le projet | `authorizeServiceWrite`, `service.ts` l. 868 ; `FULL_VIEW_WRITES`, l. 619-626 ; refus l. 1258-1266 ; `readsWholeProject`, l. 2336-2344 |
| 12 | **LST non faite** : `filterResult` filtre `meetings.list`, `proposals.list`, `documents.list`, pas `items.list` ni `links.list` | `service.ts` l. 1477 (fonction), cas l. 1596, 1603, 1611 ; `grep "case 'items.list'"` : aucun résultat ; fiche, inventaire n° 9 (étape 1b) |
| 13 | **Catalogue** : 666 méthodes (304 en octobre), 571 précisées, 95 « toujours permises », 0 sous la règle par défaut ; 30 groupes | sonde `dump-rules` (§ 6) ; `catalog.ts` l. 68-99 ; plafond des « toujours permises » **atteint** : `tests/unit/access.test.ts` l. 196 (`<= 95`) |
| 14 | Les modules ajoutés depuis octobre n'ont créé que trois groupes (`communications`, `checklist`, `workcal`) ; les autres rangent leurs méthodes dans les groupes existants (sondages, analyses, météo, colonnes du tableau : `projects` ; cartes, commentaires, étiquettes, temps saisis : `items` ; visa des temps, ressources, achats : `finance`) | `catalog.ts`, blocs nommés l. 476-478, 531-542, 951-992, 994-1124, 1205-1239 ; sonde (§ 3.3) |
| 15 | **Réception d'un projet sur un poste** : `entire` dès que « Lire un projet » est accordé sans règle sur l'espace ou le projet ; `partial` : copies **en lecture seule** | `src/backend/modules/access/reach.ts` l. 5-11 ; contrat, `api/access.ts` l. 38-46 ; garde du noyau « copie reçue, en lecture seule », `src/backend/modules/core/handlers.ts` l. 134 |
| 16 | Le service des droits lit déjà la méthode d'un projet pour connaître les traits d'un type | `readsElement`, `service.ts` l. 984-994 |
| 17 | Ports des réunions : `guestsOf`, `guestDocument` ; pas de `participantsOf` | `src/backend/modules/types.ts` l. 475-484 |
| 18 | Dans le service, tout niveau autre que `read` devient Modification | `service.ts` l. 5304 (`p.level === 'read' ? … : SHARING_ROLE_IDS.write`) — d'où la garde obligatoire du gestionnaire en G0 (§ 2.3.3, mutation m6) |
| 19 | Inventaire des écritures pour le dossier de récupération : `access.shareProject` classée `none()` | `src/backend/modules/sync/recovery-fields.ts` l. 315 ; essai `tests/integration/recovery-fields-inventory.test.ts` |
| 20 | La liste des méthodes à `equivalentTo` est figée par un essai | `tests/unit/access.test.ts` l. 44-56 |

### 1.3 Ce que la v19.3 prévoyait et qui a changé

| Sujet de la v19.3 | État à la tête | Suite proposée |
|---|---|---|
| Contrat G0 d'octobre (types `AccessGrid`, `ACCESS_GRID_LINES`, `CONCERNS_RULE`…) | **jamais intégré** [V : `grep AccessGrid src` : aucun résultat]. Un patch de 277 lignes est gardé sur la branche en pause `claude/chantier-uc08-visibilite` (`d705ade1`, « PAUSE (non livré) », `docs/conception/propositions-2026-10-17/pause-2026-10-25/g0-contrat-access.patch` et son essai) ; cette branche n'a pas d'ancêtre commun avec la tête [V : `git diff HEAD...FETCH_HEAD` : « no merge base »] | relu ; sa structure est reprise (enveloppe `format` et `version`, schéma strict, lecture d'une grille enregistrée qui rend `null`), son contenu est remplacé (§ 2) |
| Grille portée par un **rôle** (`access.setRoleGrid`), rôles attribués par l'administrateur | l'accès à un projet se donne par le **partage** (constats 1 à 4), par le propriétaire du projet | grille portée par l'accès d'un compte à un projet (§ 2.2) [P] |
| « Créer un projet » : ligne de la grille, `createScope`, `access.setCreatorRole`, tranche G1c | sans objet : D-31, constat 4 ; le registre le dit déjà (« `uc08-G1c` (retirée, remplacée par P1a, close) », annonce du 2026-11-16 dans la fiche UC08) | retirée |
| Trois niveaux, case « valider » à part, case « le concerne » | D-274 (1) : quatre niveaux, un par sujet | § 2.1 ; « le concerne » : question 2 |
| Neuf modèles créés à l'activation de l'équipe | cinq préréglages, non montrés dans le partage (constats 7, 8) ; RC-6 | question 3 ; rien en v1 [P] |
| Mode personnalisation (`access.setGridLines` : lignes réglables par l'administrateur) | absent ; D-274 (1) ne le demande pas | hors v1 [P] ; lignes fixes au contrat |
| Conversion des rôles existants (`access.previewRoleConversion`, G3) | aucun rôle n'a de grille ; aucun espace réel diffusé [H, fiche, inventaire n° 2] | sans objet en v1 [P] : un rôle libre reste un rôle libre |
| Lignes d'espace (`comptes`, `sauvegardes`, `reglages`, `methodes`, `modeles`, `portefeuille`, `extensions`, `creer-projet`) | l'administration reste à l'administrateur ; le reste de l'espace suit « lit tout » (RC-4) | hors de la grille d'un projet [P] |
| Stockage dans `access_settings`, « aucune colonne ni migration » | la prémisse a changé : P1b a ajouté une colonne à une table répliquée (constat 5) | colonne `grid` de `access_assignments` (§ 2.2) [P] |
| Port `participantsOf`, port `concerns` | absents (constat 17) | pas de port en G0 ; viendraient avec « le concerne » si la question 2 dit oui |
| `load()` l. 566, `filterHistoryEvents` l. 2152, 54 lectures de `load()` | `load()` l. 817 ; `filterHistoryEvents` l. 2809 ; `service.ts` fait 5 461 lignes | le relevé site par site est refait par G1b sur la tête de son lancement |
| LIRE, HIST, BLANC, PIL-V, REGEN, ACCEPT « en relecture » ou « prêtes » | intégrées (constats 9 à 11) | acquises |
| LST « prête dès l'intégration de LIRE et HIST » | non faite (constat 12) ; étape 1b de la fiche, « 14 fichiers, environ 1 600 lignes à refaire » | préalable de G1b |
| RJ (`meetings.rejectProposal` en `moduleEntity()`) | non faite : `catalog.ts` l. 352-353, cible `entity()` | hors de la chaîne de la grille ; en file, une ligne |
| PW (`partial-write.ts` réduit) | `partialWriteRule` toujours sans appelant [V : `grep -rn partialWriteRule src` : le seul fichier `partial-write.ts`] | inchangée, hors chaîne |
| G1r-b (réception selon la grille pour tous les rôles), après « l'écriture depuis une copie » de SD | SD arrêté (RC-3 : « on stop pour le moment ») | la part « accès personnalisé » passe dans G1b (§ 3.6) ; le reste est reporté [O] |

## 2. Contrat G0

### 2.1 Lequel fait foi : les quatre niveaux de D-274 (1), pas le contrat de la v19.3

**Choix [P] : D-274 (1) fait foi.** Le contrat porte quatre niveaux ordonnés dans **une seule valeur par sujet** :
`'none' | 'view' | 'edit' | 'validate'`. Il n'a ni case `validate` à part, ni case `concerns`.

Pourquoi :

1. **C'est la décision la plus récente du propriétaire, et la seule qui soit mot pour mot** [D] : « Aucun / Voir / Modifier /
   Valider, sujet par sujet » (`DECISIONS.md` l. 282). La fiche le dit (l. 39-41) : la v19.3 est « la base, à recaler » et D-274 (1)
   remplace UC08-SIMPLIFIER pour la grille.
2. **Le contrat de la v19.3 n'a jamais existé dans le produit** [V § 1.3] : validé par la coordination (C-34), sauvegardé en patch,
   puis mis en pause le 2026-10-25, jour du recadrage (« on a surement plus besoin de droit », RC-2). Aucune donnée, aucun poste,
   aucun essai de la tête n'en dépend : le remplacer ne casse rien.
3. **Les deux ne disent pas la même chose** : la v19.3 a trois niveaux (`none`, `view`, `edit`) et deux cases indépendantes
   (`validate`, `concerns`), donc six états par ligne (dont « Voir et valider sans modifier », « Modifier ce qui le concerne ») ;
   D-274 (1) en a quatre, en échelle. Écrire le contrat d'octobre reviendrait à décider à la place du propriétaire que « le
   concerne » et « valider sans modifier » existent. La fiche demande de les lui poser : questions 1 et 2.
4. **Une valeur par case est le format le plus simple à relire et à refuser** : toute autre forme (objet, case en plus) est refusée
   par le schéma (essai « une case est un niveau, jamais un objet »).

Ce qui est **gardé** de la v19.3 [P] : l'enveloppe `format` et `version` ; le schéma strict ; « ce qui n'est pas compris n'accorde
rien » ; la grille jamais développée en permissions enregistrées (N2) ; les familles E, L, K et « un type, une ligne » ; le
resserrement ; la délégation sans élévation ; l'instantané des places ; LST en préalable.

**Si le propriétaire répond autrement aux questions 1 ou 2**, le contrat s'étend sans se casser : « valider sans modifier » est
un cinquième niveau ajouté à la liste ; « le concerne » est une
propriété sœur de `cells` (`concerns: [sujets]`). Dans les deux cas, une version qui ne connaît pas l'ajout refuse la grille et
n'accorde rien (essais du § 2.3.4 : `concerns` et un niveau inconnu rendent `null`). En attendant, « voir tout et valider sans
modifier » reste possible comme aujourd'hui, hors grille, par le préréglage Valideur (§ 3.5, C10).

### 2.2 La forme : un troisième niveau du partage, porté par l'accès d'un compte à un projet [P]

| Question de forme | Choix | Raison | Écarté |
|---|---|---|---|
| Qui porte la grille ? | l'**accès d'un compte à un projet** (`AccessAssignment.grid`, rôle système « Partage : Personnalisé ») | RC-16 : chacun « gère les droits de son projet » ; l'accès à un projet se donne déjà ainsi (constats 1 à 4) | grille portée par un rôle (`setRoleGrid`, v19.3) : demande l'administrateur pour chaque cas, et une conversion des rôles |
| Par quelle méthode ? | `access.shareProject`, **étendue** : `level: 'custom'` et `grid` | même contrôle (`assertSharingCaller`), même droit du rôle Propriétaire, même classement de récupération, **aucune entrée au catalogue**, aucun « toujours permise » (plafond 95 atteint, constat 13) | méthode nouvelle `access.setProjectGrid` : le rôle Propriétaire enregistré ne la détient pas (ses trois capacités sont gelées par la migration `access.0003`, `migrations.ts` l. 93) ; il faudrait réécrire une ligne répliquée, ou une équivalence `equivalentTo`, réservée au rejeu et figée par un essai (constat 20) |
| Où sont les lignes ? | clés et bornes au contrat (le schéma en a besoin) ; libellés et traits dans `src/core/access/domains.ts` | le contrat n'importe pas `core/access` ; l'écran et le service lisent la même constante | lignes réglables par l'administrateur (`setGridLines`) : hors v1 |
| Où est la grille enregistrée ? | colonne `grid` de `access_assignments` (texte JSON), posée par G1b | pas de grille orpheline ; précédent `manager_id` (constat 5) | `access_settings`, clé `role_grid:<id>` (v19.3) : nettoyage à chaque retrait, clé orpheline à ignorer |
| Comment le compte lit-il sa propre grille ? | champ additif du résultat d'`access.myPermissions`, **en tête de T2a**, pas en G0 | un seul titulaire du contrat à la fois ; G0 reste ce qui est vérifié ici | méthode nouvelle « toujours permise » : plafond |
| Que fait G0 de `custom` ? | le gestionnaire répond `UNSUPPORTED`, rien n'est écrit | sans garde, le service ferait de `custom` une **Modification** (constat 18) | laisser passer : élévation |

### 2.3 Texte exact

Les blocs ci-dessous sont copiés par un script depuis la copie vérifiée (§ 2.5) ; les empreintes des fichiers obtenus sont au
§ 2.5. Les deux fichiers modifiés sont donnés en différences au format de `git diff` (applicables par `git apply` sur
`15fd9b9be` : `git apply --check` rend 0 [V]) ; les trois fichiers nouveaux sont donnés en entier.

#### 2.3.1 `src/core/contracts/api/access.ts` (additif)

Trois ajouts : le champ `grid` d'une attribution ; le champ `gridShares` de la liste des accès et la section de la grille ; les
paramètres de `access.shareProject`. Rien n'est retiré ; `ProjectAccessLevel` et `ProjectShareEntry` ne changent pas (aucun écran
ni aucune table à clés exhaustives ne casse : `tsc` de l'écran à 0 erreur).

````diff
diff --git a/src/core/contracts/api/access.ts b/src/core/contracts/api/access.ts
index 9e0eba7..3d3aee3 100644
--- a/src/core/contracts/api/access.ts
+++ b/src/core/contracts/api/access.ts
@@ -110,6 +110,12 @@ export interface AccessAssignment {
   scope: AssignmentScope;
   createdAt: string;
   createdBy: string;
+  /**
+   * Grille d'un **accès personnalisé** à un projet (G0, D-274 (1)) : présente seulement sur l'attribution du rôle système
+   * « Partage : Personnalisé », de portée projet ; absente ou `null` partout ailleurs. Elle n'est jamais développée en
+   * permissions enregistrées : la décision la compile à chaque lecture de l'état (tranche G1b).
+   */
+  grid?: AccessGrid | null | undefined;
 }
 
 /** Préréglage : aide seulement, copié dans un rôle modifiable ; jamais appliqué tel quel. */
@@ -210,6 +216,139 @@ export interface ProjectSharesView {
   candidates: { accountId: string; name: string }[];
   /** Responsables (N+1) qui lisent ce projet en lecture seule parce qu'un membre de leur équipe y a accès (rien à gérer ici). */
   managerReaders: { accountId: string; name: string; viaName: string }[];
+  /**
+   * Accès personnalisés du projet (G0, D-274 (1)) : un compte y figure **au lieu** de figurer dans `shares` ; jamais le
+   * propriétaire. Absent tant que la tranche G1b n'est pas livrée (aucun accès personnalisé ne peut alors exister).
+   */
+  gridShares?: ProjectGridShareEntry[] | undefined;
+}
+
+/* ------------------------------------------------- Grille fine des droits d'un projet (G0 ; D-274 (1)) */
+/*
+ * Décision du propriétaire du 2026-11-27 (D-274 (1)) : « Construire la grille fine » — Aucun / Voir / Modifier / Valider,
+ * sujet par sujet. Ce contrat ne porte que cela : quatre niveaux ordonnés, une case par sujet, pour **un compte sur un
+ * projet**. La grille s'ajoute au partage simple (RC-16) comme un troisième choix, « Personnalisé », à côté de Lecture et
+ * de Modification ; elle se règle par la même méthode (`access.shareProject`) et sous le même contrôle (propriétaire du
+ * projet ou administrateur, RC-17).
+ *
+ * Hors de ce contrat, volontairement (questions posées au propriétaire ; ajouts possibles sans rien casser) : la case
+ * « seulement ce qui le concerne », les modèles tout faits, une grille sur tout l'espace, des lignes réglables.
+ */
+
+/** Niveaux d'une case, du plus étroit au plus large : Aucun, Voir, Modifier, Valider. Chacun comprend les précédents. */
+export const ACCESS_LEVELS = ['none', 'view', 'edit', 'validate'] as const;
+export type AccessLevel = (typeof ACCESS_LEVELS)[number];
+
+/** Vrai si `level` vaut au moins `wanted` dans l'ordre Aucun < Voir < Modifier < Valider. */
+export function accessLevelAtLeast(level: AccessLevel, wanted: AccessLevel): boolean {
+  return ACCESS_LEVELS.indexOf(level) >= ACCESS_LEVELS.indexOf(wanted);
+}
+
+/** Ligne (sujet) de la grille : sa clé, le niveau d'une case absente (`min`) et le niveau le plus haut qu'elle admet (`max`). */
+export interface AccessGridLineSpec {
+  key: string;
+  min: AccessLevel;
+  max: AccessLevel;
+}
+
+/**
+ * Les seize sujets d'un projet, dans l'ordre d'affichage. Libellés, types d'éléments rattachés et méthodes couvertes :
+ * `src/core/access/domains.ts`. `projet` ne descend pas sous Voir : un accès personnalisé ouvre toujours la fiche du projet.
+ * `historique` s'arrête à Voir ; `enregistrements`, `import` et `ia` à Modifier (rien à valider).
+ */
+export const ACCESS_GRID_LINES = [
+  { key: 'projet', min: 'view', max: 'edit' },
+  { key: 'phases', min: 'none', max: 'validate' },
+  { key: 'actions', min: 'none', max: 'validate' },
+  { key: 'decisions', min: 'none', max: 'validate' },
+  { key: 'risques', min: 'none', max: 'validate' },
+  { key: 'changements', min: 'none', max: 'validate' },
+  { key: 'livrables', min: 'none', max: 'validate' },
+  { key: 'budget', min: 'none', max: 'validate' },
+  { key: 'temps', min: 'none', max: 'validate' },
+  { key: 'reunions', min: 'none', max: 'validate' },
+  { key: 'enregistrements', min: 'none', max: 'edit' },
+  { key: 'documents', min: 'none', max: 'validate' },
+  { key: 'autres', min: 'none', max: 'validate' },
+  { key: 'historique', min: 'none', max: 'view' },
+  { key: 'import', min: 'none', max: 'edit' },
+  { key: 'ia', min: 'none', max: 'edit' },
+] as const satisfies readonly AccessGridLineSpec[];
+export type AccessGridLineKey = (typeof ACCESS_GRID_LINES)[number]['key'];
+
+export const ACCESS_GRID_FORMAT = 'project-os/access-grid';
+export const ACCESS_GRID_VERSION = 1;
+
+/** Grille d'un accès personnalisé : un niveau par sujet. Une case absente vaut le `min` de sa ligne (Aucun, sauf `projet`). */
+export interface AccessGrid {
+  format: typeof ACCESS_GRID_FORMAT;
+  version: typeof ACCESS_GRID_VERSION;
+  cells: Partial<Record<AccessGridLineKey, AccessLevel>>;
+}
+
+/** Niveau d'un sujet dans une grille : la case, sinon le `min` de la ligne. */
+export function accessGridLevel(grid: AccessGrid, line: AccessGridLineKey): AccessLevel {
+  return grid.cells[line] ?? ACCESS_GRID_LINES.find((l) => l.key === line)!.min;
+}
+
+/** Accès personnalisé d'un compte à un projet, tel que la liste des accès le montre. */
+export interface ProjectGridShareEntry {
+  accountId: string;
+  name: string;
+  /** Faux : compte désactivé (son accès est conservé mais il ne peut plus agir). */
+  active: boolean;
+  grid: AccessGrid;
+}
+
+/**
+ * Schéma d'écriture d'une grille, strict : autre format, `version` différente de 1, propriété ou ligne inconnue, niveau
+ * hors liste, niveau sous le `min` ou au-dessus du `max` de sa ligne, `enregistrements` plus haut que `reunions` — refusés.
+ */
+export const accessGridSchema: z.ZodType<AccessGrid> = z
+  .unknown()
+  .superRefine((raw, ctx) => {
+    const cells = raw !== null && typeof raw === 'object' ? (raw as { cells?: unknown }).cells : undefined;
+    if (cells === null || typeof cells !== 'object' || Array.isArray(cells)) return;
+    for (const lineKey of Object.keys(cells)) {
+      if (!ACCESS_GRID_LINES.some((l) => l.key === lineKey)) ctx.addIssue({ code: 'custom', path: ['cells', lineKey], message: `Sujet inconnu de la grille : « ${lineKey} ».` });
+    }
+  })
+  .pipe(
+    z
+      .strictObject({
+        format: z.literal(ACCESS_GRID_FORMAT),
+        version: z.literal(ACCESS_GRID_VERSION),
+        cells: z.partialRecord(z.enum(ACCESS_GRID_LINES.map((l) => l.key)), z.enum(ACCESS_LEVELS)),
+      })
+      .superRefine((grid, ctx) => {
+        for (const line of ACCESS_GRID_LINES) {
+          const level = grid.cells[line.key];
+          if (level === undefined) continue;
+          if (!accessLevelAtLeast(level, line.min)) ctx.addIssue({ code: 'custom', path: ['cells', line.key], message: `Le sujet « ${line.key} » ne descend pas sous « ${line.min} ».` });
+          if (!accessLevelAtLeast(line.max, level)) ctx.addIssue({ code: 'custom', path: ['cells', line.key], message: `Le sujet « ${line.key} » ne dépasse pas « ${line.max} ».` });
+        }
+        const recordings = grid.cells.enregistrements ?? 'none';
+        if (!accessLevelAtLeast(grid.cells.reunions ?? 'none', recordings)) {
+          ctx.addIssue({ code: 'custom', path: ['cells', 'enregistrements'], message: 'Les enregistrements suivent les réunions : leur niveau ne dépasse pas celui des réunions.' });
+        }
+      }),
+  );
+
+/**
+ * Règle de lecture d'une grille enregistrée (colonne `access_assignments.grid`, texte JSON ; tranche G1b) : tout ce que
+ * `accessGridSchema` refuse — texte illisible, autre version, sujet inconnu écrit par une version plus récente — rend
+ * `null`. Une grille `null` n'accorde **rien** : jamais plus de droits pour un poste ou un point qui ne la comprend pas.
+ */
+export function parseStoredAccessGrid(value: string | null | undefined): AccessGrid | null {
+  if (typeof value !== 'string') return null;
+  let raw: unknown;
+  try {
+    raw = JSON.parse(value);
+  } catch {
+    return null;
+  }
+  const parsed = accessGridSchema.safeParse(raw);
+  return parsed.success ? parsed.data : null;
 }
 
 /** Projet dont le propriétaire n'est plus actif (compte désactivé ou disparu), ou qui n'en a aucun : à transférer par l'administrateur. */
@@ -519,8 +658,15 @@ export const accessParams = {
   'access.projectShares': z.strictObject({ projectId: idSchema }),
   /** Projets sans propriétaire actif (administrateur) : de quoi appeler `access.transferProjectOwner`. */
   'access.ownerlessProjects': noParams,
-  /** Donne, change ou retire (`none`) l'accès Lecture ou Modification d'un compte à un projet ; jamais le propriétaire. */
-  'access.shareProject': z.strictObject({ projectId: idSchema, accountId: idSchema, level: z.enum(['read', 'write', 'none']) }),
+  /**
+   * Donne, change ou retire (`none`) l'accès d'un compte à un projet ; jamais le propriétaire. `read` : Lecture ; `write` :
+   * Modification ; `custom` (G0, D-274 (1)) : accès personnalisé, avec sa grille (`grid`), qui remplace Lecture ou
+   * Modification. `grid` est exigée avec `custom` et refusée avec tout autre niveau. Tant que la tranche G1b n'est pas
+   * livrée, `custom` répond `UNSUPPORTED`.
+   */
+  'access.shareProject': z
+    .strictObject({ projectId: idSchema, accountId: idSchema, level: z.enum(['read', 'write', 'none', 'custom']), grid: accessGridSchema.optional() })
+    .refine((p) => (p.level === 'custom') === (p.grid !== undefined), 'Un accès personnalisé demande sa grille ; Lecture, Modification et le retrait n’en portent pas.'),
   /**
    * Change le propriétaire d'un projet (propriétaire du projet ou administrateur) : le motif est obligatoire,
    * l'ancien propriétaire garde Lecture, Modification ou rien (`formerAccess`). Un projet a toujours un propriétaire.
````

#### 2.3.2 `src/core/access/domains.ts` (nouveau, entier)

````ts
/**
 * Sujets de la grille fine des droits (G0 ; D-274 (1) du propriétaire : « Aucun / Voir / Modifier / Valider, sujet par
 * sujet »). Les clés, les bornes et le format sont au contrat (`src/core/contracts/api/access.ts`) ; ce fichier dit ce que
 * chaque sujet **veut dire** : son libellé, les types d'éléments qui lui sont rattachés, ce que « Valider » y ajoute. La
 * place de chaque méthode du catalogue (une seule ligne, un seul niveau) s'y ajoute à la tranche G1a, avec son instantané.
 * Logique pure : aucune dépendance au backend ni à l'interface.
 */
import type { AccessGridLineKey, AccessLevel } from '../contracts/api/access';
import { ACCESS_GRID_LINES } from '../contracts/api/access';
import type { Trait } from '../contracts/method';

/** Mots montrés à l'écran pour les quatre niveaux (ceux de la décision D-274 (1)). */
export const ACCESS_LEVEL_LABELS: Readonly<Record<AccessLevel, string>> = { none: 'Aucun', view: 'Voir', edit: 'Modifier', validate: 'Valider' };

export interface GridLineDomain {
  label: string;
  /** Ce que le sujet recouvre, en une phrase montrée sous le libellé. */
  summary: string;
  /** Trait des types d'éléments rattachés à cette ligne par la méthode du projet ; absent : ligne sans type d'élément propre. */
  trait?: Trait;
  /** Ce que « Valider » ajoute à « Modifier » sur cette ligne ; absent : la ligne s'arrête plus bas. */
  validates?: string;
}

export const GRID_LINE_DOMAINS: Readonly<Record<AccessGridLineKey, GridLineDomain>> = {
  projet: { label: 'Fiche et pilotage du projet', summary: 'La fiche du projet, sa météo et ses points d’avancement, ses communications, ses analyses, ses sondages, les réglages de son tableau.' },
  phases: { label: 'Étapes, jalons et références', summary: 'Les étapes, les jalons et les références du projet.', trait: 'milestone', validates: 'décider un jalon, prendre une référence, clôturer ou rouvrir le projet' },
  actions: { label: 'Actions et tâches', summary: 'Les actions et les tâches, leurs cartes, commentaires, listes à cocher et pièces jointes.', trait: 'action', validates: 'accepter ou rejeter une proposition' },
  decisions: { label: 'Décisions', summary: 'Le registre des décisions.', trait: 'decision', validates: 'accepter ou rejeter une proposition' },
  risques: { label: 'Risques', summary: 'Le registre des risques.', trait: 'risk', validates: 'accepter ou rejeter une proposition' },
  changements: { label: 'Demandes de changement', summary: 'Les demandes de changement.', trait: 'change', validates: 'accepter ou rejeter une proposition' },
  livrables: { label: 'Livrables', summary: 'Les livrables et leur recette.', trait: 'deliverable', validates: 'accepter ou rejeter une proposition' },
  budget: { label: 'Budget et achats', summary: 'Les lignes du budget, les achats, les totaux et leur export.', trait: 'cost', validates: 'accepter ou rejeter une proposition' },
  temps: { label: 'Temps passés et charge', summary: 'Les temps saisis par l’équipe, les affectations, la charge et les capacités.', validates: 'viser ou refuser les temps d’une autre personne, régler la validation des temps' },
  reunions: { label: 'Réunions', summary: 'Les réunions, leur ordre du jour et leurs comptes rendus.', trait: 'meeting', validates: 'publier un compte rendu, accepter ou rejeter une proposition de réunion' },
  enregistrements: { label: 'Enregistrements et transcriptions', summary: 'Les enregistrements des réunions et leurs transcriptions ; ne dépasse jamais le niveau des réunions.' },
  documents: { label: 'Documents', summary: 'Les documents du projet, leurs versions et leurs exports.', trait: 'document', validates: 'accepter ou rejeter une proposition' },
  autres: { label: 'Autres éléments', summary: 'Les éléments dont le type ne relève d’aucun autre sujet.', validates: 'accepter ou rejeter une proposition' },
  historique: { label: 'Historique', summary: 'L’historique du projet, réduit à ce que le compte lit.' },
  import: { label: 'Importer et connecteurs', summary: 'Les imports de fichiers et les connexions du projet.' },
  ia: { label: 'Utilisation de l’IA', summary: 'Les demandes à un assistant sur ce projet.' },
};

/**
 * Un type, une ligne : la première ligne de cet ordre dont le type porte le trait ; sinon « Autres éléments ». L'ordre est
 * celui de la conception validée en octobre (réunions, documents, décisions, actions, risques, budget), complété par les
 * traits apparus depuis.
 */
export const GRID_ELEMENT_LINE_ORDER = ['reunions', 'documents', 'decisions', 'actions', 'risques', 'budget', 'changements', 'livrables', 'phases'] as const satisfies readonly AccessGridLineKey[];

/** Ligne de la grille d'un type d'élément, d'après ses traits. */
export function gridLineOfTraits(traits: readonly string[]): AccessGridLineKey {
  for (const key of GRID_ELEMENT_LINE_ORDER) {
    const trait = GRID_LINE_DOMAINS[key].trait;
    if (trait && traits.includes(trait)) return key;
  }
  return 'autres';
}

/** Lignes dans l'ordre d'affichage, avec leurs bornes et leur sens. */
export const GRID_LINES = ACCESS_GRID_LINES.map((line) => ({ ...line, ...GRID_LINE_DOMAINS[line.key] }));
````

G0 ne l'ajoute pas à `src/core/access/index.ts` (fichier hors de la liste de la fiche) : G1a le fait avec `grid.ts`.

#### 2.3.3 `src/backend/modules/access/index.ts` (garde `UNSUPPORTED`)

````diff
diff --git a/src/backend/modules/access/index.ts b/src/backend/modules/access/index.ts
index bf5ab42..cdcefb0 100644
--- a/src/backend/modules/access/index.ts
+++ b/src/backend/modules/access/index.ts
@@ -95,7 +95,11 @@ function createAccessHandlers(ctx: ModuleContext): Handlers<keyof AccessApi & st
     'access.projectReaderCount': (p) => svc().projectReaderCount(p.projectId),
     'access.projectShares': (p) => svc().projectShares(p.projectId),
     'access.ownerlessProjects': () => svc().ownerlessProjects(),
-    'access.shareProject': (p) => svc().shareProject(p),
+    'access.shareProject': (p) => {
+      // G0 (D-274 (1)) : l'accès personnalisé est déclaré au contrat ; la tranche G1b le construit. D'ici là, refus net, rien d'écrit.
+      if (p.level === 'custom') throw new PosError('UNSUPPORTED', 'L’accès personnalisé (grille des droits) n’est pas encore disponible dans cette version.');
+      return svc().shareProject({ projectId: p.projectId, accountId: p.accountId, level: p.level });
+    },
     'access.transferProjectOwner': (p) => svc().transferProjectOwner(p),
   };
 }
````

`Handlers<keyof AccessApi>` reste exhaustif ; la garde est obligatoire au typage (mutation m1 : sans elle, `tsc` est rouge) et à
l'exécution (mutation m6 : avec un transtypage, Paul recevrait Modification ; l'essai d'intégration est rouge).

#### 2.3.4 Essais qui figent le contrat et le catalogue (nouveaux, entiers)

`tests/unit/equipe-droits-g0-contrat.test.ts` :

````ts
/**
 * EQUIPE-DROITS, G0 — contrat de la grille fine des droits (D-274 (1) du propriétaire : « Aucun / Voir / Modifier /
 * Valider, sujet par sujet »). Contrat seulement : quatre niveaux ordonnés, seize sujets, schéma strict, règle de lecture
 * d'une grille enregistrée (ce qui n'est pas compris n'accorde rien), paramètres de `access.shareProject`, et ce que G0
 * ne change pas dans le catalogue.
 */
import { describe, expect, it } from 'vitest';
import {
  ACCESS_GRID_FORMAT,
  ACCESS_GRID_LINES,
  ACCESS_LEVELS,
  accessGridLevel,
  accessGridSchema,
  accessLevelAtLeast,
  accessParams,
  parseStoredAccessGrid,
  type AccessAssignment,
  type AccessGrid,
  type ProjectSharesView,
} from '../../src/core/contracts/api/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { TRAITS } from '../../src/core/contracts/method';
import { buildRules } from '../../src/core/access';
import { ACCESS_LEVEL_LABELS, GRID_ELEMENT_LINE_ORDER, GRID_LINES, GRID_LINE_DOMAINS, gridLineOfTraits } from '../../src/core/access/domains';

const grid = (cells: Record<string, unknown>, extra: Record<string, unknown> = {}): unknown => ({ format: ACCESS_GRID_FORMAT, version: 1, cells, ...extra });
const ok = (g: unknown) => accessGridSchema.safeParse(g).success;
const P = '01JD0000000000000000000001';
const A = '01JD0000000000000000000002';

/** Paul aide Marc sur le budget d'Alpha : il voit les actions, tient le budget, vise les temps, ne voit rien d'autre. */
const PAUL: AccessGrid = { format: 'project-os/access-grid', version: 1, cells: { actions: 'view', budget: 'edit', temps: 'validate' } };

describe('G0 : quatre niveaux, seize sujets', () => {
  it('les quatre niveaux de la décision, dans l’ordre ; chacun comprend les précédents', () => {
    expect(ACCESS_LEVELS).toEqual(['none', 'view', 'edit', 'validate']);
    expect(ACCESS_LEVEL_LABELS).toEqual({ none: 'Aucun', view: 'Voir', edit: 'Modifier', validate: 'Valider' });
    for (const [i, a] of ACCESS_LEVELS.entries()) for (const [j, b] of ACCESS_LEVELS.entries()) expect(accessLevelAtLeast(a, b), `${a} ≥ ${b}`).toBe(i >= j);
  });

  it('seize sujets, clés uniques, bornes cohérentes ; chaque sujet a son libellé', () => {
    const keys = ACCESS_GRID_LINES.map((l) => l.key);
    expect(keys).toEqual(['projet', 'phases', 'actions', 'decisions', 'risques', 'changements', 'livrables', 'budget', 'temps', 'reunions', 'enregistrements', 'documents', 'autres', 'historique', 'import', 'ia']);
    expect(new Set(keys).size).toBe(keys.length);
    for (const l of ACCESS_GRID_LINES) expect(accessLevelAtLeast(l.max, l.min), l.key).toBe(true);
    expect(Object.keys(GRID_LINE_DOMAINS).sort()).toEqual([...keys].sort());
    expect(GRID_LINES.map((l) => l.key)).toEqual(keys);
    for (const l of GRID_LINES) expect(l.label.length > 0 && l.summary.length > 0, l.key).toBe(true);
    // Seule la fiche du projet ne descend pas sous Voir ; « Valider » n'existe que là où il y a quelque chose à valider.
    expect(ACCESS_GRID_LINES.filter((l) => l.min !== 'none').map((l) => [l.key, l.min])).toEqual([['projet', 'view']]);
    expect(ACCESS_GRID_LINES.filter((l) => l.max !== 'validate').map((l) => [l.key, l.max])).toEqual([['projet', 'edit'], ['enregistrements', 'edit'], ['historique', 'view'], ['import', 'edit'], ['ia', 'edit']]);
    expect(GRID_LINES.filter((l) => l.validates !== undefined).map((l) => l.key)).toEqual(ACCESS_GRID_LINES.filter((l) => l.max === 'validate').map((l) => l.key));
  });

  it('un type, une ligne : chaque trait de la méthode a sa ligne ; sans trait connu, « Autres éléments »', () => {
    const lineOf = Object.fromEntries(TRAITS.map((t) => [t, gridLineOfTraits([t])]));
    expect(lineOf).toEqual({ action: 'actions', decision: 'decisions', meeting: 'reunions', risk: 'risques', milestone: 'phases', deliverable: 'livrables', change: 'changements', cost: 'budget', document: 'documents' });
    expect(gridLineOfTraits([])).toBe('autres');
    expect(gridLineOfTraits(['inconnu'])).toBe('autres');
    // Plusieurs traits : la première ligne de l'ordre l'emporte, quel que soit l'ordre des traits du type.
    expect(gridLineOfTraits(['action', 'meeting'])).toBe('reunions');
    expect(gridLineOfTraits(['cost', 'action'])).toBe('actions');
    expect(gridLineOfTraits(['milestone', 'deliverable'])).toBe('livrables');
    expect(new Set(GRID_ELEMENT_LINE_ORDER).size).toBe(TRAITS.length);
  });
});

describe('G0 : schéma d’écriture de la grille (strict)', () => {
  it('grilles valides : Paul (budget et temps), tout à Valider, grille sans case', () => {
    expect(ok(PAUL)).toBe(true);
    expect(ok(grid(Object.fromEntries(ACCESS_GRID_LINES.map((l) => [l.key, l.max]))))).toBe(true);
    expect(ok(grid({}))).toBe(true);
    expect(ok(grid({ actions: 'none', projet: 'view' }))).toBe(true);
  });

  it('autre format, autre version, propriété inconnue : refus', () => {
    for (const bad of [grid({}, { version: 2 }), grid({}, { version: 0 }), grid({}, { version: '1' }), { format: ACCESS_GRID_FORMAT, cells: {} }, grid({}, { format: 'project-os/method' }), grid({}, { concerns: ['actions'] }), grid([] as never), null, 'grille', 3]) {
      expect(ok(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it('sujet inconnu refusé à l’écriture, avec son nom', () => {
    for (const unknown of ['comptes', 'sauvegardes', 'methodes', 'portefeuille', 'Projet', ' projet', 'reunion', '__proto__', 'toString', 'constructor', '']) {
      expect(ok(JSON.parse(JSON.stringify(grid({})).replace('"cells":{}', `"cells":{${JSON.stringify(unknown)}:"view"}`))), unknown).toBe(false);
    }
    const r = accessGridSchema.safeParse(grid({ actions: 'view', inconnue: 'view' }));
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Sujet inconnu de la grille : « inconnue ».']);
  });

  it('niveau hors liste refusé ; une case est un niveau, jamais un objet (ni « le concerne », ni case à part pour valider)', () => {
    for (const level of ['admin', 'read', 'write', 'owner', 'custom', '', null, 1, true, { level: 'edit' }, { level: 'edit', concerns: true }, { level: 'view', validate: true }]) {
      expect(ok(grid({ actions: level })), JSON.stringify(level)).toBe(false);
    }
  });

  it('bornes de chaque sujet : jamais sous son minimum, jamais au-dessus de son maximum', () => {
    for (const line of ACCESS_GRID_LINES) {
      for (const level of ACCESS_LEVELS) {
        // `enregistrements` dépend de `reunions` : essayé avec les réunions à Valider, la dépendance a son propre cas.
        const cells = line.key === 'enregistrements' ? { reunions: 'validate', [line.key]: level } : { [line.key]: level };
        expect(ok(grid(cells)), `${line.key} = ${level}`).toBe(accessLevelAtLeast(level, line.min) && accessLevelAtLeast(line.max, level));
      }
    }
    expect(ok(grid({ projet: 'none' }))).toBe(false);
    expect(ok(grid({ historique: 'edit' }))).toBe(false);
    expect(ok(grid({ ia: 'validate' }))).toBe(false);
  });

  it('les enregistrements ne dépassent jamais les réunions', () => {
    expect(ok(grid({ enregistrements: 'view' }))).toBe(false);
    expect(ok(grid({ reunions: 'view', enregistrements: 'edit' }))).toBe(false);
    expect(ok(grid({ reunions: 'view', enregistrements: 'view' }))).toBe(true);
    expect(ok(grid({ reunions: 'edit', enregistrements: 'edit' }))).toBe(true);
    expect(ok(grid({ reunions: 'validate', enregistrements: 'none' }))).toBe(true);
  });

  it('niveau d’un sujet : la case, sinon le minimum de la ligne (Aucun partout, Voir pour la fiche du projet)', () => {
    expect(accessGridLevel(PAUL, 'budget')).toBe('edit');
    expect(accessGridLevel(PAUL, 'temps')).toBe('validate');
    expect(accessGridLevel(PAUL, 'risques')).toBe('none');
    expect(accessGridLevel(PAUL, 'projet')).toBe('view');
  });
});

describe('G0 : grille enregistrée — ce qui n’est pas compris n’accorde rien', () => {
  it('une grille valide est relue telle quelle', () => {
    expect(parseStoredAccessGrid(JSON.stringify(PAUL))).toEqual(PAUL);
  });

  it('texte illisible, valeur absente, autre version, sujet ou niveau d’une version plus récente : `null`', () => {
    for (const stored of [null, undefined, '', 'pas du JSON', '[]', 'null', '{}', JSON.stringify(grid({}, { version: 2 })), JSON.stringify(grid({ actions: 'view', futur: 'view' })), JSON.stringify(grid({ actions: 'own' })), JSON.stringify(grid({ actions: 'view' }, { concerns: ['actions'] }))]) {
      expect(parseStoredAccessGrid(stored), String(stored)).toBeNull();
    }
  });
});

describe('G0 : `access.shareProject` et résultats', () => {
  const share = accessParams['access.shareProject'];
  it('Lecture, Modification et retrait inchangés, sans grille ; l’accès personnalisé exige la sienne', () => {
    for (const level of ['read', 'write', 'none']) {
      expect(share.safeParse({ projectId: P, accountId: A, level }).success, level).toBe(true);
      expect(share.safeParse({ projectId: P, accountId: A, level, grid: PAUL }).success, `${level} + grille`).toBe(false);
    }
    expect(share.safeParse({ projectId: P, accountId: A, level: 'custom', grid: PAUL }).success).toBe(true);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'custom' }).success).toBe(false);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'custom', grid: grid({ comptes: 'edit' }) }).success).toBe(false);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'owner' }).success).toBe(false);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'read', autre: 1 }).success).toBe(false);
  });

  it('types de résultat : grille facultative sur une attribution, accès personnalisés facultatifs dans la liste des accès', () => {
    const plain: AccessAssignment = { id: 'a1', accountId: A, roleId: 'systeme-lecture', scope: { kind: 'project', projectId: P }, createdAt: '', createdBy: '' };
    const custom: AccessAssignment = { ...plain, id: 'a2', roleId: 'systeme-personnalise', grid: PAUL };
    const view: ProjectSharesView = { projectId: P, ownerId: null, shares: [], candidates: [], managerReaders: [] };
    const withGrid: ProjectSharesView = { ...view, gridShares: [{ accountId: A, name: 'Paul', active: true, grid: PAUL }] };
    expect([plain.grid ?? null, custom.grid, view.gridShares ?? null, withGrid.gridShares?.[0]?.grid]).toEqual([null, PAUL, null, PAUL]);
  });

  it('catalogue inchangé par G0 : aucune méthode nouvelle, aucune « toujours permise » de plus, mêmes trois méthodes de partage', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    expect(Object.keys(accessParams)).toHaveLength(34);
    expect([...rules.values()].filter((r) => r.status === 'always')).toHaveLength(95);
    expect([...rules.values()].filter((r) => r.status === 'default')).toEqual([]);
    for (const m of ['access.projectShares', 'access.shareProject', 'access.transferProjectOwner']) {
      expect(rules.get(m), m).toMatchObject({ nature: 'admin', group: 'access', status: 'precise', target: { kind: 'project', param: 'projectId' } });
    }
  });
});
````

`tests/integration/equipe-droits-g0-indisponible.test.ts` :

````ts
/**
 * EQUIPE-DROITS, G0 — sur les API réelles : l'accès personnalisé est au contrat, pas encore construit. Le propriétaire
 * d'un projet qui le demande reçoit `UNSUPPORTED` et rien n'est écrit ; Lecture et Modification marchent comme avant ; un
 * compte qui ne gère pas la liste des accès reste refusé par le contrôle d'accès, avant le gestionnaire.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { AccessGrid } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PAUL: AccessGrid = { format: 'project-os/access-grid', version: 1, cells: { actions: 'view', budget: 'edit', temps: 'validate' } };

async function refused(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

describe('G0 : accès personnalisé déclaré, pas encore disponible', () => {
  it('Marc, propriétaire d’Alpha : `custom` répond UNSUPPORTED sans rien écrire ; Lecture et Modification inchangées ; Tom reste refusé', async () => {
    env = testEnv();
    const app = env.makeApp({
      settingsDir: env.settingsDir,
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: env.workspacesDir,
      defaultUserName: 'Nadia',
      modules: BACKEND_MODULES,
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const admin = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const marc = await app.call('access.createAccount', { name: 'Marc' });
    const paul = await app.call('access.createAccount', { name: 'Paul' });
    const tom = await app.call('access.createAccount', { name: 'Tom' });
    await app.call('access.selectAccount', { accountId: marc.id });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'read' });
    const before = await app.call('access.projectShares', { projectId: alpha.id });

    const e = await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'custom', grid: PAUL }), 'UNSUPPORTED');
    expect(e.message).toBe('L’accès personnalisé (grille des droits) n’est pas encore disponible dans cette version.');
    // Un compte qui a déjà Lecture n'est pas touché par la demande refusée.
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'custom', grid: PAUL }), 'UNSUPPORTED');
    expect(await app.call('access.projectShares', { projectId: alpha.id })).toEqual(before);
    expect(before.gridShares).toBeUndefined();

    // Le schéma refuse avant le gestionnaire : grille absente, grille avec Lecture, sujet inconnu.
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'custom' } as never), 'VALIDATION');
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'read', grid: PAUL } as never), 'VALIDATION');
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'custom', grid: { ...PAUL, cells: { comptes: 'edit' } } } as never), 'VALIDATION');

    // Le partage simple marche comme avant.
    const after = await app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'write' });
    expect(after.shares.map((s) => [s.name, s.level]).sort()).toEqual([['Marc', 'owner'], ['Paul', 'write'], ['Tom', 'read']]);

    // Tom (Lecture) ne gère pas la liste : refus du contrôle d'accès, pas « indisponible ».
    await app.call('access.selectAccount', { accountId: tom.id });
    await refused(app.call('access.shareProject', { projectId: alpha.id, accountId: paul.id, level: 'custom', grid: PAUL }), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: admin.id });
    expect((await app.call('access.assignments')).every((a) => a.grid === undefined)).toBe(true);
  });
});
````

### 2.4 Fichiers nommés par la fiche que G0 ne modifie pas, et pourquoi [P]

| Fichier | G0 | Raison |
|---|---|---|
| `src/core/access/catalog.ts` | **aucune ligne** | aucune méthode nouvelle (§ 2.2) : les 666 règles sont inchangées ; l'essai du contrat le fige (34 méthodes `access.*`, 95 « toujours permises », 0 par défaut, trois méthodes de partage d'administration à cible projet). Le libellé d'`access.shareProject` (« Lecture ou Modification ») ne devient faux qu'à G1b, qui le change. |
| `src/backend/modules/types.ts` | **aucune ligne** | aucun port : le service lit déjà la méthode d'un projet (constat 16) ; `participantsOf` ne servait qu'à « le concerne » ; le port du créateur est sans objet (constat 4). |
| `tests/unit/access.test.ts` | **non modifié**, vert | plafond 95 inchangé (l. 196), cinq préréglages inchangés (l. 365), liste `equivalentTo` inchangée (l. 44-56). |
| `src/backend/modules/sync/recovery-fields.ts` | non modifié | `access.shareProject` y reste `none()` (constat 19) ; l'inventaire reste vert. |
| `docs/CONTRACTS.md` | à la coordination | une ligne au journal des contrats (demande 1 de la fiche). |

### 2.5 Vérification sur une copie jetable hors du dépôt [V]

Copie : `git archive HEAD | tar -x -C <bloc-notes>/g0` sur `15fd9b9be`, `node_modules` du dépôt relié par un lien ; le dépôt n'est
pas touché (`git status --short` : vide avant et après). Sorties gardées dans le bloc-notes de la session, dossier `out/`
(éphémère : les lignes utiles sont recopiées ici).

| N° | Commande (dans la copie) | Résultat réel |
|---|---|---|
| 1 | `npx tsc -p tsconfig.node.json`, copie **sans** le contrat (témoin) | `exit=0` (17 s) |
| 2 | `npx tsc -p tsconfig.node.json`, avec le contrat et ses deux essais (`tests` est dans ce projet de compilation) | `exit=0` |
| 3 | `npx tsc -p tsconfig.web.json` (écran) | `exit=0` |
| 4 | `node scripts/check-boundaries.mjs` | « Frontières d’architecture : conformes. », `exit=0` |
| 5 | `npx vitest run tests/unit/access.test.ts tests/unit/equipe-droits-g0-contrat.test.ts tests/unit/partage-projet.test.ts tests/unit/capture-declarations.test.ts tests/unit/contrat-k14.test.ts tests/unit/access-reach.test.ts tests/integration/equipe-droits-g0-indisponible.test.ts tests/integration/partage-projet.test.ts tests/integration/partage-projet-deux-postes.test.ts tests/integration/recovery-fields-inventory.test.ts tests/integration/f3b-garde-inventaire.test.ts tests/integration/access.test.ts tests/integration/access-delegation.test.ts` | « Test Files 13 passed (13) ; Tests 168 passed (168) », `exit=0`. `tests/unit/access.test.ts` (plafond 95) est vert **sans être modifié**. |
| 6 | `npx vitest run` (suite complète, un seul vitest à la fois), 28 min 48 s | « Test Files 9 failed \| 1997 passed \| 5 skipped (2011) ; Tests 21 failed \| 22820 passed \| 2 expected fail \| 198 skipped (23041) », `exit=1` |
| 7 | les 9 fichiers rouges, rejoués sur une **copie témoin sans le contrat** (même archive de `15fd9b9be`) | « Test Files 9 failed (9) ; Tests 21 failed \| 172 passed \| 3 skipped (196) » : **les mêmes 9 fichiers, les mêmes 21 essais** |
| 8 | `git apply --check <patch>` dans le dépôt, sur `15fd9b9be` | `exit=0` ; `git status --short` : vide |
| 9 | les mêmes 9 fichiers, rejoués **dans le dépôt réel** à `15fd9b9be` (sans le contrat ; `build/one` présent) | « Test Files 2 failed \| 7 passed (9) ; Tests 2 failed \| 193 passed \| 1 skipped (196) » |

**Lecture des lignes 6 à 9** [V] : aucun des 9 fichiers rouges ne touche aux droits, et ils sont rouges à l'identique sans le
contrat (ligne 7). Rejoués dans le dépôt réel (ligne 9), **sept sont verts** : leur échec tenait à la copie, parce que
`git archive` n'emporte pas `build/one` (ignoré, `.gitignore` l. 14) et que la copie n'est pas un dépôt git —
`tests/unit/one-wasm-component.test.ts`, `tests/unit/one-wasm-parity.test.ts`, `tests/integration/documents-one.test.ts`,
`tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts`, `tests/unit/formats-matrix.test.ts`,
`tests/unit/formats-excel-production.test.ts`. **Deux restent rouges à la tête elle-même, sans le contrat** :
`tests/unit-web/ui-sombre-clair-identique.test.ts` (« la base est lisible (historique git présent) » : l'historique git de cette
session est partiel [V : `git rev-parse --is-shallow-repository` rend `true`]) et `tests/integration/w4-1-journal-genres-ecran.test.ts` (le libellé `document_review` est dans
`src/backend/modules/backup/audit.ts` et pas dans `src/renderer/features/history/JournalPage.tsx` : demande 4 de la fiche).
**Limite** : la suite complète n'a donc pas été vue verte en entier, ni sur la copie ni à la tête ; tout ce qui touche aux droits
est vert. Les essais e2e (`npm run test:e2e`) n'ont pas été lancés : G0 ne change aucun écran.

**Mutations** (chacune appliquée à la copie, puis retirée ; fichiers rétablis à l'identique, `diff -q`) [V] :

| N° | Mutation | Attendu | Obtenu |
|---|---|---|---|
| m1 | garde du gestionnaire retirée (`(p) => svc().shareProject(p)`) | `tsc` rouge | `index.ts(98,54): error TS2345`, `exit=1` |
| m6 | garde retirée avec transtypage (`p as never`) | essai d'intégration rouge | « Refus UNSUPPORTED attendu », 1 échec |
| m2 | lien entre `custom` et `grid` retiré du schéma | essai du contrat rouge | 1 échec (« l’accès personnalisé exige la sienne ») |
| m3 | dépendance `enregistrements` ≤ `reunions` retirée | rouge | 1 échec |
| m4 | maximum d'un sujet non contrôlé | rouge | 1 échec (« bornes de chaque sujet ») |
| m7 | minimum de la fiche du projet non contrôlé | rouge | 1 échec (« bornes de chaque sujet ») |
| m5 | grille enregistrée lue telle quelle | rouge | 1 échec (« ce qui n’est pas compris n’accorde rien ») |
| m8 | contrôle du sujet inconnu retiré | rouge | 1 échec (« sujet inconnu refusé à l’écriture, avec son nom ») |

**Aller-retour du texte** [V] : les cinq blocs du § 2.3, extraits de ce document par un script et appliqués à une archive neuve de
`15fd9b9be` (`git apply` pour les deux différences), redonnent des fichiers aux **mêmes empreintes** que la copie vérifiée.

**Empreintes SHA-256 des fichiers de la copie vérifiée** (pour contrôler le commit du contrat) :

```
108442f202baebb33f713a7eef36fc5dbb18b1210448d93c5e0879b600d588cb  src/core/contracts/api/access.ts
903ed20a59fdb05273e1ff6cb23a3ca01df2be7d9a7c24b1588aba8b6f6b1619  src/core/access/domains.ts
39fcedcd0d8d149bccd2e93a328385c91b6494b3d594c95e88fff9127ee6438a  src/backend/modules/access/index.ts
70e369164b7d37f6c38e7d7d73ce849fb695755c5a61e3b57e6adfae5e96b807  tests/unit/equipe-droits-g0-contrat.test.ts
eda2d1806e4f888d5d794563b2da5475a1ac45f43472f1ab1ba47edd8250350d  tests/integration/equipe-droits-g0-indisponible.test.ts
```

### 2.6 Ce que G0, intégrée seule, ne change pas [P]

Lecture, Modification et retrait : mêmes paramètres acceptés, mêmes réponses (essai d'intégration, cas « le partage simple marche
comme avant » ; `tests/integration/partage-projet.test.ts` et `partage-projet-deux-postes.test.ts` verts sans retouche). `custom` :
refus net. Aucun type existant n'est élargi ; aucun rôle, aucun droit, aucune table, aucune migration. Un poste ou un point resté
sur la version d'avant refuse `level: 'custom'` au schéma (`VALIDATION`) : rien n'est écrit.

## 3. Les sujets de la grille, recalés sur les modules d'aujourd'hui

### 3.1 Les seize sujets [P]

Un sujet est une ligne de la grille. Sa clé et ses bornes sont au contrat (§ 2.3.1) ; son libellé et son sens dans
`src/core/access/domains.ts` (§ 2.3.2). « Valider » n'existe que là où il y a quelque chose à valider.

| Clé | Libellé | Niveaux | Types d'éléments rattachés (trait de la méthode) | Ce que « Valider » ajoute |
|---|---|---|---|---|
| `projet` | Fiche et pilotage du projet | Voir, Modifier (jamais Aucun, question 4) | — | — |
| `phases` | Étapes, jalons et références | Aucun à Valider | `milestone` | décider un jalon, prendre une référence, clôturer, rouvrir [D REV-PI-1] |
| `actions` | Actions et tâches | Aucun à Valider | `action` | accepter ou rejeter une proposition [D REV-RE-1] |
| `decisions` | Décisions | Aucun à Valider | `decision` | idem |
| `risques` | Risques | Aucun à Valider | `risk` | idem |
| `changements` | Demandes de changement | Aucun à Valider | `change` | idem |
| `livrables` | Livrables | Aucun à Valider | `deliverable` | idem |
| `budget` | Budget et achats | Aucun à Valider | `cost` | idem |
| `temps` | Temps passés et charge | Aucun à Valider | — | viser ou refuser les temps d'un autre, régler la validation des temps [D D-274 (2)] |
| `reunions` | Réunions | Aucun à Valider | `meeting` | publier un compte rendu, accepter ou rejeter une proposition de réunion |
| `enregistrements` | Enregistrements et transcriptions | Aucun à Modifier ; jamais plus haut que `reunions` [D REV-RE-2] | — | — |
| `documents` | Documents | Aucun à Valider | `document` | accepter ou rejeter une proposition ; le visa d'un document : [O] (§ 3.4) |
| `autres` | Autres éléments | Aucun à Valider | aucun trait de la liste | idem `actions` |
| `historique` | Historique | Aucun, Voir | — | — |
| `import` | Importer et connecteurs | Aucun à Modifier | — | — |
| `ia` | Utilisation de l'IA | Aucun à Modifier | — | — |

- **Un type, une ligne** [P, repris de la v19.3 règle 3] : la première ligne de l'ordre `reunions`, `documents`, `decisions`,
  `actions`, `risques`, `budget`, `changements`, `livrables`, `phases` dont le type porte le trait ; sinon `autres`. L'ordre
  d'octobre est gardé pour les six premières ; les trois dernières viennent des traits `change`, `deliverable`, `milestone`
  [V : `src/core/contracts/method.ts` l. 282-292, neuf traits]. Essai du contrat : chaque trait a sa ligne.
- **Nouveaux par rapport à la v19.3** : `changements`, `livrables` (traits utilisés depuis par les modules de changements et de
  qualité), `temps` (remplace « Charge et capacités » et reçoit les temps passés, absents en octobre). **Retirés** : les huit lignes
  d'espace (§ 1.3).
- Un sujet sans type dans la méthode du projet (par exemple `changements` dans une méthode simple) n'est pas montré pour ce projet
  (écran G2) ; sa case ne compile rien.

### 3.2 Comment une case devient des droits (tranches G1a et G1b) [P]

Fonction pure `compileGrid(grille, types de la méthode du projet)` → liste d'`AccessPermission` d'aujourd'hui, **jamais
enregistrée** (comme les lectures du N+1 : calculées à la lecture de l'état, constat 5). Règles :

1. **Chaque capacité a une seule place** : (ligne, niveau), ou « hors grille ». La table est dans `domains.ts` (G1a) et figée par un
   instantané : une méthode ajoutée par un autre chantier fait échouer l'essai tant que sa place n'est pas relue. Tant qu'elle n'est
   pas classée, elle n'est accordée par aucune case (refus par défaut).
2. **Lignes d'éléments** (`actions`, `decisions`, `risques`, `changements`, `livrables`, `budget`, `reunions`, `documents`, `autres`,
   et les types à trait `milestone` de `phases`) : la **famille E** (lire, modifier, commenter, cocher, étiqueter, déplacer une
   carte…) est compilée type par type, avec la portée existante `{ kind: 'type', typeKey, projectId }`. Voir → les lectures ;
   Modifier → les écritures ; Valider → `proposals.accept`, `proposals.reject`.
3. **Listes (famille L)** : `items.list`, `links.list`, `proposals.list` sont compilées sur le projet dès qu'une ligne d'éléments est
   au moins sur Voir ; leur résultat est filtré élément par élément par **LST** (étape 1b). Sans LST intégrée, G1b ne se branche pas.
4. **Liens (famille K)** : `links.create`, `links.update`, `links.delete` ne sont compilées que si **toutes** les lignes d'éléments
   sont au moins sur Modifier : nul ne relie des éléments qu'il ne modifie pas tous (v19.3, M4).
5. **Lignes de module** (`projet`, `temps`, `enregistrements`, `historique`, `import`, `ia`, et les vues de module des lignes
   d'éléments : registre des risques, budget et achats, réunions, documents) : capacités nommées, portée le projet.
6. **Resserrement** : si toutes les lignes d'éléments sont au même niveau, la famille E est compilée une fois sur le projet. Le
   compte est alors un « lecteur de tout le projet » pour les raccourcis existants (`readsEveryItem`, `service.ts` l. 2702).
7. **Socle** : les lectures d'espace utiles à tous (liste des projets, des méthodes, des modèles de documents, des personnes, états
   des convertisseurs…) sont accordées dès qu'une case est au moins sur Voir. Sonde : 41 lectures à cible espace marquées
   `anyScope` [V § 3.3] ; G1a les relit une par une et n'en garde que le nécessaire [O : `resources.person`,
   `recordingShares.grants`, `methods.archivedDrafts`, `connectors.m365Accounts` à examiner].
8. **Ce qui n'est pas une case** reste un contrôle du service, inchangé : LIRE, HIST, LST, « voir tout » pour décider un jalon,
   clôturer ou prendre une référence (constat 11), le refus de viser ses propres temps (D-274 (2)).

Conséquence à dire : **« Valider » sur `phases` ne sert que si le compte voit tous les éléments du projet** (constat 11). L'écran
(G2) le dit à côté de la case ; le service refuse comme aujourd'hui.

### 3.3 Méthodes du catalogue couvertes par chaque sujet [V pour le compte, P pour le classement]

Sonde hors dépôt (`classify.cjs` sur `rules-head.json`, § 6) : **666 capacités classées, 0 orpheline, 0 double**. Règle : table A
(groupe du catalogue × nature → ligne ; lecture → Voir, écriture → Modifier) et table B (exceptions nommées).

**Table A** : `projects`, `communications` → `projet` ; `milestones` → `phases` ; `items`, `proposals`, `checklist`, `files` →
famille E ; `links` → famille K ; `meetings` → `reunions` ; `recordings` → `enregistrements` ; `documents` → `documents` ;
`risks` → `risques` ; `finance` → `budget` ; `history` → `historique` ; `imports`, `connectors` → `import` ; `providers` → `ia`.
Une capacité de nature « administration », ou à cible espace, n'entre dans aucune ligne.

**Table B** (exceptions) : Valider — `phases.decide`, `projects.close`, `projects.reopen`, `baselines.capture`, `baselines.apply`
(`phases`) ; `proposals.accept`, `proposals.reject` (E) ; `meetings.publishMinutes`, `meetings.acceptProposal`,
`meetings.rejectProposal` (`reunions`) ; `timesheets.approve`, `timesheets.refuse`, `timesheets.unapprove`,
`timesheets.setReviewSettings` (`temps`). Temps — Voir : `finance.workload`, `finance.capacities`, `resources.project`,
`planning.workdays` ; Modifier : `finance.setCapacity`, `resources.assign`, `timesheets.setFor`, `timesheets.erasePerson`
(les heures **des autres**). **Socle** (D-274, réponse 15, relance 1 de G1a) : `timesheets.set`, `timesheets.setRemaining` — ses
propres heures et son reste à faire, accordés à toute grille quel que soit le niveau de « Temps ». Phases — Voir : `projects.closureOverview` ; Modifier : `phases.assignRole`.
Listes : `items.list`, `links.list`, `proposals.list` (L). IA : `recordings.previewExtraction` (Voir),
`recordings.extractActions` (Modifier). Documents : `sync.contentDeliveries` (Voir). **Hors grille** (jamais par un accès
personnalisé) : `projects.delete`, `restore`, `archive`, `unarchive`, `migrate`, `revertMigration`, `resolveLeftBehind`,
`migrationPlan`, `migrations`, `resolutions`, `access.projectReaderCount`, `extensions.panels`.

| Place | Voir | Modifier | Valider | Contenu (préfixes de méthodes) |
|---|---|---|---|---|
| `projet` | 16 | 54 | — | `projects.get`, `update`, `columnValues` ; `report.*` (météo, points d'avancement) ; `communications.*`, `mailsend.phrase`, `setProjectPhrase` ; `analysis.*` ; `survey.*` ; réglages du tableau : colonnes `board.*Column*`, `setDisplay`, `setLimit`, boutons `automation.save*`, règles `rule.create…`, `label.update`, `remove` |
| `phases` | 4 | 2 | 5 | `phases.overview`, `plan`, `assignRole`, `decide` ; `baselines.*` ; `projects.closureOverview`, `close`, `reopen` |
| famille E (par ligne d'éléments) | 18 | 47 | 2 | `items.get`, `create`, `update`, `transition`, `delete`, `restore`, `reorder`, `setParent`, `availableTransitions` ; cartes `board.get`, `moveCards`, `placeCard`, `archiveCards`… ; `checklist.*` ; `comment.*` ; `cardfile.*` ; `label.attach`, `detach`, `create`, `get` ; `automation.list`, `beginRun`… ; `rule.list`, `begin`… ; `proposals.create`, `accept`, `reject` ; `shell.openPath`, `showItemInFolder` |
| famille L | 3 | — | — | `items.list`, `links.list`, `proposals.list` |
| famille K | — | 3 | — | `links.create`, `update`, `delete` |
| `risques` (vues) | 2 | — | — | `risks.register`, `risks.config` |
| `budget` (vues) | 5 | — | — | `finance.budget`, `config`, `exportBudget` ; `procurement.summary`, `config` |
| `temps` | 4 | 4 | 4 | `timesheets.*` (hors « ses propres temps » : lus par des méthodes toujours permises, saisis par le socle, réponse 15), `resources.assign`, `project`, `finance.workload`, `capacities`, `setCapacity`, `planning.workdays` |
| `reunions` | 8 | 18 | 3 | `meetings.*` (hors `examples`, `validateConfig`, à cible espace) |
| `enregistrements` | 13 | 17 | — | `recordings.*`, `recordingShares.*` à cible projet ou élément |
| `documents` | 23 | 10 | — | `documents.*` des projets (lire, générer, déposer une version, diagrammes, exports), `sync.contentDeliveries` |
| `historique` | 3 | — | — | `history.list`, `backup.auditQuery`, `backup.auditExportCsv` (cible projet) |
| `import` | 15 | 17 | — | `imports.*`, `connectors.*` à cible projet ou connexion (dont l'envoi par Microsoft 365) |
| `ia` | 7 | 5 | — | `providers.preview`, `run`, `ask`, `askPreview`, `runs`, `askRuns` ; `assistantFill.preview`, `fill`, `undo`, `marks` ; extraction d'actions |
| socle | 41 | — | — | lectures d'espace `anyScope` (règle 7) |
| hors grille d'un projet | — | — | — | 12 nommées ci-dessus ; 116 d'administration ; 88 à cible espace (méthodes, modèles, portefeuille, sauvegardes, personnes…) ; 95 toujours permises |

Total : 355 dans la grille ou le socle (314 + 41) + 12 + 116 + 88 + 95 = 666 [V] (corrigé au moment C : 367 comptait deux fois les 12 méthodes hors grille). Les vues de module des lignes d'éléments (registre des
risques, budget) portent des totaux : sans « le concerne », une ligne est vue en entier ou pas du tout, donc ces totaux ne
débordent pas de la ligne. Un total qui mêle plusieurs lignes (charge, portefeuille, tableau de bord) suit les filtres déjà en
place pour un lecteur partiel (`filterModuleView`, `service.ts` l. 1722 ; `filterPortfolioOverview`, l. 2353) ; G1b les rejoue
avec un compte à grille (essais existants `acces-fuites-*`, `coord-d268-*`, `t7-*-lecture-partielle`, `t11-*-lecture-partielle`).

**Recalage de la tranche G1a (2026-11-27, tête `a851eeaa8`)** [V pour les comptes ; le classement fait foi dans
`src/core/access/domains.ts`, `GRID_CAPABILITY_PLACES`, et dans l'instantané de `tests/unit/equipe-droits-g1a-compilation.test.ts`] :
- **675 capacités** (666 au moment de G-0) : 279 hors grille **par règle** (95 toujours permises, 116 d'administration, 68 à
  cible espace sans `anyScope`) et **396 classées une à une** : 339 sur une ligne ou une famille (E : 71 ; L : 3 ; K : 3 ;
  capacités nommées des lignes : 262), **15 au socle** (41 au § 3.3 : le socle ne garde qu'une lecture qui ne rend aucune
  donnée d'un sujet — projets, méthodes, modèles, convertisseurs ; les autres lectures à `anyScope` vont sur une ligne ou hors
  grille) et **42 hors grille nommées** (12 au § 3.3 : s'y ajoutent `resources.person`, `people.*`, `search.run`, le
  portefeuille, les réglages de la synchronisation et du compte Microsoft 365 du poste, `methods.archivedDrafts`,
  `report.latestByProject`, les fichiers de sondage reçus, les extensions).
- Visa d'un document (`docReview.*`, à la tête depuis G-0) : lectures sur Voir, écritures sur Valider de `documents` (décision
  de la coordination, moment A).
- Les exports d'une vue, d'un tableau en colonnes, de la frise et du tableau de bord passent dans la famille E (ils mêlent les
  éléments de toutes les lignes) ; `recordingShares.publishProposals` et `providers.localEngine` vont sur `ia` et
  `enregistrements`.
- **Recalage de la relance 1 (2026-11-30, tête `f4f8608ad`)** [V pour les comptes] : 675 capacités, 279 hors grille par
  règle, 396 classées, inchangés. `temps` Modifier passe de 6 à 4 ; le **socle passe de 15 à 17** : 15 lectures de l'espace et
  les **deux seules écritures du socle**, `timesheets.set` et `timesheets.setRemaining` (réponse 15 : « tout le monde doit
  pouvoir modifier ses propres heures »), nommées une fois (`GRID_OWN_TIME_WRITES`) et compilées sur le projet, jamais sur
  l'espace. « Temps : Voir » = voir les heures de l'équipe ; « Modifier » = saisir celles des autres, capacités,
  affectations ; « Valider » = visa, jamais sur ses propres heures (réponse 2). Rien ne change pour le partage Lecture ni pour
  l'Observateur, qui restent en lecture seule même pour leurs heures (réponse 16) : « tout sur Voir ⊆ Lecture » vaut donc à
  ces deux capacités près, nommées dans l'essai, que Modification accorde.
- **Ligne `ia` sous garde (relance 1, R2, au plus prudent)** [P] : les lectures de la ligne ne sont compilées que si les dix
  lignes d'éléments sont au moins sur Voir ; les écritures (`providers.run`, `providers.ask`, `assistantFill.fill`, `undo`,
  l'extraction) seulement si les dix sont au moins sur Modifier (aucune proposition créée sur un type que le compte ne
  modifie pas) ; les trois capacités qui partent d'une transcription (`recordings.previewExtraction`,
  `recordings.extractActions`, `recordingShares.publishProposals`, nommées dans `GRID_AI_RECORDING_CAPABILITIES`) demandent en
  plus `enregistrements` au moins sur Voir. Monter une case ne retire jamais rien.
- **Ligne `import` sous garde (G1b-1, D-274 réponse 17 du propriétaire : « seulement s'il modifie tout »)** [V] : les écritures de la ligne (« Importer : Modifier ») ne sont compilées que si les dix lignes d'éléments sont au moins sur Modifier ; « Importer : Voir » ne change pas ; monter une case ne retire jamais rien.
- **Liste des personnes (G1b-1, D-274 réponse 28)** [V] : `people.list` quitte « hors grille » pour une place à elle (`personnes`, 41 hors grille nommées au lieu de 42) ; elle est compilée, en lecture seule, dès qu'une des dix lignes d'éléments est au moins sur Modifier, et sa réponse est réduite aux noms (identifiants, noms, alias) pour qui ne la tient que par là. Les écritures `people.*` et `resources.person` restent hors grille.
- Le resserrement « au moins à ce niveau » ci-dessous est gardé (relecture du moment C : sûr).
- **Resserrement niveau par niveau** [P, G1a] : la famille E d'un niveau est compilée sur le projet dès que les dix lignes
  d'éléments sont **au moins** à ce niveau (toutes au même niveau : la règle 6 ci-dessus) ; sinon type par type. Sans cela,
  monter une seule ligne au-dessus des autres retirerait les capacités E sans type (`board.get`…) et « chaque niveau compile
  le précédent » serait faux. Ce n'est jamais plus que type par type sur des lignes toutes ouvertes à ce niveau.
- Capacité nommée d'une ligne d'éléments à cible d'élément ou mêlée (entité, chemin) : seulement sur les types de cette
  ligne ; capacité nommée d'une ligne de module à cible d'élément seule : seulement sur les types que la grille ouvre (lire :
  Voir ; écrire : Modifier) ; ligne d'éléments sans type dans la méthode : rien.

### 3.4 Ce que la grille ne fait pas en v1 (ancien § 2.2.7, recalé) [P]

- **IA sur une partie d'un projet** [D REV-DR-9 ; recalé à la relance 1 de G1a] : `providers.*` et l'extraction sur un projet
  restent fermés au compte qui ne voit pas tout le projet, même avec `ia` sur Modifier. Le service ne le refuse pas par
  `readsWholeProject` (ce refus n'existe pas pour `providers.*` : constat de la relecture du moment C, R2) : c'est la
  **compilation** qui ne l'accorde pas (règle R2 du § 3.3 : dix lignes d'éléments au moins sur Voir pour lire, au moins sur
  Modifier pour écrire ; `enregistrements` au moins sur Voir pour l'extraction).
- **Supprimer, archiver, restaurer un projet, changer sa méthode** : jamais par un accès personnalisé (liste « hors grille ») ;
  Propriétaire et Modification seulement, comme aujourd'hui.
- **La liste des accès** (`access.projectShares`, `shareProject`, `transferProjectOwner`) : jamais dans la grille ; propriétaire ou
  administrateur (RC-17).
- **La liste des personnes** (`people.*`, D-255 : « aussi les chefs de projet ») : écritures non accordées par un accès personnalisé.
- **Répondre à un sondage** : `survey.answer` est une écriture du projet [C, fiche l. 45-46] : `projet` sur Modifier.
- **Visa d'un document** : le chantier « Visa d'un document » est lancé le même jour et n'est pas à la tête [V : aucune méthode de
  visa au catalogue] ; à son intégration, ses méthodes sont classées par l'instantané de G1a (« Valider » de `documents` pour clore
  un circuit, proposé) [O].
- **Panneaux d'extension d'un projet**, **portefeuille**, **méthodes**, **modèles de documents**, **sauvegardes** : hors de la grille
  d'un projet ; un compte à accès personnalisé n'a que le socle.
- **Grille sur tout l'espace** (par exemple « Nadia lit tout sauf les budgets ») : non construite ; « lit tout » reste entier (RC-4).
- **Droits par champ**, **CDC partiel**, **vue réservée** : reportés, comme en octobre [D REV-DR-12 c, h ; D-UC08-6].
- **« Seulement ce qui le concerne »**, **profils tout faits**, **lignes réglables** : questions 2 et 3, § 1.3.

### 3.5 Cohabitation avec le partage simple, le N+1 et les cinq préréglages [P]

| N° | Règle | Appui |
|---|---|---|
| C1 | Un compte a **un seul accès par projet** : Propriétaire, Modification, Lecture ou Personnalisé. `access.shareProject` remplace l'accès précédent ; `none` le retire. | constat 2 ; `setProjectLevel`, `service.ts` l. 5237-5242 |
| C2 | **Lecture et Modification ne changent pas** : mêmes rôles système, mêmes lignes enregistrées, mêmes décisions. Elles ne sont pas réécrites en grilles. À l'écran, « Personnalisé » part de l'une ou de l'autre (tout sur Voir, ou tout au plus haut). | constat 1 ; essai `acces-sens-inchange` (G1a) |
| C3 | **Qui règle** : le propriétaire du projet ou l'administrateur, par `assertSharingCaller`, inchangé. Un compte à accès personnalisé ne gère jamais la liste, même avec tout sur Valider. Il ne devient propriétaire que par `transferProjectOwner`, dont les choix restent Lecture, Modification ou rien pour l'ancien propriétaire. | constat 3 ; RC-17 |
| C4 | **Pas d'élévation** : chaque permission compilée doit être détenue par celui qui règle (`canDelegate`). Marc, propriétaire, détient toutes les lectures et écritures d'Alpha : toute grille passe. Essai et mutation en G1b. | `assertDelegation`, `service.ts` l. 783-798 |
| C5 | **Stockage** : rôle système nouveau « Partage : Personnalisé » (`systeme-personnalise`), **sans aucune permission enregistrée**, inséré par une migration comme les trois autres ; la grille est dans une colonne nouvelle `grid` de l'attribution (`access_assignments`). Supprimer l'attribution supprime la grille : aucune grille orpheline. | constats 1, 5 (précédents `access.0003`, `access.0004`) |
| C6 | **Ce qui n'est pas compris n'accorde rien** : grille illisible, d'une autre version, ou portant un sujet inconnu → `null` → aucune permission (le rôle est vide). Un poste ancien qui ne connaît pas la colonne décide avec le rôle vide : moins de droits, jamais plus. | `parseStoredAccessGrid` (§ 2.3.1), essai et mutation m5 |
| C7 | **Union des attributions** inchangée : Nadia, qui lit tout l'espace, et à qui Marc donne un accès personnalisé sur Alpha, lit tout Alpha et y modifie ce que sa grille dit. | `grantsFor`, `decision.ts` l. 161-202 |
| C8 | **N+1** : un accès personnalisé **n'ouvre aucune lecture** au responsable du compte (choix prudent, § 5.2). Propriétaire, Modification et Lecture gardent la règle d'aujourd'hui. | constat 5 |
| C9 | **Historique** : régler, changer ou retirer un accès personnalisé écrit les événements existants `access.assigned` et `access.unassigned`, avec la grille en clair dans le résumé ; ils ne sont montrés qu'à qui lit la liste des accès (règle de l'étape 1a). | fiche, étape 1a |
| C10 | **Cinq préréglages et onglet « Rôles »** : inchangés. Ils restent le mode avancé de l'administrateur ; aucun rôle n'a de grille en v1 ; rien n'est converti. L'essai `tests/unit/access.test.ts` l. 364-378 reste vert sans retouche. | constats 7, 8 |
| C11 | **Compte désactivé** : son accès personnalisé est gardé et ne décide plus rien (comme une ligne de `shares`). `shareProject` refuse de le donner à un compte désactivé. | `service.ts` l. 5302 |

### 3.6 Réception sur les postes (R-48) [P, relecture de la synchronisation demandée]

- [V] Aujourd'hui, « Lire un projet » sans règle sur le projet donne `entire` : le poste reçoit **tout** le projet (constat 15).
  Comme la fiche du projet est toujours lue par un accès personnalisé (§ 3.1), la règle d'aujourd'hui remettrait tout le projet au
  poste de Paul, y compris les sujets sur Aucun. **G1b change donc `reach.ts`** : une attribution à grille ne donne `entire` que si
  **tous** les sujets sont au moins sur Voir ; sinon `partial`.
- [V] Une copie `partial` est en lecture seule (constat 15). **Limite à dire au propriétaire** : dans un espace synchronisé par un
  point, un compte à qui un sujet au moins est caché ne **modifie** pas depuis son propre PC ; il le fait depuis un PC qui détient
  le projet entier. « L'écriture depuis une copie » était chiffrée à part en octobre et son chantier est arrêté (RC-3). [H] Dans un
  espace ouvert par plusieurs postes dans un même dossier, la limite ne joue pas, mais le contrôle n'y est que local (`api/access.ts`
  l. 14-15). [O] Quel montage sert à la recette sur deux vrais PC (étape 9 de la fiche).

## 4. Découpage recalé

### 4.1 Tranches, fichiers, essais, préalables

| Tranche | Contenu | Fichiers | Essais (rouges d'abord) et mutations | Préalables |
|---|---|---|---|---|
| **G0** (contrat) | § 2.3, tel quel | `src/core/contracts/api/access.ts`, `src/core/access/domains.ts` (nouveau), `src/backend/modules/access/index.ts` ; `docs/CONTRACTS.md` (ligne de journal, coordination) | `tests/unit/equipe-droits-g0-contrat.test.ts`, `tests/integration/equipe-droits-g0-indisponible.test.ts` ; mutations m1 à m8 (§ 2.5) | relecture de niveau 3 de ce document ; commit par la coordination |
| **G1a** (noyau pur, rien de branché) | table des places des 666 capacités et socle dans `domains.ts` ; `grid.ts` : `compileGrid`, resserrement ; identifiant et libellé du rôle système dans `sharing.ts` (`SHARING_ROLE_IDS.custom`, niveau `custom` hors de `HeldLevel` tant que G1b n'est pas là) | `src/core/access/{domains,grid,sharing,index}.ts` | `tests/unit/equipe-droits-g1a-compilation.test.ts` : instantané des places (0 orpheline, 0 double) ; chaque niveau compile le précédent ; K seulement si tout est sur Modifier ; resserrement ; tout sur Voir ⊆ Lecture et tout au plus haut ⊆ Modification, capacité par capacité (jamais plus que le partage simple) ; grille `null` → liste vide. `tests/integration/equipe-droits-g1a-sens-inchange.test.ts` : décisions d'aujourd'hui sur un jeu fixe (Marc, Paul, Tom, Nadia, Sophie ; un rôle libre par type ; un rôle à règle « @moi »), instantané. Mutations : niveau qui ne compile pas le précédent ; K sans condition ; capacité « hors grille » compilée | G0 au contrat ; réponses aux questions 1 et 4 |
| **1b — LST** (fuite, déjà à la fiche) | `items.list`, `links.list`, vue des dépendances : v19.3 § 3.5, reconstruite sur la tête | `src/backend/modules/access/service.ts`, `src/core/access/masking.ts`, essais `equipe-droits-1b-*` | ceux de la v19.3 § 3.5, avec les prénoms de la fiche | 1a intégrée (même fichier) |
| **G1b** (branchement) | migration `access.0005` (colonne `grid`, ligne du rôle système) ; état de décision : permissions compilées des attributions à grille, calculées à la lecture de l'état, jamais écrites ; mémo vidé à toute écriture des projets, des méthodes et des accès, locale ou reçue ; `shareProject` avec `custom` à la place du refus de G0 ; `sharesView` avec `gridShares` ; délégation (C4) ; N+1 (C8) ; réception (§ 3.6) ; aperçu (`effective`) ; libellé de `access.shareProject` au catalogue (texte) | `src/backend/modules/access/{service,sharing,reach,migrations,index}.ts`, `src/core/access/{decision,delegation,catalog}.ts` (une ligne de texte dans `catalog.ts`) | `tests/integration/equipe-droits-g1b-*.test.ts` : Paul (Actions : Voir ; Budget : Modifier ; Temps : Valider) lit les actions, tient le budget, vise les temps de Tom et **pas les siens**, ne voit ni risque ni réunion ni leurs traces dans les listes, l'historique, la recherche, le portefeuille, les exports ; passer de Lecture à Personnalisé retire ce qui dépassait ; retrait ; transfert de propriétaire ; compte désactivé ; Tom (Lecture) et un rôle libre refusés pour régler une grille ; grille enregistrée d'une version 2 ou à sujet inconnu : aucun droit (mutation « lue telle quelle ») ; Sophie, N+1 de Paul, ne lit pas Alpha par l'accès personnalisé de Paul (mutation) ; réception `partial` si un sujet est sur Aucun, `entire` si tous sont au moins sur Voir (mutations) ; renommer puis réduire : capacité perdue, `access_roles.permissions` inchangé ; type ajouté à la méthode après le réglage : couvert sans redémarrer (mutation « mémo non vidé ») ; `g1a-sens-inchange` vert ; rejeu au point réel ; essais `acces-fuites-*`, `coord-d268-*`, `sec2*` rejoués | G1a ; 1a et 1b intégrées ; relecture de la synchronisation pour `reach.ts` |
| **G2** (écran) | onglet « Partage » : choix « Personnalisé », fenêtre des sujets (une ligne, quatre choix), sujets sans type masqués, « Copier les droits de… » (source : un accès du même projet, ou d'un projet dont l'appelant gère la liste des accès — jamais la grille d'un projet qu'il ne gère pas, D-267), phrase sur `phases` (§ 3.2) et sur la limite du § 3.6 ; R-51 : l'écran annonce, le noyau décide | `src/renderer/features/access/SharingTab.tsx` (et un fichier nouveau `GridDialog.tsx`), `access.css` | `tests/unit-web/equipe-droits-g2-*.test.ts`, `tests/e2e/equipe-droits-g2-grille.spec.ts` (Marc règle Paul, Paul ouvre Alpha) | G1b ; maquette montrée au propriétaire ; réponses 1 à 3 |
| **T2a** (droits annoncés, serveur) | le compte lit sa propre grille : champ additif `grid` sur le résultat d'`access.myPermissions` (méthode déjà « toujours permise » : plafond inchangé) ; commit de contrat en tête de tranche | `src/core/contracts/api/access.ts`, `src/backend/modules/access/service.ts` | `equipe-droits-t2a-*` : Paul reçoit sa grille, jamais celle de Tom ; compte sans accès personnalisé : champ absent | G1b |
| **T2b** (droits annoncés, écran) | onglets et boutons absents selon la grille, avec la phrase qui dit pourquoi ; réemploi de `decisionFor` (`src/renderer/components/permissions.ts` l. 59) et de l'aide de l'étape 3a | écrans des modules, un passage borné par module | `equipe-droits-t2b-*` (unit-web, e2e) | T2a ; 3a intégrée ; 3b (mots des droits) |
| **G3** (rôles et préréglages existants) | **réduite** : aucune conversion ; un texte dans l'onglet « Rôles » (« mode avancé ; pour partager un projet, passez par son onglet Partage ») | `MembersPage.tsx` (texte) | e2e : les cinq préréglages se copient comme avant | G2 ; peut être fondue dans G2 |
| **G4a, G4b** (guides) | chapitre « comptes et équipe » : partage, accès personnalisé, limites des § 3.4 et 3.6 ; cellules UC-08 et UC-36 | `docs/guide/**`, `tests/unit/guide-limites-*.test.ts` | attentes et cas négatifs | G2 ; file de `docs/guide/**` |
| **FIP-a, FIP-b** (invité d'une réunion à lecture partielle) | inchangées (v19.3 § 3.7) ; **hors de la chaîne de la grille** | `meetings/**`, `access/service.ts`, `reach.ts` | v19.3 | 1b ; à lancer seulement si l'invité reste un usage (RC-6) [O] |
| **T1a, T1b** (vue partielle sur le poste qui détient le projet) | **sans objet pour un accès personnalisé si la question 4 dit oui** (la fiche du projet est lue, la page s'ouvre) ; restent pour un rôle libre sans « Lire un projet » : reportées | — | — | question 4 |
| **T1c, T1g-n, T1g-e** (invité sur le poste détenteur) | inchangées, hors chaîne, reportées | v19.3 § 3.9 | v19.3 | FIP-a |
| **G1c**, **G1r-b** | retirée (D-31) ; reportée (§ 1.3) | — | — | — |

### 4.2 Files sur les fichiers partagés [P, à inscrire au registre par la coordination]

| Fichier | File proposée |
|---|---|
| `src/backend/modules/access/service.ts` | **1a** (CH-262, en cours) → **1b (LST)** → étape 2 de la fiche (`readsWholeProject`, après 1b) → **G1b** → **T2a** ; FIP-a, T1c, T1g-n : après, si elles sont lancées. Passages étrangers annoncés (CH-179 de BAO-8 sur `budgetOfReadLines`, CH-237) : autres lignes, comme aujourd'hui. Remplace la file `uc08-FRR → … → uc08-T2a` du registre (l. 1168). |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` (plafond) | **G0 : rien.** G1b : une ligne de texte (libellé d'`access.shareProject`), sans méthode ni groupe. T2a : rien (champ d'un résultat). `uc08-RJ` garde son rang, hors chaîne. Les rangs `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a` du registre (l. 1166) tombent ou se réduisent à cela : la grille ne fait presque plus la queue sur ce fichier. Le plafond 95 n'est jamais touché. |
| `src/core/contracts/api/access.ts` | **G0** (coordination) → T2a (un champ). Un titulaire à la fois. |
| `src/backend/modules/access/index.ts` | **G0** (garde `UNSUPPORTED`) → G1b (garde retirée). |
| `src/core/access/{domains,grid,sharing}.ts` | G0 (`domains.ts`) → G1a → G1b |
| `src/core/access/{decision,delegation}.ts`, `src/backend/modules/access/{reach,sharing,migrations}.ts` | G1b seule ; `reach.ts` relu par la synchronisation |
| `src/core/access/masking.ts` | 1b (LST) |
| `src/backend/modules/types.ts` | **G0 : rien** (§ 2.4) |
| `src/renderer/features/access/**` | 3a (`MembersPage.tsx`, onglets, CH-266, en cours) → G2 (`SharingTab.tsx`) → G3 (texte) |
| `docs/guide/**` | G4a → G4b, à leur tour |

### 4.3 Chiffrage refait [H]

Règle R-52 reprise de la v19.3 § 6 : environ une heure d'agent par 100 lignes de source, essais et un tour de relecture compris.
Ce sont des **planchers** : la relecture de niveau 3 et ses corrections ne sont comptées qu'une fois.

| Tranche | Au moins | Pourquoi ce chiffre |
|---|---|---|
| G0 | 0,5 h | texte prêt et vérifié ; reste l'application, le journal du contrat, la vérification sur l'arbre réel |
| G1a | 7 h | 666 places à classer et à relire (304 en octobre : 4 à 6 h), `compileGrid`, deux instantanés |
| G1b | 16 h | migration, état de décision, délégation, N+1, réception, aperçu, une quinzaine de cas et leurs mutations ; 11 à 16 h en octobre, avant le N+1 et le partage simple |
| G2 | 9 h | une fenêtre, seize lignes, e2e ; 8 à 12 h en octobre pour un écran plus large |
| G3 | 0,5 h | un texte et un e2e |
| G4a, G4b | 3 h | un chapitre et ses essais de guide |
| **Grille, G0 à G4b** | **36 h** | la fourchette dite au propriétaire (« au moins 32 à 49 h ») tient |
| T2a, T2b | 4 h ; 6 h | pour que l'écran de Paul ne montre pas ce que sa grille ferme |
| **Avec les droits annoncés** | **46 h** | |
| 1b (LST), préalable | 16 h (au moins) | fiche : « environ 1 600 lignes à refaire » ; déjà prévue, hors du chiffre de la grille |
| Si la question 1 dit « valider sans modifier » | + 3 h | un cinquième choix par ligne, compilation et essais |
| Si la question 2 dit oui (« le concerne ») | + 10 h | port des participants, listes et totaux sous condition, réception |
| Si la question 3 dit oui (profils) | + 4 h | constante des profils, écran, essais |
| Si la question 4 dit non (fiche cachée) | + 10 h | T1a et T1b d'octobre (6 à 9 h ; 3,5 à 5,5 h) |

## 5. Questions au propriétaire et cas tranchés

### 5.1 Les quatre questions (règles de droits nouvelles seulement) [O]

> **Réponses du propriétaire (2026-11-27, D-274, réponses 11 à 13)** : question 1 « Oui, Valider comprend Modifier » ; question 2 « Toutes
> les actions » (un sujet se donne en entier) ; question 3 « Non, partir d'un accès existant » (aucun profil prêt). Question 4 (la fiche du
> projet visible à qui n'a qu'un sujet) : **tranchée « oui » par la coordination**, faible enjeu, réversible, dite au propriétaire. Le contrat
> G0 de ce document correspond à ces réponses sans changement. *(Orchestrateur, moment C, D-274.)*

Projet Alpha : Marc en est le propriétaire ; Paul et Tom sont chefs de projet ; Nadia est au PMO ; Sophie est la responsable (N+1)
de Paul.

> **Question 1 — « Valider » comprend-il « Modifier » ?** Marc met Nadia sur « Valider » pour le sujet « Étapes et jalons »
> d'Alpha.
> 1. **Oui, Valider comprend Modifier (Recommandé)** : Nadia décide le jalon, et elle peut aussi corriger les dates des étapes.
>    C'est l'ordre que vous avez choisi (Aucun, Voir, Modifier, Valider), et c'est déjà ainsi en « Modification » aujourd'hui.
> 2. Il faut aussi pouvoir valider sans modifier : un cinquième choix, « Voir et valider », sur chaque sujet. Nadia décide le
>    jalon sans pouvoir toucher aux étapes. Au moins 3 heures de plus.
>
> Dans les deux cas, décider un jalon ou clôturer demande de voir tout le projet (règle déjà en place).

> **Question 2 — Faut-il « seulement ce qui le concerne » ?** Marc met Tom sur « Modifier » pour le sujet « Actions » d'Alpha.
> 1. **Non, pas dans cette version (Recommandé)** : Tom voit et modifie toutes les actions d'Alpha ; un sujet se donne en entier
>    ou pas du tout.
> 2. Oui : une case en plus, « seulement ce qui le concerne ». Tom ne voit et ne fait avancer que les actions où il est nommé ; il
>    n'en crée pas et n'en supprime pas. Au moins 10 heures de plus, et des totaux (budget, charge) qui ne s'affichent plus pour lui.

> **Question 3 — Voulez-vous des profils tout faits ?** Marc veut que Paul tienne le budget d'Alpha sans voir les risques.
> 1. **Non, deux raccourcis suffisent (Recommandé)** : Marc part de « tout en Lecture » ou de « tout en Modification », change les
>    cases qu'il veut, et peut « copier les droits de Tom » pour une autre personne.
> 2. Oui : une liste de profils prêts (par exemple « Gestionnaire financier », « Direction », « Secrétaire de comité ») que Marc
>    choisit puis ajuste. Au moins 4 heures de plus, et il faudra que vous validiez le contenu de chaque profil.

> **Question 4 — La fiche du projet est-elle toujours visible ?** Marc donne à Paul le seul sujet « Budget » d'Alpha.
> 1. **Oui (Recommandé)** : Paul voit aussi la fiche d'Alpha (nom, description, dates, étape en cours), sans pouvoir la modifier.
>    Il voit déjà le nom d'Alpha dans sa liste de projets.
> 2. Non : Paul ouvre Alpha sans voir sa fiche ; seul le budget s'affiche. Au moins 10 heures de plus (un écran d'ouverture à part).

### 5.2 Cas tranchés au plus prudent, à dire au propriétaire [P]

1. **Sophie, responsable de Paul, ne lit pas Alpha par l'accès personnalisé de Paul.** Elle lit les projets où Paul est
   propriétaire, en Modification ou en Lecture, comme aujourd'hui. Sinon elle verrait plus que Paul lui-même.
2. **Supprimer, archiver un projet, changer sa méthode, gérer la liste des accès, tenir la liste des personnes** : jamais par un
   accès personnalisé.
3. **Relier deux éléments** demande « Modifier » sur tous les sujets d'éléments.
4. **L'assistant IA sur Alpha** reste fermé à qui ne voit pas tout Alpha ; il n'écrit (propositions, remplissage d'un champ)
   que pour qui modifie tous les sujets d'éléments d'Alpha, et ne part d'une transcription que pour qui lit les
   enregistrements (relance 1 de G1a, R2).
5. **Ses propres temps** [tranché par le propriétaire, D-274 réponse 15] : tout accès personnalisé saisit ses propres heures
   et réestime son reste à faire, quel que soit le niveau de « Temps » (socle de la grille) ; « Temps : Modifier » veut dire
   les heures des autres ; « Valider » ne vise jamais ses propres heures (D-274 (2)). Lecture et Observateur restent en
   lecture seule, même pour leurs heures (réponse 16). Cas rare, montré avec la maquette G2 : Paul, « Actions : Voir » et en
   charge d'une action, en réestime le reste à faire par le socle (règle actuelle du Valideur, D-261).
6. **Une grille que l'outil ne comprend pas** (version plus récente, poste ancien) n'accorde rien.
7. **Les enregistrements** ne dépassent jamais le niveau des réunions.
8. **Depuis son propre PC**, dans un espace synchronisé, Paul ne modifie que s'il voit tous les sujets d'Alpha (§ 3.6). C'est la
   limite la plus gênante ; elle était dans la question d'octobre (« depuis le PC qui détient le projet, pas depuis le sien »).
9. **Les rôles faits main et les cinq préréglages** ne sont ni convertis ni retirés ; l'onglet « Rôles » reste un mode avancé.
10. **Rien n'est réglable sur tout l'espace** : Nadia lit tout, ou reçoit un accès projet par projet.
11. **Importer dans Alpha** [tranché par le propriétaire, D-274 réponse 17] : « Importer : Modifier » n'ouvre les imports et les écritures des connexions que si les dix sujets d'éléments sont au moins sur Modifier ; sinon Paul garde seulement les lectures de la ligne.

### 5.3 Points ouverts sans question [O]

- Classement de chacune des 41 lectures du socle et des 355 capacités : instantané de G1a, relu au niveau 3.
- Méthodes du visa d'un document, à classer à leur intégration.
- `backup.auditQuery` et `backup.auditExportCsv` (cible « projet facultatif ») : rangées avec l'historique par leur groupe ; à
  confirmer par G1a (le Journal d'un projet suit-il `historique` sur Voir ?).
- Poste ou point d'une version plus ancienne : il refuse `level: 'custom'` au schéma, et ne retire donc pas l'accès Lecture que le
  compte avait avant ; hypothèse « postes et point de même version » (déjà écrite pour `recordingShares.*`) [H]. Parade possible en
  G1b : retirer d'abord l'accès (`none`), puis poser la grille, en deux opérations.
- Montage de la recette sur deux vrais PC (§ 3.6).

## 6. Reproduire

- **Copie** : `git archive 15fd9b9be | tar -x -C <dossier hors dépôt>` ; relier `node_modules` ; appliquer les blocs du § 2.3
  (`git apply` pour les deux différences, les trois fichiers nouveaux tels quels) ; contrôler les empreintes du § 2.5 ; rejouer les
  lignes 2 à 5 du tableau.
- **Sonde du catalogue** (hors dépôt, non versée) : un script d'une ligne appelle `buildRules(API_MODULE_PARAMS)`
  (`src/core/access/catalog.ts` l. 1294) et écrit, pour chaque méthode, son groupe, sa nature, son statut, le genre de sa cible et
  ses marques `anyScope`, `anyAccount` ; compte obtenu : 666 méthodes, 571 précisées, 95 toujours permises, 0 par défaut ; natures :
  254 lectures, 296 écritures, 116 d'administration.
- **Sonde du classement** : tables A et B du § 3.3 appliquées à cette liste ; sortie : « capacités : 666 ; classées : 666 ;
  orphelines : 0 ; doubles : 0 ». G1a la refait en essai, dans le dépôt.
- **Branche en pause d'octobre** : `git fetch origin claude/chantier-uc08-visibilite` ;
  `git show FETCH_HEAD:docs/conception/propositions-2026-10-17/pause-2026-10-25/g0-contrat-access.patch`.

## 7. Limites de cette étape

- Conception et contrat **non intégrés** : rien n'est dans `src/`. Le contrat est vérifié sur une copie, pas sur le produit
  assemblé ; les lignes 6 à 9 du § 2.5 disent ce qui n'a pas pu être vu vert.
- Le classement des 666 capacités (§ 3.3) est une **proposition** calculée par une sonde ; il n'a pas été relu capacité par
  capacité. C'est le travail de G1a et de sa relecture de niveau 3.
- Le chiffrage (§ 4.3) est une estimation [H] ; aucun temps réel de construction de la grille n'existe encore.
- La réception sur les postes (§ 3.6) est lue dans le code ; aucun essai sur deux vrais postes (REV-EQ-5, étape 9 de la fiche).
- Les branches non intégrées ont été cherchées par leur nom (`git ls-remote --heads origin`, 525 branches, motifs `uc08`, `grille`,
  `droit`, `acces`, `access`, `equipe`) ; seule `claude/chantier-uc08-visibilite` porte un travail de grille. Les autres branches
  du même motif n'ont pas été ouvertes une à une.
