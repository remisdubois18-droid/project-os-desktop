# Revue indépendante R1 du chantier K (Collaboration), relance 1 (LIV-20260928-0915-K)

La revue a été faite le 2026-09-28, en lecture seule.

Périmètre :
- branche `origin/claude/chantier-k-collaboration`, tête `b632831` ;
- base de coordination `origin/claude/cool-curie-c6snmd` (`8b98a64`) ; base commune `1bf81ba` ;
- 4 commits : `2198cd0` (commit simple sur `1bf81ba`, pas une fusion : `4e35678` est déjà un ancêtre de `1bf81ba`), `94d2f44` (le code), puis `e9dd304` et `b632831` (la fiche seulement) ;
- 12 fichiers modifiés : 645 lignes ajoutées, 36 supprimées.

## Verdict : aucun chevauchement trouvé

**Un constat bloquant, hors chevauchement, empêche pourtant l'intégration en l'état :** R1-K-1, une régression démontrée (l'espace peut perdre toute administration, sans retour possible). La correction est petite et se fait dans les fichiers de K.

Ce qui fonde le verdict :
- Le contrôle automatique `check-overlaps --chantier K` donne 0 bloquant et 1 point à examiner (CH-35, déjà connu, chez N, qui ne touche aucun chemin de K).
- Les 12 fichiers modifiés sont tous dans les fichiers attribués à K (fiche, l. 102-110).
- Aucune seconde implémentation trouvée.
- Le modèle de portée (CH-35) reste unique et stable. `AccessScope`, `EffectiveScope`, `intersectScope`, `scopeCovers` et `scopeText` sont inchangés : `decision.ts` ne figure pas dans le diff, et `contracts/api/access.ts` ne gagne qu'un champ, `notices`.
- N importe ces symboles, et rien de ce que K ajoute n'entre en conflit avec lui.
- Le fichier e2e `tests/e2e/access.spec.ts` est identique à la version de la coordination (CH-38) : `git diff 1bf81ba..b632831 -- tests/e2e` est vide.
- La fusion à blanc avec `8b98a64` passe sans conflit (`git merge-tree` : sortie 0).

Deux mentions dans ce rapport :
- **démontré** : essai exécuté par la revue ;
- **lu** : déduit du code, sans essai.

Les essais de la revue ont été exécutés sur un worktree jetable de `b632831`. Le fichier d'essai est publié par la coordination à côté de ce rapport : `essais-2026-09-28-relance1-K.test.ts.txt` (11 essais, R0 à R9 ; à renommer en `.test.ts` pour l'exécuter).

---

## Bloquant

### R1-K-1 — Aucun garde-fou sur le dernier détenteur de « toutes les capacités » : perte définitive de l'administration (régression, démontré)

**Où :**
- `src/backend/modules/access/service.ts:785-794` : `assertManageable` ne vérifie que `access.assign` (`MANAGE_CAPABILITY`, `catalog.ts:310`) ;
- `src/core/access/delegation.ts:81-87` : « toutes » ne s'accorde que par un compte qui la détient sur tout l'espace ;
- `service.ts:404` : `disableTeam` exige « toutes » ;
- `service.ts:509-512` : réactiver un compte exige de détenir ses permissions.

**Scénario** (essais R1 et R1b, sur `b632831`) :
- **Départ.** Le propriétaire (Administrateur) crée « Bob » et lui donne le groupe « Comptes et droits » (`access.*`) sur tout l'espace, sans « toutes les capacités ».
- **Premier cas (R1).** Le propriétaire retire sa propre attribution Administrateur (`access.unassign`). Résultat `OK` : l'anti-blocage accepte, car Bob garde `access.assign`. Ensuite, tout est `FORBIDDEN` :
  - Bob : `access.disableTeam` ;
  - Bob : rendre l'Administrateur au propriétaire ;
  - Bob : s'attribuer l'Administrateur ;
  - le propriétaire : `disableTeam` ;
  - le propriétaire : se rendre l'Administrateur.
- **Second cas (R1b).** Le propriétaire se désactive (`OK`) ; Bob ne peut ni le réactiver ni revenir au mode individuel (`FORBIDDEN`, `FORBIDDEN`).
- **Conséquence.** Plus aucun compte ne peut accorder « toutes les capacités » ni revenir au mode individuel, et aucun parcours de l'application ne le permet. Le choix libre du compte n'y change rien : aucun compte actif ne détient « toutes ». Seule une modification directe de la base rétablirait l'administration.
- **Même effet** si l'administrateur remplace « toutes » par une liste explicite dans son rôle (retrait permis, puisqu'il la détient).

**Pourquoi c'est une régression** (même fichier d'essai rejoué sur `1bf81ba`, avant la relance) : dans le second cas, Bob réactivait le propriétaire (`OK`) et revenait au mode individuel (`OK`). L'anti-blocage garantissait donc qu'on pouvait toujours rétablir l'administration. La règle anti-élévation de la relance rend « toutes » impossible à accorder de nouveau, sans que l'anti-blocage suive.

Le message de refus actuel (« Gardez au moins un compte avec la capacité « Attribuer un rôle » sur tout l'espace ») ne suffit plus. Les tests de K ne couvrent pas ce cas.

**Correction suggérée :**
- `assertManageable` exige aussi au moins un compte **actif** qui détient « toutes les capacités » sur tout l'espace, sans règle.
- Cette règle couvre `unassign`, `updateAccount` (désactivation) et `updateRole` (retrait de « toutes »), et ce qu'éventuellement `deleteRole` touchera.
- Mettre à jour le message, l'ADR-K2 (« Anti-blocage », fiche l. 346) et la ligne `notices[0]`.
- Ajouter les essais R1 et R1b aux tests.

---

## À corriger

### R1-K-2 — Élévation par renommage de compte : « @moi » change de sens (démontré ; antérieur à la relance, non couvert par elle)

**Où :**
- `service.ts:494-535` : `updateAccount`, où seule l'activation est contrôlée (`:509-512`) ; le nom n'est pas contrôlé ;
- `decision.ts:229` : `bindMe(g.rule, account.name)` ;
- ADR-K1, fiche l. 280 : « le nom du compte est la valeur de ressource par défaut (règle @moi) ».

**Scénario (essai R2) :**
1. Bob détient « Modifier un objet » avec la règle `responsable = @moi`, plus « Modifier ou désactiver un compte ».
2. Il ne peut pas modifier l'action X, dont le responsable est « Carla » (`FORBIDDEN`).
3. Il renomme son propre compte en « Carla » (`OK` ; aucun compte ne porte encore ce nom).
4. `items.update` sur X passe (`OK`).

Bob obtient donc une permission que personne ne lui a accordée. S'il existe déjà un compte « Carla », il suffit de le renommer d'abord : le renommage n'est jamais contrôlé.

**Correction suggérée**, au choix :
- (a) Le renommage d'un compte qui détient une permission à règle portant `@moi` exige « toutes les capacités » sur tout l'espace. Une autre forme : refus quand le nouveau nom figure déjà comme valeur d'un champ « personne ».
- (b) Lier `@moi` à un « nom de ressource » stable, modifiable seulement par un administrateur. Cette option touche R-12 (rattachement ressources ↔ comptes), décision encore ouverte du propriétaire.

Dans les deux cas, écrire la règle dans l'ADR-K2.

### R1-K-3 — Portée des fichiers ouverts contournable par un chemin avec « .. » ou un identifiant en majuscules ; la limite affichée est inexacte (démontré pour le contrôle ; ouverture sous Electron déduite du code)

**Où :**
- `src/core/access/targets.ts:150-162` : la règle `path` retient le **premier** segment en forme d'identifiant qui se résout, sur le chemin brut non normalisé, et tout autre chemin tombe sous `WORKSPACE_TARGET` (accordé par une lecture sur n'importe quelle portée) ;
- `src/core/domain/ids.ts:19` : `UUID_PATTERN` n'accepte que les minuscules ;
- `src/main/shell-handlers.ts:33-41` : le gestionnaire normalise ensuite, par `isWithinDirectory` sur le chemin réel puis `resolve` ;
- `service.ts:56` (`notices[3]`) et ADR-K2 (fiche l. 318) annoncent « portée du projet de l'élément dont dépend le fichier ».

**Scénario (essai R3).** Lou lit seulement Alpha (nature lecture, attribuée sur Alpha).
- `shell.openPath` sur `…/files/documents/<B>/b.docx`, avec B un objet de Bêta : `FORBIDDEN`.
- Le même fichier par `…/files/documents/<A>/../<B>/b.docx` (A, objet d'Alpha) : le contrôle laisse passer (`UNSUPPORTED` hors Electron, code qui prouve le passage, comme dans le test de K). Il en va de même pour `…/files/documents/<B en MAJUSCULES>/b.docx` et pour `shell.showItemInFolder`.
- Le gestionnaire Electron accepterait ce chemin : `isWithinDirectory(dir, chemin, {strict: true})` vaut `true` et `resolve(chemin)` désigne le fichier de Bêta.
- Les majuscules ouvrent le fichier sous Windows (casse ignorée) ; c'est **probable**, car la revue ne l'a pas vérifié sous Windows.
- Autre accès par la même règle : tout chemin sans identifiant résolu, y compris `…/workspace.sqlite`, est accordé par une lecture sur n'importe quelle portée (lu).

**Portée réelle.** Ce n'est pas pire qu'avant la relance, où tout fichier était accordé. Et l'accès direct aux fichiers reste une limite écrite. Mais le contrôle annoncé n'est pas celui qui s'applique.

**Correction suggérée :**
- Dans le service, qui connaît le dossier de l'espace : rendre le chemin relatif au dossier de l'espace, sur le chemin réel (`realPathOf` de `src/backend/util/paths.ts`, en lecture) ; refuser prudemment tout chemin hors de `files/` ou contenant `..` ; comparer les identifiants sans tenir compte de la casse.
- Traiter un segment en forme d'identifiant non résolu comme `unresolved` (prudent), pas comme `WORKSPACE_TARGET`.
- À défaut, corriger le texte de la limite.

### R1-K-4 — `documents.inspectFile` lit la structure d'un fichier de n'importe quel projet (démontré ; antérieur à la relance)

**Où :**
- `catalog.ts:207` : `documents.inspectFile` a une cible « espace » et `anyScope` ;
- `src/backend/modules/documents/service.ts:495-509` : la méthode accepte n'importe quel `sourcePath`.

**Scénario (essai R4).** Lou (lecture sur Alpha) appelle `documents.inspectFile({sourcePath: …/files/documents/<B>/note.docx})`. La méthode répond `OK`. Elle renvoie les emplacements (`montant_confidentiel_beta`), et aussi les remarques, les informations d'identification et le contenu actif du fichier de Bêta.

C'est le même risque que `shell.openPath`, mais il n'est ni traité ni écrit dans les limites. `notices[2]` le classe implicitement parmi les « modèles de documents », à tort.

**Correction suggérée.** Donner à `documents.inspectFile` la règle `path` (`sourcePath`), une fois R1-K-3 corrigé. Ou bien lever `anyScope`, puisque le besoin est l'import d'un modèle, réservé à l'espace. Sinon, écrire la limite.

### R1-K-5 — `history.list {entityId: <nom de méthode>}` montre les refus d'autres projets (démontré ; antérieur à la relance, contraire à l'affirmation de l'ADR-K2)

**Où :**
- `service.ts:301-315` : chaque refus est inscrit avec `entityId = rule.method`, donc le même identifiant d'entité pour tous les projets ;
- `catalog.ts:155` : la règle `history.list` est `firstOf [project, entity('entityId')]` ;
- `service.ts:138-139` : `projectOfEntity` renvoie le **premier** événement rattaché à un projet ;
- `src/backend/modules/core/history.ts:39-53` : sans `projectId`, la liste filtre seulement sur `entity_id`.

**Scénario (essai R5) :**
1. Lou, qui lit Alpha, essaie `items.delete` dans Alpha et se voit refuser ; ce refus est le premier inscrit pour cette méthode.
2. Max, qui lit Bêta, essaie `items.delete` dans Bêta et se voit refuser.
3. Lou n'a pas le droit de lire l'historique de Bêta : `history.list({projectId: Bêta})` → `FORBIDDEN`.
4. En revanche, `history.list({entityId: 'items.delete'})` passe, puisque la cible résolue est Alpha. Le résultat contient le refus de Max dans Bêta : nom du compte, nom du projet, message complet.

Lou peut provoquer elle-même le premier refus d'une méthode. Cette fuite contredit la fiche, l. 333-337 (« historique sans projet … exigent déjà une permission sur tout l'espace : rien à filtrer »).

**Correction suggérée** (fichiers de K) :
- filtrer le résultat de `history.list` dans `filterResult` : garder les événements des projets lisibles, et ceux sans projet seulement avec une lecture sur tout l'espace ;
- et/ou inscrire un refus avec un identifiant d'entité propre à chaque refus, ou rattaché à l'objet visé.

### R1-K-6 — `portfolio.targets {projectId: Alpha}` liste les objets de tous les projets ; la liste n'est pas filtrée et la limite n'est pas écrite (démontré ; antérieur à la relance)

**Où :**
- `catalog.ts:249` : `portfolio.targets` a la cible `project()` ;
- `src/backend/modules/portfolio/service.ts:195-220` : la méthode parcourt tous les projets et renvoie pour chaque objet la référence, le titre, le type, l'état et le nom du projet ;
- `service.ts:328-332` : `filterResult` ne filtre que `projects.list`.

**Scénario (essai R9).** Lou (lecture sur Alpha) reçoit `FORBIDDEN` pour `items.list` sur Bêta. Pourtant `portfolio.targets({projectId: Alpha})` renvoie `Bêta / A-1 Titre confidentiel de Bêta`.

La relance demandait de filtrer « les listes … (portefeuille …) que tu juges nécessaires ; ce qui reste non filtré est écrit comme limite ». Ce n'est fait ni dans un sens ni dans l'autre, et la fiche (l. 333-337) affirme que le portefeuille exige une permission sur tout l'espace.

Même remarque, lue et non essayée : `portfolio.dependencies {projectId}` renvoie aussi l'extrémité des dépendances située dans un autre projet (titre, dates, état). Pour une dépendance entre projets, c'est peut-être voulu ; il faut alors l'écrire comme limite.

**Correction suggérée.** Filtrer `portfolio.targets` dans `filterResult` : garder les objets des projets lisibles, en décidant par exemple sur `items.get` ou `items.list` du projet. Écrire la limite pour `portfolio.dependencies`, et corriger la phrase de l'ADR-K2.

---

## Mineurs

- **R1-K-7 — « @moi » et délégation : même règle, autres objets (démontré, essai R7).** Bob détient « Modifier un objet » avec `@moi`, plus « Créer un compte » et « Attribuer un rôle ».
  - Il crée un compte « Carla », lui attribue son propre rôle (`OK`), puis le choisit ; `items.update` passe alors sur les objets de Carla.
  - La délégation accepte « la même règle » (`delegation.ts:54-61` et `:95`, `sameRule`), alors qu'avec `@moi` l'ensemble d'objets dépend du compte qui la reçoit.
  - Ce cas n'est pas nouveau en pratique, puisque le choix du compte n'est pas authentifié (limite écrite). Mais la phrase de l'ADR-K2 (fiche l. 326, « détient … avec la même règle ») est trompeuse.
  - À écrire dans l'ADR-K2, et à traiter avec R1-K-2 ou R-12.
- **R1-K-8 — Une lecture limitée à un type fait disparaître le projet de la liste (démontré, essai R6).**
  - Un rôle « lecture, type `action` » attribué sur Alpha donne `projects.list` vide, alors que `items.list` (type `action`) sur Alpha passe.
  - Cause : `filterResult` décide sur `projects.get` (`service.ts:331`), et une portée « type » ne couvre pas une cible sans type (`decision.ts:59`).
  - C'est cohérent avec le modèle actuel, mais l'écran devient inutilisable pour ce rôle.
  - Correction : garder un projet dès que le compte détient une lecture dont la portée effective se trouve dans ce projet, ou écrire la limite.
- **R1-K-9 — Délégation vérifiée sur le catalogue d'aujourd'hui seulement (lu).** Pour un groupe ou une nature, `canDelegate` (`delegation.ts:98-103`) exige de détenir chaque capacité couverte **aujourd'hui**. Une méthode précisée plus tard dans ce groupe (précisions M-2 à venir) sera accordée par le rôle, sans que l'auteur de l'attribution l'ait détenue. C'est probable, théorique, et du même ordre que « toutes les capacités couvre les méthodes futures » (revue du moment C, point 5). À écrire dans l'ADR-K2.
- **R1-K-10 — ADR-K1 non mise à jour (lu).** Fiche l. 276 : « Retour au mode individuel (… capacité d'administration) ». Or il exige désormais « toutes les capacités » sur tout l'espace (ADR-K2, l. 329-330, et `service.ts:404`). Même chose pour le message d'anti-blocage (voir R1-K-1).
- **R1-K-11 — Heures du journal postérieures aux commits (lu).**
  - Fiche l. 479 : « 2026-09-28T10:05Z — Relance 1 faite — commit `94d2f44` », texte ajouté par `e9dd304`, validé à 09:44:33Z.
  - Fiche l. 526 : « 10:10Z — LIV-20260928-0950-K reçu », ajouté par `b632831`, validé à 09:49:12Z.
  - La relance demande un « journal daté tenu » : corriger les heures.
- **R1-K-12 — Limites de l'aperçu non vérifiées à l'écran (lu).**
  - `PermissionsTable.tsx:40-49` affiche `notices` dans un bloc repliable. `MembersPage.tsx:462` et `:487` l'utilisent pour l'aperçu d'un compte et pour « mes permissions ».
  - La vérification n'existe qu'au niveau de l'API, par une expression régulière sur `myPermissions.notices`. Le parcours e2e n'a pas changé, et rien ne vérifie l'affichage dans Electron.
- **R1-K-13 — Accès à la sous-API pour un gestionnaire limité à un projet (lu, écrit comme limite).** `access.assign` et `access.unassign` prennent désormais la portée du projet (`catalog.ts:304-305`), mais l'écran ne s'ouvre qu'à un gestionnaire sur tout l'espace. C'est cohérent et écrit dans la fiche (l. 517-518) ; à reprendre dans l'aperçu si l'écran évolue.

---

## Demandes au coordinateur (relance 1)

**Aucune nouvelle demande :** pas de K-8. Le compte rendu indique « **Questions** : aucune nouvelle » (fiche l. 524).

Dans la section « Demandes au coordinateur » (fiche l. 145-246), seuls les statuts changent : K-1 à K-7 passent de `en attente d'une réponse` à `répondue`, avec « Réponse en vigueur : REP-20260928-0900-K-n ».

| Id | Objet | Réponse notée par K |
|---|---|---|
| K-1 | Libellés des événements `access` dans le journal | REP-…-K-1 (fait par la coordination) |
| K-2 | Compte courant affiché dans le cadre de l'espace | REP-…-K-2 (fait par la coordination) |
| K-3 | Portée des identifiants secondaires (crochet `resolveAccessTarget`) | REP-…-K-3 (crochet ajouté par la coordination, utilisé par K) |
| K-4 | Filtrage des listes (crochet `filterApiResult`) | REP-…-K-4 (crochet ajouté par la coordination, utilisé par K pour `projects.list`) |
| K-5 | Second point de contrôle des écritures indirectes | REP-…-K-5 (limite écrite ; cible EC-44) |
| K-6 | Figer `access.0001_initial` à l'intégration | REP-…-K-6 (coordination) |
| K-7 | Modèle de portée des extensions de N | REP-…-K-7 (N adopte le modèle de K ; symboles gardés stables par K) |

Aucune correction proposée ci-dessus n'exige de toucher un fichier hors de l'attribution de K :
- R1-K-1 à R1-K-6 se font dans `src/core/access/**` et `src/backend/modules/access/**` ;
- seul R1-K-2, option (b), touche une décision ouverte du propriétaire (R-12, rattachement ressources ↔ comptes), à passer par une demande.

---

## Vérifié sans constat

**Points de la relance :**
- **Point 1 (élévation), en dehors de R1-K-1 et R1-K-2.**
  - E1 et E2 de la revue du moment C sont refusés, avec l'explication et le motif `details.reason = 'delegation'`. Le refus est tracé après l'annulation de la transaction (`service.ts:169-179` ; test E1 sur l'historique).
  - Autres cas refusés, par les tests de K et les essais de la revue :
    - se modifier son rôle ;
    - s'attribuer un rôle plus fort ;
    - créer un rôle avec une permission non détenue (y compris `fromPreset: 'observateur'` et `fromRole` de l'Administrateur) ;
    - une portée plus large ;
    - « toutes » accordée depuis un projet (essai R8 : un compte qui détient « toutes » sur Alpha ne peut pas attribuer l'Administrateur sur Alpha) ;
    - retirer ou désactiver l'administrateur ;
    - `disableTeam` sans « toutes ».
  - Le paramètre `scope` d'`access.assign` est un `strictObject` : impossible de glisser `projectId` dans une portée « espace ».
  - La délégation contrôle bien l'inclusion des portées : espace ⊇ projet ⊇ type du projet ⊇ objet du projet. Les objets qui ne sont pas des objets du noyau (entités, projets) ne sont délégables que depuis tout l'espace, ce qui est prudent.
  - Le principe reste « pas d'escalade » : aucune règle d'organisation inventée.
- **Point 2 (K-3).** `resolveCallTarget` (`targets.ts:170-180`) consulte `resolveAccessTarget` des modules (`ctx.app.modules`) seulement quand la résolution ordinaire n'aboutit pas, avant la règle prudente. Un projet inconnu fait retomber sur la règle prudente. L'implémentation de L (`documents/access.ts`, branche L) est compatible. Le test avec un module d'essai est réel et passe.
- **Point 3 (K-4).** `projects.list` est bien filtrée (test de K et essai R6). Les définitions de l'espace restent non filtrées, et c'est écrit. Reste l'exactitude de la phrase sur le portefeuille et l'historique : voir R1-K-5 et R1-K-6.
- **Point 4 (K-5).** La limite est écrite dans `notices[1]` et dans l'ADR-K2 (l. 338-340) ; le test vérifie le texte.
- **Point 5.** `shell.openPath` et `showItemInFolder` suivent désormais la portée de l'élément dans le cas direct (contournement : R1-K-3). Les comptes sont justes (essai R0) : 195 méthodes, soit 174 précisées et 21 toujours permises, 0 sous la règle par défaut ; 19 `access.*` et 176 autres.
- **Point 6.** Aucune précision des méthodes de M ou N n'a été écrite.

**Affirmations du compte rendu :**
- 6 nouveaux tests d'intégration et 5 unitaires : exact.
- L'assertion de `tests/integration/access.test.ts` est adaptée (Alpha seul).
- `npm run licenses` n'avait pas à être lancé : aucune dépendance ajoutée.
- `check-overlaps` : 0 bloquant et CH-35 à examiner, résultat reproduit par la revue.

**Régressions :**
- Hors mode équipe, `filterResult` et `assertDelegation` ne font rien (`service.ts:188`, `:329`).
- Aucun test d'un autre module n'est modifié.
- Aucun appel imbriqué `projects.list` n'existe.
- En cas de panne, le filtre refuse (dispatcher).

**Commandes exécutées par la revue** (Linux, worktree jetable de `b632831`, supprimé à la fin) :
- `npx vitest run tests/unit/access.test.ts tests/integration/access.test.ts tests/integration/access-delegation.test.ts tests/integration/api-guard.test.ts` : 4 fichiers, **37 réussis**.
- Essais de la revue (fichier temporaire) :
  - 11 réussis sur `b632831` ; ils prouvent R1-K-1 à R1-K-8 ;
  - rejoués sur `1bf81ba` (worktree jetable), où R1 et R1b montrent que l'administration se récupérait avant la relance.
- `npm run typecheck` : sortie 0. `npm run lint:boundaries` : conformes.
- `node scripts/controle/check-overlaps.mjs --chantier K` : « aucun chevauchement trouvé », 0 bloquant, 1 point à examiner (CH-35).

**Non vérifié :**
- Les chiffres du compte rendu « vitest 828 réussis, 4 ignorés ; Playwright 52 » : la suite complète et les e2e n'ont pas été lancés, conformément à la consigne.
- Electron réel : ouverture effective du fichier de Bêta par R1-K-3, affichage des limites.
- Windows : identifiant en majuscules, noms courts 8.3.
- `portfolio.dependencies` (lu seulement).

---

Rapport de l'agent de revue indépendant (session de coordination, lecture seule), publié tel quel par la coordination
le 2026-09-28 ; décision de la coordination : `../revue-2026-09-28-moment-C-relance1-KLMN.md`.
